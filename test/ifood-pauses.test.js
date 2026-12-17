const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PauseList } = require('../.test-dist/ifood-pauses');

const now = Date.parse('2026-12-17T12:14:04-03:00');
const target = { id: 'i1', description: 'Teste', start: '2026-12-17T12:12:00', end: '2026-12-17T12:42:00' };
const other = {
  id: 'i2',
  description: 'Intervalo',
  start: '2026-12-17T14:00:00',
  end: '2026-12-17T15:00:00',
};
const create = {
  kind: 'create',
  pause: { description: 'Teste', start: '2026-12-17T15:12:00Z', end: '2026-12-17T15:42:00Z' },
};
const remove = { kind: 'remove', pause: target };
const settle = () => new Promise((resolve) => setImmediate(resolve));

async function setup(t, rows = []) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now });
  const mock = { read: async () => rows, write: async () => ({ result: { id: target.id } }) };
  const calls = [];
  const list = new PauseList(async (path, init) => {
    const method = init.method ?? 'GET';
    calls.push(method);
    if (method === 'GET') {
      assert.equal(init.cache, 'no-store');
      return mock.read(init.signal);
    }
    if (method === 'DELETE') assert.equal(path, '/pauses/i1');
    if (method === 'POST') assert.deepEqual(JSON.parse(init.body), create.pause);
    return mock.write();
  }, '/pauses');
  t.after(() => list.setVisible(false));
  list.setVisible(true);
  await settle();
  async function tick(ms) {
    t.mock.timers.tick(ms);
    await settle();
  }
  return { list, calls, mock, tick, view: list.snapshot };
}

test('Merchant: uma criação, três consultas defasadas e confirmação pelo ID sem outro POST', async (t) => {
  const { list, calls, mock, tick, view } = await setup(t, [other]);
  const first = list.change(create);
  assert.equal(view().sending, true);
  assert.equal(await list.change(create), false);
  await first;
  await tick(4999);
  assert.deepEqual(calls, ['GET', 'POST']);
  await tick(1);
  await tick(30000);
  await tick(30000);
  assert.equal(view().pending.pause.id, target.id);
  assert.equal(view().notice, undefined);
  assert.equal(await list.change(create), false);
  mock.read = async () => [other, target];
  await tick(30000);
  assert.deepEqual(calls, ['GET', 'POST', 'GET', 'GET', 'GET', 'GET']);
  assert.deepEqual(view().rows, [target, other]);
  assert.match(view().notice, /confirmada/);
  assert.equal(view().pending, undefined);
});

test('remoção só é confirmada quando o ID sai da lista, preservando a próxima pausa', async (t) => {
  const { list, calls, mock, tick, view } = await setup(t, [target, other]);
  await list.change(remove);
  await tick(5000);
  assert.equal(view().pending.kind, 'remove');
  assert.equal(view().notice, undefined);
  assert.equal(await list.change(remove), false);
  mock.read = async () => [other];
  await tick(30000);
  assert.deepEqual(view().rows, [other]);
  assert.equal(view().pending, undefined);
  assert.match(view().notice, /removida/);
  assert.deepEqual(calls, ['GET', 'DELETE', 'GET', 'GET']);
});

test('GET atrasado não desfaz uma remoção, e cliques em atualizar não empilham leituras', async (t) => {
  const { list, calls, mock, tick, view } = await setup(t, [target]);
  let reply, signal;
  mock.read = (s) =>
    new Promise((resolve) => {
      reply = resolve;
      signal = s;
    });
  const read = list.refresh();
  await list.refresh();
  await list.change(remove);
  assert.equal(signal.aborted, true);
  mock.read = async () => [];
  await tick(5000);
  reply([target]);
  await read;
  assert.deepEqual(calls, ['GET', 'GET', 'DELETE', 'GET']);
  assert.deepEqual(view().rows, []);
});

