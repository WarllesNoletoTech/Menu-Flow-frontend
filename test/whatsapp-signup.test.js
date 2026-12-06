const test=require('node:test');const assert=require('node:assert/strict');
const {parseSignupEvent,signupOptions}=require('../.test-dist/whatsapp-signup');
const origin='https://www.facebook.com';
const event=(data,event='FINISH')=>({type:'WA_EMBEDDED_SIGNUP',event,data});
test('v5 launches official code flow with coexistence enabled by default',()=>assert.deepEqual(signupOptions('123456'),{config_id:'123456',response_type:'code',override_default_response_type:true,extras:{version:'v5'}}));
test('parse v5 coexistence and legacy v4 completion',()=>{
 assert.deepEqual(parseSignupEvent(origin,JSON.stringify(event({messaging_account_ids:['123456'],phone_number_id:'654321',is_on_biz_app:true},'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'))),{kind:'finish',session:{wabaId:'123456',phoneNumberId:'654321',coexistence:true}});
 assert.deepEqual(parseSignupEvent(origin,event({waba_id:'123456',phone_number_id:'654321'})),{kind:'finish',session:{wabaId:'123456',phoneNumberId:'654321',coexistence:false}});
});
test('ignore malicious origins and unrelated or malformed events',()=>{
 for(const o of ['https://facebook.com.evil.invalid','http://www.facebook.com','https://evilfacebook.com','null'])assert.equal(parseSignupEvent(o,event({waba_id:'123456',phone_number_id:'654321'})),null);
 assert.equal(parseSignupEvent(origin,'not json'),null);assert.equal(parseSignupEvent(origin,{type:'other'}),null);
});
test('cancel and error events do not produce credentials',()=>{
 assert.deepEqual(parseSignupEvent(origin,event({},'CANCEL')),{kind:'cancel'});assert.deepEqual(parseSignupEvent(origin,event({},'ERROR')),{kind:'error'});
});
test('missing or ambiguous account and phone IDs fail closed',()=>{
 for(const data of [{},{waba_id:'123456'},{waba_id:'bad',phone_number_id:'654321'},{messaging_account_ids:['123456','222222'],phone_number_id:'654321'}])assert.deepEqual(parseSignupEvent(origin,event(data)),{kind:'error'});
});
