import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {test} from 'node:test'
import {allowed,changes} from '../qa/city_skips.mjs'

test('a test that starts to skip in City checks is named, and a repaired one leaves the list',()=>{
  const limits=allowed('# why\ntests/a.test.mjs 2\ntests/b.test.mjs 1\n')
  assert.deepEqual(changes(limits,new Map([['tests/a.test.mjs',['x','y']],['tests/b.test.mjs',['z']],['tests/c.test.mjs',[]]])),[])
  const [more,fewer,fresh]=changes(limits,new Map([['tests/a.test.mjs',['x','y','late']],['tests/b.test.mjs',[]],['tests/c.test.mjs',['new']]]))
  assert.match(more,/a\.test\.mjs skips 3 tests here, and 2 are allowed.*late/)
  assert.match(fewer,/b\.test\.mjs skips only 0/)
  assert.match(fresh,/c\.test\.mjs skips 1 tests here, and 0 are allowed.*new/)
})

test('the list names real test files with counts',()=>{
  for(const [file,count] of allowed(readFileSync('tests/city-skips.txt','utf8'))){
    assert.ok(existsSync(file.replace(/\.mjs$/,'.mts')),file+' is gone. Remove it from tests/city-skips.txt')
    assert.ok(Number.isInteger(count)&&count>0,file)
  }
})
