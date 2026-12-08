const test=require('node:test');const assert=require('node:assert/strict');
const {parseCityOptions,cityOptions}=require('../.test-dist/location-options');
const {BRAZIL_STATES}=require('../.test-dist/brazil-states');
const {PARA_CITIES}=require('../.test-dist/para-cities');
const {customerWhatsAppHref}=require('../.test-dist/whatsapp');
test('offline list includes 27 UFs and 144 PA municipalities including existing city',()=>{
 assert.equal(BRAZIL_STATES.length,27);const list=parseCityOptions(PARA_CITIES,'PA');assert.equal(list.length,144);assert.equal(cityOptions(list,'Redenção').filter(x=>x.value==='Redenção').length,1);
});
test('saved value remains selected when lookup unavailable',()=>assert.deepEqual(cityOptions([],'Redenção'),[{key:'saved-city',value:'Redenção',label:'Redenção (cadastrada)'}]));
test('spelling differences preserve stored value and avoid duplicate options',()=>{const result=cityOptions([{id:1506138,name:'REDENÇÃO'}],'Redencao');assert.deepEqual(result,[{key:'1506138',value:'Redencao',label:'REDENÇÃO'}]);});
test('malformed response and previous-state codes never populate current dropdown',()=>{for(const data of [[],{},[{id:3550308,name:'São Paulo'}],[{id:1506138,name:''}]])assert.throws(()=>parseCityOptions(data,'PA'));});
test('customer and courier contact links support local and international DDD 55',()=>{assert.equal(customerWhatsAppHref('(55) 99999-9999'),'https://wa.me/5555999999999');assert.equal(customerWhatsAppHref('+55 55 99999-9999'),'https://wa.me/5555999999999');assert.equal(customerWhatsAppHref('123'),'');});
