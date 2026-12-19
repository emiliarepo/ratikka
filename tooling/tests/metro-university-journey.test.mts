import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Ray,Vector3} from 'three'
import {localSurface} from '../web/core/spatial.js'
import {M300_DOORS,m300DoorFrame} from '../web/metro/m300/geometry.js'
import {eastMeshProbe} from '../web/metro/east-access/mesh-probe.js'
import {approach,geometry,geometryDir,platformModels,walkingRoom,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {createUniversityPublicPortals} from '../web/metro/central/university-public-portal.js'
import {universityAWalk as A,universityBWalk as B,universityCWalk as C,universityDWalk as D,
  universityEWalk as E,universityFWalk as F,universityGWalk as G,vilhonkatuRamp} from '../web/metro/central/university-public-geometry.js'
import {universityBank as bank} from '../web/metro/central/university-public-fit.js'
import {stationFrame,type Point} from '../web/metro/stations/frame.js'
import {add,dist,normal,point,unit,type Plan} from '../web/metro/access/passage.js'

const xy=([x,,z]:Point):Plan=>[x,z]
const axis=unit(xy(bank.from),xy(bank.to)),run=dist(xy(bank.from),xy(bank.to))
const along=(s:number,v:number)=>add(add(xy(bank.from),axis,s),normal(axis),v)
const routes:Record<string,Point[]>={A,B,C,D,E,F,G}
function setup(quality:'high'|'light'='high'){
  const fixture=geometry(['0_-1','0_-2','-1_-1'])
  const station=fixture.data.stations.find(s=>s.id==='1000104')!
  const doors=withStationCanvas(()=>createUniversityPublicPortals(quality,station,true,true,true,true,true,true))
  const cuts=new Map([[station.id,[doors[0].stationRoomCut!()]]])
  const platform=platformModels([station],quality,false,fixture.data.stations,cuts)
  return {doors,ground:fixture.ground,start:walkingRoom(fixture,doors,undefined,platform.obstacles),frame:stationFrame(station),
    platform,dispose(){doors[0].dispose();platform.dispose()}}
}

test('Vilhonkatu and Kaisaniemenkatu east clear the archived wall, pavement and slab only inside the passage',{skip:!geometryDir},async()=>{
  const {doors,ground,dispose}=setup('light')
  try{
    const tile=ground.tiles.get('0_-2')!,fitted=await doors[0].fitTile!(tile)
    assert.equal(fitted.walls,tile.walls)
    for(const [owner,a,b] of [['b741008',B[2],B[3]],['b740978',E[2],E[4]]] as const){
      const source=tile.buildings.find(o=>o.id===owner)!,cut=fitted.buildings.find(o=>o.id===owner)!
      assert.equal(source.tri,cut.tri)
      const delta=new Vector3(...b).sub(new Vector3(...a)),length=delta.length()
      const side=new Vector3(-delta.z,0,delta.x).normalize()
      const hits=(mesh:ArrayLike<number>,offset:number,height:number)=>{
        const start=new Vector3(...a).addScaledVector(side,offset)
        start.y+=height
        const ray=new Ray(start,delta.clone().normalize())
        const vertex=(i:number)=>new Vector3(tile.x+96+mesh[i]/100,mesh[i+1]/100,tile.z+96+mesh[i+2]/100)
        for(let i=0;i<mesh.length;i+=9){
          const p=ray.intersectTriangle(vertex(i),vertex(i+3),vertex(i+6),false,new Vector3())
          if(p&&start.distanceTo(p)<length)return true
        }
        return false
      }
      for(const offset of [-2.1,-.38,0,.38])for(const height of [.09,.86,1.63]){
        assert.ok(hits(source.tri,offset,height),owner+' original '+offset+' '+height)
        assert.equal(hits(cut.renderTri!,offset,height),offset===-2.1,owner+' fitted '+offset+' '+height)
      }
    }
    for(const [x,z] of [[78.71,-255.47],[79.82,-251.82],[80.4,-249.99]]){
      const {y}=localSurface(tile,x,z)
      assert.ok(vilhonkatuRamp.contains([x,y,z]))
      assert.ok(!vilhonkatuRamp.contains([x-2,y,z]))
      assert.ok(!vilhonkatuRamp.contains([x+2,y,z]))
    }
    assert.ok(!vilhonkatuRamp.contains([82.22,6,-244.46]))
  }finally{dispose()}
})

test('Both University boarding aisles open onto one clear crossing at the escalator landing',{skip:!geometryDir},()=>{
  for(const quality of ['high','light'] as const){
    const {doors,platform,frame,dispose}=setup(quality)
    try{
      const scene=new Group()
      scene.add(doors[0].group,platform.group)
      const probe=eastMeshProbe(scene)
      const clear=(a:Point,b:Point)=>assert.equal(probe.body(frame.world(a),frame.world(b)),false,probe.debug())
      for(const x of [2,6,12]){
        clear([x,0,-20],[x,0,20])
        for(let z=-20;z<=20;z++){
          const p=frame.world([x,0,z]),y=probe.renderedFloor(p,p[0],p[2])
          assert.ok(y!==undefined&&Math.abs(y-p[1])<.025,`No floor at ${x},${z}`)
        }
      }
      for(const k of [-1,1]){
        const aisle=(x:number):Point=>[x,0,k*(frame.half(x)-3)]
        clear(aisle(3),aisle(frame.length-2))
        const foot=(w:number)=>point(along(run-.4,w),bank.to[1])
        assert.ok(doors[0].contact.obstructed(foot(0),foot(k*.85)))
      }
    }finally{dispose()}
  }
})

function roundTripAtDoor(w:ReturnType<ReturnType<typeof walkingRoom>>,direction:0|1){
  const {j}=w,track=j.service.routes[direction],stop=track.stops[j.index(direction)]
  const slot=direction===0?0:M300_DOORS.length-1
  const door=m300DoorFrame(track,stop.s,slot,stop.side,1)!
  const out=(d:number):Plan=>[door.sill.x+door.out.x*d,door.sill.z+door.out.z*d]
  w.go(out(3))
  w.go(out(1.19))
  const next=j.next(direction)!
  while(j.clock<next.depart-8)w.step()
  assert(j.canBoard(true),'No open University door at '+w.at())
  const {bearing,pitch}=w.person
  const forward=-door.out.x*Math.sin(bearing)+door.out.z*Math.cos(bearing)
  const right=-door.out.x*Math.cos(bearing)-door.out.z*Math.sin(bearing)
  for(let i=0;i<60&&j.walking;i++)w.step({forward,right})
  assert.equal(j.nativeRideDoor?.door,M300_DOORS[slot])
  assert.equal(j.direction,direction)
  for(let i=0;i<120&&!j.canAlight();i++)w.step()
  assert.ok(j.rider&&Math.abs(j.rider.x)<1.6)
  assert.ok(j.alight())
  for(let i=0;i<160&&!j.walking;i++)w.step()
  assert(j.walking)
  assert.ok(Math.abs(w.person.bearing-bearing)<.001)
  assert.equal(w.person.pitch,pitch)
  assert.ok(dist(xy(w.at()),out(1.12))<.24)
  w.go(out(3))
}

test('All seven University doors connect off-centre pavement to a live M300 and back on either track',{skip:!geometryDir},()=>{
  const {doors,start,frame,dispose}=setup()
  try{
    assert.deepEqual(doors.map(d=>d.label).sort(),Object.keys(routes))
    for(const door of doors)for(const direction of [0,1] as const){
      const offset=direction?.38:-.38,apron=door.label==='E'?3.2:1.6
      const w=start(door,offset,direction,apron)
      const route=[approach(door.threshold,-.41,offset),...routes[door.label].slice(2,-3).map(xy),
        along(0,offset),along(run,offset),xy(bank.landing),xy(frame.world([8,0,-7.38+offset])),xy(frame.world([9,0,direction?-18:18]))]
      w.walk(route)
      assert.ok(Math.abs(w.person.y+22)<.02)
      roundTripAtDoor(w,direction)
      w.walk(route.reverse())
      w.go(approach(door.threshold,apron,offset))
      assert.deepEqual(w.crossings,['in '+door.label,'out '+door.label])
    }
  }finally{dispose()}
})

test('A and C escalators carry a standing walker down and back up the other lane',{skip:!geometryDir},()=>{
  const {doors,start,dispose}=setup()
  try{
    for(const label of ['A','C']){
      const door=doors.find(d=>d.label===label)!,w=start(door,-.32)
      const route=routes[label],from=xy(route[4]),to=xy(route[label==='A'?6:5])
      const dir=unit(from,to),shift=normal(dir)
      const other=(p:Plan)=>add(p,shift,label==='A'?-1.26:-1.34)
      w.walk([approach(door.threshold,-.41,-.32),...route.slice(2,5).map(xy),add(from,dir,4.4)])
      const carried=(down:boolean)=>{
        for(let i=0;i<30;i++)w.step()
        const {y,bearing,pitch}=w.person
        for(let i=0;i<90;i++)w.step()
        assert.ok((w.person.y-y)*(down?-1:1)>.25,label+' did not carry on the '+(down?'down':'up')+' lane')
        assert.equal(w.person.bearing,bearing)
        assert.equal(w.person.pitch,pitch)
      }
      carried(true)
      w.walk([to,other(to),other(add(to,dir,-4.4))])
      carried(false)
      w.walk([other(from),xy(route[3])])
    }
  }finally{dispose()}
})

test('Kaisa and Vilhonkatu cars connect to both inclined lifts, including an empty call and the return trip',{skip:!geometryDir},()=>{
  const {doors,start,frame,dispose}=setup()
  try{
    for(const [id,x,z,v] of [['B',75.48,-256.78,1.64],['A1',90.64,-141.79,3.83],['A2',92.68,-141.79,1.82]] as const){
      const door=doors.find(d=>d.label===id[0])!,w=start(door,.36)
      const top:Plan[]=[approach(door.threshold,-.41,.36),...id==='B'?
        [[73,-259.04],[x,-259.06]] as const:[[87.75,-145],[x,-145]] as const,[x,z-1.6]]
      const hall:Plan[]=id==='B'?[[x,-254.1],[83.6,-231.6],[86.52,-230.4],...B.slice(7,-3).map(xy)]:
        [[x,-139.7],[94.8,-139.7],[94.86,-159.46],[86.2,-159.46],...A.slice(8,-3).map(xy)]
      w.walk(top)
      if(id==='A2'){
        const before=w.person.y
        w.lift(8)
        assert.ok(Math.abs(w.person.y-before)<.02)
      }
      const lift:Plan=[x+.11,z]
      const path=[lift,8,lift,[x,z+1.6] as const,...hall,along(-1.3,v),along(.97,v),46,
        along(run-.97,v),along(run+1.6,v),xy(bank.landing),xy(frame.world([8,0,-7.38])),xy(frame.world([9,0,18]))]
      w.walk(path)
      assert.ok(Math.abs(w.person.y+22)<.02)
      roundTripAtDoor(w,0)
      w.walk(path.reverse())
      w.walk(top.reverse())
      w.go(approach(door.threshold,1.6,.36))
      assert.deepEqual(w.crossings,['in '+id[0],'out '+id[0]])
    }
  }finally{dispose()}
})
