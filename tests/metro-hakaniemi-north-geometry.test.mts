import {approach,geometry,geometryDir,platformModels,walkingRoom,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {hakaniemiNorthPublic} from '../web/stations/metro/admission/native-central-area.js'
import {hakaniemiDeepCars} from '../web/stations/metro/hakaniemi/deep-lifts.js'
import type {Plan} from '../web/stations/parts/access/passage.js'

import assert from 'node:assert/strict'
import {test} from 'node:test'
import {crossedStreetPortal} from '../web/stations/parts/access/street-portal.js'
import {stationStep} from '../web/stations/parts/access/walk-surface.js'
import {createHakaniemiNorthGeometry} from '../web/stations/metro/hakaniemi/north-geometry.js'
import {hakaniemiNorthBank as flights,hakaniemiNorthFlightFit as profile} from '../web/stations/metro/hakaniemi/north-fit.js'
import {stationFrame,type Point} from '../web/stations/parts/platforms/frame.js'
import {Raycaster,Vector3} from 'three'

function samples(i:number,across=0){
  const p=profile(flights[i]),n=Math.ceil(p.run/.85)
  return Array.from({length:n+1},(_,k)=>p.frame(p.run*k/n,across))
}
function route(g:ReturnType<typeof createHakaniemiNorthGeometry>,label:'A'|'B'):Point[]{
  const i=label==='A'?0:1,start=g.doors[label].point
  return [start,...samples(i,i?0:.875),[flights[i].to[0],.66,-1287.8],[205.6,.66,-1287.8],
    ...samples(2),[207.5,-16.6,-1235],[227,-16.6,-1235],
    ...samples(3,.895),[226.1,-21,-1214.6]]
}
test('A and B support the whole walk on the same mesh, in either direction and render tier',()=>{
  for(const quality of ['light','high'] as const){
    const g=createHakaniemiNorthGeometry(quality)
    try{
      for(const label of ['A','B'] as const)for(const outbound of [false,true])for(const step of [.06,.14]){
        const path=route(g,label)
        if(outbound)path.reverse()
        const [x,y,z]=path[0]
        const p={x,y,z,bearing:1.72,pitch:-.14}
        for(const [k,end] of path.entries()){
          if(k===0)continue
          const start=path[k-1],count=Math.ceil(Math.hypot(end[0]-start[0],end[2]-start[2])/step)
          for(let i=1;i<=count;i++){
            const x=start[0]+(end[0]-start[0])*i/count,z=start[2]+(end[2]-start[2])*i/count
            const to=stationStep(g.contact,p,x,z)
            assert.ok(to,JSON.stringify({quality,label,outbound,step,waypoint:k,from:p,to:[x,z]}))
            assert.ok(Math.abs(to[1]-p.y)<.204)
            ;[p.x,p.y,p.z]=to
          }
        }
        const end=path.at(-1)!
        assert.ok(Math.hypot(end[0]-p.x,end[1]-p.y,end[2]-p.z)<.027)
        assert.equal(p.bearing,1.72)
        assert.equal(p.pitch,-.14)
      }
    }finally{g.dispose()}
  }
})
test('B has a level rest between stair flights and opens across the hall to the lift bank',()=>{
  const north=createHakaniemiNorthGeometry('high',true,true)
  try{
    for(const x of [216.5,217.2])for(const z of [-1279.84,-1280.35,-1280.85]){
      const foot=north.contact.floor([x,3.28,z],x,z)
      assert.ok(foot!==undefined&&Math.abs(foot-3.28)<.015,'missing half landing at '+[x,z])
    }
    const p={x:216.5,y:.66,z:-1287.8,bearing:0,pitch:0}
    for(const [x,z] of [[224.37,-1287.8],[224.37,-1281.74],[220.18,-1281.74]]){
      const count=Math.ceil(Math.hypot(x-p.x,z-p.z)/.12)
      const dx=(x-p.x)/count,dz=(z-p.z)/count
      for(let i=0;i<count;i++){
        const next=stationStep(north.contact,p,p.x+dx,p.z+dz)
        assert.ok(next,'blocked across the east hall at '+[p.x,p.z])
        ;[p.x,p.y,p.z]=next
      }
    }
  }finally{north.dispose()}
})

test('correct room does not invent upper-floor support or let you cross a balustrade',()=>{
  const g=createHakaniemiNorthGeometry('high')
  try{
    assert.equal(g.contact.floor([205.6,5.6,-1286.35],205.6,-1286.35),undefined)
    assert.equal(g.contact.floor([217,-21,-1059],217,-1059),undefined,'south pavilion is not part of the north component')
    for(const door of Object.values(g.doors))for(const side of [-1,1]){
      const at=(d:number,edge:number):Point=>{
        const [x,z]=approach(door,d,side*(door.halfWidth-edge))
        return [x,door.point[1],z]
      }
      for(const gap of [.21,.36]){
        const a=at(-.09,gap),b=at(.025,gap+.005)
        assert.equal(!g.contact.obstructed(a,b),crossedStreetPortal(door,a,b,false),'jamb must meet the usable exit')
      }
    }
    const cut=profile(flights[2]),u=cut.run*.55,w=flights[2].halfWidth/3
    const a=cut.frame(u,w-.18),b=cut.frame(u,w+.18)
    assert.ok(g.contact.obstructed(a,b),'cannot walk through the separator from either side')
    assert.ok(g.contact.obstructed(b,a))
    const c=cut.frame(u,0)
    assert.ok(!g.contact.obstructed(c,cut.frame(u+.12,0)))
  }finally{g.dispose()}
})

test('both northern street crossings reach the released island by belt or accessible lift transfer',{skip:!geometryDir},async()=>{
  const keys=['0_-7','1_-7'],city=geometry(keys)
  const doors=hakaniemiNorthPublic.build('light',city.data.stations,{vuorikatuCover:true})
  const [a,b]=doors,station=city.data.stations.find(s=>s.id===a.station)!
  const cuts=[a.stationRoomCut!(),...a.additionalStationRoomCuts!()]
  const room=platformModels([station],'light',false,city.data.stations,new Map([[station.id,cuts]]))
  try{
    for(const k of keys)city.ground.tiles.set(k,await a.fitTile!(city.ground.tiles.get(k)!))
    for(const offset of [-2.2,-3.6,-5.1]){
      const [x,z]=approach(b.threshold,1.34,offset),[u,v]=approach(b.threshold,.84,offset)
      const foot=city.ground.surface(x,z)
      assert.ok(city.ground.move(foot,u-x,v-z))
      assert.ok(!b.contact.obstructed([x,foot.y,z],[u,foot.y,v]),'B lift lobby must stay behind the pavement')
    }
    const start=walkingRoom(city,doors,undefined,room.obstacles)
    function flight(i:number,w:number):Plan[]{
      const p=profile(flights[i])
      return [0,p.run].map(s=>{const [x,,z]=p.frame(s,w);return [x,z]})
    }
    const street=(i:number,side:number):Plan[]=>[
      approach(doors[i].threshold,1.6,side*.26),approach(doors[i].threshold,-.58,side*.26),
      ...flight(i,i?.19:side*.86),[i?216.6:194.5,-1287.8],[205.6,-1287.8]]
    for(const i of [0,1] as const){
      const trip=start(doors[i],.26,i)
      trip.walk([...street(i,1),...flight(2,.14),[207.4,-1238.3],[222.17,-1238.3]])
      const mezzanine=trip.at()
      trip.resume()
      assert.deepEqual(trip.at(),mezzanine)
      trip.walk([[225.45,-1235.3],...flight(3,.83),[225.35,-1212.2]])
      assert.equal(trip.person.y,-21)
      assert(!trip.j.aboveMappedPlatform)
      const boardingAisle=i?223.36:229.91
      trip.walk([[225.35,-1214.71],[boardingAisle,-1214.71],[boardingAisle,-1218.67],[227.01,-1218.67]])
      const w=i?2.36:-2.36
      trip.walk([...flight(3,-.89).reverse(),[227.15,-1235.3],[207.5-w,-1235.3],
        ...flight(2,w).reverse(),[205.55-w,-1287.8],...street(1-i,-1).reverse()])
      assert.deepEqual(trip.crossings,['in '+doors[i].label,'out '+doors[1-i].label])
      const lift=start(b,-.28,i),{x,z}=hakaniemiDeepCars[i]
      const path:Plan[]=[approach(b.threshold,1.6,-.28),[217.26,-1274.41],[218.82,-1275.33],[220.21,-1276.84],[220.12,-1278.93]]
      const transfer:Plan[]=[[220.11,-1281.14],[x,-1281]]
      const aisle=i?227.95:221.04
      const deck:Plan[]=[[x,-1276.35],[aisle,-1275.8],[aisle+.4,-1266]]
      lift.walk([...path,9,...transfer,...(i?[20]:[]),[x,z],20,...deck])
      assert.equal(lift.person.y,-21)
      assert(!lift.j.aboveMappedPlatform)
      lift.walk([...deck.reverse(),[x,z],20,...transfer.reverse(),...path.slice(-1),9,...path.reverse()])
      assert.deepEqual(lift.crossings,['in B','out B'])
    }
  }finally{room.dispose();a.dispose()}
})

test('the vaulted roof and gallery clear both boarding aisles and the full height of each flight',{skip:!geometryDir},()=>{
  const {data}=geometry([])
  const [door]=withStationCanvas(()=>hakaniemiNorthPublic.build('high',data.stations,{vuorikatuCover:true}))
  const station=data.stations.find(s=>s.id===door.station)!
  const frame=stationFrame(station),cuts=[door.stationRoomCut!(),...door.additionalStationRoomCuts!()]
  const room=platformModels([station],'high',false,data.stations,new Map([[station.id,cuts]]))
  try{
    door.update(48)
    room.group.updateMatrixWorld(true)
    door.group.updateMatrixWorld(true)
    const cast=new Raycaster()
    function clear(from:Point,to:Point){
      const start=new Vector3(...from),delta=new Vector3(...to).sub(start)
      cast.set(start,delta.clone().normalize())
      cast.far=delta.length()
      const hit=cast.intersectObjects([room.group,door.group],true)[0]
      assert.ok(!hit,'Obstruction at '+hit?.point.toArray()+' between '+from+' and '+to)
    }
    for(const z of [-3.23,3.23])for(const h of [.31,1.05,1.82]){
      clear(frame.world([.6,h,z]),frame.world([frame.length+7.82,h,z]))
    }
    for(const [i,lanes] of [[-.875,.875],[0],[-2.42,0,2.42],[-.895,.895]].entries()){
      for(const lane of lanes){
        const path=samples(i,lane).map(([x,y,z]):Point=>[x,y+1.93,z])
        for(let j=1;j<path.length;j++)clear(path[j-1],path[j])
      }
    }
    for(const x of [223.70,225.23,227.01,228.54])for(let z=-1219.72;z<=-1214;z+=.23){
      cast.set(new Vector3(x,-20.8,z),new Vector3(0,-1,0))
      cast.far=.21
      const hit=cast.intersectObject(room.group,true)[0]
      assert.ok(hit&&Math.abs(hit.point.y+21)<.001,'Missing platform at '+[x,z])
    }
    clear([217.26,7.53,-1274.41],[220.12,7.48,-1277.70])
    clear([194.21,2.59,-1287.8],[216.61,2.59,-1287.8])
    clear([207.5,-14.67,-1235.43],[227.15,-14.67,-1235.43])
    clear([224.83,-19.07,-1276.06],[224.83,-19.07,-1265])
    clear([224.7,-19.36,-1276],[224.7,-15.58,-1276])
    for(const x of [221.01,227.95]){
      clear([x,-19.36,-1276],[224.8,-19.36,-1276])
      cast.set(new Vector3(x,-20.8,-1276),new Vector3(0,-1,0))
      cast.far=.21
      assert.ok(cast.intersectObject(room.group,true).some(hit=>Math.abs(hit.point.y+21)<.001))
    }
  }finally{room.dispose();door.dispose()}
})
