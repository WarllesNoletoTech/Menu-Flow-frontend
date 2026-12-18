const { test } = require('node:test');
const assert = require('node:assert/strict');
const { deliveryDisplay, combinedCounts, mergeOrders, orderOrigin } = require('../.test-dist/order-channels.js');

test('PDV uses the actual checkout source and keeps unknown orders separate', () => {
  assert.equal(orderOrigin({ fulfillment: 'DELIVERY', checkoutSource: 'WEB' }), 'Cardápio digital');
  assert.equal(orderOrigin({ fulfillment: 'PICKUP', checkoutSource: 'AI' }), 'IA do WhatsApp');
  assert.equal(orderOrigin({ fulfillment: 'TABLE' }), 'Mesa / salão');
  assert.equal(orderOrigin({ fulfillment: 'DELIVERY' }), 'Origem não informada');
});

test('PDV sorts channels together and counts duplicate iFood events only once', () => {
  const own = [{ orderNumber: '4746', createdAt: '2026-12-11T15:00:00Z' }];
  const external = { displayId: '4746', orderId: 'external', placedAt: '2026-12-11T15:01:00Z' };
  const rows = mergeOrders(own, [external, external]);
  assert.deepEqual(rows.map(row => row.kind), ['ifood', 'native']);
  assert.equal(rows[1].order, own[0]);
  assert.deepEqual(combinedCounts({ pending: 1, inProgress: 0, completed: 5, cancelled: 2 },
    { pending: 1, inProgress: 1, completed: 2, cancelled: 1 }), { pending: 2, inProgress: 1, completed: 7, cancelled: 3 });
});

test('delivery cards never infer Rappidex from a pending synchronization', () => {
  const display = data => deliveryDisplay({ fulfillment: 'DELIVERY', ...data });
  assert.equal(display({rappidexSyncStatus:'WAITING_ACCEPTANCE'}),'NONE');
  for (const state of ['PENDING','FAILED','OWN_PENDING','NOT_LINKED','INTEGRATION_DISABLED','DETACHED','REFUSED'])
    assert.equal(display({rappidexSyncStatus:state}),'UNRESOLVED');
  for (const state of ['OWN','MANUAL'])
    assert.equal(display({rappidexSyncStatus:state,rappidexStatus:'PENDENTE'}),state);
  assert.equal(display({courierStage:'OUT',rappidexStatus:'ACAMINHO'}),'OWN');
  assert.equal(display({rappidexStatus:'DESVINCULADO'}),'UNRESOLVED');
  assert.equal(display({fulfillment:'PICKUP',rappidexStatus:'PENDENTE'}),'NONE');
  assert.equal(display({fulfillment:'TABLE',rappidexDeliveryId:'old'}),'NONE');
  for (const data of [{rappidexDeliveryId:'id'},{rappidexStatus:'ACAMINHO'},{rappidexSyncStatus:'SYNCED'}])
    assert.equal(display(data),'RAPPIDEX');
});
