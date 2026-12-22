import {approach,geometry,geometryDir,platformModels,walkingRoom,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {harbourLiftCentre,harbourLiftDoors,harbourLiftFlare} from '../web/stations/metro/ruoholahti/lifts.js'
import {boreDrawPlan} from '../web/stations/tunnel/index.js'
import {ruoholahtiWestPublic} from '../web/stations/metro/admission/native-ruoholahti-area.js'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import test from 'node:test'
import {Raycaster,Vector3} from 'three'
import {hydrate} from '../web/town/ground/spatial.js'
import {crossedStreetPortal,StreetPortals,type StreetThreshold} from '../web/stations/parts/access/street-portal.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {createRuoholahtiStreet,harbourA,harbourB,harbourFlight as F,harbourHallPoint as H,
  harbourLaneCenters,harbourTravel as R,foot,upper} from '../web/stations/metro/ruoholahti/street.js'
import {stationFrame,type Point,type Station} from '../web/stations/parts/platforms/frame.js'

const station:Station={id:'1000101',fi:'Ruoholahti',sv:'Gräsviken',entrances:[],platform:[
  [-1741.528,-22,761.0298],[-1617.8555,-22,752.0243],[-1619.9719,-22,724.5491],[-1743.6898,-22,732.9086],
]}
const at=(t:StreetThreshold,d:number):Point=>[t.point[0]+Math.sin(t.outward)*d,t.point[1],t.point[2]-Math.cos(t.outward)*d]
const pose=(p:Point)=>({x:p[0],y:p[1],z:p[2],bearing:0,pitch:.14})

for(const quality of ['light','high'] as const)for(const hz of [15,60]){
  test(`Ruoholahti shared hall and old deck, each way with ${quality} ${hz} Hz`,()=>{
    const {doors,join}=createRuoholahtiStreet(quality,station)
    const r=new StreetPortals(doors,new Set([station.id]),new Set(['12-0']))
    assert.equal(r.componentsAt(station.id).length,1)
    try{
      for(const [index,door] of doors.entries())for(const reverse of [false,true]){
        const {threshold:t}=door,d=reverse?-.9:.9
        const a=[at(t,.94),at(t,-.58),index?H(-14.17,4.2):H(-16.09,-.7),H(-14.10,-.66),H(-11,-.57),F(-5.83,d),F(-1.15,d),
          ...Array.from({length:Math.ceil(R/1.8)+1},(_,j)=>F(Math.min(j*1.8,R),d)),F(R+1.04,d),join]
        if(reverse)a.reverse()
        const walker=new StationWalkSurface(door.contact,{x:0,z:0}),p=pose(a[0]),dt=1/hz
        let n=0
        for(const q of a.slice(1))for(let i=0;i<hz*14;i++){
          const dx=q[0]-p.x,dz=q[2]-p.z,len=Math.hypot(dx,dz)
          if(len<.109&&Math.abs(p.y-q[1])<.15)break
          assert(i<hz*14-1,JSON.stringify({door:door.label,p,q,reverse}))
          p.bearing=Math.atan2(dx,-dz)
          door.update(dt*n++)
          const previous={...p}
          walker.step(p,{forward:Math.min(1,Math.max(.36,len/.32))},dt)
          assert.equal(p.pitch,previous.pitch)
          assert.equal(p.bearing,previous.bearing)
          assert.ok(Math.hypot(p.x-previous.x,p.z-previous.z)<.211)
          assert.ok(Math.abs(p.y-previous.y)<.143)
        }
        assert(n>400)
      }
    }finally{doors[0].dispose()}
  })
}

test('Shared portal is exact at A and B and owns only the current oriented bank',()=>{
  const {doors,probe,join}=createRuoholahtiStreet('light',station),[a,b]=doors
  try{
    assert.equal(a.group,b.group);assert.equal(a.contact,b.contact)
    assert(Math.hypot(harbourA.point[0]+1769.115,harbourA.point[2]-745.936)<.045)
    assert(Math.hypot(harbourB.point[0]+1765.331,harbourB.point[2]-752.849)<.045)
    for(const {threshold:t} of doors){
      assert(crossedStreetPortal(t,at(t,.2),at(t,-.2),true))
      assert(crossedStreetPortal(t,at(t,-.2),at(t,.2),false))
      const [x,y,z]=at(t,.2);assert(!crossedStreetPortal(t,[x,y+2,z],at(t,-.2),true))
      assert(!crossedStreetPortal(t,at(t,2),at(t,-2),true))
    }
    assert(Math.abs(R-59.0043)<.025)
    for(const s of [.002,.011,1.07,4.3,R*.49,R-1.26,R-.03])for(const d of harbourLaneCenters){
      const p=F(s,d);assert(a.contains(p))
      for(const t of [0,.19,.44,.78]){
        a.update(t)
        assert(Math.abs(probe.renderedFloor(p,p[0],p[2])!-p[1])<.205)
        assert(Math.abs(a.contact.floor(p,p[0],p[2])!-p[1])<.007)
      }
    }
    const head=[...upper] as Point;head[1]+=3.35
    assert.equal(a.contact.floor(head,head[0],head[2]),undefined)
    const outside=F(R+4.20,3.17)
    assert.equal(a.contact.floor(outside,outside[0],outside[2]),undefined)
    const crop=a.stationRoomCut!()
    assert(crop.some(n=>n.distanceToPoint(new Vector3(...join))>=0))
    assert(crop.every(n=>n.distanceToPoint(new Vector3(foot[0],foot[1]+1.72,foot[2]))<0))
  }finally{a.dispose()}
})

