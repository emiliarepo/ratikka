import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,InstancedMesh,Matrix4,Vector3,type BufferGeometry} from 'three'
import {batches} from '../web/life/people/kit.js'
import {pedestrians} from '../web/life/people/people.js'
import {Route,type Stop} from '../web/core/route.js'
import {Ground,type Platform} from '../web/town/ground/spatial.js'
import {createWalkers} from '../web/life/walkers/index.js'

type Update=ReturnType<typeof createWalkers>['update']
type People=ReturnType<Update>
type Tram=NonNullable<Parameters<Update>[0]['trams']>[number]

function fixture(hz:number){
  const stops:Stop[]=[{code:'a',s:40,side:-1},{code:'b',s:240,side:1}]
  const route=new Route('line',{length:280,first:40,last:240,stops,
    points:[[0,0,0],[0,0,-280]],speed:[10,10]})
  const paths={bridges:[],platforms:stops.map(({code,s,side}):Platform=>({
    track:'line',code,side,width:2.2,start:s-30,end:s+30,
    points:Array.from({length:61},(_,i)=>[0,0,30-s-i,0,-1])
  }))}
  const ground=new Ground({cells:[]},paths)
  const sim=createWalkers({version:1,loops:[]},ground,{line:route},paths)
  const t:Tram={key:'line',uid:'vehicle',s:40,doorSide:-1,doors:0,speed:0,player:true}
  let clock=30600
  function tick(steps=1,walking=false){
    let people:People|undefined
    for(let i=0;i<steps;i++){
      clock+=1/hz
      people=sim.update({clock,focus:route.pose(t.s,5),trams:[t],walking,limit:26})
      assert.equal(people.length,new Set(people.map(a=>a.id)).size)
    }
    assert.ok(people)
    return people
  }
  return {t,tick,jump(){clock+=86400}}
}
const riders=(people:People)=>people.filter(a=>a.aboard).map(a=>a.id).sort()
for(const hz of [15,60]){
  test('opposite platforms, departure and rewind at '+hz+' Hz',()=>{
    const {t,tick,jump}=fixture(hz)
    const start=tick()
    t.doors=.77
    assert.deepEqual(riders(tick(3*hz)),riders(start))
    t.doors=1
    let out=0
    for(let i=0;i<10*hz;i++){
      const rows=tick()
      assert.equal(rows.length,start.length)
      out=rows.filter(a=>!a.aboard&&a.id>=600000).length
      if(rows.some(a=>a.aboard&&a.id<600000))assert.equal(out,2)
    }
    const ids=riders(tick())
    assert.equal(ids.length,5)
    t.doors=0;t.speed=10
    for(let i=1;i<=20*hz;i++){
      t.s=40+i*10/hz
      assert.deepEqual(riders(tick()),ids)
    }
    t.speed=0;t.doorSide=1;t.doors=1
    const end=tick(13*hz)
    assert.equal(riders(end).length,5)
    for(const id of ids)assert(end.some(a=>a.id===id&&!a.aboard&&a.x>1.35))
    t.s=40;t.doorSide=-1;t.doors=0
    jump()
    assert.deepEqual(tick(),start)
  })
  test('reopen during an interrupted exchange at '+hz+' Hz',()=>{
    const {t,tick}=fixture(hz)
    tick();t.doors=1
    tick(Math.round(2.4*hz))
    t.open=false
    tick(3*hz)
    t.open=true
    const after=tick(10*hz)
    assert.equal(riders(after).length,5)
    assert(after.filter(a=>a.aboard).every(a=>a.grip===1))
  })
}
test('static traffic leaves cannot be used, wrong-side doors cannot exchange',()=>{
  const {t,tick}=fixture(15)
  t.player=false;t.doors=1
  assert.deepEqual(riders(tick(120)),[])
  t.doorSide=1
  const initial=tick(1,true)
  assert.deepEqual(riders(tick(120,true)),riders(initial))
})
test('actual instanced palms meet the pole and planted soles contact the deck',()=>{
  const group=new Group(),pool=batches(group),draw=pedestrians(pool.part)
  const mat=new Matrix4(),p=new Vector3()
  const meshes=group.children.map(mesh=>{
    assert(mesh instanceof InstancedMesh)
    const geometry:BufferGeometry=mesh.geometry
    geometry.computeBoundingBox()
    const bounds=geometry.boundingBox
    assert(bounds)
    return {mesh,bounds}
  })
  const sole=meshes.find(({bounds})=>Math.abs(bounds.min.y+.09)<1e-6&&Math.abs(bounds.max.y+.07)<1e-6)?.mesh
  const hand=meshes.find(({bounds})=>Math.abs(bounds.min.y+.129)<1e-6)?.mesh
  assert(hand&&sole)
  for(const side of [-1,1])for(let i=0;i<96;i++){
    pool.reset()
    draw({id:510000+i,x:.3*side,y:.36,z:0,yaw:-side*Math.PI/2,
      speed:0,pose:'stand',hand:side,grip:1},i,'summer',0)
    pool.flush()
    hand.getMatrixAt(side===1?1:0,mat)
    p.set(0,-.051,0).applyMatrix4(mat)
    assert(Math.abs(p.x-side*.603)<1e-6&&Math.abs(p.z-.21)<1e-6)
    for(let j=0;j<2;j++){
      sole.getMatrixAt(j,mat)
      assert(Math.abs(p.set(0,-.09,0).applyMatrix4(mat).y-.36)<1e-6)
    }
  }
  pool.dispose()
})

for(const hz of [15,60])test('Valmet uses the cab offset and the correct landing at '+hz+' Hz',()=>{
  const {t,tick}=fixture(hz)
  t.s=240;t.doorSide=1;t.stock='valmet'
  tick()
  t.doors=1
  const people=tick(7*hz).filter(p=>p.aboard).sort((a,b)=>a.z-b.z)
  assert.equal(people.length,5)
  for(const [i,p] of people.entries()){
    assert.equal(p.grip,0)
    assert.equal(p.y,i===2?.39:.91)
    assert(Math.abs(p.x-.17)<.001)
  }
  assert(Math.abs(people[0].z-(-240-8.23-3.39+.41))<.001)
})
