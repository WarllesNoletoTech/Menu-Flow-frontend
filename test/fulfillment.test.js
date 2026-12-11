const test = require('node:test');
const assert = require('node:assert/strict');
const { canOfferDelivery, selectDeliveryAddress } = require('../.test-dist/fulfillment');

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
