const {test}=require('node:test');
const assert=require('node:assert/strict');
const {crc16,pixPayload}=require('../.test-dist/billing-pix.js');
const id='abcdef123456abcdef123456';
test('Pix encodes exact cents, beneficiary and a distinct reference for each charge',()=>{
  assert.equal(crc16('123456789'),'29B1');
  const code=pixPayload('financeiro@example.com','João & Filhos',1099,id);
  assert.ok(code.startsWith('000201'));
  assert.ok(code.includes('540510.99'));
  assert.ok(code.includes('5911JOAO FILHOS'));
  assert.ok(code.includes('62280524'+id));
  assert.equal(code.slice(-4),crc16(code.slice(0,-4)));
  assert.notEqual(code,pixPayload('financeiro@example.com','João & Filhos',1099,id.replace('a','b')));
  assert.ok(pixPayload('+55 (11) 91234-5678','Loja',1,id).includes('54040.01'));
});
test('Pix suppresses invalid amounts, missing data and unsupported keys',()=>{
  for(const amount of [-1,0,1.2,Infinity,NaN])assert.equal(pixPayload('test@example.com','Loja',amount,id),'');
  for(const key of ['','chave inválida','123'])assert.equal(pixPayload(key,'Loja',100,id),'');
  assert.equal(pixPayload('test@example.com','',100,id),'');
});
