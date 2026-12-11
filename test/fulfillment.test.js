const test = require('node:test');
const assert = require('node:assert/strict');
const { canOfferDelivery, CheckoutAddressDefaults, selectDeliveryAddress } = require('../.test-dist/fulfillment');

test('checkout offers delivery only when enabled and an active zone is returned', () => {
  assert.equal(canOfferDelivery({ deliveryEnabled: true, deliveryAvailable: true, deliveryZones: [{ active: true }] }), true);
  assert.equal(canOfferDelivery({ deliveryEnabled: false, deliveryAvailable: false, deliveryZones: [{ active: true }] }), false);
  assert.equal(canOfferDelivery({ deliveryEnabled: true, deliveryAvailable: false, deliveryZones: [] }), false);
});

const saved = Object.freeze({ _id: 'home', label: 'Casa', zipCode: '68500000', street: 'Rua Graciliano Ramos', number: '10', neighborhood: 'Aripuanã', city: 'Marabá', state: 'PA', complement: 'Apto 2', reference: 'Portão verde', primary: true });
const area = { city: 'Maraba', state: 'pa', deliveryZones: [{ _id: 'zone', name: 'Aripuana', coverageType: 'SPECIFIC', active: true }] };

test('saved delivery address fills the matching active zone, complement and reference without mutating the account', () => {
  const result = selectDeliveryAddress(saved, area);
  assert.equal(result.ok, true);
  assert.equal(result.zoneId, 'zone');
  assert.deepEqual(result.address, { zipCode: '68500000', street: 'Rua Graciliano Ramos', number: '10', neighborhood: 'Aripuana', complement: 'Apto 2', reference: 'Portão verde' });
  result.address.number = '20';
  result.address.reference = 'Outro acesso';
  assert.equal(saved.number, '10');
  assert.equal(saved.reference, 'Portão verde');
});

test('saved addresses in another city, state or unavailable neighborhood cannot select an eligible delivery zone', () => {
  for (const address of [{ ...saved, city: 'Belém' }, { ...saved, state: 'AM' }, { ...saved, city: '' }, { ...saved, neighborhood: 'Outro bairro' }]) {
    assert.equal(selectDeliveryAddress(address, area).ok, false);
  }
  assert.equal(selectDeliveryAddress(saved, { ...area, deliveryZones: [{ ...area.deliveryZones[0], active: false }] }).ok, false);
});

test('citywide delivery reuses saved neighborhoods but still respects city and state', () => {
  const citywide = { ...area, deliveryZones: [{ _id: 'all', name: 'Cidade', coverageType: 'ALL', active: true }] };
  const result = selectDeliveryAddress(saved, citywide);
  assert.equal(result.ok, true);
  assert.equal(result.zoneId, 'all');
  assert.equal(result.address.neighborhood, saved.neighborhood);
  assert.equal(selectDeliveryAddress({ ...saved, city: 'Belém' }, citywide).ok, false);
});

test('using another address resets only the checkout draft and keeps account addresses intact', () => {
  const original = selectDeliveryAddress(saved, area);
  const fresh = selectDeliveryAddress(undefined, area);
  assert.deepEqual(fresh, { ok: true, address: { zipCode: '', street: '', number: '', neighborhood: '', complement: '', reference: '' }, zoneId: '' });
  assert.equal(original.address.street, saved.street);
  assert.equal(saved.primary, true);
  const citywide = selectDeliveryAddress(undefined, { ...area, deliveryZones: [{ _id: 'all', name: 'Cidade', coverageType: 'ALL' }] });
  assert.equal(citywide.zoneId, 'all');
  assert.notEqual(fresh.address, citywide.address);
});

