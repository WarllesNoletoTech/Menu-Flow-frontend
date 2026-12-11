const test = require('node:test');
const assert = require('node:assert/strict');
const { BackgroundRefresh } = require('../.test-dist/background-refresh');

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('slow order refreshes share one request across timer, socket and manual refresh', async () => {
  const refresh = new BackgroundRefresh();
  const request = deferred();
  let calls = 0;
  const work = async () => { calls += 1; await request.promise; };
  const timer = refresh.run('order:a', work);
  const socket = refresh.run('order:a', work);
  const manual = refresh.run('order:a', work);
  assert.equal(timer, socket);
  assert.equal(timer, manual);
  await Promise.resolve();
  assert.equal(calls, 1);
  request.resolve();
  await timer;
  await refresh.run('order:a', async () => { calls += 1; });
  assert.equal(calls, 2);
});

test('navigating to another order aborts the former request and excludes its late result', async () => {
  const refresh = new BackgroundRefresh();
  const delayed = deferred();
  let signal, visible;
  const old = refresh.run('order:a', async context => {
    signal = context.signal;
    await delayed.promise;
    if (context.isCurrent()) visible = 'old';
  });
  await Promise.resolve();
  await refresh.run('order:b', async context => { if (context.isCurrent()) visible = 'new'; });
  assert.equal(signal.aborted, true);
  delayed.resolve();
  await old;
  assert.equal(visible, 'new');
});

test('unmount cancels work without allowing it to update the screen', async () => {
  const refresh = new BackgroundRefresh();
  const delayed = deferred();
  let changed = false;
  const pending = refresh.run('history', async context => {
    await delayed.promise;
    if (context.isCurrent()) changed = true;
  });
  refresh.cancel();
  delayed.resolve();
  await pending;
  assert.equal(changed, false);
});

test('a refresh failure releases the operation so the next refresh can recover', async () => {
  const refresh = new BackgroundRefresh();
  await assert.rejects(refresh.run('history', async () => { throw new Error('offline'); }), /offline/);
  let loaded = false;
  await refresh.run('history', async () => { loaded = true; });
  assert.equal(loaded, true);
});

test('socket events during a slow GET schedule one subsequent read of the updated order', async () => {
  const refresh = new BackgroundRefresh();
  const request = deferred();
  let visible = 'initial';
  let calls = 0;
  const current = refresh.run('history', async () => { calls += 1; await request.promise; visible = 'snapshot before event'; });
  await Promise.resolve();
  const newer = async () => { calls += 1; visible = 'updated by event'; };
  const firstEvent = refresh.run('history', newer, true);
  const secondEvent = refresh.run('history', newer, true);
  assert.equal(firstEvent, current);
  assert.equal(secondEvent, current);
  assert.equal(calls, 1);
  request.resolve();
  await current;
  assert.equal(calls, 2);
  assert.equal(visible, 'updated by event');
});
