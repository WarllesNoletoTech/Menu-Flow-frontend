const test = require('node:test');
const assert = require('node:assert/strict');
const { isCheckoutRejection, readCheckoutAttempt, writeCheckoutAttempt } = require('../.test-dist/checkout-attempt');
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
