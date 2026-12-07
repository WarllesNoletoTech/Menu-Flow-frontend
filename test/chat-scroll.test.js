const test=require('node:test');const assert=require('node:assert/strict');
const {isChatNearBottom}=require('../.test-dist/chat-scroll');
test('follows latest messages near bottom including a short conversation',()=>{assert.equal(isChatNearBottom({scrollHeight:1000,clientHeight:400,scrollTop:600}),true);assert.equal(isChatNearBottom({scrollHeight:1000,clientHeight:400,scrollTop:550}),true);assert.equal(isChatNearBottom({scrollHeight:400,clientHeight:400,scrollTop:0}),true);});
test('does not force scroll while reading older messages',()=>{assert.equal(isChatNearBottom({scrollHeight:1000,clientHeight:400,scrollTop:500}),false);});
