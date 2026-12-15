const assert = require('node:assert/strict');
const test = require('node:test');

class MemoryStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
  clear() { this.values.clear(); }
}

global.localStorage = new MemoryStorage();
global.sessionStorage = new MemoryStorage();

const auth = require('../.test-dist/auth.js');

const merchant = {
  accessToken: 'merchant-token',
  user: { id: 'merchant-1', name: 'Loja Teste', role: 'RESTAURANT_ADMIN', restaurantId: 'restaurant-1' },
};
const customer = {
  accessToken: 'customer-token',
  user: { id: 'customer-1', name: 'Cliente Teste', role: 'CUSTOMER' },
};

test.beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

test('login de cliente não substitui a sessão do lojista no mesmo aparelho', () => {
  auth.saveSession(merchant);
  auth.saveCustomerSession(customer);

  assert.equal(auth.getSession()?.accessToken, 'merchant-token');
  assert.equal(auth.getSession()?.user.role, 'RESTAURANT_ADMIN');
  assert.equal(auth.getCustomerSession()?.accessToken, 'customer-token');
  assert.equal(auth.getCustomerSession()?.user.role, 'CUSTOMER');
});

test('logout do cliente preserva a sessão do lojista', () => {
  auth.saveSession(merchant);
  auth.saveCustomerSession(customer);

  auth.clearCustomerSession();

  assert.equal(auth.getCustomerSession(), null);
  assert.equal(auth.getSession()?.accessToken, 'merchant-token');
});

test('logout do lojista preserva a sessão do cliente', () => {
  auth.saveSession(merchant);
  auth.saveCustomerSession(customer);

  auth.clearSession();

  assert.equal(auth.getSession(), null);
  assert.equal(auth.getCustomerSession()?.accessToken, 'customer-token');
});

test('migra a sessão única antiga sem misturar cliente e lojista', () => {
  localStorage.setItem('menu-flow.auth-session', JSON.stringify(customer));

  assert.equal(auth.getSession(), null);
  assert.equal(auth.getCustomerSession()?.accessToken, 'customer-token');
  assert.equal(localStorage.getItem('menu-flow.auth-session'), null);
});

test('login unificado redireciona os quatro perfis e impede retorno a outro painel',()=>{
  assert.equal(auth.loginDestination('SUPER_ADMIN','/empresa/pedidos'),'/admin');
  assert.equal(auth.loginDestination('RESTAURANT_ADMIN','/admin'),'/empresa/pedidos');
  assert.equal(auth.loginDestination('EMPLOYEE','/funcionario/mesas'),'/funcionario/mesas');
  assert.equal(auth.loginDestination('CUSTOMER','/cliente/pedidos'),'/cliente/pedidos');
  assert.equal(auth.loginDestination('CUSTOMER','/cliente/login'),'/#explorar');
  for(const bad of ['//evil.test','/cliente/../admin','/cliente/%2e%2e/admin','/cliente\\evil'])assert.equal(auth.loginDestination('CUSTOMER',bad),'/#explorar');
});

test('retorno do login rejeita controles removidos pelo navegador antes da navegação', () => {
  for (const code of [...Array(32).keys(), 127]) {
    const character = String.fromCharCode(code);
    assert.equal(auth.safeReturnTo(`/${character}/hostile.invalid`), '/', `control ${code}`);
    assert.equal(auth.safeReturnTo(`/loja?next=${character}`), '/', `query control ${code}`);
  }
  // URLSearchParams decodes the hostile returnTo before the login consumes it.
  const decoded = new URLSearchParams('returnTo=%2F%0A%2Fhostile.invalid').get('returnTo');
  assert.equal(new URL(decoded, 'https://menuflowapps.com').origin, 'https://hostile.invalid');
  assert.equal(auth.safeReturnTo(decoded), '/');
});

test('retorno do login rejeita origem externa, barras invertidas e caminhos sem raiz local', () => {
  for (const value of [null, '', 'https://hostile.invalid', 'javascript:alert(1)',
    '//hostile.invalid', '///hostile.invalid', '//customer@hostile.invalid',
    '/\\hostile.invalid', '/loja\\..\\hostile.invalid', 'loja', '?next=/loja']) {
    assert.equal(auth.safeReturnTo(value), '/', String(value));
  }
});

test('retorno do login rejeita caminho que vira duas barras depois da normalização', () => {
  for (const value of ['/loja/..//hostile.invalid', '/loja/%2e%2e//hostile.invalid']) {
    assert.equal(new URL(value, 'https://menuflowapps.com').pathname, '//hostile.invalid');
    assert.equal(auth.safeReturnTo(value), '/');
  }
});

test('retorno do login preserva cardápio, QR, consulta e fragmento locais válidos', () => {
  for (const value of ['/', '/forno-da-praca', '/loja/mesa/qr-token?checkout=1#carrinho',
    '/cliente/pedidos?status=active#pedido', '/caf%C3%A9?nome=Jo%C3%A3o&next=%2Floja#resumo']) {
    assert.equal(auth.safeReturnTo(value), value);
    assert.equal(new URL(auth.safeReturnTo(value), 'https://menuflowapps.com').origin, 'https://menuflowapps.com');
  }
});

test('all login surfaces use the same authenticated role and respect employee permissions', () => {
  const cases = [
    ['SUPER_ADMIN', {}, '/admin'],
    ['RESTAURANT_ADMIN', {}, '/empresa/pedidos'],
    ['EMPLOYEE', {employeePosition:'WAITER',home:'/funcionario/mesas',permissions:['TABLES_VIEW']}, '/funcionario/mesas'],
    ['EMPLOYEE', {employeePosition:'STOCK',home:'/funcionario/estoque',permissions:['STOCK_VIEW']}, '/funcionario/estoque'],
    ['EMPLOYEE', {employeePosition:'COURIER'}, '/entregador'],
    ['CUSTOMER', {}, '/#explorar'],
  ];
  for (const [role,extra,expected] of cases) {
    const session = auth.authenticatedSession({accessToken:'token',user:{id:'id',name:'User',role,...extra}});
    assert.ok(session);
    assert.equal(auth.landing(session.user),expected);
    assert.equal(auth.landing(session.user,'/cliente/login'),expected);
  }
  assert.equal(auth.landing(customer.user,'/forno-da-praca'),'/forno-da-praca');
  for (const bad of [null,{}, {accessToken:'token',user:{role:'UNKNOWN',id:'id',name:'User'}},{accessToken:'',user:customer.user}])
    assert.equal(auth.authenticatedSession(bad),null);
  auth.saveSession(merchant);
  auth.saveSession(customer);
  assert.equal(auth.getSession().accessToken,'merchant-token');
  assert.equal(auth.getCustomerSession().accessToken,'customer-token');
});