test('The first covered flight has clear headroom but an opaque roof below the road',()=>{
  const {doors:[a]}=createRuoholahtiStreet('high',station)
  try{
    a.group.updateMatrixWorld(true)
    for(const s of [6.49,6.62,7.26,8.05,9.41,11.13,13.04,15.62])for(const d of harbourLaneCenters){
      const [x,y,z]=F(s,d)
      const top=new Raycaster(new Vector3(x,y+.88,z),new Vector3(0,1,0)).intersectObject(a.group,true)[0]?.point.y
      assert(top!==undefined&&top>=y+2.16&&top<upper[1]-.14,JSON.stringify({s,d,y,top}))
    }
  }finally{a.dispose()}
})

const raw=process.env.RUOHOLAHTI_TILE
test('Only the exact lower office shell is cut; source and roof keep their identity',{skip:!raw},async()=>{
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(raw!)).toString('utf8')))
  const {doors:[a]}=createRuoholahtiStreet('light',station)
  try{
    const changed=await a.fitTile!(tile),source=tile.buildings.find(v=>v.id==='b745638')!,updated=changed.buildings.find(v=>v.id===source.id)!
    assert.equal(updated.tri,source.tri)
    assert.equal(updated.top,source.top)
    assert.equal(updated.rings,source.rings)
    assert(updated.renderSource!.includes(8)&&updated.renderSource!.includes(9))
    assert(updated.renderTri!.length>updated.tri.length)
    assert.equal(changed.buildings.filter((v,i)=>v!==tile.buildings[i]).length,1)
    await assert.rejects(()=>a.fitTile!({...tile,buildings:tile.buildings.map(b=>b===source?{...b,tri:b.tri.map((v,i)=>i===0?v+1:v)}:b)}),/revision changed/)
  }finally{a.dispose()}
})

test('Both rail tunnels start beyond the lift doors and meet the 135 m platform', {skip:!geometryDir},()=>{
  const {data}=geometry(['-10_3'])
  const plans=boreDrawPlan(data.directions,data.stations),frame=stationFrame(data.stations.find(s=>s.id===station.id)!)
  for(const dir of [0,1]){
    const rail=plans.find(p=>p.hall===station.id&&p.direction===dir&&(dir?p.exit:p.entry))
    const end=dir?rail?.exit:rail?.entry
    assert(end)
    const x=frame.length-135
    const [a,y,b]=frame.world([x,0,frame.half(x)*(dir?-1:1)])
    const [u,h,v]=end.point(1.1,0)
    assert(Math.hypot(u-a,h-y,v-b)<.01)
  }
})

