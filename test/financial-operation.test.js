const test = require('node:test');
const assert = require('node:assert/strict');
const { saveSession } = require('../.test-dist/auth');
const { submitFinancialOperation } = require('../.test-dist/financial-operation');

class MemoryStorage {
  constructor() { this.entries = new Map(); }
  get length() { return this.entries.size; }
  key(index) { return [...this.entries.keys()][index] ?? null; }
  getItem(key) { return this.entries.get(key) ?? null; }
  setItem(key, value) { this.entries.set(key, value); }
  removeItem(key) { this.entries.delete(key); }
}

test('a lost financial response keeps the same operation key until the server confirms it', async t => {
  const previous = { localStorage: global.localStorage, sessionStorage: global.sessionStorage, fetch: global.fetch };
  t.after(() => Object.assign(global, previous));
  global.localStorage = new MemoryStorage();
  global.sessionStorage = new MemoryStorage();
  saveSession({ accessToken: 'test-token', user: { id: 'cashier', role: 'EMPLOYEE' } });
  const requests = [];
  global.fetch = async (_url, options) => {
    requests.push({ body: options.body, key: options.headers['Idempotency-Key'] });
    if (requests.length === 1) throw new Error('connection lost');
    return Response.json({ recorded: true });
  };
  const path = '/cash-register/withdrawal';
  const submit = amountCents => submitFinancialOperation('cashier', path, { amountCents });
  await assert.rejects(submit(1500), /Não foi possível conectar/);
  await assert.rejects(submit(2000), /lançamento anterior/);
  assert.equal(requests.length, 1);
  const { submitFinancialOperation: afterReload } = (() => {
    const modulePath = require.resolve('../.test-dist/financial-operation');
    delete require.cache[modulePath];
    return require(modulePath);
  })();
  await afterReload('cashier', path, { amountCents: 1500 });
  assert.deepEqual(requests[0], requests[1]);
  await afterReload('cashier', path, { amountCents: 1500 });
  assert.notEqual(requests[1].key, requests[2].key);
});


test('resume restores the exact body and key after reload without retyping, including note', async t => {
  const previous = { localStorage: global.localStorage, sessionStorage: global.sessionStorage, fetch: global.fetch };
  t.after(() => Object.assign(global, previous));
  global.localStorage = new MemoryStorage(); global.sessionStorage = new MemoryStorage();
  saveSession({ accessToken: 'token', user: { id: 'cashier2', role: 'EMPLOYEE' } });
  const requests = [];
  global.fetch = async (_url, options) => {
    requests.push({ body: options.body, key: options.headers['Idempotency-Key'] });
    if (requests.length === 1) throw new Error('lost response');
    return Response.json({ recorded: true });
  };
  const path = '/cash-register/supply', input = { amountCents: 3500, note: 'Troco original' };
  await assert.rejects(submitFinancialOperation('cashier2', path, input));
  const modulePath = require.resolve('../.test-dist/financial-operation'); delete require.cache[modulePath];
  const { pendingOperations, resumeFinancialOperation } = require(modulePath);
  assert.deepEqual(pendingOperations('cashier2'), [{ path, input }]);
  assert.deepEqual(pendingOperations('other-user'), []);
  await resumeFinancialOperation('cashier2', path);
  assert.deepEqual(requests[0], requests[1]);
  assert.deepEqual(pendingOperations('cashier2'), []);
});

test('simultaneous waiter submissions share one network request and retry key', async t => {
  const previous = { localStorage: global.localStorage, sessionStorage: global.sessionStorage, fetch: global.fetch };
  t.after(() => Object.assign(global, previous));
  global.localStorage = new MemoryStorage(); global.sessionStorage = new MemoryStorage();
  saveSession({ accessToken: 'token', user: { id: 'waiter3', role: 'EMPLOYEE' } });
  const requests = [], gate = Promise.withResolvers();
  global.fetch = async (_url, options) => { requests.push(options.headers['Idempotency-Key']); await gate.promise; return Response.json({ ok: true }); };
  const path = '/table-service/sessions/0123456789abcdef01234567/orders', input = { items: [{ productId: 'p1', quantity: 1 }] };
  const a = submitFinancialOperation('waiter3', path, input), b = submitFinancialOperation('waiter3', path, input);
  gate.resolve(); await Promise.all([a, b]); assert.equal(requests.length, 1);
  await submitFinancialOperation('waiter3', path, input); assert.equal(requests.length, 2); assert.notEqual(requests[0], requests[1]);
});
