const test = require('node:test');
const assert = require('node:assert/strict');
const { buildNavigation, activeNavigation, searchNavigation } = require('../.test-dist/dashboard-navigation');
const { dashboardMenus } = require('../.test-dist/dashboard-config');

test('every existing role navigation route remains discoverable and no duplicate links', () => {
  for (const role of Object.keys(dashboardMenus)) {
    const user = {role,id:'test',permissions:['TABLES_VIEW','ORDERS_VIEW','STOCK_VIEW']};
    const groups = buildNavigation(role, user);
    const links = groups.flatMap(group => group.entries.map(item => item.href));
    assert.equal(links.length, new Set(links).size);
    for (const item of dashboardMenus[role]) assert.ok(links.includes(item.href), item.href);
  }
});

test('employee search cannot expose restricted modules', () => {
  const groups = buildNavigation('EMPLOYEE', {role:'EMPLOYEE',id:'stock',employeePosition:'STOCK',permissions:['STOCK_VIEW']});
  assert.equal(searchNavigation(groups, 'pedidos').length, 0);
  assert.equal(searchNavigation(groups, 'estoque').length, 1);
  assert.ok(!groups.flatMap(group => group.entries).some(item => item.href.startsWith('/empresa')));
});

test('owner query links resolve their own sections; search supports accents and operational aliases', () => {
  const groups = buildNavigation('RESTAURANT_ADMIN');
  assert.equal(activeNavigation(groups,'/empresa/cardapio','tab=ifood').item.label, 'iFood');
  assert.equal(activeNavigation(groups,'/empresa/cardapio','tab=performance').group.id, 'reports');
  assert.equal(activeNavigation(groups,'/empresa/assinatura','aba=taxa-desenvolvimento').item.label, 'Taxa de desenvolvimento');
  assert.equal(activeNavigation(groups,'/empresa/entregadores','aba=financeiro').item.label, 'Repasses e pagamentos');
  assert.equal(activeNavigation(groups,'/empresa/entregadores','aba=livres').item.label, 'Acompanhar entregas');
  assert.equal(activeNavigation(groups,'/empresa','').group.id, 'home');
  assert.ok(searchNavigation(groups, 'inteligencia artificial').some(entry => entry.item.href === '/empresa/whatsapp'));
  assert.ok(searchNavigation(groups, 'pausar loja').some(entry => entry.item.href === '/empresa/pedidos'));
});
