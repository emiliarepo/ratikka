import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BufferGeometry,DoubleSide,Float32BufferAttribute,Material,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {approach,geometry,geometryDir,platformModels,walkingRoom} from './fixtures/metro-geometry.mjs'
import {sourceSornainenADoor as a,sourceSornainenDoors} from '../web/metro/access/source-sorn-a.js'
import {createSornainenABank} from '../web/metro/sornainen/a-bank.js'
import {createSornainenNorthApron} from '../web/metro/sornainen/north-apron.js'
import {kurviPassages} from '../web/metro/sornainen/kurvi.js'
import {bankLift} from '../web/metro/access/inclined-lift.js'
import {StationWalkSurface} from '../web/metro/access/walk-surface.js'
import {add,normal,sample,passage,type Passage,type Plan} from '../web/metro/access/passage.js'

const side=(s:Passage,t:number,v:number)=>add(sample(s,t,.5),normal(s.axis),v)

test('Kurvi A–E use the same hall, platform and sidewalk on the return walk',{skip:!geometryDir},async t=>{
  const city=geometry(['4_-11']),{ground,data}=city
  assert.equal(city.sha('tiles/4_-11.rc'),'f8d900bf88ebeb8154e600ca137058bacb42a91b166af2cb374c204e69484189')
  const station=data.stations.find(s=>s.id===a.station)!
  const apron=createSornainenNorthApron(station)!
  const room=await createSornainenABank(apron,ground,ground.tiles.get('4_-11')!,a.threshold)
  assert.ok(room)
  t.after(()=>{room.dispose();apron.dispose()})
  const doors=[room.privatePortal('8-0')!,...room.doors]
  assert.deepEqual(doors.map(d=>d.threshold),sourceSornainenDoors.map(d=>d.threshold))
  assert.deepEqual(doors.map(d=>d.entrance),station.entrances.map(e=>e.id))
  assert.deepEqual(doors.map(d=>d.streetName),['Vaasanpuistikko','Vaasanpuistikko','Hämeentie','Helsinginkatu','Hämeentie'])
  const model=platformModels([station],'high',false,data.stations,new Map(),false,undefined,false,apron)
  t.after(()=>model.dispose())
  const walkFrom=walkingRoom(city,doors,undefined,model.obstacles)
  const [foot,mouth]=apron.stations
  assert.ok(Math.hypot(mouth[0]-foot[0],mouth[1]-foot[1])<12)
  assert.ok(apron.wallHalf>=4)
  const steps=room.stairFit[2],belt=room.stairFit[12],stairsC=kurviPassages(room.hall,ground).sections[6]
  assert.ok(apron.canStand(...side(belt,1+.32/belt.len,0)))
  for(const v of [-2.4,-.8,.8,2.4])assert.ok(!apron.canStand(...side(belt,1+.32/belt.len,v)))
  const shared:Plan[]=[[835,-2003.5],[830,-2005.34],[824.962,-2005.666],[816.6,-2002.92],[810.07,-2000.24]]
  const turn:Plan[]=[[851.8,-1998.8],[845,-2003.12],[840,-2003.69]]
  const south:Plan[]=[[870,-1973.6],[867,-1976.62],[856.5,-1994.7]]
  for(const d of doors)for(const offset of [0,.45,-.45]){
    const v=d.label==='B'?(offset>0?1.04:-1.04)+offset*.45:offset
    const w=walkFrom(d,v,offset>0?1:0)
    const outside=(dist:number)=>approach(d.threshold,dist,v)
    const lane=Math.sign(offset)*1.36,lift=offset>0?-1996.92:-1999,c=offset>0?-.95:.95
    const through:Record<string,(Plan|number)[]>={
      A:[side(steps,-.046,lane),side(steps,1.04,lane),[834.6,-1997.4],[836,-1999]],
      B:[outside(-1),9.5,outside(-1),outside(-2.61),[837.5,lift],[836.9,-2000]],
      C:[[874,-2001.02],side(stairsC,-.024,c),side(stairsC,1.03,c),...turn],
      D:[outside(-15.8),[868,-1970.4],...south,...turn],
      E:[outside(-16.3),[892,-1967.3],[884,-1972.3],[876,-1973.55],...south,...turn],
    }
    const u=(offset>0?1:-1)*3.41+offset*.45
    const bank=d.label==='B'&&offset!==0
      ?[side(belt,-3.18/belt.len,u),side(belt,.97/belt.len,u),77,side(belt,1-.97/belt.len,u),side(belt,1+1.4/belt.len,u)]
      :[side(belt,-1.92/belt.len,offset),side(belt,1+1/belt.len,offset)]
    const target=(h:number):Plan=>{const [x,,z]=apron.bodyFoot(h,offset);return [x,z]}
    const path=[outside(-.41),...through[d.label],...shared,...bank,...apron.stations.slice(1,-1),target(118),target(114)]
    w.walk([outside(-.41),outside(.45),...path])
    assert.equal(w.person.y,station.platform[0][1])
    assert.ok(!room.contains(w.at()))
    const track=(side:number):Plan=>{
      const [x,,z]=apron.bodyFoot(114,side*17)
      return [x,z]
    }
    w.walk([track(1),track(-1),target(114),...path.reverse(),outside(1.6)])
    assert.deepEqual(w.crossings,['in '+d.label,'out '+d.label,'in '+d.label,'out '+d.label])
  }
  for(const d of doors.slice(0,3))for(const side of [-1,1]){
    const lateral=side*(d.threshold.halfWidth+.59)
    const w=walkFrom(d,lateral)
    for(let i=0;i<100;i++)w.step({forward:1})
    assert.deepEqual(w.crossings,[])
    const [x,z]=approach(d.threshold,0,lateral)
    const dx=w.person.x-x,dz=w.person.z-z
    assert.ok(dx*Math.sin(d.threshold.outward)-dz*Math.cos(d.threshold.outward)>.12)
    assert.ok(Math.hypot(dx,dz)<.74)
    const aisle=d.label==='B'?1.04:.75
    w.walk([approach(d.threshold,.95,lateral),approach(d.threshold,.95,side*aisle),
      approach(d.threshold,-.68,side*aisle),approach(d.threshold,1.3,side*aisle)])
    assert.deepEqual(w.crossings,['in '+d.label,'out '+d.label])
  }
  const b=doors.find(d=>d.label==='B')!
  const fromB=(s:number)=>approach(b.threshold,s,1.04)
  const divider=walkFrom(b)
  for(let i=0;i<80;i++)divider.step({forward:1})
  assert.deepEqual(divider.crossings,[])
  const first=walkFrom(b,1.04)
  first.walk([fromB(-1),9.5,fromB(-2.66)])
  const next=walkFrom(b,1.04)
  next.go(fromB(.72))
  assert.equal(next.call()?.handled,true)
  for(let i=0;i<9.5*60;i++)next.step()
  next.go(fromB(-1))
  assert.deepEqual(next.crossings,['in B'])
  assert.match(next.j.mappedWalk!.contact.interaction!(next.at())!.label!,/Lippuhalli/)
})

