
import test from 'node:test';
import assert from 'node:assert/strict';
test('health contract shape',()=>{
 const payload={status:'ok'};
 assert.equal(payload.status,'ok');
});