test('não mostra encerradas ou duplicadas e não repete a remoção de uma pausa vencida', async (t) => {
  const ended = { ...target, id: 'antiga', start: '2026-12-17T01:11:48', end: '2026-12-17T01:41:48' };
  const { list, calls, view } = await setup(t, [ended, target, target]);
  assert.deepEqual(view().rows, [target]);
  await list.change({ kind: 'remove', pause: ended });
  assert.ok(!calls.includes('DELETE'));
});

test('página oculta não consulta o iFood, ao retornar confere a ação em aberto', async (t) => {
  const { list, calls, mock, tick, view } = await setup(t);
  await list.change(create);
  list.setVisible(false);
  mock.read = async () => [target];
  await tick(80000);
  assert.deepEqual(calls, ['GET', 'POST']);
  list.setVisible(true);
  await settle();
  assert.equal(view().pending, undefined);
  assert.deepEqual(view().rows, [target]);
  await tick(60000);
  assert.deepEqual(calls, ['GET', 'POST', 'GET', 'GET']);
});

test('falha de rede ou lista inválida preserva a última leitura e nunca refaz o DELETE', async (t) => {
  const { list, calls, mock, tick, view } = await setup(t, [target, other]);
  mock.write = async () => {
    throw Error('rede');
  };
  await list.change(remove);
  mock.read = async () => null;
  await tick(5000);
  assert.equal(view().pending.kind, 'remove');
  assert.deepEqual(view().rows, [target, other]);
  assert.match(view().error, /válida/);
  mock.read = async () => [other];
  await tick(30000);
  assert.deepEqual(view().rows, [other]);
  assert.deepEqual(calls, ['GET', 'DELETE', 'GET', 'GET']);
});

test('tempo limite mostra aviso e a lista real, sem inventar sucesso ou reenviar', async (t) => {
  const { list, calls, tick, view } = await setup(t, [target]);
  await list.change(remove);
  await tick(5000);
  for (let i = 0; i < 6; i++) await tick(30000);
  assert.equal(view().pending, undefined);
  assert.deepEqual(view().rows, [target]);
  assert.match(view().error, /ainda não confirmou/);
  assert.equal(view().notice, undefined);
  assert.equal(calls.filter((m) => m === 'DELETE').length, 1);
});

test('divergência de horário não é confirmação nem permite nova pausa sobre a anterior', async (t) => {
  const { list, mock, tick, view } = await setup(t);
  const wrong = { ...target, start: '2026-12-17T15:12:00', end: '2026-12-17T15:42:00' };
  await list.change(create);
  mock.read = async () => [wrong];
  await tick(5000);
  assert.match(view().mismatch, /não confere/);
  assert.equal(await list.change(create), false);
  await list.change({ kind: 'remove', pause: wrong });
  await tick(5000);
  assert.equal(view().pending.kind, 'remove');
  mock.read = async () => [];
  await tick(30000);
  assert.equal(view().mismatch, undefined);
  assert.equal(view().pending, undefined);
});

test('revogação de acesso descarta a lista e interrompe consultas automáticas', async (t) => {
  const { list, mock, calls, tick, view } = await setup(t, [target]);
  mock.read = async () => {
    throw Object.assign(Error('Sem acesso'), { status: 403 });
  };
  await list.refresh();
  await tick(120000);
  assert.equal(view().rows, undefined);
  assert.deepEqual(calls, ['GET', 'GET']);
});

test('vencimento durante o DELETE não é confirmação de remoção', async (t) => {
  const ending = { ...target, end: new Date(now + 3000).toISOString() };
  const { list, tick, view } = await setup(t, [ending]);
  await list.change({ kind: 'remove', pause: ending });
  await tick(5000);
  assert.deepEqual(view().rows, []);
  assert.match(view().notice, /período da pausa terminou/);
  assert.doesNotMatch(view().notice, /removida/);
  assert.equal(view().pending, undefined);
});

test('conferir manualmente antes de cinco segundos não adia a primeira leitura automática', async (t) => {
  const { list, mock, tick, view } = await setup(t, [target]);
  await list.change(remove);
  await tick(1000);
  await list.refresh();
  mock.read = async () => [];
  await tick(4000);
  assert.match(view().notice, /removida/);
});
