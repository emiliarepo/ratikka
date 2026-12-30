import test from 'node:test'
import assert from 'node:assert/strict'
import {upright,slant} from '../web/town/buildings/upright.js'

type P=readonly [x:number,y:number,z:number]
const flat=(...faces:(readonly P[])[])=>new Int16Array(faces.flat(2))
const corners=(tri:ArrayLike<number>)=>Array.from({length:tri.length/9},(_,i)=>[0,3,6].map((e):P=>[tri[i*9+e],tri[i*9+e+1],tri[i*9+e+2]]))
/** The edges that only one face has. A closed shell has none, and a repair may not add any. */
function open(tri:ArrayLike<number>){
  const count=new Map<string,number>()
  for(const f of corners(tri))for(const [i,p] of f.entries()){
    const a=p.join(),b=f[(i+1)%3].join(),forward=a<b,k=forward?a+'|'+b:b+'|'+a
    count.set(k,(count.get(k)??0)+(forward?1:-1))
  }
  return [...count].filter(([,n])=>n).sort()
}
const L=6000,H=2600
const A:P=[0,0,0],B:P=[L,0,0],C:P=[L,H,0],D:P=[0,H,0]

test('a wall whose eaves have one corner at the setback behind it stands upright',()=>{
  const E:P=[2500,H,-95],survey=flat([A,B,D],[D,B,E],[E,B,C])
  assert.ok(slant(survey).area>300)
  const wall=upright(survey)
  assert.equal(slant(wall).area,0)
  assert.deepEqual(open(wall),open(survey),'the roof still meets the wall')
  for(const f of corners(wall))assert.ok(f.every(p=>p[2]===0)||f.every(p=>p[1]===H),'only the front and a level ledge remain')
})

test('faces keep their places, and one that a cut replaces stays as it is',()=>{
  const survey=flat([A,B,D],[D,B,[2500,H,-95]],[[2500,H,-95],B,C])
  assert.deepEqual([...upright(survey).slice(0,9)],[...survey.slice(0,9)])
  assert.equal(upright(survey,new Set([1,2])),survey)
})

test('the end of a front comes back at a chamfered corner, where the outline of the house has it',()=>{
  const foot:P=[-460,0,-250],survey=flat([D,foot,B],[D,B,C])
  assert.equal(upright(survey),survey,'without an outline the foot stays on the pavement')
  const outline=[[-4.6,-2.5],[0,0],[60,0],[60,-20],[-4.6,-20]] as const
  const wall=upright(survey,undefined,outline)
  assert.equal(slant(wall).area,0)
  assert.deepEqual(open(wall),open(survey))
})

test('upright walls, mansards and battered walls keep every byte',()=>{
  const mansard=flat([A,B,C],[A,C,D],[D,C,[L,H+300,-80]],[D,[L,H+300,-80],[0,H+300,-80]])
  assert.equal(upright(mansard),mansard)
  const battered=flat([A,B,[L,H,-300]],[A,[L,H,-300],[0,H,-300]])
  assert.equal(upright(battered),battered)
})
