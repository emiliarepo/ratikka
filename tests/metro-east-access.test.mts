import {hertsiCheckpointSeam} from '../web/stations/metro/admission/hertsi-ground.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import {BoxGeometry,Group,Mesh,PlaneGeometry} from 'three'
import {eastMeshProbe} from '../web/stations/metro/admission/mesh-probe.js'
import {eastAccess,eastAsset,activateReleasedEast,nativeStreetPair} from '../web/stations/metro/admission/contract.js'
import {releasedMetroFiles,releaseHash} from '../web/stations/metro/admission/release.js'
import {eastRoutes} from '../web/stations/metro/admission/routes.js'
import {approachCrossed,EastWalk,readEastCheckpoint} from './fixtures/east-walk.mjs'
import {itisWorld} from '../web/stations/metro/itakeskus/layout.js'
import {fitEastTile} from '../web/stations/metro/admission/masks.js'
import {readMetro,readReleasedEastService} from '../web/travel/metro/data.js'

const asset='a'.repeat(64)
import type {Point} from '../web/stations/parts/platforms/frame.js'
const issuedAgainst={floor:([,y]:Point)=>y,obstructed:()=>false}
const poses=(q:Point)=>({x:q[0],y:q[1],z:q[2],bearing:1.04,pitch:-.11})
test('unverified pack, loose source and neighboring immutable role cannot issue east access',async()=>{
  const blackhole=()=>{throw Error('download or decoder should not run')}
  await assert.rejects(releasedMetroFiles('not a revision','a'.repeat(64),blackhole),/identifiers/)
  const old=new TextEncoder().encode(JSON.stringify({'metro.rc':'c'.repeat(64)})).buffer
  assert.equal(await releasedMetroFiles(await releaseHash(old),'a'.repeat(64),async()=>old),undefined)
  await assert.rejects(releasedMetroFiles('b'.repeat(64),'a'.repeat(64),async()=>old),/immutable city release/)
  await assert.rejects(activateReleasedEast({
    revision:'b'.repeat(64),appSource:'a'.repeat(64),city:{},cityBytes:old,hashMap:{'metro-world.rc':await releaseHash(old)},checked:async()=>old,
  }),/approval/)
  const world={manifestSha256:asset,inventorySha256:asset,fitSha256:asset}
  const preview={stations:Array.from({length:16},()=>({})),experimental:'east-trunk-local-v1'}
  for(const value of [undefined,{},preview]){
    assert.throws(()=>readMetro(value),/coverage/)
    assert.throws(()=>readReleasedEastService(value,world,asset),/coverage/)
    assert.equal(eastAccess(value),undefined)
    assert.equal(nativeStreetPair(value),undefined)
    assert.equal(eastAsset(value,'tiles/38_-25.rc'),undefined)
    const untouched={key:'38_-25',buildings:[]} as unknown as Parameters<typeof fitEastTile>[0]
    assert.equal(fitEastTile(untouched,value),untouched)
  }
  const pack={...preview,week:'2026-01-05',directions:[{},{}],train:{}}
  assert.throws(()=>readMetro({...pack,version:1}),/private preview/)
  assert.throws(()=>readReleasedEastService({...pack,version:2},world,asset),/private preview/)
})
test('large station meshes keep late floor and wall offsets across grid cells',()=>{
  const root=new Group(),y=6.905000123
  root.position.set(4600,y,-2700)
  const deck=new Mesh(new PlaneGeometry(8,8,150,150).rotateX(-Math.PI/2))
  const wall=new Mesh(new BoxGeometry(.1,2,4).toNonIndexed())
  wall.position.set(3,1,2)
  root.add(deck,wall)
  const probe=eastMeshProbe(root)
  assert.equal(probe.contact([4603,y,-2696.5],4603,-2696.5),y)
  assert.equal(probe.body([4602,y,-2697],[4604,y,-2697]),true)
  assert.equal(probe.body([4602,y,-2701],[4604,y,-2701]),false)
})
test('station contact keeps separate transformed floors and follows a moving door',()=>{
  const root=new Group(),door=new Group(),floor=new PlaneGeometry(4,4).rotateX(-Math.PI/2)
  const lower=new Mesh(floor),upper=new Mesh(floor.toNonIndexed())
  const y=6.905000123
  root.position.set(4600,y,-2700)
  upper.position.set(4,1,0)
  door.add(new Mesh(new BoxGeometry(.1,2,2)))
  door.position.y=1
  root.add(lower,upper,door)
  const probe=eastMeshProbe(root,door)
  assert.equal(probe.contact([4599,y,-2700],4599,-2700),y)
  assert.equal(probe.contact([4605,y+1,-2700],4605,-2700),y+1)
  assert.equal(probe.renderedFloor([4605,y,-2700],4605,-2700),undefined)
  const from:Point=[4599,y,-2700],to:Point=[4601,y,-2700]
  assert.equal(probe.body(from,to),true)
  assert.equal(probe.body(from,to,false),false)
  door.position.z=3
  door.updateMatrixWorld(true)
  assert.equal(probe.body(from,to),false)
})
test('each authored threshold requires physical crossing on its original level and never realigns the caller',()=>{
  const a=eastRoutes()
  for(const r of a){
    const [x,y,z]=r.street,s=Math.sin(r.outward),c=Math.cos(r.outward)
    const incoming=[x+.14*s,y,z-.14*c] as Point,into=[x-.10*s,y,z+.10*c] as Point
    assert.ok(approachCrossed(r,incoming,into),r.key)
    assert.equal(approachCrossed(r,into,incoming),false)
    for(const dy of [-4.8,2.1])assert.equal(approachCrossed(r,[x+.14*s,y+dy,z-.14*c],[x-.1*s,y+dy,z+.1*c]),false)
    assert.equal(approachCrossed(r,[incoming[0]+c,y,incoming[2]+s],[into[0]+c,y,into[2]+s]),false)
  }
  assert.deepEqual(a.filter(x=>x.key==='Itis C').map(x=>x.deck),[1])
  assert.deepEqual(a.filter(x=>x.key==='Itis D').map(x=>x.deck),[0])
})
test('Itis A/B shared room choice does not change location, pitch or heading; banks and street cannot switch',()=>{
  for(const key of ['Itis A','Itis B']){
    const [a,b]=eastRoutes().filter(x=>x.key===key)
    const w=new EastWalk(a,true,issuedAgainst)
    for(const q of [a.street,a.landing,a.outside,itisWorld([-30,6.305,11.32])])
      assert.equal(w.otherBank(b,poses(q),true),false)
    const p=poses(itisWorld([-22,10.9,11.32])),frozen={...p}
    assert.ok(w.otherBank(b,p,true),key)
    assert.deepEqual(p,frozen)
    assert.equal(w.route,b)
    assert.ok(w.otherBank(a,p,true))
    assert.equal(w.route,a)
    assert.equal(new EastWalk(a,false,issuedAgainst).otherBank(b,p,true),false)
  }
})
test('new connector saves require stable footing, the original deck, and authority from the exact pack',()=>{
  const r=eastRoutes().find(x=>x.key==='Itis A')!
  const walk=new EastWalk(r,true,issuedAgainst)
  const p=poses(itisWorld([-22,10.9,11.32])),checkpoint=walk.checkpoint(asset,p)
  assert.ok(checkpoint)
  assert.deepEqual(EastWalk.restore(r,issuedAgainst,readEastCheckpoint(checkpoint)!,p)?.checkpoint(asset,p),checkpoint)
  for(const value of [{...checkpoint,deck:1},{...checkpoint,entrance:'n0'},
      {...checkpoint,leg:1},{...checkpoint,liftAt:'hall'}])
    assert.equal(EastWalk.restore(r,issuedAgainst,readEastCheckpoint(value)!,p),undefined)
  assert.equal(readEastCheckpoint({...checkpoint,asset:'not a receipt'}),undefined)
  assert.equal(EastWalk.restore(r,issuedAgainst,checkpoint,{...p,y:p.y-4.8}),undefined)
  assert.equal(EastWalk.restore(r,{...issuedAgainst,floor:()=>undefined},checkpoint,p),undefined)
})

