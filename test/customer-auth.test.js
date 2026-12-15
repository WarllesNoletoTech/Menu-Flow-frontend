const assert = require('node:assert/strict');
const test = require('node:test');
const { customerAuthPayload, customerAuthSession, customerReturnTo } = require('../.test-dist/customer-auth.js');

test('login envia exclusivamente e-mail normalizado e senha', () => {
  const form = new FormData();
  form.set('name', 'Propriedade indevida');
  form.set('phone', '11999999999');
  form.set('confirmPassword', 'segredo123');
  form.set('role', 'RESTAURANT_ADMIN');
  form.set('email', '  CLIENTE@EXEMPLO.COM ');
  form.set('password', 'segredo123');
  assert.deepEqual(customerAuthPayload('login', form), { email: 'cliente@exemplo.com', password: 'segredo123' });
});

test('cadastro envia os quatro campos previstos, sem confirmação', () => {
  const form = new FormData();
  form.set('name', '  Maria Silva ');
  form.set('phone', ' 11999999999 ');
  form.set('email', ' MARIA@EXEMPLO.COM ');
  form.set('password', 'segredo123');
  form.set('confirmPassword', 'segredo123');
  assert.deepEqual(customerAuthPayload('register', form), { name: 'Maria Silva', phone: '11999999999', email: 'maria@exemplo.com', password: 'segredo123' });
});

test('checkout accepts only a valid customer session and the original account when recovering', () => {
  const session = { accessToken: 'customer-token', user: { id: 'customer-a', name: 'Maria', role: 'CUSTOMER' } };
  assert.deepEqual(customerAuthSession(session), session);
  assert.deepEqual(customerAuthSession(session, 'customer-a'), session);
  assert.throws(() => customerAuthSession(session, 'customer-b'), /mesma conta/);
  for (const role of ['SUPER_ADMIN', 'RESTAURANT_ADMIN', 'EMPLOYEE']) {
    assert.throws(() => customerAuthSession({ ...session, user: { ...session.user, role } }), /conta de cliente/);
  }
  for (const invalid of [null, {}, { user: session.user }, { ...session, user: { role: 'CUSTOMER', name: 'Maria' } }]) {
    assert.throws(() => customerAuthSession(invalid), /conta de cliente/);
  }
});

test('customer login returns to the same menu, table or history without login loops or staff panels', () => {
  assert.equal(customerReturnTo(null), '/#explorar');
  assert.equal(customerReturnTo('/forno-da-praca'), '/forno-da-praca');
  assert.equal(customerReturnTo('/forno-da-praca/mesa/table-token?checkout=1#sacola'), '/forno-da-praca/mesa/table-token?checkout=1#sacola');
  assert.equal(customerReturnTo('/cliente/pedidos'), '/cliente/pedidos');
  for (const path of ['/cliente/login', '/cliente/login/?register=1', '/x/../cliente/login', '/x/%2e%2e/cliente/login', '/%63liente/login', '/admin', '/empresa/pedidos', '/x/../funcionario']) {
    assert.equal(customerReturnTo(path), '/#explorar', path);
  }
  for (const path of ['https://outside.invalid', '//outside.invalid', '/\n/outside.invalid', '/\\outside.invalid']) {
    assert.equal(customerReturnTo(path), '/#explorar', path);
  }
});

test('customer defaults to stores and never loops into a login or an operational app', () => {
  for (const path of ['/', '/#explorar', '/login', '/entregador', '/loja/login', '/empresa%2fpedidos', '/cliente/unknown', '/api/auth', '/%2fhostile.invalid', '/loja/mesa/%2e%2e', '/cliente/login?returnTo=/loja'])
    assert.equal(customerReturnTo(path), '/#explorar', path);
  assert.equal(customerReturnTo('/caf%C3%A9'), '/caf%C3%A9');
  assert.equal(customerReturnTo('/acompanhar/MF123?token=example'), '/acompanhar/MF123?token=example');
});
