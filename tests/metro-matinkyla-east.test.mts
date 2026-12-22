import {itinerary} from './fixtures/matinkyla-route.mjs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {DoubleSide,Raycaster,Vector3} from 'three'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {advanceWalkSupport} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {buildingKit} from '../web/town/buildings/index.js'
import {fitMatinkylaTile,matinkylaTerrainCut,matinkylaRoom} from '../web/stations/metro/matinkyla/room.js'
import {eastDoors,eastHall,eastWorld} from '../web/stations/metro/matinkyla/east.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {metroService} from '../web/travel/metro/service.js'
import {stationFrame} from '../web/stations/parts/platforms/frame.js'
import {westernTracks} from '../web/scene/west-extension.js'
import {westWorld} from '../web/stations/metro/matinkyla/west.js'
import {archivedTrunk} from './fixtures/metro-trunk.mjs'
import {platformModels} from './fixtures/metro-geometry.mjs'
import type {Point} from '../web/stations/parts/platforms/frame.js'

type Target=[number,number]
function journey(hz:number,start:Target){
  const room=eastHall('light'),{contact}=room.walk
  const walker=new StationWalkSurface(contact,{x:0,z:0})
  const [x,y,z]=eastWorld([start[0],-20,start[1]])
  const p={x,y,z,bearing:0,pitch:0},at=():Point=>[p.x,p.y,p.z]
  room.update(0)
  room.group.updateMatrixWorld()
  function go(...points:Target[]){
    for(const [u,v] of points){
      const [x,,z]=eastWorld([u,0,v])
      const steps=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.6)
      for(let i=steps;i>0;i--){
        assert.ok(walker.move(p,(x-p.x)/i,(z-p.z)/i),'blocked towards '+[u,v]+' at '+at())
        assert.ok(room.walk.contains(at()))
      }
      const ray=new Raycaster(new Vector3(p.x,p.y+.18,p.z),new Vector3(0,1,0),0,1.9)
      assert.equal(ray.intersectObject(room.group,true).length,0,'headroom at '+[u,v])
    }
  }
  function ride(height:number){
    assert.ok(contact.interaction!(at(),true)?.handled)
    for(let i=0;i<21*hz;i++){
      const before=p.y
      advanceWalkSupport(contact,p,1/hz)
      assert.ok(Math.abs(before-p.y)<2.6/hz)
      if(i===hz)assert.ok(contact.obstructed(at(),[p.x+2,p.y,p.z]))
    }
    assert.equal(p.y,height)
  }
  function carry(direction:number){
    const speed=contact.carry!(at())!
    assert.ok(speed.x*direction>.45)
  }
  return {go,ride,carry,p,room}
}

for(const hz of [15,60]){
  test('Iso Omena escalators, A, terminal C and B return at '+hz+' Hz',()=>{
    const {go,carry,p,room}=journey(hz,[2.8,3])
    go([20,3]);carry(1)
    go([53.2,3]);assert.equal(p.y,-1.5)
    go([53.2,-33],[49,-41]);assert.equal(p.y,8.53)
    go([39.3,-38],[39.3,-7.5],[39.3,-38],[49,-42],[46.5,-66],[0,-66],[-44,-66],[-66,-73.8])
    go([-44,-66],[47,-66.5],[55,-65.6]);carry(1)
    go([63,-65.6],[63,-71.8]);assert.equal(p.y,12.92)
    go([63,-67.4],[55,-67.4]);carry(-1)
    go([47,-67.4],[49,-42],[51.4,-32],[51.4,1.2],[20,1.2]);carry(-1)
    go([2.8,1.2]);assert.equal(p.y,-20)
    room.dispose()
  })
  for(const v of [-3.6,-1.3])test('Direct lift '+v+' and B transfer both ways at '+hz+' Hz',()=>{
    const {go,ride,room}=journey(hz,[2.6,v])
    go([46.7,v]);ride(8.53)
    go([49,v],[49,-42],[46.5,-71.3],[57.5,-71.3]);ride(12.92)
    go([63.6,-71.3],[57.5,-71.3]);ride(8.53)
    go([46.5,-71.3],[49,-42],[49,v],[46.7,v]);ride(-20)
    go([2.6,v])
    room.dispose()
  })
}

test('Jambs, missing lift, bank dividers and wrong levels reject entry',()=>{
  const room=eastHall('light'),{contact}=room.walk
  for(const [u,y,v] of [[40.4,8.53,-6.9],[64.4,12.92,-74],[-68,8.53,-71],
    [13,-20,2.1],[10,-20,2.1],[53.2,-1.5,-15],[46.7,8.53,-3.6],[46.7,-1.5,-1.3],[0,-20,0]]){
    const p=eastWorld([u,y,v])
    assert.equal(contact.floor(p,p[0],p[2]),undefined,[u,y,v].join())
    assert.equal(room.walk.contains(p),false)
  }
  assert.ok(contact.obstructed(eastWorld([47.95,8.53,-3.6]),eastWorld([47.8,8.53,-3.6])))
  room.dispose()
})

