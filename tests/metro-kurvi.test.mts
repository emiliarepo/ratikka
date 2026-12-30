import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BufferGeometry,DoubleSide,Float32BufferAttribute,Material,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {approach,geometry,geometryDir,platformModels,walkingRoom} from './fixtures/metro-geometry.mjs'
import {sourceSornainenADoor as a,sourceSornainenDoors} from '../web/stations/metro/admission/source-sorn-a.js'
import {createSornainenABank} from '../web/stations/metro/sornainen/a-bank.js'
import {createSornainenNorthApron} from '../web/stations/metro/sornainen/north-apron.js'
import {kurviPassages} from '../web/stations/metro/sornainen/kurvi.js'
import {boreDrawPlan} from '../web/stations/tunnel/index.js'
import {M300_WIDTH,m300CarFrame} from '../web/vehicles/m300/geometry.js'
import {stationFrame,stationRoom} from '../web/stations/parts/platforms/frame.js'
import {elevation} from '../web/town/ground/spatial.js'
import {bankLift} from '../web/stations/parts/access/inclined-lift.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {add,normal,sample,passage,type Passage,type Plan} from '../web/stations/parts/access/passage.js'

const side=(s:Passage,t:number,v:number)=>add(sample(s,t,.5),normal(s.axis),v)

