const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setImmediate: tick } = require('node:timers/promises');
const { resolveWidget, widgetParameters, ifoodLauncher } = require('../.test-dist/ifood-widget.js');
const { mountIfoodWidget } = require('../.test-dist/ifood-runtime.js');

const config = { widgetId: randomUUID(), name: 'Widget', enabled: true, revision: 1 };
const data = { restaurantId: 'A', merchantId: randomUUID(), enabled: true, config };

test('only explicit absence permits the legacy ID, persisted disable wins', () => {
  assert.equal(resolveWidget(null).widgetId, process.env.NEXT_PUBLIC_IFOOD_WIDGET_ID?.trim() || 'e319f326-d9b7-44d8-85b3-432be95e73df');
  assert.throws(() => resolveWidget(undefined));
  assert.throws(() => resolveWidget({}));
  assert.equal(widgetParameters({ ...data, config: { ...config, enabled: false } }, 'A'), null);
});

test('merchant and widget must both be valid, enabled and match the authenticated tenant', () => {
  for (const id of ['', 'invalid', '00000000-0000-0000-0000-000000000000']) {
    assert.equal(widgetParameters({ ...data, merchantId: id }, 'A'), null);
    assert.equal(widgetParameters({ ...data, config: { ...config, widgetId: id } }, 'A'), null);
  }
  assert.equal(widgetParameters(data, 'B'), null);
  assert.equal(widgetParameters({ ...data, enabled: false }, 'A'), null);
  assert.deepEqual(widgetParameters(data, 'A'), { widgetId: config.widgetId, merchantIds: [data.merchantId], autoShow: false });
});

test('simulated SDK rejects late loads, competing tabs, stale sessions and identity reuse', async () => {
  let script, token = 'a', locked = true;
  const calls = [], errors = [];
  global.localStorage = global.sessionStorage = { getItem: key => key.endsWith('staff.v1') ? JSON.stringify({
    accessToken: token, user: { id: 'owner', restaurantId: 'A', role: 'RESTAURANT_ADMIN' },
  }) : null };
  global.window = {};
  global.document = { createElement: () => ({}), head: { appendChild: value => { script = value; } } };
  Object.defineProperty(global, 'navigator', { configurable: true, value: { locks: {
    request: (_, options, run) => run(locked ? null : {}),
  } } });
  const mount = (merchant = data.merchantId) => mountIfoodWidget('owner', 'A', config.widgetId, merchant, error => errors.push(error));
  mount();
  assert.equal(errors.length, 1);
  assert.equal(script, undefined);
  locked = false;
  const cancel = mount();
  cancel();
  window.iFoodWidget = { init: params => calls.push(params), show: () => calls.push('show'), hide: () => calls.push('hide') };
  script.onload();
  await tick();
  assert.deepEqual(calls, []);
  const stop = mount();
  await tick();
  assert.deepEqual(calls, [widgetParameters(data, 'A'), 'show']);
  stop();
  assert.equal(calls.at(-1), 'hide');
  mount(randomUUID());
  await tick();
  assert.equal(errors.length, 2);
  mount();
  token = 'b';
  await tick();
  assert.equal(calls.length, 3);
});

test('the visible iFood launcher stays aligned after authorization and viewport changes', () => {
  for (const width of [1905, 390]) {
    const height = 850;
    for (const [w, h, gap] of [[60, 60, 16], [92, 92, 0], [Math.min(432, width), 178, 0], [92, 616, 0]]) {
      const left = width - gap - w, top = height - gap - h;
      const frame = { getBoundingClientRect: () => ({ width: w, height: h, left, top, right: left + w, bottom: top + h }) };
      const hit = (x, y) => x >= left && y >= top && x < left + w && y < top + h ? frame : null;
      assert.deepEqual(ifoodLauncher(width, height, hit), { frame, left: width - 76, top: height - 76 });
    }
  }
});

test('a shared or separate open panel, an obscured button and a tiny frame keep the official UI', () => {
  const frame = { getBoundingClientRect: () => ({ width: 432, height: 616 }) };
  assert.equal(ifoodLauncher(1366, 850, () => frame), null);
  assert.equal(ifoodLauncher(1366, 850, (_, y) => y > 750 ? frame : {}), null);
  assert.equal(ifoodLauncher(390, 600, () => null), null);
  assert.equal(ifoodLauncher(390, 600, () => ({ getBoundingClientRect: () => ({ width: 25, height: 25 }) })), null);
});