test('actual east and west boarding rectangles expose only their side-specific physical doors',async()=>{
  const {platformFor}=await import('../web/stations/parts/platforms/frame.js')
  const rows=eastRoutes().filter(x=>x.station==='1000111')
  const landing=(id:string)=>[0,1].map(deck=>rows.find(r=>r.id===id&&r.deck===deck)?.landing??null) as [Point|null,Point|null]
  const entrances=[...new Set(rows.map(r=>r.id))].map(id=>{
    const r=rows.find(r=>r.id===id)!
    return {id,x:r.street[0],y:r.street[1],z:r.street[2],label:r.door,landing:r.landing,landings:landing(id)}
  })
  const station={id:'1000111',fi:'Itäkeskus',sv:'Östra centrum',entrances,platform:[] as Point[],
    platforms:[[],[]] as [Point[],Point[]]}
  assert.deepEqual(platformFor(station,0).entrances.map(e=>e.label),['A','B','D'])
  assert.deepEqual(platformFor(station,1).entrances.map(e=>e.label),['A','B','C'])
})

test('new track and old bridge share one exact scenery seam in either direction',async()=>{
  const {eastTrackOwnership}=await import('../web/stations/metro/east/track-bounds.js')
  const corridorSections=[{fromS:10,toS:500,kind:'open' as const}]
  assert.deepEqual(eastTrackOwnership({id:0,bridge:[65,90],corridorSections}),{a:90,b:500,joining:90})
  assert.deepEqual(eastTrackOwnership({id:1,bridge:[420,444],corridorSections}),{a:10,b:420,joining:420})
  assert.equal(eastTrackOwnership({id:0,bridge:[65,90]}),undefined)
  assert.throws(()=>eastTrackOwnership({id:0,corridorSections}),/preserved Kulosaari bridge/)
})

