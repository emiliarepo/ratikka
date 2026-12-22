import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Ray,Vector3} from 'three'
import {createYliopisto} from '../web/town/landmarks/yliopisto/index.js'
import {localSurface} from '../web/town/ground/spatial.js'
import {M300_DOORS,m300DoorFrame} from '../web/vehicles/m300/geometry.js'
import {eastMeshProbe} from '../web/stations/metro/admission/mesh-probe.js'
import {approach,geometry,geometryDir,platformModels,walkingRoom,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {createUniversityPublicPortals} from '../web/stations/metro/university/public-portal.js'
import {universityAWalk as A,universityBWalk as B,universityCWalk as C,universityDWalk as D,
  universityEWalk as E,universityFWalk as F,universityGWalk as G,vilhonkatuCut} from '../web/stations/metro/university/public-geometry.js'
import {universityBank as bank} from '../web/stations/metro/university/public-fit.js'
import {stationFrame,type Point} from '../web/stations/parts/platforms/frame.js'
import {add,dist,normal,point,unit,type Plan} from '../web/stations/parts/access/passage.js'

const xy=([x,,z]:Point):Plan=>[x,z]
const axis=unit(xy(bank.from),xy(bank.to)),run=dist(xy(bank.from),xy(bank.to))
const along=(s:number,v:number)=>add(add(xy(bank.from),axis,s),normal(axis),v)
const landing=unit(xy(bank.to),xy(bank.landing))
const lobby=(s:number,w:number)=>add(add(xy(bank.to),landing,s),normal(landing),w)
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
    for(const [owner,a,b] of [
      ['b741008',[71.16,6.035,-254.91],[71.16,6.035,-256.6]],
      ['b741008',[75.05,6.13,-260.49],[72.64,6.13,-260.49]],
      ['b740978',E[2],E[4]],
    ] as const){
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
        const aboveBase=a[1]+height>=6.17||owner==='b740978'
        assert.equal(hits(source.tri,offset,height),aboveBase,owner+' original '+offset+' '+height)
        assert.equal(hits(cut.renderTri!,offset,height),aboveBase&&offset===-2.1,owner+' fitted '+offset+' '+height)
      }
    }
    const cutAt=(x:number,z:number)=>vilhonkatuCut.contains([x,localSurface(tile,x,z).y,z])
    for(const [x,z] of [[67.7,-262.2],[70.6,-256.73],[72.9,-260.4]])assert.ok(cutAt(x,z))
    for(const [x,z] of [[65.98,-261],[74.4,-260],[69,-255.36],[78.71,-255.47],[79.82,-251.82],[80.4,-249.99]])
      assert.ok(!cutAt(x,z))
  }finally{dispose()}
})

test('The campus buildings clear both turns off the shared Vuorikatu landing',()=>{
  const campus=withStationCanvas(()=>createYliopisto(new Set(['university-a'])))
  try{
    const probe=eastMeshProbe(campus.group)
    for(const route of [A.slice(0,8),F.slice(0,9)]){
      for(const [i,to] of route.slice(1).entries()){
        const from=route[i],side=normal(unit(xy(from),xy(to)))
        for(const offset of [-.35,.35]){
          const at=(p:Point)=>point(add(xy(p),side,offset),p[1])
          assert.equal(probe.body(at(from),at(to)),false,probe.debug())
        }
      }
    }
  }finally{campus.dispose()}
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
        const bay=(s:number,w:number)=>point(lobby(s,w),bank.to[1])
        const edge=.65+k*5.7
        assert.ok(doors[0].contains(bay(9,edge)))
        assert.equal(probe.body(bay(9,.65),bay(9,edge)),false,probe.debug())
        assert.ok(doors[0].contact.obstructed(bay(9,edge),bay(2,edge)))
        const aisle=(x:number):Point=>[x,0,k*(frame.half(x)-3)]
        clear(aisle(3),aisle(frame.length-2))
        const foot=(w:number)=>point(along(run-.4,w),bank.to[1])
        assert.ok(doors[0].contact.obstructed(foot(0),foot(k*.85)))
      }
    }finally{dispose()}
  }
})