const city=process.env.MATINKYLA_CITY
test('Packed terrain and building outlines at A, B and C without street decks',{skip:!city},()=>{
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),{bridges:[],platforms:[]})
  for(const key of ['-60_5','-61_5']){
    const tile=hydrate(JSON.parse(gunzipSync(readFileSync(city+'/tiles/'+key+'.rc')).toString()))
    ground.tiles.set(tile.key,tile)
  }
  for(const [x,z,y,a,b] of [[-11433.003,1076.267,12.56,-11426.737,1094.196],
    [-11434.367,1006.526,12.92,-11427.867,998.842],[-11556.279,1054.7,8.53,-11567.971,1053.884]]){
    const door=ground.surface(x,z)
    assert.equal(door.blocked,true)
    assert.ok(Math.abs(door.y-y)<.001)
    assert.equal(ground.surface(a,b).blocked,false)
  }
})

for(const hz of [15,60])test('Moving belts carry a standing rider onto each landing at '+hz+' Hz',()=>{
  const room=eastHall('light'),walker=new StationWalkSurface(room.walk.contact,{x:0,z:0})
  for(const [u,y,v,a,b,h] of [
    [9.7,-20,3,50.3,3,-1.5],[50.2,-1.5,1.2,9.6,1.2,-20],
    [53.2,-1.5,-3.65,53.2,-26.4,8.53],[51.4,8.53,-26.3,51.4,-3.55,-1.5],
    [51.9,8.53,-65.6,61.9,-65.6,12.92],[61.8,12.92,-67.4,51.8,-67.4,8.53],
  ]){
    const [x,,z]=eastWorld([u,y,v]),[tx,,tz]=eastWorld([a,h,b])
    const p={x,y,z,bearing:0,pitch:0}
    for(let i=0;i<80*hz&&room.walk.contact.carry!([p.x,p.y,p.z]);i++)walker.step(p,{},1/hz)
    assert.ok(Math.hypot(p.x-tx,p.z-tz)<.05)
    assert.ok(Math.abs(p.y-h)<.001)
    assert.ok(room.walk.contains([p.x,p.y,p.z]))
  }
  room.dispose()
})

test('East contact meets the skewed supplement edge and leaves the rest of the island alone',()=>{
  const room=eastHall('light')
  const {contact,contains}=room.walk
  for(const t of [.15,.3,.5,.75]){
    const x=-11466.9963+6.4531*t,z=1091.1284+12.4704*t
    assert.equal(contact.floor([x,-20,z],x,z),-20)
    assert.ok(contains([x,-20,z]))
  }
  assert.equal(contains([-11544.699,-20,1131.155]),false)
  assert.equal(contains([-11460.5432,-20,1103.5988]),false)
  assert.equal(contains([-11466.9963,-20,1091.1284]),false)
  room.dispose()
})

async function fittedGround(){
  const read=(file:string)=>JSON.parse(gunzipSync(readFileSync(city+'/'+file)).toString())
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),read('paths.rc'))
  for(const key of ['-60_5','-61_5','-61_6','-61_4','-60_4']){
    const tile=hydrate(read('tiles/'+key+'.rc'))
    const fitted=await fitMatinkylaTile(tile)
    assert.equal(fitted.h,tile.h)
    ground.tiles.set(tile.key,fitted)
  }
  return ground
}

test('Iso Omena keeps its jambs and lintels and admits walkers at all three doors',{skip:!city},async t=>{
  const ground=await fittedGround()
  const kit=buildingKit({})
  const mesh=kit.build(ground.tiles.get('-61_4')!,new Set())!
  mesh.material.side=DoubleSide
  const room=matinkylaRoom([{id:'2000106',fi:'Matinkylä',sv:'Mattby',platform:[],entrances:[]}],'light')
  t.after(()=>{room.dispose();mesh.geometry.dispose();mesh.material.dispose()})
  assert.equal(ground.surface(-11433.003,1076.267).blocked,true)
  const [a,,b]=eastWorld([49,8.53,-20])
  const [c,,d]=eastWorld([49,8.53,-7])
  const sight=new Raycaster(new Vector3(a,10,b),new Vector3(c-a,0,d-b).normalize(),0,13)
  assert.equal(sight.intersectObject(mesh).length,0,'mall shell across the lift corridor')
  assert.equal(matinkylaTerrainCut(0,0,192),'')
  for(const {at,entrance:{id,y},point} of eastDoors){
    for(const side of [-2,-1,0,1,point.label==='A'?1.32:2]){
      const [x,z]=at(side,-1)
      for(const h of [.3,1.6,2.3,3]){
        const ray=new Raycaster(new Vector3(x,y+h,z),
          new Vector3(Math.sin(point.bearing),0,-Math.cos(point.bearing)),0,2)
        assert.equal(ray.intersectObject(mesh).length>0,Math.abs(side)>1||h>2.65,[id,side,h].join())
      }
      if(point.label==='A'){
        assert.ok(ground.surface(...at(side,2)).y>12)
        continue
      }
      const p=ground.surface(...at(side,2))
      const [a,b]=at(side,-.25)
      assert.equal(ground.move(p,a-p.x,b-p.z),Math.abs(side)<1.5)
      if(Math.abs(side)>1)continue
      const [u,v]=at(side,.65),[r,s]=at(side,.35)
      assert.equal(room.crossing([u,y,v],{x:r,y,z:s},true)?.id,id)
      assert.equal(room.crossing([r,y,s],{x:u,y,z:v},false)?.id,id)
      assert.equal(room.walk.contact.floor([r,y,s],u,v),y)
      assert.ok(Math.abs(ground.surface(u,v).y-y)<.15)
    }
  }
})

