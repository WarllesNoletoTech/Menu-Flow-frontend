const test = require('node:test');
const assert = require('node:assert/strict');
const { authenticatedCheckoutRequest, checkoutAccountIssue, confirmedTrackingUrl, isCheckoutRejection, readCheckoutAttempt, writeCheckoutAttempt } = require('../.test-dist/checkout-attempt');
const { menuAddonKey, menuAddonLabels, menuAddonPrice, restoreMenuAddons } = require('../.test-dist/menu-addons');

test('checkout recovery retains the same request and account after a page reload', t => {
  const storage = new Map();
  const previousStorage = globalThis.sessionStorage;
  globalThis.sessionStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  };
  t.after(() => { globalThis.sessionStorage = previousStorage; });
  const attempt = { key: 'original-key', restaurantId: 'shop', customerId: 'customer', body: '{"customerName":"Teste"}' };
  writeCheckoutAttempt('menu-flow-checkout-attempt:shop', attempt);
  assert.deepEqual(readCheckoutAttempt('menu-flow-checkout-attempt:shop'), attempt);
  assert.equal(readCheckoutAttempt('menu-flow-checkout-attempt:other-shop'), undefined);
  assert.equal(readCheckoutAttempt('menu-flow-checkout-attempt:shop:mesa:table-qr'), undefined);
  writeCheckoutAttempt('menu-flow-checkout-attempt:shop');
  assert.equal(readCheckoutAttempt('menu-flow-checkout-attempt:shop'), undefined);
  storage.set('invalid', '{');
  assert.equal(readCheckoutAttempt('invalid'), undefined);
});

test('an unknown checkout outcome keeps the confirmation pending', () => {
  for (const status of [401, 408, 429, 500, 503]) assert.equal(isCheckoutRejection(status), false);
  for (const status of [400, 403, 404, 409, 422]) assert.equal(isCheckoutRejection(status), true);
});

test('checkout requires a customer account and cannot reuse another customer or guest attempt', () => {
  const attempt = { key: 'same-key', restaurantId: 'shop', customerId: 'customer-a', body: '{"items":[{"productId":"pizza","quantity":1}]}' };
  const session = { accessToken: 'token-a', user: { id: 'customer-a', name: 'Maria', role: 'CUSTOMER' } };
  assert.equal(checkoutAccountIssue(undefined, null), 'SIGN_IN');
  assert.equal(checkoutAccountIssue(attempt, null), 'SIGN_IN');
  assert.throws(() => authenticatedCheckoutRequest(attempt, null));
  const staff = { ...session, user: { ...session.user, role: 'RESTAURANT_ADMIN' } };
  assert.equal(checkoutAccountIssue(attempt, staff), 'SIGN_IN');
  assert.throws(() => authenticatedCheckoutRequest(attempt, staff));
  const other = { ...session, user: { ...session.user, id: 'customer-b' } };
  assert.equal(checkoutAccountIssue(attempt, other), 'DIFFERENT_ACCOUNT');
  assert.throws(() => authenticatedCheckoutRequest(attempt, other));
  const legacy = { ...attempt, customerId: undefined };
  assert.equal(checkoutAccountIssue(legacy, session), 'LEGACY_ATTEMPT');
  assert.throws(() => authenticatedCheckoutRequest(legacy, session));
  assert.equal(checkoutAccountIssue(attempt, session), undefined);
});

test('reauthentication changes only the bearer token and preserves the confirmed payload and idempotency key', () => {
  const body = JSON.stringify({ fulfillment: 'DELIVERY', address: { street: 'Rua Teste', number: '10' }, paymentMethod: 'CASH', needsChange: true, changeForCents: 10000, items: [{ productId: 'pizza', quantity: 1 }] });
  const attempt = Object.freeze({ key: 'same-key', restaurantId: 'shop', customerId: 'customer-a', body });
  const user = Object.freeze({ id: 'customer-a', name: 'Maria', role: 'CUSTOMER' });
  const first = authenticatedCheckoutRequest(attempt, { accessToken: 'expired-token', user });
  const resumed = authenticatedCheckoutRequest(attempt, { accessToken: 'renewed-token', user });
  assert.equal(first.method, 'POST');
  assert.equal(resumed.body, first.body);
  assert.equal(resumed.body, body);
  assert.equal(first.headers['Idempotency-Key'], 'same-key');
  assert.equal(resumed.headers['Idempotency-Key'], 'same-key');
  assert.equal(first.headers.Authorization, 'Bearer expired-token');
  assert.equal(resumed.headers.Authorization, 'Bearer renewed-token');
  assert.equal(attempt.customerId, 'customer-a');
});

test('successful checkout navigates only to the matching local tracking page with its existing token', () => {
  assert.equal(confirmedTrackingUrl('MF123', '/acompanhar/MF123?token=private-token'), '/acompanhar/MF123?token=private-token&confirmed=1');
  assert.equal(confirmedTrackingUrl('MF123', '/acompanhar/MF123?confirmed=0&token=private-token'), '/acompanhar/MF123?confirmed=1&token=private-token');
  for (const destination of [undefined, 'https://wa.me/55000000000?text=pedido', '//outside.invalid/acompanhar/MF123?token=x', '/\n/outside.invalid/acompanhar/MF123?token=x', '/acompanhar/OUTRO?token=x', '/acompanhar/MF123', '/acompanhar/MF123?token=', '/cliente/pedidos']) {
    assert.equal(confirmedTrackingUrl('MF123', destination), undefined, String(destination));
  }
});

const groups = [
  { _id: 'first', name: 'Molho', pricingMode: 'MAX', addons: [
    { _id: 'regular', name: 'Extra', price: 100, priceCents: 250 },
    { _id: 'hot', name: 'Apimentado', price: 3 },
  ] },
  { _id: 'second', name: 'Recheio', pricingMode: 'SUM', addons: [
    { _id: 'regular', name: 'Extra', price: 4 },
  ] },
];

test('homonymous add-ons belong to their selected group and use each group price rule', () => {
  const sauce = { groupId: 'first', addonId: 'regular' };
  const filling = { groupId: 'second', addonId: 'regular' };
  const hotSauce = { groupId: 'first', addonId: 'hot' };
  assert.notEqual(menuAddonKey([sauce]), menuAddonKey([filling]));
  assert.equal(menuAddonKey([sauce, filling]), menuAddonKey([filling, sauce]));
  assert.equal(menuAddonPrice({ addonGroups: groups }, [sauce]), 2.5);
  assert.equal(menuAddonPrice({ addonGroups: groups }, [filling]), 4);
  assert.equal(menuAddonPrice({ addonGroups: groups }, [sauce, hotSauce, filling]), 7);
  assert.deepEqual(menuAddonLabels(groups, [sauce, filling]), ['Molho: Extra', 'Recheio: Extra']);
  assert.deepEqual(restoreMenuAddons(groups, [sauce, filling]), [sauce, filling]);
  assert.deepEqual(restoreMenuAddons(groups, ['Apimentado']), [hotSauce]);
  assert.equal(restoreMenuAddons(groups, ['Extra']), undefined);
  assert.equal(restoreMenuAddons(groups, [sauce, sauce]), undefined);
  assert.equal(restoreMenuAddons(groups, [{ groupId: 'deleted', addonId: 'regular' }]), undefined);
});