test('The Kurvi doors have clear sightlines and the glass reveals the adjacent flights',{skip:!geometryDir},async t=>{
  const {ground,data}=geometry(['4_-11'])
  const apron=createSornainenNorthApron(data.stations.find(s=>s.id===a.station)!)!
  const room=await createSornainenABank(apron,ground,ground.tiles.get('4_-11')!,a.threshold)
  assert.ok(room)
  t.after(()=>{room.dispose();apron.dispose()})
  const {tile}=room
  const walls=['b763474','b741943'].map(id=>{
    const mesh=tile.buildings.find(b=>b.id===id)!.renderTri!
    const wall=new BufferGeometry()
    wall.setAttribute('position',new Float32BufferAttribute(Float32Array.from(mesh,
      (v,i)=>v*.01+(i%3===0?tile.x+96:i%3===2?tile.z+96:0)),3))
    const material=new MeshBasicMaterial({side:DoubleSide})
    t.after(()=>{wall.dispose();material.dispose()})
    return new Mesh(wall,material)
  })
  room.group.updateMatrixWorld(true)
  const sight=([x,z]:Plan,y:number,[dx,dz]:Plan,far:number)=>
    new Raycaster(new Vector3(x,y+1.62,z),new Vector3(dx,0,dz),.01,far).intersectObjects([room.group,...walls],true)
      .filter(h=>h.object.visible)
  const glass=(hits:ReturnType<typeof sight>)=>{
    assert.ok(hits.length)
    for(const {object} of hits){
      assert.ok(object instanceof Mesh)
      const material=object.material
      assert.ok(material instanceof Material&&material.transparent&&material.opacity>0&&material.opacity<1)
    }
  }
  for(const {threshold,label} of sourceSornainenDoors){
    const axis:Plan=[-Math.sin(threshold.outward),Math.cos(threshold.outward)]
    for(const k of [-1,1]){
      const lateral=k*(label==='B'?1.04:.75)
      assert.equal(sight(approach(threshold,.63,lateral),threshold.point[1],axis,1.9).length,0,label)
      if(label==='A')glass(sight(approach(threshold,.63,k*2),threshold.point[1],axis,1))
    }
    if(label==='B')assert.ok(sight(approach(threshold,.63),threshold.point[1],axis,1).length)
  }
  for(const [index,t,side] of [[2,.94,-1],[12,.472,1],[12,.472,-1]]){
    const flight=room.stairFit[index],axis=normal(flight.axis)
    glass(sight(sample(flight,t,.5),flight.y+flight.rise*t,[side*axis[0],side*axis[1]],3.4))
  }
})

test('Calling one incline never opens its sibling or moves a waiting passenger',t=>{
  const bank=passage([[0,2.4],[0,-2.4]],[[30,2.4],[30,-2.4]],12,-6)
  const [a,b]=[-3.41,3.41].map(z=>bankLift(bank,z,{name:'Kurvi',hint:'Sörnäinen',upper:'Lippuhalli'}))
  t.after(()=>{a.dispose();b.dispose()})
  const wait={x:30.46,y:-6,z:-3.41,bearing:-1.72,pitch:0},original={...wait}
  const walk=new StationWalkSurface(a.contact,{x:0,z:0})
  assert.equal(a.contact.obstructed([30.01,-6,-3.41],[29.99,-6,-3.41]),true)
  assert.ok(a.contact.interaction?.([wait.x,wait.y,wait.z],true)?.handled)
  for(let i=0;i<36*60;i++)walk.step(wait,{},1/60)
  assert.deepEqual(wait,original)
  assert.equal(a.contact.obstructed([30.01,-6,-3.41],[29.99,-6,-3.41]),false)
  assert.equal(b.contact.obstructed([30.01,-6,3.41],[29.99,-6,3.41]),true)
  assert.equal(a.contact.obstructed([-.01,12,-3.41],[.01,12,-3.41]),true)
  assert.equal(b.contact.obstructed([-.01,12,3.41],[.01,12,3.41]),false)
})
