const { test } = require('node:test');
const assert = require('node:assert/strict');
const { combinedCounts, mergeOrders, orderOrigin } = require('../.test-dist/order-channels.js');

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
