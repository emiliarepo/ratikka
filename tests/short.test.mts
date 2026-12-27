import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {fromShort} from '../web/core/short.js'
import {Column,Points} from '../web/core/survey.js'

/** The compact lines of the routes, written out as lists again. */
const plain=(value:unknown):unknown=>value instanceof Points||value instanceof Column?[...value]:Array.isArray(value)?value.map(plain):
  typeof value==='object'&&value!==null?Object.fromEntries(Object.entries(value).map(([key,v])=>[key,plain(v)])):value
const open=(paths:unknown)=>plain(fromShort({version:1,of:'a',paths},'a'))

test('short lists open to the numbers they were made from',()=>{
  assert.deepEqual(open({routes:{a:{points:{'~rows':[3,2,2,100,1,1,250,0,0,-5,-1,0]},speed:{'~runs':[20,3,33.5,1]}}},kept:[[1,2],[3]]}),
    {routes:{a:{points:[[1,2.5,-.05],[1.01,2.5,-.06],[1.03,2.5,-.07]].map((p,i)=>i===1?[2.01,5,-.11]:i===2?[3.03,7.5,-.17]:p),speed:[20,20,20,33.5]}},kept:[[1,2],[3]]})
  assert.deepEqual(open({rows:{'~rows':[2,1,1,10,5,7,-1]}}),{rows:[[1,.7],[1.5,.6]]})
  assert.deepEqual(open([[6,'w1',{'~corners':[1,2,10,5,20,0,30,1,0,1,0]}]]),[[6,'w1',[1,2,3,1.5,2,3.1,1,2,3]]])
})
test('short paths of another city or of an unknown form are not used',()=>{
  assert.equal(fromShort({version:1,of:'a',paths:{}},'b'),undefined)
  assert.equal(fromShort({version:2,of:'a',paths:{}},'a'),undefined)
  assert.throws(()=>open({a:{'~other':[1]}}),/Unknown short list/)
})

const city=process.env.RATIKKA_CITY??'web/city',short=city+'/paths-short.rc'
// Older cities have no short file. The release check compares the two files of every city that has them.
if(existsSync(short))test('the short paths of the city equal its paths.rc',()=>{
  const raw=readFileSync(city+'/paths.rc'),read=(bytes:Buffer):unknown=>JSON.parse(gunzipSync(bytes).toString())
  assert.deepStrictEqual(plain(fromShort(read(readFileSync(short)),createHash('sha256').update(raw).digest('hex'))),read(raw))
})