test('Both bores meet the 135 m Kurvi island and the passing M300 clears its edge',{skip:!geometryDir},()=>{
  const {data,service}=geometry([])
  const station=data.stations.find(s=>s.id===a.station)!
  const packed=stationFrame(station),{frame}=stationRoom(station)
  assert.ok(Math.abs(frame.length-135)<.001)
  assert.ok(Math.abs(packed.length-120)<.001)
  const plan=boreDrawPlan(data.directions,data.stations)
  for(const direction of [0,1] as const){
    const row=plan.find(p=>p.hall===station.id&&p.direction===direction&&(direction?p.entry:p.exit))
    const end=direction?row?.entry:row?.exit
    assert.ok(end)
    const side=direction?-1:1,corner=frame.world([frame.length,0,side*frame.half(frame.length)])
    assert.ok(new Vector3(...end.point(1.1,0)).distanceTo(new Vector3(...corner))<.001)
    const route=service.routes[direction],mid=new Vector3(),forward=new Vector3(),out=new Vector3(),up=new Vector3()
    for(let d=-27;d<=12;d+=.25){
      m300CarFrame(route,end.s+d*side,0,mid,forward,out,up)
      for(const longitudinal of [-11,0,11]){
        const edge=mid.clone().addScaledVector(forward,longitudinal).addScaledVector(out,-M300_WIDTH/2)
        const [u]=frame.local([edge.x,edge.y,edge.z])
        if(u<packed.length-.1||u>=frame.length-.001)continue
        const rim=new Vector3(...frame.world([u,0,side*frame.half(u)]))
        assert.ok(edge.sub(rim).dot(out)>.05)
      }
    }
  }
})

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
  const model=platformModels([station],'high',false,data.stations,new Map(),{sornainen:apron})
  t.after(()=>model.dispose())
  const walkFrom=walkingRoom(city,doors,undefined,model.obstacles)
  const [foot,mouth]=apron.stations
  const {frame}=stationRoom(station)
  assert.ok(Math.hypot(mouth[0]-foot[0],mouth[1]-foot[1])<12)
  assert.ok(apron.wallHalf>=4)
  const steps=room.stairFit[2],belt=room.stairFit[12],stairsC=kurviPassages(room.hall,ground).sections[6]
  assert.ok(belt.len<56)
  assert.ok(apron.canStand(...side(belt,1+.32/belt.len,0)))
  for(const k of [-1,1]){
    for(const d of [.45,.85,1.1,1.4,1.75]){
      assert.ok(apron.canStand(...side(belt,1+d/belt.len,k*3.63)),'outer edge of lift approach')
    }
    assert.ok(!apron.canStand(...side(belt,1+1.1/belt.len,k*3.95)),'metal bin beside lift')
  }
  for(const [v,clear] of [[-2.4,false],[-.8,false],[.8,false],[2.4,false],[-.45,true],[.45,true]] as const){
    const [x,z]=side(belt,-.32/belt.len,v)
    assert.equal(room.contains([x,belt.y,z]),clear)
    assert.equal(apron.canStand(...side(belt,1+.32/belt.len,v)),clear)
  }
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
      ?[side(belt,-5.78/belt.len,u),side(belt,-3.18/belt.len,u),side(belt,.97/belt.len,u),77,side(belt,1-.97/belt.len,u),side(belt,1+1.4/belt.len,u)]
      :[side(belt,-1.92/belt.len,offset),side(belt,1+1/belt.len,offset)]
    const target=(h:number,v=offset):Plan=>{const [x,,z]=apron.bodyFoot(h,v);return [x,z]}
    const toHall=[outside(-.41),...through[d.label],...shared]
    const toPlatform=[...bank,target(133),target(118),target(114)]
    w.walk([outside(-.41),outside(.45),...toHall])
    const resume=()=>{
      const before={...w.person}
      w.resume()
      assert.deepEqual(w.person,before)
    }
    resume()
    if(d.label==='A'&&!offset){
      w.walk([side(belt,-2.14/belt.len,0),side(belt,-1.58/belt.len,1.6),side(belt,.036,1.6)])
      for(let i=0;i<45*60;i++)w.step()
      assert.ok(w.person.y<room.hall-6&&w.person.y>apron.floorY+6)
      resume()
      for(let i=0;i<70*60;i++)w.step()
      assert.equal(w.person.y,apron.floorY)
      w.walk([side(belt,1+1/belt.len,1.6),target(133)])
      for(const s of [-1,1]){
        const edge=(x:number,inset:number)=>target(x,s*(frame.half(x)-inset))
        w.walk([edge(133,1.6),edge(131,.77)])
        resume()
        assert.ok(!apron.canStand(...edge(131,.4)))
        assert.ok(!apron.canStand(...edge(134.55,1.6)))
        w.walk([edge(118,.77),edge(116,2.1),edge(127,2.1),target(127)])
      }
      w.walk([target(118),target(114)])
    }else w.walk(toPlatform)
    assert.equal(w.person.y,station.platform[0][1])
    assert.ok(!room.contains(w.at()))
    const track=(side:number):Plan=>{
      const [x,,z]=apron.bodyFoot(114,side*17)
      return [x,z]
    }
    w.walk([track(1),track(-1),target(114),...toPlatform.reverse(),...toHall.reverse(),outside(1.6)])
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
    // Along the wall first: beside C the walker has slid behind a post.
    w.walk([approach(d.threshold,.4,lateral),approach(d.threshold,.95,lateral),approach(d.threshold,.95,side*aisle),
      approach(d.threshold,-.68,side*aisle),approach(d.threshold,1.3,side*aisle)])
    assert.deepEqual(w.crossings,['in '+d.label,'out '+d.label])
  }
  const b=doors.find(d=>d.label==='B')!
  const fromB=(s:number)=>approach(b.threshold,s,1.04)
  for(const offset of [0,-.14,.14]){
    const divider=walkFrom(b,offset)
    for(let i=0;i<80;i++)divider.step({forward:1})
    assert.deepEqual(divider.crossings,[])
    const [x,z]=approach(b.threshold,0,offset),{outward}=b.threshold
    assert.ok((divider.person.x-x)*Math.sin(outward)-(divider.person.z-z)*Math.cos(outward)>.38)
  }
  const first=walkFrom(b,1.04)
  first.walk([fromB(-1),9.5,fromB(-2.66)])
  const next=walkFrom(b,1.04)
  next.go(fromB(.72))
  assert.equal(next.call()?.handled,true)
  for(let i=0;i<9.5*60;i++)next.step()
  next.go(fromB(-1))
  assert.deepEqual(next.crossings,['in B'])
  assert.equal(next.j.mappedWalk!.contact.interaction!(next.at())?.label,'Ride lift')
})

