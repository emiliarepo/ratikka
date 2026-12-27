import assert from 'node:assert/strict'
import test from 'node:test'
import {Group} from 'three'
import {campus,centralStation} from '../web/town/buildings/central.js'

const ctx={hour:12,clock:43200,night:0}
const stationAt=(d:number)=>({x:d-270,z:-226,y:0})
const campusAt=(d:number)=>({x:d+87,z:-160})

function model(){
  return {group:new Group(),frames:0,disposals:0,
    update(){this.frames++},
    dispose(){this.disposals++;this.group.removeFromParent()}}
}

function station(mobile:boolean){
  const facades:ReturnType<typeof model>[]=[],visits:ReturnType<typeof model>[]=[]
  const view=centralStation(mobile,function*(){
    const facade=model()
    facades.push(facade)
    yield
    return {models:[facade],*platforms(parent){
      yield
      const roof=model()
      parent.add(roof.group)
      visits.push(roof)
      return {models:[roof],stock:[{pad:{track:7},sm5:{group:new Group()}}],
        update:()=>roof.update(),dispose:()=>roof.dispose(),
        surface:(x,z,y)=>({x,z,y,kind:'platform',blocked:false}),blocks:()=>true}
    }}
  })
  return {view,visits,facades}
}

test('the mobile station keeps its façade while nearby models enter and leave once',()=>{
  const {view,visits,facades}=station(true)
  view.prepare(stationAt(2308))
  assert.equal(facades.length,0)
  view.prepare(stationAt(2307))
  const [facade]=facades
  assert.equal(facade.frames,0)
  view.update(ctx,stationAt(1500))
  assert.equal(facade.frames,1)
  assert.deepEqual(view.models,[facade])
  assert.equal(view.stock.length,0)
  view.prepare(stationAt(1297))
  const [first]=visits
  assert.deepEqual(view.models,[facade,first])
  assert.equal(first.frames,0)
  for(const d of [1249,1300,1249,1442])view.update(ctx,stationAt(d))
  assert.equal(visits.length,1)
  assert.equal(first.disposals,0)
  view.update(ctx,stationAt(1443))
  view.update(ctx,stationAt(2452))
  assert.equal(first.disposals,1)
  assert.equal(view.group.visible,false)
  assert.deepEqual(view.group.children,[facade.group])
  assert.equal(facade.disposals,0)
  view.update(ctx,stationAt(2453))
  assert.equal(facade.disposals,1)
  assert.equal(view.group.children.length,0)
  view.update(ctx,stationAt(0))
  assert.equal(facades[1].frames,1)
  assert.equal(visits.length,2)
  assert.equal(view.stock[0].pad.track,7)
  view.dispose()
  assert.equal(visits[1].disposals,1)
  assert.equal(facades[1].disposals,1)
  assert.equal(facade.disposals,1)
  assert.equal(view.group.children.length,0)
})

test('approaching Central works off scene and a jump finishes the same facade',t=>{
  let time=0
  t.mock.method(performance,'now',()=>time+=5)
  const {view,facades}=station(true)
  view.update(ctx,stationAt(2300))
  assert.equal(facades.length,1)
  assert.equal(view.group.children.length,0)
  view.update(ctx,stationAt(2259))
  assert.deepEqual(view.models,[facades[0]])
  assert.equal(facades[0].frames,1)
  view.update(ctx,stationAt(2453))
  view.update(ctx,stationAt(2300))
  view.update(ctx,stationAt(2453))
  view.update(ctx,stationAt(2300))
  assert.equal(facades.length,3)
  view.update(ctx,stationAt(2299))
  assert.deepEqual(view.models,[facades[2]])
  assert.equal(view.group.visible,false)
  view.dispose()
})

test('a tunnel can cross the whole approach between street frames without forcing Central',t=>{
  let time=0
  t.mock.method(performance,'now',()=>time+=5)
  const {view,facades,visits}=station(true)
  view.underground(stationAt(2200))
  assert.equal(facades.length,1)
  assert.equal(view.models.length,0)
  view.underground(stationAt(2193))
  assert.deepEqual(view.models,[facades[0]])
  assert.equal(view.group.visible,false)
  assert.equal(facades[0].frames,0)
  view.update(ctx,stationAt(2186))
  assert.equal(view.group.visible,true)
  assert.equal(facades[0].frames,1)
  view.underground(stationAt(2453))
  assert.equal(facades[0].disposals,1)
  view.underground(stationAt(1000))
  assert.equal(visits.length,0)
  view.underground(stationAt(995))
  assert.equal(visits.length,0)
  view.update(ctx,stationAt(990))
  assert.deepEqual(view.models,[facades[1],visits[0]])
  view.dispose()
})

test('remote ground probes load supports and walls only inside their own bounds',()=>{
  const {view,visits}=station(true)
  assert.equal(view.surface(-393,-200,4),null)
  assert.equal(view.blocks(-267,-200),false)
  assert.equal(visits.length,0)
  assert.equal(view.surface(-392,-613,4)?.y,4)
  assert.equal(view.blocks(-393,-118),true)
  assert.equal(visits.length,1)
  view.prepare(stationAt(2000))
  assert.equal(visits[0].disposals,1)
  assert.equal(view.blocks(-268,-335),true)
  assert.equal(view.surface(-192,-144,5)?.kind,'platform')
  assert.equal(visits.length,2)
  view.dispose()
})

test('mobile campus prepares before drawing and rebuilds on a direct return',()=>{
  const visits:ReturnType<typeof model>[]=[]
  const view=campus(true,()=>{const m=model();visits.push(m);return m})
  view.update(ctx,campusAt(1700))
  assert.equal(visits.length,0)
  view.update(ctx,campusAt(1697))
  assert.equal(view.group.visible,false)
  assert.equal(visits[0].frames,0)
  for(const d of [1649,1650,1842,1600])view.update(ctx,campusAt(d))
  assert.equal(visits.length,1)
  assert.equal(visits[0].frames,2)
  view.prepare(campusAt(1843))
  assert.equal(view.group.children.length,0)
  assert.equal(visits[0].disposals,1)
  view.update(ctx,campusAt(0))
  assert.equal(view.group.visible,true)
  assert.equal(visits[1].frames,1)
  view.dispose()
  assert.equal(visits[1].disposals,1)
})

test('desktop keeps both models ready across long jumps',()=>{
  const {view,visits}=station(false)
  const university=model(),site=campus(false,()=>university)
  assert.equal(visits.length,1)
  assert.equal(site.group.children[0],university.group)
  for(const d of [5000,50,5000]){
    site.update(ctx,campusAt(d))
    view.update(ctx,stationAt(d))
  }
  assert.equal(visits.length,1)
  assert.equal(visits[0].disposals,0)
  assert.equal(university.disposals,0)
  site.dispose()
  view.dispose()
  assert.equal(visits[0].disposals,1)
  assert.equal(university.disposals,1)
})
