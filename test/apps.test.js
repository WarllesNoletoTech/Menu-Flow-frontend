const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('five app identities, standalone, existing assets, worker and scoped shortcuts',()=>{
 const dir=path.join(__dirname,'../public'),sw=fs.readFileSync(path.join(dir,'sw.js'),'utf8');
 new (require('node:vm').Script)(sw);
 const ids=new Set();
 for(const suffix of ['','-admin','-lojista','-garcom','-entregador']){
  const file='manifest'+suffix+'.webmanifest',m=JSON.parse(fs.readFileSync(path.join(dir,file)));
  ids.add(m.id);
  assert.ok(sw.includes('/'+file));assert.equal(m.display,'standalone');
  assert.ok(m.icons.some(i=>i.purpose==='maskable'));
  for(const icon of m.icons)assert.ok(fs.existsSync(path.join(dir,icon.src)));
  for(const link of [m.start_url,...m.shortcuts.map(s=>s.url)])assert.ok(link.startsWith(m.scope));
 }
 assert.equal(ids.size,5);
});