for(const quality of ['light','high'] as const)test(`Off-centre walks use both lifts, turn back on the escalators and reach both galleries (${quality})`,{skip:!geometryDir},async()=>{
  const city=geometry(['-10_3'])
  const doors=withStationCanvas(()=>ruoholahtiWestPublic.build(quality,city.data.stations,{vuorikatuCover:true}))
  const [a]=doors
  const packed=city.data.stations.find(s=>s.id===a.station)!
  const cuts=[a.stationRoomCut!(),...a.additionalStationRoomCuts!()]
  const room=platformModels([packed],quality,false,city.data.stations,new Map([[packed.id,cuts]]))
  const frame=stationFrame(packed)
  const deck=(u:number,v:number)=>{const [x,,z]=frame.world([u,0,v]);return [x,z] as const}
  const at=(s:number,d:number)=>{const [x,,z]=H(s,d);return [x,z] as const}
  const stair=(s:number,d:number)=>{const [x,,z]=F(s,d);return [x,z] as const}
  try{
    const middle=frame.local(F(R,harbourLaneCenters[1]))
    assert(Math.abs(middle[2])<.1,`Middle escalator is ${middle[2]} m off the platform axis`)
    const left=H(3.21,2.95),right=F(3.21,-.9)
    const eye=new Vector3(left[0],left[1]+1.6,left[2]),across=new Vector3(right[0],eye.y,right[2]).sub(eye)
    const view=new Raycaster(eye,across.clone().normalize(),0,across.length())
    assert(!view.intersectObject(a.group,true).some(hit=>'material' in hit.object&&
      (hit.object.material as {transparent?:boolean}).transparent===false),'Open view over the hall rail')
    for(const lane of harbourLaneCenters){
      const [x,y,z]=F(R-13.5,lane)
      const ray=new Raycaster(new Vector3(x,y+.22,z),new Vector3(0,1,0),0,6)
      const roof=ray.intersectObjects([room.group,a.group],true)[0]
      assert(roof&&roof.point.y-y>2.08,'The gallery vault must leave the incline clear')
    }
    city.ground.tiles.set('-10_3',await a.fitTile!(city.ground.tiles.get('-10_3')!))
    const start=walkingRoom(city,doors,undefined,room.obstacles)
    const solid=([x,z]:readonly [number,number])=>room.obstacles.some(o=>Math.hypot(o.x-x,o.z-z)<o.radius+.25)
    const [[nearX,,nearZ],[farX,,farZ]]=harbourLiftFlare.map(([s,d])=>frame.local(H(s,d)))
    for(let t=0;t<=1;t+=.05){
      assert(solid(deck(.1+(nearX-.1)*t,nearZ-.4)),'Walk through the wall behind the lifts at '+t)
      assert(solid(deck(nearX+(farX-nearX)*t+.25,nearZ+(farZ-nearZ)*t-.3)),'Walk through the slanted lobby wall at '+t)
    }
    for(const [s,d,ds,dd] of [[-18.7,1.98,1,0],[-18.7,3.8,1,0],[-8,-6.2,0,1],[-16.1,7,0,-1]]){
      const [x,z]=at(s,d),[u,v]=at(s+ds*.05,d+dd*.05)
      const sidewalk=city.ground.surface(x,z)
      assert(!sidewalk.blocked&&!sidewalk.missing)
      const p=pose([x,sidewalk.y,z])
      for(let j=0;j<34;j++)if(!city.ground.move(p,u-x,v-z))break
      assert(!a.contains([p.x,p.y,p.z]),'Entering through glass or tile at '+[s,d])
    }
    const tickets=start(doors[1],.54)
    tickets.walk([approach(doors[1].threshold,-.81,.54),at(-13.91,5.25),at(-10.49,5.25)])
    tickets.resume()
    tickets.walk([at(-8.04,5.22),at(-8.04,.5),at(-14.18,-.34),approach(a.threshold,1.56,-.31)])
    assert.deepEqual(tickets.crossings,['in B','out A'])
    for(const i of [0,1] as const){
      const offset=i?.34:-.38,entry=doors[i],exit=doors[1-i]
      const path=(door:typeof a,v=offset)=>[approach(door.threshold,1.62,v),approach(door.threshold,-.68,v),
        at(-14.18,-.56),at(-10,-.62)]
      const down=start(entry,offset,i)
      const lane=i?-2.56:-1.04
      down.walk([...path(entry),stair(-5,.78),stair(-.52,.78),stair(4.1,.78),stair(-.82,.78)])
      assert(Math.abs(down.person.y-upper[1])<.001)
      down.walk([stair(R+1,.78),stair(R+5,0),stair(R+8,1)])
      assert.equal(down.person.y,foot[1])
      const side=i?-1:1,seat=deck(63,0)
      down.go(deck(60,0))
      for(let tick=0;tick<120;tick++){
        const {x,z,bearing}=down.person
        const turn=Math.atan2(seat[0]-x,z-seat[1])-bearing
        down.step({forward:Math.cos(turn),right:Math.sin(turn)})
      }
      const distance=Math.hypot(down.person.x-seat[0],down.person.z-seat[1])
      assert(distance>1.3&&distance<1.7,'Walk up to the tiled seat without passing through it')
      down.walk([deck(60,0),deck(60,side*11.4),deck(5,side*11.4),deck(-9,side*12.3)])
      down.resume()
      down.walk([deck(118,side*12.3),
        deck(65.4,side*12.3),deck(65.4,-side*12),deck(60,-side*12),deck(60,0)])
      down.walk([stair(R+4,0),stair(R+.66,lane),stair(R-3.85,lane),stair(R+.74,lane)])
      assert.equal(down.person.y,foot[1])
      down.walk([stair(-.71,lane),stair(-5,lane),...path(exit).reverse()])
      assert.deepEqual(down.crossings,['in '+entry.label,'out '+exit.label])
      const ride=start(entry,-offset,i)
      const s=harbourLiftDoors[i]+.13
      const top=[at(-4.68,-.1),at(-4.68,2.52),at(-1.3,2.63),at(.68,3),at(s,3.04)]
      const aisle=i?14.83:12.06
      const bottom=[at(s,6.99),at(s,aisle),at(9.7,aisle),at(12.1,aisle)]
      ride.walk([...path(entry,-offset),...top,...(i?[29]:[]),at(s,harbourLiftCentre),29,...bottom])
      ride.resume()
      ride.go(at(18,13.4))
      assert.equal(ride.person.y,foot[1])
      ride.walk([...bottom.reverse(),at(s,harbourLiftCentre),29,...top.reverse(),...path(exit).reverse()])
      assert.deepEqual(ride.crossings,['in '+entry.label,'out '+exit.label])
    }
  }finally{room.dispose();a.dispose()}
})