test('checkout opens with the primary address even when it is not first and retains all saved details', () => {
  const addresses = Object.freeze([Object.freeze({ ...saved, _id: 'work', primary: false, number: '99' }), saved]);
  const defaults = new CheckoutAddressDefaults('customer');
  const selected = defaults.resolve('customer', addresses, area);
  assert.equal(selected.kind, 'selected');
  assert.equal(selected.id, 'home');
  assert.equal(selected.primary, true);
  assert.equal(selected.zoneId, 'zone');
  assert.deepEqual(selected.address, selectDeliveryAddress(saved, area).address);
  selected.address.number = '88';
  assert.equal(saved.number, '10', 'Prefilling must not mutate the saved account address.');
  assert.equal(addresses[0]._id, 'work', 'Prefilling must not reorder the account address list.');
});

test('first login in an open checkout applies its default; legacy accounts use their first saved address', () => {
  const defaults = new CheckoutAddressDefaults();
  defaults.useCustomer('customer');
  const selected = defaults.resolve('customer', [{ ...saved, primary: undefined }, { ...saved, _id: 'second', primary: false }], area);
  assert.equal(selected.kind, 'selected');
  assert.equal(selected.id, 'home');
  assert.equal(selected.primary, false);
});

test('an unavailable primary does not silently change the delivery destination to a secondary address', () => {
  for (const primary of [{ ...saved, city: 'Belém' }, { ...saved, state: 'AM' }, { ...saved, neighborhood: 'Fora da área' }]) {
    const defaults = new CheckoutAddressDefaults('customer');
    const result = defaults.resolve('customer', [{ ...saved, _id: 'work', primary: false }, primary], area);
    assert.equal(result.kind, 'unavailable');
    assert.equal(result.primary, true);
    assert.ok(result.error);
    assert.equal(result.address, undefined);
    assert.equal(result.zoneId, undefined);
  }
  const disabled = new CheckoutAddressDefaults('customer').resolve('customer', [saved], { ...area, deliveryZones: [{ ...area.deliveryZones[0], active: false }] });
  assert.equal(disabled.kind, 'unavailable');
});

test('a late profile cannot overwrite address edits or an explicit choice to use another address', () => {
  for (const userChoice of ['edited-street', 'another-address', 'selected-secondary-address']) {
    const defaults = new CheckoutAddressDefaults('customer');
    defaults.keepChoice();
    assert.deepEqual(defaults.resolve('customer', [saved], area), { kind: 'preserve' }, userChoice);
  }
});

test('same-account reauthentication keeps the checkout address instead of reapplying the principal', () => {
  const defaults = new CheckoutAddressDefaults('customer');
  assert.equal(defaults.resolve('customer', [saved], area).kind, 'selected');
  defaults.keepChoice();
  assert.equal(defaults.useCustomer(undefined), false);
  assert.equal(defaults.useCustomer('customer'), false);
  assert.deepEqual(defaults.resolve('customer', [{ ...saved, number: '77' }], area), { kind: 'preserve' });
});

test('switching accounts releases old choices and rejects the previous account profile', () => {
  const defaults = new CheckoutAddressDefaults('customer-a');
  defaults.keepChoice();
  defaults.useCustomer(undefined);
  assert.equal(defaults.useCustomer('customer-b'), true);
  assert.deepEqual(defaults.resolve('customer-a', [saved], area), { kind: 'preserve' });
  const result = defaults.resolve('customer-b', [{ ...saved, _id: 'other-home', number: '500' }], area);
  assert.equal(result.kind, 'selected');
  assert.equal(result.id, 'other-home');
  assert.equal(result.address.number, '500');
});

test('an account without saved addresses keeps a blank checkout and reopening allows a newly saved default', () => {
  const defaults = new CheckoutAddressDefaults('customer');
  assert.deepEqual(defaults.resolve('customer', [], area), { kind: 'empty' });
  defaults.keepChoice();
  assert.deepEqual(defaults.resolve('customer', [saved], area), { kind: 'preserve' });
  assert.equal(new CheckoutAddressDefaults('customer').resolve('customer', [saved], area).kind, 'selected');
});