test('The passage beside the hall lifts ends at the WC frontage, clear of the separate E stairs',{skip:!geometryDir},()=>{
  const {doors,dispose}=setup('light')
  try{
    const hall=doors[0]
    const at=(s:number,w:number)=>point(along(s,w),-.36)
    assert.ok(hall.contains(at(-7,7.6)))
    assert.equal(hall.contact.obstructed(at(-5,6.4),at(6,6.4)),false)
    assert.ok(hall.contact.obstructed(at(6,6.4),at(12,6.4)))
    assert.equal(hall.contains(at(14,6.4)),false)
  }finally{dispose()}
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
  assert(j.canBoard(),'No open University door at '+w.at())
  const {bearing,pitch}=w.person
  const forward=-door.out.x*Math.sin(bearing)+door.out.z*Math.cos(bearing)
  const right=-door.out.x*Math.cos(bearing)-door.out.z*Math.sin(bearing)
  for(let i=0;i<60&&j.walking;i++)w.step({forward,right})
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

test('All seven University entrances connect off-centre pavement to a live M300 and back on either track',{skip:!geometryDir},()=>{
  const {doors,start,frame,dispose}=setup()
  try{
    assert.deepEqual(doors.map(d=>d.label).sort(),Object.keys(routes))
    const b=doors.find(d=>d.label==='B')!
    const corner={...b,threshold:b.threshold.corner!}
    for(const door of [...doors,corner])for(const direction of [0,1] as const){
      const offset=direction?.38:-.38,apron=door.label==='E'?3.2:1.6
      const w=start(door,offset,direction,apron)
      const street:Plan[]=door===corner?[[72.4,-260.49],[70.7,-260.49],...B.slice(4,-3).map(xy)]:routes[door.label].slice(2,-3).map(xy)
      const approachPath=[approach(door.threshold,-.41,offset),...street]
      const crossing=[xy(bank.landing),xy(frame.world([8,0,-7.38+offset])),xy(frame.world([9,0,direction?-18:18]))]
      const turn=direction===0?3:approachPath.length
      w.walk(approachPath.slice(0,turn))
      w.resume()
      w.walk([...approachPath.slice(turn),along(0,offset),along(run,offset)])
      if(door===b){
        const reach=direction?5.7:-5.7
        w.walk([lobby(9,0),lobby(9,.65+reach)])
        w.resume()
        w.walk([lobby(9,.65-reach),lobby(9,0)])
      }
      w.walk(crossing)
      assert.ok(Math.abs(w.person.y+22)<.02)
      roundTripAtDoor(w,direction)
      const up=bank.up[direction]+offset*.3
      w.walk([...crossing.reverse(),along(run+1.4,up),along(run,up),along(0,up),along(-2.55,up),...approachPath.reverse()])
      w.go(approach(door.threshold,apron,offset))
      assert.deepEqual(w.crossings,['in '+door.label,'out '+door.label])
    }
  }finally{dispose()}
})

test('A passerby can cross the B foyer in both directions and continue after saving at the corner',{skip:!geometryDir},()=>{
  const {doors,start,dispose}=setup('light')
  try{
    const b=doors.find(d=>d.label==='B')!
    const front=b.threshold,side=front.corner!
    for(const offset of [-.61,.61]){
      const w=start(b,offset)
      const path:Plan[]=[approach(front,-.5,offset),[70.71,-256.4],[70.71,-260.49],approach(side,-.61,offset)]
      w.walk(path)
      w.resume()
      w.go(approach(side,1.51,offset))
      w.walk(path.reverse())
      w.go(approach(front,1.6,offset))
      assert.deepEqual(w.crossings,['in B','out B','in B','out B'])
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
    for(const [id,x,z,v] of [['B',72.925,-257.92,1.64],['A1',90.64,-141.79,3.83],['A2',92.68,-141.79,1.82]] as const){
      const door=doors.find(d=>d.label===id[0])!,w=start(door,.36)
      const top:Plan[]=[approach(door.threshold,-.41,.36),...id==='B'?
        [[71.16,-256.26],[70.7,-256.26],[70.7,-260.45],[x,-260.45]] as const:[[87.75,-145],[x,-145]] as const,[x,z-1.6]]
      const hall:Plan[]=id==='B'?[[x,-254.1],[72.1,-249.6],...B.slice(10,-3).map(xy)]:
        [[x,-139.7],[94.8,-139.7],[94.86,-159.46],[86.2,-159.46],...A.slice(8,-3).map(xy)]
      w.walk(top)
      if(id==='A2'){
        const before=w.person.y
        w.lift(8)
        assert.ok(Math.abs(w.person.y-before)<.02)
      }
      const lift:Plan=[x+.11,z]
      const path=[lift,8,lift,[x,z+1.6] as const,...hall,along(-3.2,v),along(-1.3,v),along(.97,v),46,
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
