const test=require('node:test'), assert=require('node:assert/strict');
const {landing,canVisit}=require('../.test-dist/auth');
test('employee links never open unauthorized routes or the wrong courier panel',()=>{
 const staff={role:'EMPLOYEE',employeePosition:'STOCK',permissions:['STOCK_VIEW'],home:'/funcionario/estoque'};
 assert.equal(landing(staff,'/funcionario/mesas'),staff.home);
 assert.equal(landing(staff,'/funcionario/pedidos'),staff.home);
 assert.equal(landing(staff,'/funcionario/conta'),'/funcionario/conta');
 assert.equal(canVisit(staff,'/entregador'),false);
 assert.equal(landing({...staff,permissions:[]},'//invalid'),'/funcionario');
 assert.equal(landing({...staff,employeePosition:'COURIER'},'/funcionario/estoque'),'/entregador');
});
