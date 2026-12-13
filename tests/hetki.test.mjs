import test from 'node:test'
import assert from 'node:assert/strict'
import {createHetki} from '../web/hetki/index.js'

function fixture(code,blocked=false){
  const platform={code,track:'test',s:60,start:0,end:120,width:4,side:1,
    points:[[0,1,0,1,0],[120,1,0,1,0]]}
  const ground={surface:(x,z,y)=>({kind:'platform',source:code,blocked,y:y+.01})}
  return createHetki({paths:{platforms:[platform]},routes:{test:{}},ground})
}
const eye={x:60,y:3,z:0}
const ctx={time:81,hour:12,season:'summer'}
function snapshot({group}){
  return group.children.filter(m=>m.visible).map(m=>{
    const values=Array.from(m.instanceMatrix.array.subarray(0,m.count*16))
    assert.ok(values.every(Number.isFinite))
    return values
  })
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
  for(const [season,hour,want] of [['autumn',18,true],['autumn',22,true],['summer',22,false],['autumn',10,false]]){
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
    function run(hz){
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
