const { test } = require('node:test');
const assert = require('node:assert/strict');
const { withRequestDeadline, RequestTimeoutError } = require('../.test-dist/request-deadline');

test('authentication deadline bounds a request even when a mock ignores cancellation', async () => {
  let signal;
  await assert.rejects(withRequestDeadline(s => {
    signal = s; return new Promise(() => {});
  }, undefined, 10), RequestTimeoutError);
  assert.equal(signal.aborted, true);
});
test('deadline includes the response body, not only HTTP headers', async () => {
  await assert.rejects(withRequestDeadline(async () => {
    await Promise.resolve({ status: 200 });
    return new Promise(() => {});
  }, undefined, 10), RequestTimeoutError);
});
test('explicit cancellation preserves the caller reason', async () => {
  const controller = new AbortController();
  const pending = withRequestDeadline(() => new Promise(() => {}), controller.signal, 1000);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});
test('already cancelled request never starts', async () => {
  const controller = new AbortController(); controller.abort();
  let calls = 0;
  await assert.rejects(withRequestDeadline(async () => { calls++; }, controller.signal), { name: 'AbortError' });
  assert.equal(calls, 0);
});
test('successful request is returned without aborting its signal', async () => {
  let signal;
  assert.equal(await withRequestDeadline(async s => { signal = s; return 'ok'; }, undefined, 100), 'ok');
  assert.equal(signal.aborted, false);
});
test('network rejection is preserved', async () => {
  const error = new Error('network failed');
  await assert.rejects(withRequestDeadline(async () => { throw error; }), e => e === error);
});