test('Reloading Kurvi preserves the packed façade repairs and both street openings',{skip:!geometryDir},async t=>{
  const key='4_-11',{ground,data}=geometry([key])
  const apron=createSornainenNorthApron(data.stations.find(s=>s.id===a.station)!)!
  const room=await createSornainenABank(apron,ground,ground.tiles.get(key)!,a.threshold)
  assert.ok(room)
  t.after(()=>{room.dispose();apron.dispose()})
  const fit=room.privatePortal('8-0')!.fitTile!
  const fresh=geometry([key]).ground.tiles.get(key)!
  const restored=await fit(fresh),initial=room.tile
  for(const id of ['b741943','b763474']){
    const source=initial.buildings.find(b=>b.id===id)!
    const copy=restored.buildings.find(b=>b.id===id)!
    assert.deepEqual(copy.renderTri,source.renderTri)
    assert.deepEqual(copy.renderSource,source.renderSource)
  }
  const facade=fresh.buildings.find(b=>b.id==='b741943')!
  for(const values of [facade.renderTri!,facade.renderSource!,fresh.blocked]){
    values[0]++
    await assert.rejects(fit(fresh),/original Kurvi/)
    values[0]--
  }
})

test('The Kurvi doors have clear sightlines and the glass reveals the adjacent flights',{skip:!geometryDir},async t=>{
  const {ground,data}=geometry(['4_-11'])
  const apron=createSornainenNorthApron(data.stations.find(s=>s.id===a.station)!)!
  const room=await createSornainenABank(apron,ground,ground.tiles.get('4_-11')!,a.threshold)
  assert.ok(room)
  t.after(()=>{room.dispose();apron.dispose()})
  const {tile}=room
  const door=room.privatePortal('8-0')!
  assert.ok(door.terrainCut())
  assert.equal(door.terrainCut(),room.nearTerrainFragment(tile.x,tile.z,192))
  const {sections:s,entrances:[b]}=kurviPassages(room.hall,ground)
  for(const d of [0,1,1.98])for(const [x,z] of b.rim(d))assert.ok(room.cutsTerrain([x,elevation(tile.h,x-tile.x,z-tile.z),z]))
  for(const [section,end] of [[room.stairFit[1],1],[room.stairFit[2],.44],[s[5],1],[s[6],.55],
    [s[8],1],[s[10],.42],[s[14],1],[s[16],.42]] as const){
    for(const t of [0,end/2,end])for(const w of [.02,.5,.98]){
      const [x,z]=sample(section,t,w)
      assert.ok(room.cutsTerrain([x,elevation(tile.h,x-tile.x,z-tile.z),z]))
    }
  }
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
  const stairs=room.stairFit[2],top=sample(stairs,.049,.5)
  const eye=new Vector3(top[0],room.floorAt(...top)!+1.62,top[1])
  const [x,z]=sample(s[4],0,.63),toLift=new Vector3(x,room.hall+.56,z).sub(eye)
  const through=new Raycaster(eye,toLift.clone().normalize(),.01,toLift.length()-.26)
  assert.equal(through.intersectObjects([room.group,...walls],true).filter(h=>h.object.visible).length,0)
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
  const flightC=s[6],n=normal(flightC.axis)
  glass(sight(sample(flightC,.092,.68),flightC.y+flightC.rise*.092,[-n[0],-n[1]],2.3))
  for(const [index,t,side] of [[2,.94,-1],[12,.472,1],[12,.472,-1]]){
    const flight=room.stairFit[index],axis=normal(flight.axis)
    glass(sight(sample(flight,t,.5),flight.y+flight.rise*t,[side*axis[0],side*axis[1]],3.4))
  }
})

test('Calling one incline never opens its sibling or moves a waiting passenger',t=>{
  const bank=passage([[0,2.4],[0,-2.4]],[[30,2.4],[30,-2.4]],12,-6)
  const [a,b]=[-3.41,3.41].map(z=>bankLift(bank,z,{name:'Kurvi',upper:'Lippuhalli'}))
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
