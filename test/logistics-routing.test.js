const test=require('node:test');
const assert=require('node:assert/strict');
const {deliveryMode,bindingLabel,bindingTone}=require('../.test-dist/logistics-routing');
test('a confirmed Rappidex link takes precedence over the own-delivery plan',()=>{
  assert.equal(deliveryMode('ENABLED',true),'RAPPIDEX');
  assert.equal(deliveryMode('ENABLED',false),'RAPPIDEX');
  assert.equal(bindingTone('ENABLED'),'success');
  assert.match(bindingLabel('ENABLED'),/Sincronizado/);
});
test('only confirmed lack of a remote link permits a local mode',()=>{
  for(const state of ['NOT_LINKED','DISABLED']){
    assert.equal(deliveryMode(state,true),'OWN');
    assert.equal(deliveryMode(state,false),'MANUAL');
    assert.equal(bindingTone(state),'neutral');
  }
});
test('unknown or missing binding is never rendered as a disabled link or local mode',()=>{
  for(const state of ['UNKNOWN',undefined]){
    assert.equal(deliveryMode(state,true),'UNKNOWN');
    assert.equal(deliveryMode(state,false),'UNKNOWN');
    assert.equal(bindingTone(state),'warning');
    assert.match(bindingLabel(state),/não confirmado/);
  }
});
