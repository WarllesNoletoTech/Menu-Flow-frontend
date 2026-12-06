const test = require('node:test');
const assert = require('node:assert/strict');
const { parseReais, serializeTiers } = require('../.test-dist/billing-plan-form');
test('valores em reais: formatação brasileira e decimal simples',()=>{assert.equal(parseReais('3.500,01'),350001);assert.equal(parseReais('3500,01'),350001);assert.equal(parseReais('49.90'),4990);assert.equal(parseReais('0,00'),0)});
test('não transforma entradas inválidas em zero',()=>{for(const v of ['','abc','-1','1.234','1,234','NaN','1e3','900719925474099999']) assert.throws(()=>parseReais(v))});
test('faixa gratuita e limite aberto são preservados',()=>assert.deepEqual(serializeTiers([{min:'0',max:'1.000,00',amount:'0'},{min:'1000,01',max:'',amount:'49,90'}]),[{minRevenueCents:0,maxRevenueCents:100000,amountCents:0},{minRevenueCents:100001,maxRevenueCents:null,amountCents:4990}]));
test('rejeita lacunas, sobreposição e última faixa fechada',()=>{for(const min of ['1000','1000,02']) assert.throws(()=>serializeTiers([{min:'0',max:'1000',amount:'0'},{min,max:'',amount:'50'}]));assert.throws(()=>serializeTiers([{min:'0',max:'10',amount:'1'}]))});
