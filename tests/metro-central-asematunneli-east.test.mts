import {readFileSync} from 'node:fs'
import {approach,geometry,geometryDir,platformModels,rideLift,walkingRoom,withStationCanvas,type Ride} from './fixtures/metro-geometry.mjs'
import {centralBankContains,centralBankCuts,centralLiftCuts,centralBankRun,centralBankWorld,createMappedCentralBank} from '../web/stations/metro/central/mapped-bank.js'
import {createCentralEastStreetPortals} from '../web/stations/metro/central/east-street-portals.js'
import {createCentralStreetPortals} from '../web/stations/metro/central/street-portals.js'
import {joinStationContact} from '../web/stations/parts/access/street-portal.js'
import {islandOutline,shopRoomsOf,sidesOutline,UPPER,type XY} from '../web/stations/metro/central/asematunneli-plan.js'
import type {Plan} from '../web/stations/parts/access/passage.js'

import assert from 'node:assert/strict'
import {Group,MeshBasicMaterial} from 'three'
import {centralHall} from '../web/stations/rail/central-hall.js'
import {hallWorld} from '../web/town/landmarks/asema/hall-plan.js'
import {test} from 'node:test'
import {stationStep,type StationContact,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {asemaEastApproaches,asemaEastContains,asemaK1Walks,asemaKInteriorWaypoints,asemaKThreshold,asemaJRailSocket,asemaNorthBalconySocket,asemaLApron,asemaLInteriorWaypoints,asemaLThreshold,
  asemaKTerrainCut,asemaPlanWorld,asemaStand,createEastAsematunneli} from '../web/stations/metro/central/asematunneli-east.js'
import {railwayHallFrame,railwayHallJWalk} from '../web/stations/metro/central/railway-hall-j.js'
import {createCentralKaivotaloAccess} from '../web/stations/metro/central/kaivotalo-access.js'
import {createCentralUpperAccess} from '../web/stations/metro/central/upper-access.js'
import {createCentralTramIslandAccess} from '../web/stations/metro/central/tram-island-access.js'
import {createEastNorthBalcony,northBalconyA} from '../web/stations/metro/central/east-north-balcony.js'
import {stationFrame,type Point} from '../web/stations/parts/platforms/frame.js'
const [u,v]=asemaKThreshold.outward
const k=(start:Point|readonly [number,number,number],off:number,d:number):Point=>
  [start[0]+u*off-v*d,start[1],start[2]+v*off+u*d]
const c=asemaKThreshold.point,l=asemaEastApproaches.K.lower
const pose=(q:Point):WalkPose=>({x:q[0],y:q[1],z:q[2],bearing:0,pitch:.16})
const range=(p:WalkPose,t:Readonly<Point>)=>Math.hypot(p.x-t[0],p.z-t[2])
const plan=([x,z]:readonly [number,number])=>asemaStand([x,z])
function follow(p:WalkPose,t:Readonly<Point>,contact:StationContact,hz:number,advance:(t:number)=>void=()=>{}){
  const w=new StationWalkSurface(contact,{x:0,z:0})
  let max=0
  for(let i=0;i<38*hz&&range(p,t)>.066;i++){
    p.bearing=Math.atan2(t[0]-p.x,p.z-t[2])
    const bearing=p.bearing;const y=p.y;advance(i/hz)
    w.step(p,{forward:Math.min(1,range(p,t)*3.3)},1/hz)
    max=Math.max(max,Math.abs(y-p.y))
    assert.equal(p.bearing,bearing);assert.equal(p.pitch,.16)
  }
  assert.ok(range(p,t)<.08,`Could not reach ${JSON.stringify(t)} from ${JSON.stringify(p)}`)
  assert.ok(Math.abs(t[1]-p.y)<.2,`Wrong floor at ${JSON.stringify(t)}: ${p.y}`)
  assert.ok(max<.2,`Unexpected jump of ${max} m`)
}
for(const hz of [15,60])test(`K actual street pavilion to both sides of the one 2025 K1 island and back at ${hz} Hz`,()=>{
  const a=createEastAsematunneli(hz===60?'high':'light')
  const start=k(c,.65,-.80),p=pose(start),head=k(c,0,-.8),foot=k(l,-.36,-.8)
  const approach=[head,foot,...asemaKInteriorWaypoints.slice(1)]
  const wc=asemaK1Walks.west.map(plan),ec=asemaK1Walks.east.map(plan)
  try {
    for(const to of [...approach,...wc,...ec.slice(0,-1).reverse(),...approach.slice().reverse(),start]){
      follow(p,to,a.contact,hz)
      const seen=a.renderedFloor([p.x,p.y,p.z],p.x,p.z)
      assert.ok(seen!==undefined&&Math.abs(seen-p.y)<.005)
    }
  } finally {a.dispose()}
})
test('actual K glass and central shop footprints are solid and the high street cannot claim the basement',()=>{
  const a=createEastAsematunneli('light')
  try {
    const p=pose(plan([456,358])),q=plan([480,358])
    assert.equal(stationStep(a.contact,p,q[0],q[2]),undefined)
    assert.equal(asemaEastContains(q),false)
    for(const sign of [-1,1]){
      const old=pose(k(c,.50,sign*1.72)),next=k(c,-.12,sign*1.72)
      assert.equal(stationStep(a.contact,old,next[0],next[2]),undefined)
    }
    const [x,y,z]=plan([415,350]);assert.equal(asemaEastContains([x,y+4.9,z]),false)
    assert.equal(stationStep(a.contact,{x,y:y+4.9,z,bearing:0,pitch:0},x,z),undefined)
    assert.match(asemaKTerrainCut(-384,-192,192),/abs\(w\)<1.57/)
    assert.equal(asemaKTerrainCut(-192,-192,192),'')
    assert.equal(asemaEastApproaches.J.kind,'inside railway hall')
    assert.equal(asemaEastApproaches.K.stepFree,false)
    assert.equal(asemaEastApproaches.L.stepFree,false)
  }finally{a.dispose()}
})
test('Asematunneli has no more open floor than the plan of 2025, and its shops stand behind solid glass',()=>{
  const area=(ring:readonly XY[])=>Math.abs(ring.reduce((sum,[x,z],i)=>{
    const [u,v]=ring[(i+1)%ring.length]
    return sum+x*v-u*z
  },0)/2)*.096**2
  const hall:XY[]=[[229.3,157],...sidesOutline(true)]
  const floor=area(hall)-area(islandOutline)
  // The plan gives 2,040 square metres of walkway.
  assert.ok(floor>1850&&floor<2100,'open floor '+floor)
  const a=createEastAsematunneli('light',true,true,true,true)
  try{
    for(const {name,front,back,upper} of shopRoomsOf(true)){
      const at=([x,z]:XY)=>asemaPlanWorld([x,upper?UPPER:0,z])
      assert.ok(area([...front,...back])>8,name)
      for(const [i,b] of front.slice(1).entries()){
        const c=front[i],n=Math.hypot(b[0]-c[0],b[1]-c[1])
        for(let s=6;s<n-5;s+=12){
          const [x,z]=[c[0]+(b[0]-c[0])*s/n,c[1]+(b[1]-c[1])*s/n],u=-(b[1]-c[1])/n*6,v=(b[0]-c[0])/n*6
          const sides=[at([x+u,z+v]),at([x-u,z-v])],open=sides.filter(p=>a.contains(p))
          assert.equal(open.length,1,name+' has the passage on one side at '+[x,z])
          assert.ok(a.contact.obstructed(open[0],sides.find(p=>p!==open[0])!),name+' lets people through its glass at '+[x,z])
        }
      }
    }
  }finally{a.dispose()}
})
test('the glass pavilions over K and L keep the street out of the stairs and leave their doors open',()=>{
  const doors=createCentralEastStreetPortals('light',true,true)
  try{
    for(const {label,threshold:{point:[x,y,z],outward},streetMove} of doors.filter(d=>d.label==='K'||d.label==='L')){
      const s=Math.sin(outward),n=Math.cos(outward)
      // Metres out from the doors, and to the side of them.
      const at=(out:number,side:number):Point=>[x+out*s+side*n,y,z-out*n+side*s]
      const step=(from:Point,to:Point)=>streetMove?.(from,to[0],to[2])
      for(const out of [-.5,-2.5,-4.5])for(const side of [-1,1])
        assert.equal(step(at(out,side*1.9),at(out,side*1.75)),false,label+' through the glass at '+[out,side])
      assert.equal(step(at(-6.2,0),at(-5.7,0))===false,label==='L','the back wall of '+label)
      assert.notEqual(step(at(.3,0),at(0,0)),false,label+' at the doors')
      for(const side of [-1,1])assert.notEqual(step(at(-2.5,side*2.2),at(-2.5,side*1.95)),false,label+' beside the glass')
      assert.notEqual(streetMove?.([at(0,0)[0],-.8,at(0,0)[2]],at(-2.5,0)[0],at(-2.5,0)[2]),false,label+' below the street')
    }
  }finally{for(const door of doors)door.dispose()}
})
test('K uses one active escalator, not a second belt across the granite stairs',()=>{
  const a=createEastAsematunneli('high')
  try {
    const foot=k(l,-.2,.714),head=k(c,-.20,.714),p=pose(foot)
    follow(p,head,a.contact,60,a.update)
    assert.equal(a.contact.carry?.(k(c,-4,-.79)),undefined)
  }finally{a.dispose()}
})

for(const hz of [15,60])test(`L uses its actual wind lobby and shares K's one continuous K1 room at ${hz} Hz`,()=>{
  const a=createEastAsematunneli(hz===60?'high':'light',true),[u,v]=asemaLThreshold.outward
  const l=asemaEastApproaches.L.lower
  const at=(p:Readonly<Point>,off:number,d:number):Point=>[p[0]+u*off-v*d,p[1],p[2]+v*off+u*d]
  const s=at(asemaLApron,0,-.73),lhead=at(asemaLThreshold.point,0,-.73),lfoot=at(l,-.34,-.73),p=pose(s)
  const route=[lhead,lfoot,...asemaLInteriorWaypoints,plan([510,178]),...asemaKInteriorWaypoints.slice(1).reverse(),
    k(asemaEastApproaches.K.lower,-.36,-.8),k(c,0,-.8),k(c,.65,-.8)]
  try{
    for(const q of [...route,...route.slice(0,-1).reverse(),s]){
      follow(p,q,a.contact,hz)
      assert.ok(a.contains([p.x,p.y,p.z]),'lost continuous upper hall ownership')
    }
  }finally{a.dispose()}
})
test('L stays closed in the K-only build and its own fixed panes block a false doorway',()=>{
  const absent=createEastAsematunneli('light'),open=createEastAsematunneli('light',true)
  try{
    const empty=asemaLInteriorWaypoints[0]
    assert.equal(absent.contains(empty),false)
    assert.equal(absent.contact.floor(empty,empty[0],empty[2]),undefined)
    assert.ok(open.contains(empty))
    const [u,v]=asemaLThreshold.outward,[x,y,z]=asemaLThreshold.point
    for(const k of [-1,1]){
      const from=pose([x+.49*u-1.27*k*v,y-.11,z+.49*v+1.27*k*u])
      assert.equal(stationStep(open.contact,from,x-.12*u-1.27*k*v,z-.12*v+1.27*k*u),undefined)
    }
  }finally{absent.dispose();open.dispose()}
})

for(const hz of [15,60])test(`J inside the railway hall connects physically to the shared K1 room and L, ${hz} Hz`,()=>{
  const a=createEastAsematunneli('light',true,true)
  const j=railwayHallFrame(asemaJRailSocket).world
  const routeJ=railwayHallJWalk.map(q=>j([...q]));const p=pose(routeJ[0])
  const route=[...routeJ.slice(1),plan([525,182]),plan([630,184]),...asemaLInteriorWaypoints.slice().reverse(),
    // Confirm a separate L street door is reachable without reclassifying
    // the main railway hall as a pavement portal.
    [asemaEastApproaches.L.lower[0],asemaEastApproaches.L.lower[1],asemaEastApproaches.L.lower[2]+.72] as Point,
    [asemaLThreshold.point[0],asemaLThreshold.point[1],asemaLThreshold.point[2]+.72] as Point]
  try{
    for(const q of [...route,...route.slice(0,-1).reverse(),routeJ[0]]){
      follow(p,q,a.contact,hz,a.update)
      assert.ok(a.contains([p.x,p.y,p.z]))
      assert.ok(a.renderedFloor([p.x,p.y,p.z],p.x,p.z)!==undefined)
    }
  }finally{a.dispose()}
})
test('J opens a guarded internal stair only, never a fake door through the packed railway frontage',()=>{
  const a=createEastAsematunneli('light',true,true),b=createEastAsematunneli('light',true)
  const j=railwayHallFrame(asemaJRailSocket).world
  try{
    const at=j([14,4.38,4.9]),inside=j([14,4.38,3])
    assert.equal(stationStep(a.contact,pose(at),inside[0],inside[2]),undefined)
    const before=j([12.3,4.38,4]),outside=j([11.58,4.38,4])
    assert.equal(stationStep(a.contact,pose(before),outside[0],outside[2]),undefined)
    assert.equal(b.contains(at),false)
    const nose=j([-.08,0,0]),lower=j([.10,0,0])
    assert.equal(stationStep(b.contact,pose(nose),lower[0],lower[2]),undefined)
  }finally{a.dispose();b.dispose()}
})

for(const hz of [15,60])test(`Source-backed upper north balcony joins the real A gallery to the same K1 and K pavilion at ${hz} Hz`,()=>{
  const east=createEastAsematunneli('light',true,true,true),a=createCentralUpperAccess('light',true,true)
  const link=createEastNorthBalcony(asemaNorthBalconySocket),hall=createCentralTramIslandAccess(true,true)
  const first:Point=[-311.90,-.8,-73.5],p=pose(first)
  const c:StationContact={
    floor:(p,x,z)=>a.contact.floor(p,x,z)??hall.contact.floor(p,x,z)??link.contact.floor(p,x,z)??east.contact.floor(p,x,z),
    obstructed:(p,q)=>a.contact.obstructed(p,q)||hall.contact.obstructed(p,q)||link.contact.obstructed(p,q)||east.contact.obstructed(p,q)
  }
  const route=[...link.midpoints,plan([375,317]),plan([389,240]),plan([389,205]),...asemaKInteriorWaypoints.slice(1).reverse(),
    k(asemaEastApproaches.K.lower,-.36,-.8),k(asemaKThreshold.point,0,-.8),k(asemaKThreshold.point,.63,-.8)]
  try{
    for(const q of [...route,...route.slice(0,-1).reverse(),first]){
      follow(p,q,c,hz)
      const v:Point=[p.x,p.y,p.z]
      assert.ok(a.renderedFloor(v,p.x,p.z)!==undefined||hall.renderedFloor(v,p.x,p.z)!==undefined||link.renderedFloor(v,p.x,p.z)!==undefined||east.renderedFloor(v,p.x,p.z)!==undefined)
    }
  }finally{east.dispose();link.dispose();a.dispose();hall.dispose()}
})
test('unmounted north seams remain solid and the same-level balcony never claims lower or outdoor space',()=>{
  const east=createEastAsematunneli('light',true,true),a=createCentralUpperAccess('light',true)
  const link=createEastNorthBalcony(asemaNorthBalconySocket),m=link.midpoints[1]
  try{
    assert.equal(link.contains([m[0],3.9,m[2]]),false)
    assert.equal(link.contains([m[0],-4.2,m[2]]),false)
    const start:Point=[northBalconyA.x-.20,-.8,-73.4],finish:Point=[northBalconyA.x+.16,-.8,-73.4]
    const c:StationContact={
      floor:(p,x,z)=>a.contact.floor(p,x,z)??link.contact.floor(p,x,z)??east.contact.floor(p,x,z),
      obstructed:(p,q)=>a.contact.obstructed(p,q)||link.contact.obstructed(p,q)||east.contact.obstructed(p,q)
    }
    assert.equal(stationStep(c,pose(start),finish[0],finish[2]),undefined)
    const left=plan([226,295]),right=plan([233,295])
    assert.equal(stationStep(c,pose(left),right[0],right[2]),undefined)
  }finally{east.dispose();link.dispose();a.dispose()}
})

test('the K1 north and south galleries reach the glass above the compass and stop at the guard',()=>{
  const north=createEastNorthBalcony(asemaNorthBalconySocket)
  const east=createEastAsematunneli('light',true,true,true,true)
  const bank=createMappedCentralBank('light',true,new Set(['A','B']),true)
  try{
    for(const k of [-1,1]){
      const contact=joinStationContact(k<0?north.contact:east.contact,bank.contact)
      const at=(d:number)=>centralBankWorld([centralBankRun+7.61,21.2,k*d])
      const p=pose(at(15.4)),edge=at(12.79),beyond=at(12.36)
      follow(p,edge,contact,60)
      assert.equal(stationStep(contact,p,beyond[0],beyond[2]),undefined)
      follow(p,at(15.4),contact,60)
    }
  }finally{north.dispose();east.dispose();bank.dispose()}
})

test('the K1 walk turns around the eastern stair head and cannot cut across either open well',()=>{
  const north=createEastNorthBalcony(asemaNorthBalconySocket)
  const east=createEastAsematunneli('light',true,true,true,true)
  const bank=createMappedCentralBank('light',true,new Set(['A','B']),true)
  try{
    const contact=joinStationContact(north.contact,joinStationContact(east.contact,bank.contact))
    const at=(s:number,d:number)=>centralBankWorld([centralBankRun+s,21.2,d])
    const path=[at(8,-13.65),at(24,-13.65),at(24,-6.2),at(30,-6.2),
      at(30,6.2),at(24,6.2),at(24,13.65),at(8,13.65)]
    const p=pose(path[0])
    for(const to of [...path.slice(1),...path.slice(0,-1).reverse()])follow(p,to,contact,60)
    for(const k of [-1,1]){
      const near=at(24,5.12*k),beyond=at(24,4.73*k)
      assert.equal(stationStep(contact,pose(near),beyond[0],beyond[2]),undefined)
    }
  }finally{north.dispose();east.dispose();bank.dispose()}
})

test('O opens onto the K1 rail above the moving main bank without picking up its motion',()=>{
  const doors=createCentralStreetPortals('light',true,true,true,true,true,true,true,true,true,true)
  const bank=createMappedCentralBank('light',true,new Set(['A','B']),true)
  try{
    const west=doors.find(d=>d.label==='O')!
    const contact=joinStationContact(west.contact,bank.contact)
    const at=(s:number,d:number)=>centralBankWorld([centralBankRun+s,21.2,d])
    const route=[at(-10.6,2.1),at(-5,2.1),at(-5,-5.6),at(-1,-5.6),at(-1,6.4),at(-5,6.4)]
    const p=pose(route[0])
    for(const to of [...route.slice(1),...route.slice(0,-1).reverse()]){
      follow(p,to,contact,60)
      assert.equal(contact.carry?.([p.x,p.y,p.z]),undefined)
    }
    const edge=at(-.68,5.1),beyond=at(-.21,5.1)
    assert.equal(stationStep(contact,pose(edge),beyond[0],beyond[2]),undefined)
  }finally{
    bank.dispose()
    for(const part of new Map(doors.map(d=>[d.group,d])).values())part.dispose()
  }
})

test('exact A→K game seam clears the older upper north wall without opening its lower edge',async()=>{
  const old=createMappedCentralBank('light',true,new Set(['A','B']))
  const allowed=createMappedCentralBank('light',true,new Set(['A','B']),true)
  try{
    const from:Point=[-309.265,-.8,-73.35348],to:Point=[-309.233,-.8,-73.35418]
    assert.equal(old.contact.obstructed(from,to),true,'archived game blocker')
    assert.equal(allowed.contact.obstructed(from,to),false)
    assert.equal(allowed.contact.obstructed(to,from),false)
    const inside=centralBankWorld([35.7,17.8,-12.78]),outside=centralBankWorld([35.7,17.8,-13.55])
    assert.equal(allowed.contact.obstructed(inside,outside),true,'lower hall wall must remain solid')
    for(const [s,y,shut] of [[42.5,17.8,true],[40.55,21.2,false]] as const){
      const far=centralBankWorld([s,y,-12.80]),away=centralBankWorld([s,y,-13.57])
      assert.equal(allowed.contact.obstructed(far,away),shut,'only the lower hall ends at this wall')
    }
  }finally{old.dispose();allowed.dispose()}
})

test('both granite lanes and both outer belts join K1 directly to Kompassitaso',()=>{
  const bank=createMappedCentralBank('light',true,new Set(['A','B']),true)
  const east=createEastAsematunneli('light',true,true,true,true)
  const contact=joinStationContact(east.contact,bank.contact)
  try{
    for(const d of [-4.15,-2.84,-.74,.76,2.52,3.84]){
      const at=(s:number,h:number)=>centralBankWorld([centralBankRun+s,h,d])
      const start=at(8,17.8),lip=at(29,21.2),p=pose(start)
      // The first column of the room stands further on, in the middle.
      const end=centralBankWorld([centralBankRun+34,21.2,Math.max(-2.9,Math.min(2.9,d))])
      follow(p,at(20,17.8),contact,60)
      follow(p,lip,contact,60)
      follow(p,end,contact,60)
      follow(p,lip,contact,60)
      follow(p,start,contact,60)
    }
  }finally{bank.dispose();east.dispose()}
})

test('the K2 Citycenter passage returns to the compass under the K1 balcony and ends at the retail threshold',()=>{
  const bank=createMappedCentralBank('light',true,new Set(['A','B']),true)
  const east=createEastAsematunneli('light',true,true,true,true)
  const contact=joinStationContact(east.contact,bank.contact)
  const foot=(s:number,d:number)=>centralBankWorld([centralBankRun+s,17.8,d])
  try{
    for(const [hz,d,q] of [[15,6.51,.91],[60,9.12,2.82]]){
      const start=foot(11,0),turn=foot(13,8.4),aisle=foot(17.6,8.4)
      const route=(s:number)=>foot(27.62+s*.872-q*.489,6.61+s*.489+q*.872)
      const end=route(11.42)
      const p=pose(start)
      follow(p,turn,contact,hz)
      follow(p,aisle,contact,hz)
      follow(p,foot(25.47,d),contact,hz)
      follow(p,route(.9),contact,hz)
      follow(p,end,contact,hz)
      assert.ok(east.contains(end))
      assert.ok(contact.obstructed(end,route(12.1)))
      follow(p,route(.9),contact,hz)
      follow(p,foot(25.47,d),contact,hz)
      follow(p,aisle,contact,hz)
      follow(p,turn,contact,hz)
      follow(p,start,contact,hz)
    }
    assert.ok(contact.obstructed(foot(19.2,-7),foot(20.3,-7)))
    assert.ok(contact.obstructed(foot(23.5,6.7),foot(23.5,7.95)))
  }finally{bank.dispose();east.dispose()}
})

test('native Central street lifts and Kaivokatu stairs support off-centre return walks',{skip:!geometryDir},async()=>{
  const city=geometry(['-2_-1','-1_-1','-3_0'])
  const doors=createCentralStreetPortals('light',true,true,true,true,true,true,true,true,true,true)
  const bank=createMappedCentralBank('light',true,new Set(['A','B']),true)
  const station=city.data.stations.find(s=>s.id==='1000103')!
  const island=platformModels([station],'light',false,city.data.stations,new Map([[station.id,[...centralBankCuts(true),...centralLiftCuts()]]]))
  // The stairs of exit J start on the floor of the railway hall.
  const railway=withStationCanvas(()=>{
    const halls=centralHall(new Group(),new MeshBasicMaterial(),[],{}),{x,z}=hallWorld(-47.5,-20)
    // Somebody stands inside, so they are built at once.
    assert.ok(halls.surface(x,z,4.15))
    return halls
  })
  city.ground.rata=railway
  const start=walkingRoom(city,doors,{contact:bank.contact,contains:centralBankContains},island.obstacles)
  const {world}=stationFrame(station)
  const plan=([x,,z]:Point):Plan=>[x,z]
  const deck=(x:number,z:number)=>plan(world([x,0,z]))
  const flight=(s:number,lane:number)=>plan(centralBankWorld([s,0,lane]))
  const get=(letter:string)=>doors.find(d=>d.label===letter)!
  const source=city.ground.tiles.get('-2_-1')!
  const hall=JSON.parse(readFileSync('qa/central-asematunneli-j-east-waypoints.json','utf8')) as {name:string,point:Point}[]
  const northBank=hall.findIndex(p=>p.name==='side-bank-approach')
  assert.ok(northBank>0)
  try{
    const fitted=await get('P').fitTile!(await get('B').fitTile!(source))
    city.ground.tiles.set(fitted.key,fitted)
    assert.ok(fitted.buildings.find(b=>b.id==='b740372')?.renderTri)
    for(const offset of [-.15,.15]){
      function roundTrip(letter:string,height:number,path:(Plan|number|Ride)[],distance=1.6){
        const door=get(letter),w=start(door,offset,offset<0?0:1,distance)
        w.walk(path)
        assert.ok(Math.abs(w.person.y-height)<.05,letter+' reached '+w.person.y)
        if(height===-22){
          const top=centralBankRun+3
          const lane=offset<0?.9:2.7
          w.walk([deck(82,11),deck(39,11),flight(-10,lane),flight(top,lane)])
          assert.ok(Math.abs(w.person.y+4.2)<.05)
          const side=-5.64+offset/2
          w.walk([flight(top,-lane),flight(-10,-lane),flight(-8.1,-7.2),
            flight(side,-7.2),flight(side,-5.76)])
          const [x,z]=flight(-5.09,-5.76)
          assert.equal(w.j.move({...w.person},x-w.person.x,z-w.person.z),false,'open leaf between side doors')
          w.walk([flight(side,-4.21),flight(-5,-4.21),flight(-5,4.21),flight(side,4.21),
            flight(side,7.2),flight(-4.12+offset,7.2),
            flight(-4.12+offset,-7.2),flight(-8.1,-7.2),deck(39,-11),deck(84.32,-11),
            deck(84.32,11),deck(82,11)])
          assert.ok(Math.abs(w.person.y-height)<.05)
        }
        w.walk(path.slice(0,-1).reverse())
        w.go(approach(door.threshold,distance,offset))
        assert.deepEqual(w.crossings,['in '+letter,'out '+letter])
      }
      for(const letter of ['Q','R'])roundTrip(letter,-.8,[-.1,-11.7,-14].map(s=>approach(get(letter).threshold,s,offset)))
      roundTrip('P',-.8,[[-190,-39.55+offset],[-191.05+offset,-38.65],[-191.05+offset,-36.9],7,
        [-191.05+offset,-36.9],[-191.05+offset,-34.53],[-202.4,-35.55],[-202.5,-39.6],[-206,-39.2+offset]])
      roundTrip('P',-.8,[[-190,-39.55+offset],[-191.85,-38.75+offset],[-201.97,-38.75+offset],[-206,-39.2+offset]])
      roundTrip('A',-.8,[[-317+offset,-91.5],[-319.65,-89],[-319.65,-86.35],[-320.12,-86.35],rideLift(4.14,-.8),
        [-319.65,-86.35],[-319.65,-74],[-316,-74]])
      const d=(s:number,v=2.19):Plan=>[-445.63+(-9.37*s-7.18*(v+offset))/11.804,4.56+(7.18*s-9.37*(v+offset))/11.804]
      roundTrip('D',2.56,[d(12),d(8.15),d(6.12),8,d(6.12),d(4),d(1.3,2.34),[-446.77,2.17],[-445.52,2.65],[-444,3.8]])
      roundTrip('A',-22,[[-317+offset,-91.5],[-319.65+offset,-89],[-319.65+offset,-86.35],rideLift(4.14,-4.2),
        [-319.65+offset,-86.35],[-319.65+offset,-79],[-303.7+offset,-79],[-303.7+offset,-72],
        [-302,-66.2],[-302.3+offset,-54],[-308.6,-55.5],[-312.18+offset,-55.45],[-312.18+offset,-53.7],18,
        [-312.18+offset,-53.7],[-312.18+offset,-51.4]])
      const liftToPlatform:(Plan|number|Ride)[]=[[-308.5+offset,-26.91],[-315.7+offset,-26.91],[-315.7+offset,-28.75],rideLift(4.2,-4.2),
        [-315.7+offset,-41.15],[-315.7+offset,-44.45],[-302.4+offset,-44.45],[-302.4+offset,-51],
        [-302.3+offset,-54],[-308.6,-55.5],[-310+offset,-55.3],[-310+offset,-53.7],18,[-310+offset,-53.7],[-310+offset,-51.4]]
      roundTrip('B',-22,liftToPlatform,.92)
      const b=get('B')
      const arcade={...b,threshold:{...b.threshold,point:b.streetStart!,outward:b.streetStartBearing!-Math.PI}}
      const direction=offset<0?0:1
      const stationIndex=city.service.routes[direction].stations.findIndex(s=>s.id===station.id)
      function fromStreet(door:typeof b,path:(Plan|number|Ride)[],turn:number,side=offset){
        const distance=door===arcade?1.1:5
        const pavement=approach(door.threshold,distance,side)
        const w=start(door,side,direction,distance)
        const back=(route:(Plan|number|Ride)[])=>w.walk([...route.slice(0,-1).reverse(),pavement])
        const approachOnly=path.slice(0,turn)
        w.walk(approachOnly)
        back(approachOnly)
        w.walk(path)
        assert.ok(w.j.nativePlatformFoot(direction,stationIndex,w.at()),door.label+' did not reach the island')
        back(path)
        const pair=['in '+door.label,'out '+door.label]
        assert.deepEqual(w.crossings,[...pair,...pair])
        assert.ok(Math.abs(w.person.y-door.threshold.point[1])<.18)
      }
      const foot:Plan[]=[flight(centralBankRun+3,-.9+offset),flight(-10,-.9+offset),deck(39,11),deck(52,11)]
      const north:Plan[]=[[-312.04,-71.03+offset],[-304.72,-71.29+offset],[-302.4,-71.4+offset],...foot]
      const eastJ=doors.find(d=>d.entrance==='n315279616')!
      const shift=offset*1.6
      fromStreet(eastJ,[...hall.slice(0,northBank).map(({point:[x,,z]}):Plan=>[x+shift,z]),...north],3,shift)
      fromStreet(get('O'),[[-327.85,-51.45+offset],[-334.84,-51.27+offset],[-334.84+offset,-58.25],
        [-315.69+offset,-58.17],[-315.68+offset,-73.7],[-312.07,-73.9],...north],1)
      const arcadeTurn:Plan=[-303+offset,-24.6]
      const toLift:Plan[]=[arcadeTurn,[-308.56+offset,-24.57]]
      const south:Plan[]=[[-312.38+offset,-48.75],[-303.80,-48.88+offset],[-301.64,-48.94],...foot]
      fromStreet(arcade,[arcadeTurn,[-307.76+offset,-24.57],[-307.65+offset,-27.13],
        [-308.11+offset,-38.36],[-312.29+offset,-39.09],...south],4)
      fromStreet(arcade,[...toLift,[-308.5+offset,-26.91],[-315.34,-26.91],
        [-315.34,-28.75],rideLift(4.2,-.8),[-315.34,-35.88],[-313.9,-36.13],[-312.29+offset,-36.13],...south],4)
      fromStreet(arcade,[...toLift,...liftToPlatform,deck(82,11)],4)
    }
  }finally{
    island.dispose()
    railway.dispose()
    bank.dispose()
    for(const component of new Map(doors.map(d=>[d.group,d])).values())component.dispose()
  }
})

test('empty calls stop at the right side of the three-level A shaft and leave waiting feet on the landing',()=>{
  const bank=createMappedCentralBank('light',true,new Set(['A','B']),true)
  const c=bank.contact
  try{
    for(const [y,z] of [[-.8,-84.7],[-4.2,-84.7],[4.14,-88]]){
      const foot:Point=[-319.60,y,z]
      assert.equal(c.interaction?.(foot)?.label,'Call lift')
      assert.equal(c.interaction?.(foot,true)?.handled,true)
      for(let i=0;i<630;i++)assert.equal(c.advanceSupport?.(foot,1/60),undefined)
      assert.equal(c.interaction?.(foot),undefined)
      assert.equal(c.ownsFloor?.([-319.65,y,-86.35]),true)
      const other=y===-.8?-4.2:-.8
      assert.equal(c.ownsFloor?.([-319.65,other,-86.35]),false)
    }
  }finally{bank.dispose()}
})

test('south balcony runs directly from Kaivotalo B into K1 without crossing the lower hall',()=>{
  const b=createCentralKaivotaloAccess('light',true,true)
  const east=createEastAsematunneli('light',true,true,true,true)
  const contact=joinStationContact(east.contact,b.contact)
  try{
    for(const d of [-.68,.64]){
      const walk:Point[]=[[-312,-.8,-44.3+d],[-290,-.8,-45.28+d],[-265.5,-.8,-49.85+d],[-262,-.8,-49.85+d]]
      const p=pose(walk[0])
      for(const to of [...walk.slice(1),...walk.slice(0,-1).reverse()])follow(p,to,contact,60)
    }
  }finally{b.dispose();east.dispose()}
})
