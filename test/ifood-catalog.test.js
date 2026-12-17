const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  nextCategory, readCategory, readSavedItem, rememberItem, summary,
} = require('../.test-dist/ifood-catalog');

const item = { id: 'item-1', productId: 'p1', price: { value: 25 }, status: 'AVAILABLE' };
const category = { id: 'c1', name: 'Teste Homologação' };
const other = { id: 'c2', name: 'Outra categoria' };
const product = { id: item.productId, name: 'Produto Teste' };
const detail = { item: { ...item, categoryId: 'c1' }, products: [{ id: 'opt', name: 'Bacon' }, product] };
const signal = new AbortController().signal;

test('iFood: abrir uma categoria vazia na visão geral carrega os itens da categoria pelo ID', async () => {
  for (const c of [category, { ...category, items: [] }]) {
    const paths = [];
    const rows = await readCategory(async (path, init) => {
      paths.push(path);
      assert.equal(init.cache, 'no-store');
      assert.equal(init.method ?? 'GET', 'GET');
      return path.endsWith('/items') ? [item] : detail;
    }, '/catalog', c, signal);
    assert.deepEqual(paths, ['/catalog/categories/c1/items', '/catalog/items/item-1']);
    assert.deepEqual(rows, [{ ...item, name: 'Produto Teste' }]);
  }
});

test('iFood: preserva o nome disponível, atualiza preço e pausa e não duplica linhas', async () => {
  const before = { ...item, name: 'Teste' };
  const after = { ...item, name: '', status: 'UNAVAILABLE', price: { value: 29.9 } };
  const rows = await readCategory(async () => [after], '/catalog', { ...category, items: [before] }, signal);
  assert.deepEqual(rows, [{ ...after, name: 'Teste' }]);
  await assert.rejects(readCategory(async () => null, '/catalog', category, signal), /não retornou/);
  await assert.rejects(readCategory(async () => { throw Error('rede'); }, '/catalog', category, signal), /rede/);
});

test('iFood: item confirmado no detalhe permanece editável mesmo se a listagem ainda não o mostra', async () => {
  const current = rememberItem([category, other], 'c1', summary(detail));
  const rows = await readCategory(async () => [], '/catalog', current[0], signal);
  assert.deepEqual(rows, [{ ...item, name: product.name }]);
  const again = rememberItem(current, 'c1', { ...rows[0], name: 'Produto Teste Especial' });
  assert.equal(again[0].items.length, 1);
  assert.equal(again[0].items[0].name, 'Produto Teste Especial');
  assert.equal(again[1], other);
});

test('iFood: carrega primeiro a categoria escolhida e só completa as demais durante uma busca geral', () => {
  assert.equal(nextCategory([category, other], 'c2', false), other);
  const rows = [category, { ...other, checked: true }];
  assert.equal(nextCategory(rows, 'c2', false), undefined);
  assert.equal(nextCategory(rows, 'c2', true), category);
  assert.equal(nextCategory(rows.map((c) => ({ ...c, checked: true })), 'c2', true), undefined);
});

test('iFood: repete somente a leitura do item que ainda não ficou disponível', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let calls = 0;
  const pending = readSavedItem(async () => {
    if (++calls < 3) throw Object.assign(Error('iFood HTTP 404'), { status: 502 });
    return detail;
  }, signal);
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  await settle();
  assert.equal(calls, 1);
  t.mock.timers.tick(1500);
  await settle();
  assert.equal(calls, 2);
  t.mock.timers.tick(4000);
  assert.equal(await pending, detail);
  assert.equal(calls, 3);
});

test('iFood: interrompe consultas com acesso revogado, limite de chamadas ou troca de loja', async () => {
  for (const error of [
    Object.assign(Error('Acesso'), { status: 403 }),
    Object.assign(Error('iFood HTTP 429'), { status: 502 }),
  ]) {
    let calls = 0;
    await assert.rejects(readSavedItem(async () => { calls++; throw error; }, signal), error);
    assert.equal(calls, 1);
  }
  const abort = new AbortController();
  let reads = 0;
  const op = readSavedItem(async () => { reads++; throw Error('aguardando'); }, abort.signal);
  await new Promise((resolve) => setImmediate(resolve));
  abort.abort();
  await assert.rejects(op, { name: 'AbortError' });
  assert.equal(reads, 1);
});

test('iFood: atualizar a lista atrasada reconfirma o item sem inseri-lo em outra categoria', async () => {
  const lookup = async (path) => path.endsWith('/items') ? [] : detail;
  assert.deepEqual(await readCategory(lookup, '/catalog', category, signal, item.id), [summary(detail)]);
  assert.deepEqual(await readCategory(lookup, '/catalog', other, signal, item.id), []);
});

test('iFood: troca de categoria cancela uma leitura mesmo se a resposta chegar depois', async () => {
  const active = new AbortController();
  let resolve;
  const read = readCategory(() => new Promise((done) => { resolve = done; }), '/catalog', category, active.signal);
  active.abort();
  resolve([item]);
  await assert.rejects(read, { name: 'AbortError' });
});

test('precos selecionados usam IDs de item, em sequencia, sem repetir sucessos', async () => {
  const { saveSelectedPrices } = require('../.test-dist/ifood-catalog');
  const calls = [];
  const result = await saveSelectedPrices([{id:'a', price:22}, {id:'b', price:29.9}, {id:'c', price:10}], async row => {
    calls.push(row);
    if (row.id === 'b') throw Error('HTTP 400');
  });
  assert.deepEqual(calls, [{id:'a',price:22},{id:'b',price:29.9},{id:'c',price:10}]);
  assert.deepEqual(result, {succeeded:['a','c'],failed:[{id:'b',message:'HTTP 400'}]});
  await assert.rejects(saveSelectedPrices([{id:'a',price:22},{id:'b',price:0}], async () => assert.fail('no writes')), /validos|válidos/);
});

test('disponibilidade em lote usa contratos individuais e preserva sucessos', async () => {
  const { saveSelectedStatuses } = require('../.test-dist/ifood-catalog');
  for (const status of ['AVAILABLE', 'UNAVAILABLE']) {
    const calls = [];
    const result = await saveSelectedStatuses(['a','b','c'].map(id => ({id,status})), async row => {
      calls.push(row);
      if (row.id === 'b') throw Error('HTTP 400');
    });
    assert.deepEqual(calls, ['a','b','c'].map(id => ({id,status})));
    assert.deepEqual(result, {succeeded:['a','c'],failed:[{id:'b',message:'HTTP 400'}]});
  }
  await assert.rejects(saveSelectedStatuses([{id:'a',status:'AVAILABLE'},{id:'b',status:'BAD'}], async () => assert.fail('no writes')), /inválida/);
});
