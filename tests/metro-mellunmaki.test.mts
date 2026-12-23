import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {hydrate,localSurface} from '../web/town/ground/spatial.js'
import {m300DoorFrame} from '../web/vehicles/m300/geometry.js'
import {stockGeometry} from '../web/vehicles/metro-stock.js'
import type {MetroData} from '../web/travel/metro/data.js'
import {crossedStreetPortal,StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {easternScenery} from '../web/scene/east-scenery.js'
import type {Point,Station} from '../web/stations/parts/platforms/frame.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {board} from './fixtures/metro-doors.mjs'
import {metroService} from '../web/travel/metro/service.js'
import {createMellunmakiStations,createMellunmakiStructures,mellunmakiSurroundings} from '../web/stations/metro/mellunmaki/index.js'
import {stationPlan} from '../web/stations/metro/mellunmaki/plan.js'

const path='.local/mellunmaki.json'
for(const hz of [15,60])test('Mellunmäki stations, lifts and scheduled trains at '+hz+' Hz',{skip:!existsSync(path)},()=>{
  const data:MetroData=JSON.parse(readFileSync(path,'utf8'))
  const service=metroService(data),rooms=createMellunmakiStations(data.stations)
  const structures=createMellunmakiStructures(data.directions)
  assert.equal(rooms.walks.size,3)
  assert.ok(structures.group.children.length>=10)
  const registry=new StreetPortals(rooms.doors,new Set(rooms.walks.keys()),new Set(['15-0']))
  assert.equal(registry.doors.length,7)
  assert.equal(registry.components.length,3)
  for(const p of registry.doors){
    const {point:[x,y,z],outward}=p.threshold
    const pose=(d:number)=>({x:x+d*Math.sin(outward),y,z:z-d*Math.cos(outward),bearing:outward,pitch:0})
    const a=pose(.12),b=pose(-.12)
    assert.equal(registry.crossing([a.x,y,a.z],b,true)?.entrance,p.entrance)
    assert.equal(registry.crossing([b.x,y,b.z],a,false)?.entrance,p.entrance)
    const [u,h,v]=p.streetStart!
    assert.equal(registry.surface(u,v,h)?.y,h)
    assert.equal(registry.surface(u,v,h-3),undefined)
  }
  const j=new MetroJourney(service,rooms.obstacles,undefined,rooms.walks)
  const time=8*3600
  for(const direction of [0,1] as const){
    const route=service.routes[direction]
    assert.equal(route.runs.length,direction?963:943)
    for(const [index,station] of route.stations.slice(0,-1).entries()){
      j.start({mode:'drive',index,direction,time})
      assert.ok(j.toggleDoors())
      for(let k=0;k<15*hz;k++)j.advance(1/hz,{power:.6})
      assert.ok(j.train&&j.train.speed>0,station.fi)
      if(station.id==='1000111')continue
      j.start({mode:'walk',index,direction,time})
      assert.ok(j.wait(direction))
      assert.ok(board(j),station.fi)
      for(let k=0;k<240*hz&&j.train?.stop!==index+1;k++)j.advance(1/hz,{})
      assert.equal(j.station.id,route.stations[index+1].id)
    }
  }
  for(const [i,station] of data.stations.slice(1).entries()){
    const plan=stationPlan(station)
    for(const b of plan.banks){
      const label=station.fi+' '+b.labels
      const pose=()=>plan.local([j.person.x,j.person.y,j.person.z])
      function go(x:number,z:number){
        const [u,,v]=pose(),n=Math.ceil(Math.hypot(u-x,v-z)*hz/1.5)
        for(let k=1;k<=n;k++){
          const [a,,c]=plan.world([u+(x-u)*k/n,0,v+(z-v)*k/n])
          assert.ok(j.move(j.person,a-j.person.x,c-j.person.z),label+' blocked at '+pose()+' towards '+[x,z])
        }
      }
      // The panes beside a door at the end of the hall are solid, so walk up to it from inside.
      function inside(d:typeof b.doors[number]){
        return d.du?d.u-d.du:Math.abs(d.u-b.lift)<1.4?b.lift-2:d.u
      }
      for(const door of b.doors){
        j.start({mode:'walk',index:i+1,direction:0,time,entrance:door.id})
        go(pose()[0],.9)
        go(b.x-b.sign,.9)
        go(b.end+b.sign,.9)
        assert.ok(Math.abs(pose()[1]-b.h)<.001,label)
        go(b.end+b.sign,2.4)
        const aisle=inside(door)
        go(aisle,2.4)
        go(aisle,door.v-2*door.dv)
        go(door.u,door.v-2*door.dv)
        go(door.u,door.v)
        if(door.side){
          const [x,,z]=plan.world([door.u+1.9,b.h,door.v])
          assert.equal(j.move(j.person,x-j.person.x,z-j.person.z),false,'glass beside '+door.label)
          assert.ok(Math.abs(pose()[0]-door.u)<1.4)
        }
        assert.ok(Math.abs(pose()[1]-b.h)<.001,label)
        go(door.u,door.v-2*door.dv)
        go(aisle,door.v-2*door.dv)
        go(aisle,2.4)
        go(b.end+b.sign,2.4)
        go(b.end+b.sign,.9)
        go(b.x-b.sign,.9)
        assert.ok(Math.abs(pose()[1])<.001,label)
      }
      const approach=b.sign<0?Math.max(b.x+1,b.lift+1.6):Math.min(b.x-1,b.lift-1.6)
      go(approach,.9)
      go(approach,-1.35)
      go(b.lift,-1.35)
      for(const target of [b.h,0]){
        assert.ok(j.lift(true)?.handled,label)
        for(let k=0;k<6*hz;k++){j.advance(1/hz,{});rooms.update(1/hz)}
        assert.ok(Math.abs(pose()[1]-target)<.001,label)
        const exit=b.lift+b.sign*1.6
        go(exit,-1.35)
        if(target!==0)for(const d of b.doors){
          const aisle=inside(d)
          go(exit,-2.62)
          go(aisle,-2.62)
          go(aisle,d.v-2*d.dv)
          go(d.u,d.v-2*d.dv)
          go(d.u,d.v)
          go(d.u+d.du*2.7,d.v+d.dv*2.7)
          assert.ok(Math.abs(pose()[1]-b.h)<.001,label)
          go(d.u,d.v)
          go(d.u,d.v-2*d.dv)
          go(aisle,d.v-2*d.dv)
          go(aisle,-2.62)
          go(exit,-2.62)
          go(exit,-1.35)
        }
        go(b.lift,-1.35)
      }
      go(approach,-1.35)
    }
  }
  rooms.dispose()
  structures.dispose()
})


// The entrances of the packed city in station coordinates, on straight platforms.
const doorsAt:Record<string,[id:string,label:string,u:number,h:number,v:number][]>={
  '1000112':[['n418089921','A',-34.77,4.8,-5.56]],
  '1000113':[['n1989398520','D',16.42,5.3,-.74],['n1989398521','C',66.34,5.3,-9.84],
    ['n1989398522','A',171.56,5.3,-2.98],['n4733703150','B',144.52,5.3,-12.23]],
  '1000114':[['n3215374582','A',-29.66,-5.95,-1.47],['n4660514998','B',164.33,3.55,-.24]],
  '1000115':[['n418035072','B',-31.09,8.7,-.18],['n559697857','A',166.43,7.9,10.11]],
  '1000116':[['n4733502539','A',-7.97,5,3.93],['n1074855849','B',-30.32,5,-.09],['n1074854670','C',162.62,6.5,.2]],
  '1000117':[['n1102720649','C',16.64,6.2,1.39],['n583918312','A',179.97,6.5,-1.34],['n583964157','B',159.21,-1.8,-11.58]],
}
const stationsNamed=(...ids:string[]):Station[]=>ids.map(id=>({id,fi:id,sv:id,
  platform:[[0,0,5],[135,0,5],[135,0,-5],[0,0,-5]],
  entrances:doorsAt[id].map(([entrance,label,x,y,z])=>({id:entrance,label,x,y,z,landing:[x,0,0]}))}))
test('no way round the doors of the glass halls from Myllypuro and Puotila to the ends of the line',()=>{
  const halls=createMellunmakiStations(stationsNamed('1000112','1000113','1000114'))
  const branch={stations:stationsNamed('1000114','1000115','1000116','1000117')} as MetroData
  const doors=[...halls.doors,...easternScenery('vuosaari',branch,[],[],true).doors]
  assert.equal(doors.length,15)
  for(const door of doors){
    const {threshold,contact}=door,{point:[x,y,z],outward}=threshold,s=Math.sin(outward),c=Math.cos(outward)
    let left=0
    for(let lateral=-5;lateral<=5;lateral+=.1)for(const turn of [-.7,0,.7]){
      let at:Point=[x+lateral*c-1.2*s,y,z+lateral*s+1.2*c]
      if(contact.floor(at,at[0],at[2])!==y)continue
      for(let n=0;n<60;n++){
        const u=at[0]+.05*Math.sin(outward+turn),w=at[2]-.05*Math.cos(outward+turn),level=contact.floor(at,u,w)
        if(level===undefined||contact.obstructed(at,[u,level,w]))break
        const from=at
        at=[u,level,w]
        if(crossedStreetPortal(threshold,from,at,false)){
          left++
          assert.notEqual(door.streetMove?.(from,u,w),false,'glass stops whoever leaves by '+door.entrance)
          break
        }
        assert.ok((at[0]-x)*s-(at[2]-z)*c<.1,'outside '+door.entrance+' without leaving, '+lateral.toFixed(1)+' m from the middle')
      }
    }
    assert.ok(left>20,door.entrance+' lets people out')
    const [u,h,w]=door.streetStart!
    assert.equal(typeof door.streetMove?.([u,h,w],u,w),'number')
  }
  halls.dispose()
})

test('branch soil never takes a base cell or mutates bounds',()=>{
  const base={cells:['39_-39'],bounds:[0,-7488,7680,2496] as [number,number,number,number]}
  const bytes=new ArrayBuffer(16)
  const {meta,scopedTileBytes}=mellunmakiSurroundings(base,{version:1,cells:['39_-39','48_-42']},()=>bytes)
  assert.deepEqual(meta.cells,['39_-39','48_-42'])
  assert.deepEqual(meta.bounds,[0,-8064,9408,2496])
  assert.deepEqual(base.bounds,[0,-7488,7680,2496])
  assert.equal(scopedTileBytes('39_-39'),undefined)
  assert.equal(scopedTileBytes('48_-42'),bytes)
  assert.throws(()=>mellunmakiSurroundings(base,{version:1,cells:['../../city']},()=>bytes))
})

const ground='.local/ground'
test('branch cells hydrate and support native street surfaces',{skip:!existsSync(ground+'/surroundings.json')},()=>{
  const manifest:unknown=JSON.parse(readFileSync(ground+'/surroundings.json','utf8'))
  const {meta,scopedTileBytes}=mellunmakiSurroundings({cells:[] as string[]},manifest,key=>
    Uint8Array.from(readFileSync(ground+'/tiles/'+key+'.rc')).buffer)
  let buildings=0,paving=0
  for(const key of meta.cells){
    const tile=hydrate(JSON.parse(gunzipSync(new Uint8Array(scopedTileBytes(key)!)).toString()))
    assert.equal(tile.key,key)
    assert.ok(Number.isFinite(localSurface(tile,tile.x+96,tile.z+96).y))
    buildings+=tile.buildings.length
    paving+=tile.ground.filter(v=>v===6||v===7).length
  }
  assert.ok(buildings>0&&paving>0)
})

for(const hz of [15,60])test('physical branch boarding and alighting at '+hz+' Hz',{skip:!existsSync(path)},()=>{
  const data:MetroData=JSON.parse(readFileSync(path,'utf8'))
  const rooms=createMellunmakiStations(data.stations,'local-test')
  const service={...metroService(data),throughService:true}
  const j=new MetroJourney(service,rooms.obstacles,undefined,rooms.walks)
  for(const direction of [0,1] as const){
    const route=service.routes[direction]
    for(const index of direction?[0,1]:[1,2]){
      j.start({mode:'walk',index,direction,time:8*3600})
      assert.ok(j.wait(direction))
      const f=j.frames(direction).find(frame=>frame.stop===index&&frame.doors>.94)
      assert.ok(f)
      const geometry=stockGeometry(j.stockFor(f))
      for(let n=0;n<geometry.doors.length;n++){
        const frame=m300DoorFrame(route,f.s,n,route.stops[index].side,f.doors,geometry)!
        const foot=frame.sill.clone().addScaledVector(frame.out,.88)
        Object.assign(j.person,{x:foot.x,y:route.stations[index].platform[0][1],z:foot.z})
        assert.ok(j.canBoard(),route.stations[index].fi+' door '+n)
      }
      assert.ok(j.board())
      for(let k=0;k<240*hz&&(j.train?.stop!==index+1||!j.canAlight());k++)j.advance(1/hz,{})
      assert.equal(j.train?.stop,index+1)
      assert.ok(j.alight())
      for(let k=0;k<4*hz;k++)j.advance(1/hz,{})
      assert.ok(j.walking)
      assert.equal(j.station.id,route.stations[index+1].id)
    }
  }
  rooms.dispose()
})

test('covered approaches cut rendered faces and retain packed city contact',{
  skip:![path,ground+'/tiles/40_-39.rc','.local/geometry20/tiles/38_-32.rc'].every(p=>existsSync(p)),
},async()=>{
  const data:MetroData=JSON.parse(readFileSync(path,'utf8'))
  const rooms=createMellunmakiStations(data.stations,'15-0',data.directions)
  const registry=new StreetPortals(rooms.doors,new Set(rooms.walks.keys()),new Set(['15-0']))
  const fragment=registry.components[0].nearTerrainFragment!
  assert.equal(fragment(0,0,192),'')
  for(const [root,key,id] of [[ground,'40_-39','bw8041408'],['.local/geometry20','38_-32','bw666255535']]){
    const raw=hydrate(JSON.parse(gunzipSync(readFileSync(root+'/tiles/'+key+'.rc')).toString()))
    assert.match(fragment(raw.x,raw.z,192),/discard/)
    const tile=await registry.fitTile(raw)
    assert.equal(tile.h,raw.h)
    assert.equal(tile.blocked,raw.blocked)
    assert.equal(tile.walls,raw.walls)
    const source=raw.buildings.find(b=>b.id===id)!,fitted=tile.buildings.find(b=>b.id===id)!
    assert.equal(fitted.tri,source.tri)
    assert.notEqual(fitted.renderTri,source.renderTri)
    assert.ok(fitted.renderTri?.length&&fitted.renderTri.every(Number.isFinite))
  }
  rooms.dispose()
})

test('Eviction preserves the moving lift and a cold walking checkpoint',{skip:!existsSync(path)},()=>{
  const data:MetroData=JSON.parse(readFileSync(path,'utf8'))
  const rooms=createMellunmakiStations(data.stations,'15-0',data.directions,true)
  const registry=new StreetPortals(rooms.doors,new Set(rooms.walks.keys()),new Set(['15-0']))
  const station=data.stations[1],plan=stationPlan(station),bank=plan.banks[0]
  const door=registry.componentsAt(station.id)[0]
  const away={x:0,z:0},at={x:door.threshold.point[0],z:door.threshold.point[2]}
  const service=metroService(data)
  const j=new MetroJourney(service,rooms.obstacles,undefined,rooms.walks)
  j.start({mode:'walk',index:1,direction:0,time:28800,entrance:door.entrance})
  const [cx,,cz]=plan.world([plan.length/2,0,0])
  const between={x:cx+500,z:cz}
  registry.updateInteriors(between,j.clock)
  assert.equal(door.group.children.length,0)
  registry.updateInteriors(at,j.clock)
  assert.ok(door.group.children.length)
  const first=door.group.children[0]
  registry.updateInteriors(between,j.clock)
  assert.equal(door.group.children[0],first)
  const save=j.save()
  assert.ok(save)
  const [x,y,z]=plan.world([bank.lift,0,-1.35])
  Object.assign(j.person,{x,y,z})
  assert.ok(j.lift(true)?.handled)
  j.advance(1/15,{})
  registry.updateInteriors(away,j.clock)
  assert.equal(door.group.children.length,0)
  assert.equal(j.save(),null)
  for(let i=0;i<90;i++)j.advance(1/15,{})
  assert.ok(Math.abs(j.person.y-y-bank.h)<.001)
  registry.updateInteriors(at,j.clock)
  assert.equal(door.contact.floor([x,j.person.y,z],x,z),j.person.y)
  assert.equal(j.save(),null)
  registry.updateInteriors(away,j.clock)
  const resumed=new MetroJourney(service,rooms.obstacles,undefined,rooms.walks)
  assert.ok(resumed.restore(save))
  assert.deepEqual(resumed.person,save.person)
  assert.equal(door.group.children.length,0)
  registry.updateInteriors(resumed.person,resumed.clock)
  assert.ok(door.group.children.length)
  rooms.dispose()
})

test('eastern track spans release distant buffers and rebuild rails, bridge piers and covered ways',async()=>{
  const {Group,Mesh}=await import('three')
  const {branchTracks}=await import('../web/stations/metro/vuosaari/scene.js')
  const layer=new Group()
  const update=branchTracks([{id:0,points:[[0,0,10,0],[6000,6000,10,0]],stops:[],corridorSections:[
    {fromS:0,toS:600,kind:'bridge'},{fromS:600,toS:960,kind:'covered'},{fromS:960,toS:6000,kind:'open'},
  ]}],layer,true,true)
  const snapshot=()=>{
    const ranges:number[][]=[]
    layer.traverse(m=>{
      if(!(m instanceof Mesh))return
      m.geometry.computeBoundingBox()
      const {min,max}=m.geometry.boundingBox
      ranges.push([min.x,max.x,min.y,max.y,m.geometry.index.count])
    })
    return ranges
  }
  update({x:-5000,z:0})
  assert.deepEqual(snapshot(),[])
  update({x:0,z:0})
  const first=snapshot()
  assert.ok(first.some(r=>r[2]<0)&&first.some(r=>r[3]>14))
  assert.ok(first.every(r=>r[1]<1800))
  let released=0
  layer.traverse(m=>{if(m instanceof Mesh)m.geometry.addEventListener('dispose',()=>released++)})
  update({x:6000,z:0})
  assert.equal(released,first.length)
  assert.ok(snapshot().some(r=>r[1]===6000))
  update({x:0,z:0})
  assert.deepEqual(snapshot(),first)
})