test('Herttoniemi B restores the exact entry-pavement pose only at its physical seam',()=>{
  const r=eastRoutes(true).find(x=>x.key==='Hertsi B'&&x.deck===0)!
  const p={x:4711.817953242786,y:11.716359064855714,z:-2797.861745316051,bearing:2.3774,pitch:-.048}
  const ground={surface:(x:number,z:number)=>({x,z,y:p.y,id:6,tile:'24_-15',kind:'pavement' as const,blocked:false})}
  const floor=()=>11.781999588012695
  const unsupported={floor,obstructed:()=>false}
  assert.equal(new EastWalk(r,true,unsupported).checkpoint(asset,p),undefined,'no generic save gap')
  const seam={...unsupported,checkpointSeam:hertsiCheckpointSeam(r,ground)}
  const start={...p},walk=new EastWalk(r,true,seam),snapshot=walk.checkpoint(asset,p)
  assert.ok(snapshot)
  assert.ok(EastWalk.restore(r,seam,snapshot,p))
  assert.deepEqual(p,start,'the passage must not move this saved pose up')
  const higher={...p,y:p.y+.028},lower={...p,y:p.y-4.8}
  for(const falseFoot of [higher,lower,{...p,x:p.x+.16*Math.sin(r.outward),z:p.z-.16*Math.cos(r.outward)}]){
    assert.equal(walk.checkpoint(asset,falseFoot),undefined)
    assert.equal(EastWalk.restore(r,seam,snapshot,falseFoot),undefined)
  }
  assert.equal(EastWalk.restore(r,{...seam,floor:()=>undefined},snapshot,p),undefined,'no restore without authentic passage contact')
  assert.equal(EastWalk.restore(r,{...unsupported,checkpointSeam:hertsiCheckpointSeam(r,{
    surface:(x,z)=>({...ground.surface(x,z),blocked:true})
  })},snapshot,p),undefined,'no restore from blocked pavement')
})

test('an outbound choice cannot instantly finish at the platform it just left',()=>{
  const r=eastRoutes().find(x=>x.key==='Itis C')!
  const [a,,b]=r.legs[0].at(-2)!,[x,y,z]=r.landing
  const dx=x-a,dz=z-b,n=Math.hypot(dx,dz),bearing=Math.atan2(dx,-dz)
  for(const hz of [15,60]){
    const p={x:x-.12*dx/n,y,z:z-.12*dz/n,bearing,pitch:-.16}
    const walk=new EastWalk(r,false,issuedAgainst)
    for(let i=0;i<Math.ceil(.08*hz);i++)walk.step(p,{forward:1},1/hz)
    assert.equal(walk.finished,undefined)
    for(let i=0;i<Math.ceil(.25*hz);i++)walk.step(p,{forward:-1},1/hz)
    assert.ok(Math.hypot(p.x-x,p.z-z)>.275,'the player can physically walk away from the seam')
    for(let i=0;i<hz&&!walk.finished;i++)walk.step(p,{forward:1},1/hz)
    assert.equal(walk.finished,'platform','turning back late should still reach the platform')
  }
})

test('outdoor track finishes follow both rails and every sleeper across section breaks',async()=>{
  const {rail,trackFace}=await import('../web/town/bridges/metro/rail.js')
  const {Batch}=await import('../web/render/mesh.js')
  const bed=new Batch(),ties=new Batch(),section={bed:[] as number[],ties:[] as number[]}
  const pose=(x:number)=>({x,y:5,z:0,tx:1,tz:0})
  for(const [a,b] of [[0,2.1],[2.1,5]] as const){
    rail(bed,ties,pose(a),pose(b),1,a?'bridge':'bank',a,b-a,section)
  }
  for(const [mesh,values] of [[bed,section.bed],[ties,section.ties]] as const){
    assert.equal(values.length,mesh.p.length/3*2)
    for(let i=0;i<values.length;i+=2)assert.equal(values[i],mesh.p[i/2*3+2])
  }
  assert.equal(section.bed.filter((v,i)=>i%2&&v===trackFace.crown).length,16)
  assert.ok(section.ties.length>0&&section.ties.every((v,i)=>!(i%2)||v===trackFace.sleeper))
})
