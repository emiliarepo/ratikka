import test from 'node:test'
import assert from 'node:assert/strict'
import {stand,upright,slant} from '../web/town/buildings/upright.js'

type P=readonly [x:number,y:number,z:number]
const flat=(...faces:(readonly P[])[])=>new Int16Array(faces.flat(2))
const corners=(tri:ArrayLike<number>)=>Array.from({length:tri.length/9},(_,i)=>[0,3,6].map((e):P=>[tri[i*9+e],tri[i*9+e+1],tri[i*9+e+2]]))
/** The edges that only one face has. A closed shell has none, and a repair may not add any. */
function open(tri:ArrayLike<number>){
  const count=new Map<string,number>()
  for(const f of corners(tri))for(const [i,p] of f.entries()){
    const a=p.join(),b=f[(i+1)%3].join()
    if(a===b)continue
    const forward=a<b,k=forward?a+'|'+b:b+'|'+a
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

test('a house that shares a wall is drawn upright and keeps what its neighbour draws',()=>{
  const E:P=[2500,H,-95],end=[[L,0,0],[L,0,-1200],[L,H,0]] as const,tri=flat([A,B,D],[D,B,E],[E,B,C],end)
  const piece=[[L,0,-600.5],[L,0,-1200],[L,H/2,-600.5]].flat()
  const house={id:'b1',rings:[[[[0,0],[60,0],[60,-12],[0,-12]]]] as const,tri,
    renderTri:Float64Array.from([...tri.slice(0,27),...piece]),renderSource:Uint32Array.from([0,1,2,3])}
  const upper=stand(house,0,0)
  assert.equal(slant(upper.tri).area,0)
  assert.equal(slant(upper.renderTri).area,0)
  assert.deepEqual([...upper.renderTri.slice(27,36)],piece)
  assert.equal(upper.renderSource.length,upper.renderTri.length/9)
  for(const [i,source] of upper.renderSource.entries())if(source!==3)
    assert.deepEqual([...upper.renderTri.slice(i*9,i*9+9)],[...upper.tri.slice(source*9,source*9+9)])
  assert.equal(stand({...house,tri:flat([A,B,C],[A,C,D]),renderTri:undefined,renderSource:undefined},0,0).tri.length,18)
})

test('an upright half of a front that stands in the wrong plane follows onto the foot',()=>{
  // The foot runs from (0,0) to (60,-1.8), but the eaves stop at one end 1.8 m before it.
  const foot:P=[L,0,-180],near:P=[L,H,0],survey=flat([A,near,D],[A,foot,near])
  assert.ok(slant(survey).area>0)
  const wall=upright(survey)
  assert.equal(slant(wall).area,0)
  assert.deepEqual(open(wall),open(survey))
  for(const f of corners(wall))for(const [x,y,z] of f)assert.ok(y===H||Math.abs(z+x*180/L)<=1)
})

test('a spire slopes on every side, and a wall that leans alone does not pass for one',()=>{
  const ring:P[]=[[-600,0,-600],[600,0,-600],[600,0,600],[-600,0,600]],top:P=[0,4000,0]
  const sides=ring.map((p,i)=>[p,top,ring[(i+1)%4]])
  assert.equal(slant(flat(...sides)).area,0)
  assert.equal(upright(flat(...sides)).length,36)
  assert.ok(slant(flat(...sides.slice(0,2))).area>40,'two sides are a leaning corner')
})
