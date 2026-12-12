const test=require('node:test');const assert=require('node:assert/strict');
const {mergeWhatsAppHistory}=require('../.test-dist/whatsapp-history');
const base='2026-12-12T17:00:00.000Z';
test('status changes update existing messages without duplicates',()=>{
 const current=[{_id:'a',createdAt:base,status:'pending'}];
 const changes=[{_id:'a',createdAt:base,status:'read'},{_id:'b',createdAt:'2026-12-12T17:00:01.000Z',status:'sent'}];
 assert.deepEqual(mergeWhatsAppHistory(current,changes),changes);
});
test('last 100 records remain in chronological order after incremental updates',()=>{
 const current=Array.from({length:100},(_,i)=>({_id:String(i).padStart(3,'0'),createdAt:new Date(Date.parse(base)+i*1000).toISOString()}));
 const merged=mergeWhatsAppHistory(current,[{_id:'100',createdAt:new Date(Date.parse(base)+100000).toISOString()}]);
 assert.equal(merged.length,100);assert.equal(merged[0]._id,'001');assert.equal(merged.at(-1)._id,'100');
});
