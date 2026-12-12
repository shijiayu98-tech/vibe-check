import test from 'node:test';
import assert from 'node:assert/strict';
import {local,validate,sample} from './session.mjs';

test('allow loopback projects only',()=>{
  assert.equal(local('http://localhost:8080'),'http://localhost:8080/');
  assert.equal(local('http://[::1]:8000'),'http://[::1]:8000/');
  for(const u of ['file:///x','http://example.org','https://localhost.example.org','http://u:p@localhost']) {
    assert.throws(()=>local(u));
  }
});
test('accept the example and reject malformed actions',()=>{
  assert.equal(validate(sample).length,6);
  for(const s of [{action:'exec'},{action:'click'},{action:'fill',selector:'input'},{action:'expect',selector:'div',text:''}]){
    assert.throws(()=>validate([s]));
  }
});
