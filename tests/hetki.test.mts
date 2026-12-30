import test from 'node:test'
import assert from 'node:assert/strict'
import {InstancedMesh,Mesh,Texture,type Material} from 'three'
import type {Ground,Platform} from '../web/town/ground/spatial.js'
import {createHetki} from '../web/life/encounters/index.js'
import {tiny} from '../web/render/calm.js'
import {castPose} from './fixtures/cast.mjs'

function fixture(code:string,blocked=false){
  const platform:Platform={code,track:'test',s:60,start:0,end:120,width:4,side:1,
    points:[[0,1,0,1,0],[120,1,0,1,0]]}
  const ground:Pick<Ground,'surface'>={surface:(x,z,y=NaN)=>({x,z,kind:'platform',source:code,blocked,y:y+.01,tile:'fixture'})}
  return createHetki({paths:{platforms:[platform]},routes:{test:{}},ground})
}
const eye={x:60,y:3,z:0}
const ctx={time:81,hour:12,season:'summer'}
/** The people first, then every kind of prop. */
function snapshot({group,cast}:ReturnType<typeof createHetki>){
  const props=group.children.filter((m):m is InstancedMesh=>m instanceof InstancedMesh&&m.visible).map(m=>{
    const values=Array.from(m.instanceMatrix.array.subarray(0,m.count*16))
    assert.ok(values.every(Number.isFinite))
    return values
  })
  const people=castPose(cast)
  assert.ok(people.every(Number.isFinite))
  return people.length?[people,...props]:props
}

test('Platform grounding, clearance, culling and cleanup',()=>{
  const h=fixture('H0342')
  h.update(ctx,eye,{})
  const base=snapshot(h)[0]
  assert.equal(base.length,4*16)
  const [x,y,z]=base.slice(12,15)
  assert.ok(Math.abs(y-1.28)<1e-6)
  assert.ok(z>2.7)
  const walker=Object.freeze({x,y,z})
  h.update(ctx,eye,{walker})
  assert.equal(snapshot(h)[0].length,3*16)
  h.update({...ctx,people:[walker]},eye,{})
  assert.equal(snapshot(h)[0].length,3*16)
  h.update(ctx,{...eye,x:300},{})
  assert.equal(h.group.visible,false)
  assert.deepEqual(snapshot(h),[])
  h.dispose()
  assert.equal(h.group.children.length,0)
  const blocked=fixture('H0342',true)
  blocked.update(ctx,eye,{})
  assert.equal(blocked.group.visible,false)
  blocked.dispose()
})

test('Autumn evening spans several hours and respects season changes',()=>{
  const h=fixture('H0873')
  for(const [season,hour,want] of [['autumn',18,true],['autumn',22,true],['summer',22,false],['autumn',10,false]] as const){
    h.update({...ctx,season,hour},eye,{})
    assert.equal(h.group.visible,want)
  }
  h.dispose()
})

test('Only the waving group reacts, and simulation time fixes the pose at 15 and 60 Hz',()=>{
  for(const code of ['H0342','H0872','H0873','H0889']){
    const h=fixture(code),env=code==='H0873'?{...ctx,hour:19,season:'autumn'}:ctx
    h.update(env,eye,{})
    const baseline=snapshot(h)
    assert.ok(baseline.length)
    function run(hz:number){
      for(let i=0;i<=hz;i++)h.update({...env,time:80+i/hz},eye,{lastBellTime:80})
      return snapshot(h)
    }
    const pose=run(15)
    assert.deepEqual(pose,run(60))
    if(code==='H0872')assert.notDeepEqual(pose,baseline)
    else assert.deepEqual(pose,baseline)
    h.update(env,eye,{lastBellTime:70})
    assert.deepEqual(snapshot(h),baseline)
    h.dispose()
  }
})

test('Line 13 moments follow platform heights, the service clock and the simulation clock',()=>{
  for(const [code,from,to,parts] of [['H0853',7,21,5],['H0618',6,22,4],['H0664',5,23,6]] as const){
    const h=fixture(code)
    const at=(hour:number,time=1,season='summer',lastBellTime=0)=>{
      h.update({...ctx,time,hour,season},eye,{lastBellTime})
      return snapshot(h)
    }
    assert.deepEqual(at(from-.01),[])
    const initial=at(from)
    assert.equal(initial.flat().length,parts*16)
    assert.ok(initial.length<=9)
    assert.deepEqual(at(to-.01,1,'summer',.92),initial)
    assert.deepEqual(at(to),[])
    assert.notDeepEqual(at(12,1.5),initial)
    const run=(hz:number)=>{
      let pose
      for(let i=0;i<=hz;i++)pose=at(12,i/hz)
      return pose
    }
    assert.deepEqual(run(15),initial)
    assert.deepEqual(run(60),initial)
    // They stand on the sampled deck, outside boarding lanes.
    const [x,y,z]=initial[0].slice(12,15)
    assert.ok(Math.abs(y-1.28)<1e-6&&z>3)
    h.update(ctx,eye,{walker:{x,y,z}})
    assert.ok(snapshot(h).flat().length<parts*16)
    h.update(ctx,{x:x+97,y,z},{})
    assert.deepEqual(snapshot(h),[])
    h.dispose()
    assert.equal(h.group.children.length,0)
    const blocked=fixture(code,true)
    blocked.update(ctx,eye,{})
    assert.deepEqual(snapshot(blocked),[])
    blocked.dispose()
  }
})

test('every encounter role appears at its stop with finite poses and tints',()=>{
  for(const [code,hour,season] of [
    ['H0342',12,'summer'],['H0872',10,'summer'],['H0873',20,'autumn'],
    ['H0889',14,'summer'],['H0853',12,'winter'],['H0618',7,'spring'],['H0664',21,'winter'],
    ['H0255',15,'autumn'],['H0614',12,'summer']
  ] as const){
    const h=fixture(code)
    try {
      for(const [i,time] of [1.01,2.38,4.35].entries()){
        h.update({time,hour,season,people:i===1?[{x:60,y:1.28,z:3.72}]:[]},eye,{lastBellTime:1})
        assert.equal(h.group.visible,true,code)
        let drawn=0
        h.group.traverseVisible(mesh=>{
          if(!(mesh instanceof InstancedMesh))return
          drawn+=mesh.count
          for(const attribute of [mesh.instanceMatrix,mesh.instanceColor])
            if(attribute)assert.ok(attribute.array.subarray(0,mesh.count*attribute.itemSize).every(Number.isFinite),code)
        })
        assert.ok(drawn+h.cast.length>0,code)
      }
    } finally {h.dispose()}
  }
})

test('a phone can build every shader of the chance scenes with a small shape and without a picture',()=>{
  const h=fixture('H0342')
  h.update(ctx,eye,{})
  let shapes=0
  h.group.traverse(o=>{
    if(!(o instanceof Mesh))return
    shapes++
    const material=o.material as Material
    assert.ok(tiny(o,material))
    assert.ok(!Object.values(material).some(value=>value instanceof Texture))
  })
  assert.ok(shapes>5)
})