const inner=process.env.METRO_WEST_FILE,outer=process.env.METRO_KIVEN_FILE
test('Matinkylä through M1, street walk and physical reboarding',{skip:!city||!inner||!outer},async t=>{
  const ground=await fittedGround(),trunk=await archivedTrunk()
  const bytes=(file:string)=>Uint8Array.from(readFileSync(file)).buffer
  const data={...trunk,...await westernTracks(trunk,bytes(inner!),bytes(outer!))}
  const station=data.stations.find(s=>s.id==='2000106')!
  const room=matinkylaRoom(data.stations,'light')
  const island=platformModels([station],'light',false,data.stations,new Map([[room.station,[]]]))
  t.after(()=>{room.dispose();island.dispose()})
  const service=metroService(data),frame=stationFrame(station)
  for(const direction of [0,1] as const)for(const hz of [15,60])for(const point of room.points)
    for(const lift of [true,false])await t.test([direction,hz,point.label,lift?'lift':'belt'].join(' '),()=>{
      const j=new MetroJourney(service,island.obstacles,undefined,new Map([[room.station,room.walk]]))
      const index=service.routes[direction].stations.findIndex(s=>s.id===room.station)
      function arrive(stop:number){
        const id=service.routes[direction].stations[stop].id,run=j.train!.run.id
        for(let i=0;i<240*hz;i++){
          j.advance(1/hz,{})
          if(j.station.id===id&&j.canAlight())break
        }
        assert.equal(j.station.id,id)
        assert.equal(j.train!.run.id,run)
        assert.ok(j.canAlight())
      }
      j.start({mode:'ride',direction,index:index-1,time:43200,line:'M1'})
      arrive(index)
      const train=j.train!.run.id
      assert.ok(j.alight())
      for(let i=0;i<5*hz&&!j.walking;i++)j.advance(1/hz,{})
      assert.ok(j.walking)
      const p=j.person,door={...p},at=():Point=>[p.x,p.y,p.z]
      const east=point.label==='A'||point.label==='B'||point.label==='C',world=east?eastWorld:westWorld
      const side=direction?-4:4,near=east?frame.length-3:3
      let inside=true
      function walk(x:number,z:number){
        const steps=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/1.6)
        for(let i=steps;i>0;i--){
          const from=at(),dx=(x-p.x)/i,dz=(z-p.z)/i
          assert.ok(inside?j.move(p,dx,dz):ground.move(p,dx,dz),JSON.stringify({from,x,z,inside}))
          const hit=room.crossing(from,p,!inside)
          if(hit){
            assert.equal(hit.id,point.entrance)
            if(inside){
              const street=ground.surface(p.x,p.z,p.y)
              assert.ok(!street.blocked&&Math.abs(street.y-p.y)<.15)
            }else j.start({mode:'walk',direction:0,index:service.routes[0].stations.indexOf(station),
              time:j.clock,entrance:hit.id},{person:p,velocity:{x:0,z:0}})
            inside=!inside
          }
          if(inside)j.advance(1/hz,{})
        }
      }
      function deck(x:number){
        const [a,,b]=frame.world([x,0,side])
        walk(a,b)
      }
      function hall(out:boolean){
        const legs=itinerary(point.label,lift,out,direction?-1.3:-3.6)
        for(const leg of out?legs:legs.reverse()){
          if(typeof leg==='number'){
            assert.ok(j.lift(true)?.handled,JSON.stringify(at()))
            for(let i=0;i<hz*21;i++)j.advance(1/hz,{})
            assert.equal(p.y,leg)
          }else{
            const [x,,z]=world([leg[0],0,leg[1]])
            walk(x,z)
          }
        }
      }
      const [x]=frame.local(at())
      deck(x);deck(near);hall(true)
      const dx=Math.sin(point.bearing),dz=-Math.cos(point.bearing)
      walk(point.x+dx*2,point.z+dz*2)
      assert.equal(inside,false)
      walk(point.x-dx*.35,point.z-dz*.35)
      assert.ok(inside)
      hall(false);deck(near);deck(x);walk(door.x,door.z)
      assert.ok(j.wait(direction))
      assert.ok(j.board())
      assert.notEqual(j.train!.run.id,train)
      assert.equal(j.direction,direction)
      for(let i=0;i<5*hz&&j.crossing;i++)j.advance(1/hz,{})
      assert.equal(j.mode,'ride')
      assert.equal(j.crossing,undefined)
      arrive(index+1)
    })
})
