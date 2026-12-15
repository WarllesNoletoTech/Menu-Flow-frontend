const test = require('node:test');
const assert = require('node:assert/strict');
const auth = require('../.test-dist/auth');
const { authenticatedRequest } = require('../.test-dist/authenticated-request');
class Storage { constructor(){this.values = new Map()} getItem(k){return this.values.get(k) ?? null} setItem(k,v){this.values.set(k,v)} removeItem(k){this.values.delete(k)} }
function setup(t){
  const previous = {localStorage:global.localStorage, sessionStorage:global.sessionStorage, fetch:global.fetch};
  global.localStorage = new Storage(); global.sessionStorage = new Storage();
  t.after(()=>Object.assign(global,previous));
  const staff = token => ({accessToken:token,user:{id:token,name:'Loja',role:'RESTAURANT_ADMIN'}});
  const customer = token => ({accessToken:token,user:{id:token,name:'Cliente',role:'CUSTOMER'}});
  auth.saveSession(staff('old')); auth.saveCustomerSession(customer('customer'));
  let respond; global.fetch = () => new Promise(resolve => {respond=resolve});
  return {staff,customer,respond:(status,body)=>respond(new Response(JSON.stringify(body),{status}))};
}
test('401 atrasado não encerra uma nova sessão operacional',async t=>{
 const b=setup(t); const pending=authenticatedRequest('/auth/me');
 auth.saveSession(b.staff('new')); b.respond(401,{message:'expired'});
 await assert.rejects(pending,e=>e.status===undefined && /sessão mudou/.test(e.message));
 assert.equal(auth.getSession().accessToken,'new'); assert.equal(auth.getCustomerSession().accessToken,'customer');
});
test('resposta bem-sucedida da sessão anterior é descartada depois do logout',async t=>{
 const b=setup(t); const pending=authenticatedRequest('/auth/me');
 auth.clearSession(); b.respond(200,{name:'Loja antiga'});
 await assert.rejects(pending,/sessão mudou/); assert.equal(auth.getSession(),null);
});
test('401 da sessão atual encerra somente o escopo autenticado',async t=>{
 const b=setup(t); const pending=authenticatedRequest('/auth/me',undefined,'CUSTOMER');
 b.respond(401,{}); await assert.rejects(pending,{status:401});
 assert.equal(auth.getCustomerSession(),null); assert.equal(auth.getSession().accessToken,'old');
});
test('troca de conta de cliente não afeta a requisição operacional',async t=>{
 const b=setup(t); const pending=authenticatedRequest('/auth/me');
 auth.saveCustomerSession(b.customer('new-customer')); b.respond(200,{ok:true});
 assert.deepEqual(await pending,{ok:true});
});
test('503 não encerra sessão',async t=>{
 const b=setup(t); const pending=authenticatedRequest('/auth/me');
 b.respond(503,{}); await assert.rejects(pending,{status:503}); assert.equal(auth.getSession().accessToken,'old');
});

test('cancelled fetch preserves AbortError rather than reporting a network failure',async t=>{
 setup(t);const controller=new AbortController();
 global.fetch=(_url,opts)=>new Promise((_resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(opts.signal.reason),{once:true}));
 const pending=authenticatedRequest('/billing/me',{signal:controller.signal});controller.abort();
 await assert.rejects(pending,{name:'AbortError'});assert.equal(auth.getSession().accessToken,'old');
});
test('cancelled response cannot clear the current session even if HTTP status is 401',async t=>{
 const b=setup(t);const controller=new AbortController();const pending=authenticatedRequest('/auth/me',{signal:controller.signal});
 controller.abort();b.respond(401,{});await assert.rejects(pending,{name:'AbortError'});assert.equal(auth.getSession().accessToken,'old');
});

test('401 operacional notifica a interface após limpar a sessão, sem encerrar a do cliente', async t => {
  const b = setup(t);
  const previous = global.window;
  global.window = new EventTarget();
  t.after(() => { global.window = previous; });
  let expired = 0;
  window.addEventListener('menu-flow:staff-expired', () => {
    expired++;
    assert.equal(auth.getSession(), null);
  });
  const pending = authenticatedRequest('/orders');
  b.respond(401, {});
  await assert.rejects(pending, { status: 401 });
  assert.equal(expired, 1);
  assert.equal(auth.getCustomerSession().accessToken, 'customer');
});
