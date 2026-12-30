import assert from 'node:assert/strict'
import test from 'node:test'
import {passersOf} from '../web/life/answers/passers.js'
import type {Tram} from '../web/life/winter/wake.js'

const straight={pose:(s:number,_lateral:number,out:object)=>Object.assign(out,{x:s,y:0,z:0,tx:1,tz:0,bearing:0})}
const passing=passersOf({'1-0':straight} as unknown as Parameters<typeof passersOf>[0])
const tram=(s:number,speed:number):Tram=>({entry:{uid:1,key:'1-0',s,speed},train:{sections:[{length:14},{length:14}]}})
const eye={x:0,y:1.6,z:4}

test('a tram is a row of stiff pieces with one nose and one tail',()=>{
  const row=[...passing(eye,[],[tram(5,11)])].sort((a,b)=>b.x-a.x)
  assert.equal(row.length,3)
  assert.deepEqual(row.map(p=>[p.nose,p.tail]),[[true,false],[false,false],[false,true]])
  assert.ok(Math.abs(row[0].x+row[0].half-19)<1e-9&&Math.abs(row[2].x-row[2].half+9)<1e-9)
})
test('a tram that goes the other way leads with its other end',()=>{
  const nose=passing(eye,[],[tram(5,-11)]).find(p=>p.nose)
  assert.ok(nose&&nose.x<5&&nose.tx===-1&&nose.speed===11)
})
test('what stands, is far off or on another level stirs nothing',()=>{
  assert.equal(passing(eye,[],[tram(5,0)]).length,0)
  assert.equal(passing(eye,[],[tram(300,11)]).length,0)
  assert.equal(passing({...eye,y:14},[],[tram(5,11)]).length,0)
})
test('a car moves less air than a bus, and a bus less than a tram',()=>{
  const at={id:1,x:3,y:0,z:0,yaw:0,speed:9},bulk=(type:string)=>passing(eye,[{...at,type}] as unknown as Parameters<typeof passing>[1],[])[0].bulk
  assert.ok(bulk('car')<bulk('bus')&&bulk('bus')<passing(eye,[],[tram(5,11)])[0].bulk)
})
