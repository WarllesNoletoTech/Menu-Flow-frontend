const test = require('node:test');
const assert = require('node:assert/strict');
const modulePath = require.resolve('../.test-dist/onesignal.js');

function freshModule() {
  delete require.cache[modulePath];
  return require(modulePath);
}
function browser(t) {
  const original = {window: global.window, document: global.document};
  const scripts = [];
  let current;
  global.window = {setTimeout, clearTimeout};
  global.document = {
    getElementById: id => current?.id === id ? current : null,
    createElement: () => ({remove() { if (current === this) current = undefined; }}),
    head: {appendChild(script) { current = script; scripts.push(script); }},
  };
  t.after(() => { global.window = original.window; global.document = original.document; });
  return {scripts, load(sdk) {
    const queued = window.OneSignalDeferred.slice();
    window.OneSignalDeferred = {push: cb => { void cb(sdk); }};
    current.onload();
    for (const cb of queued) void cb(sdk);
  }};
}
function sdk(init) {
  return {init, Notifications: {isPushSupported: () => true, permission: true}, User: {PushSubscription: {id: 'sub-1', optedIn: true}}};
}

test('concurrent callers and separate module copies share one SDK script and initialization', async t => {
  const b = browser(t);
  let calls = 0, release;
  const os = sdk(() => { calls++; return new Promise(r => {release = r;}); });
  const a = freshModule(), c = freshModule();
  const first = a.oneSignalPushState(), second = c.oneSignalPushState();
  assert.equal(b.scripts.length, 1);
  b.load(os);
  await Promise.resolve();
  assert.equal(calls, 1);
  assert.equal(window.__menuFlowOneSignalInitialized, undefined);
  release();
  assert.deepEqual(await first, await second);
  assert.equal((await freshModule().oneSignalPushState()).subscriptionId, 'sub-1');
  assert.equal(calls, 1);
});

test('failed initialization preserves original error and never retries init in the same document', async t => {
  const b = browser(t);
  let calls = 0;
  const a = freshModule();
  const first = a.oneSignalPushState();
  const second = freshModule().oneSignalPushState();
  const failures = Promise.all([assert.rejects(first, /IndexedDB indisponível/), assert.rejects(second, /IndexedDB indisponível/)]);
  b.load(sdk(async () => { if (++calls > 1) throw Error('SDK already initialized'); throw Error('IndexedDB indisponível'); }));
  await failures;
  await assert.rejects(freshModule().oneSignalPushState(), /IndexedDB indisponível/);
  assert.equal(calls, 1);
  assert.equal(window.__menuFlowOneSignalInitialized, undefined);
});

test('script download failure can be retried without repeating SDK init', async t => {
  const b = browser(t);
  const a = freshModule();
  const first = a.oneSignalPushState();
  b.scripts[0].onerror();
  await assert.rejects(first, /carregar o OneSignal/);
  const second = freshModule().oneSignalPushState();
  assert.equal(b.scripts.length, 2);
  let calls = 0;
  b.load(sdk(async () => {calls++;}));
  assert.equal((await second).subscriptionId, 'sub-1');
  assert.equal(calls, 1);
});

test('operation error after successful initialization does not trigger reinitialization', async t => {
  const b = browser(t);
  const a = freshModule();
  let calls = 0;
  const first = a.withOneSignal(() => {throw Error('operation failed');});
  b.load(sdk(async () => {calls++;}));
  await assert.rejects(first, /operation failed/);
  assert.equal((await a.oneSignalPushState()).optedIn, true);
  assert.equal(calls, 1);
});

test('SDK initialization error is not treated as a successful subscription', async t => {
  const b = browser(t);
  const a = freshModule();
  const first = a.oneSignalPushState();
  b.load(sdk(async () => {throw Error('SDK already initialized');}));
  await assert.rejects(first, /Recarregue a página/);
  assert.equal(window.__menuFlowOneSignalInitialized, undefined);
});
