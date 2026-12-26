import {Mesh,Raycaster,Vector3} from 'three'
import {approach,geometry,geometryDir,platformModels,rideLift,walkingRoom} from './fixtures/metro-geometry.mjs'
import {centralBankContains,centralBankCuts,centralLiftCuts,createMappedCentralBank} from '../web/stations/metro/central/mapped-bank.js'
import {createCentralStreetPortals} from '../web/stations/metro/central/street-portals.js'
import type {Plan} from '../web/stations/parts/access/passage.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {stationStep,type StationContact,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {createSokosWestAccess,sokosContains,sokosEntrances,sokosWestSpine,sokosForumSeam} from '../web/stations/metro/central/sokos-access.js'
import {createLasipalatsiFAccess,lasipalatsiF,lasipalatsiFContains,lasipalatsiFSpine,lasipalatsiFTerrainCut} from '../web/stations/metro/central/lasipalatsi-access.js'
import {createCentralTramIslandAccess} from '../web/stations/metro/central/tram-island-access.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const {E,S}=sokosEntrances
const {point:F,outward}=lasipalatsiF,lasipalatsiFApron:Point=[F[0]+outward[0]*.86,F[1],F[2]+outward[1]*.86]
const fork:Point=[-401.53,6.242,-31.93],bottom:Point=[-395.49,2.78,-36.30]
const apron=(e:typeof E,n=.56,d=0):Point=>
  [e.point[0]+e.outward[0]*n-e.outward[1]*d,e.point[1],e.point[2]+e.outward[1]*n+e.outward[0]*d]
const shape=(p:Point):WalkPose=>({x:p[0],y:p[1],z:p[2],bearing:0,pitch:.16})
const toward=(p:WalkPose,t:Point)=>Math.atan2(t[0]-p.x,p.z-t[2])
const along=(p:WalkPose,t:Point)=>Math.hypot(p.x-t[0],p.z-t[2])

function walk(p:WalkPose,c:StationContact,t:Point,hz:number){
  const w=new StationWalkSurface(c,{x:0,z:0})
  let jumps=0,steps=0
  for(;steps<35*hz&&along(p,t)>.065;steps++){
    const y=p.y;p.bearing=toward(p,t);const heading=p.bearing
    w.step(p,{forward:Math.min(1,along(p,t)*3.2)},1/hz)
    jumps=Math.max(jumps,Math.abs(y-p.y))
    assert.equal(p.bearing,heading,'camera was steered by station')
    assert.equal(p.pitch,.16)
  }
  assert.ok(along(p,t)<.08,`Could not reach ${JSON.stringify(t)} from ${JSON.stringify(p)}`)
  assert.ok(jumps<.189,`Skipped more than one visible tread: ${jumps}`)
  assert.ok(Math.abs(p.y-t[1])<.195)
}
for(const hz of [15,60])for(const door of ['E','S'] as const){
  test(`Sokos ${door}: actual doorway, shared inside stair, west connector and return at ${hz} Hz`,()=>{
    const fixture=createSokosWestAccess()
    try{
      const e=sokosEntrances[door],begin=apron(e),p=shape(begin)
      const route=[e.point,door==='E'?[-404.1,6.34,-30.14] as Point:[-401.20,6.21,-29.65] as Point,
        fork,bottom,...sokosWestSpine.slice(1,3).reverse(),[-336.60,-.78,-58.1] as Point]
      for(const q of [...route,...route.slice(0,-1).reverse(),begin]){
        walk(p,fixture.contact,q,hz)
        const rendered=fixture.renderedFloor([p.x,p.y,p.z],p.x,p.z)
        assert.ok(rendered!==undefined&&Math.abs(rendered-p.y)<.003,'render and contact disagree')
      }
    }finally{fixture.dispose()}
  })
}
test('real E and S have independently guarded door edges and do not claim street above tunnel',()=>{
  const fixture=createSokosWestAccess()
  try{
    assert.notEqual(E.id,S.id)
    for(const door of [E,S]){
      const before=shape(apron(door,.46)),entry=apron(door,-.12)
      assert.ok(stationStep(fixture.contact,before,entry[0],entry[2]))
      // Same move at the fixed outer edge must not get indoor support.
      const wrong=shape(apron(door,.46,1.22)),after=apron(door,-.12,1.22)
      assert.equal(stationStep(fixture.contact,wrong,after[0],after[2]),undefined)
    }
    assert.equal(sokosContains([-370,5.25,-56.6]),false)
    assert.equal(sokosContains([-370,1.05,-67]),false)
    const p=shape([-367,1.0,-56.8])
    assert.equal(stationStep(fixture.contact,p,-367,-63),undefined)
  } finally {fixture.dispose()}
})

test('Sokos joins the existing O balcony only when the real continuation is mounted',()=>{
  const ready=createCentralTramIslandAccess(true),stillClosed=createCentralTramIslandAccess(),sokos=createSokosWestAccess()
  try{
    const p=shape([-336.61,-.78,-58.1])
    const coll=(o:typeof ready):StationContact=>({
      floor:(p,x,z)=>o.contact.floor(p,x,z)??sokos.contact.floor(p,x,z),
      obstructed:(p,q)=>o.contact.obstructed(p,q)||sokos.contact.obstructed(p,q),
    })
    for(const to of [[-334.86,-.8,-58.10],[-334.86,-.8,-53.70],[-334.86,-.8,-58.10],
      [-336.61,-.78,-58.1]] as Point[])walk(p,coll(ready),to,60)
    const control=shape([-336.51,-.78,-58.10])
    assert.equal(stationStep(coll(stillClosed),control,-336.22,-58.10),undefined)
  }finally{ready.dispose();stillClosed.dispose();sokos.dispose()}
})

for(const hz of [15,60])test(`Lasipalatsi F actual glass doorway crosses to shared Sokos and returns at ${hz} Hz`,()=>{
  const f=createLasipalatsiFAccess(),sokos=createSokosWestAccess(true)
  try{
    const c:StationContact={
      floor:(p,x,z)=>f.contact.floor(p,x,z)??sokos.contact.floor(p,x,z),
      obstructed:(p,q)=>f.contact.obstructed(p,q)||sokos.contact.obstructed(p,q),
    }
    const p=shape(lasipalatsiFApron)
    const route=[lasipalatsiF.point,...lasipalatsiFSpine,bottom,fork,[-401.20,6.21,-29.65] as Point,S.point,apron(S)]
    for(const to of [...route,...route.slice(0,-1).reverse(),lasipalatsiFApron]){
      walk(p,c,to,hz)
      assert.ok(lasipalatsiFContains([p.x,p.y,p.z])||sokosContains([p.x,p.y,p.z])||
        along(p,sokosForumSeam.mid)<.12||along(p,bottom)<.16,'far from designated access route')
    }
  }finally{f.dispose();sokos.dispose()}
})
test('F door sides, above-shaft pose, distant terrain and disabled branch remain blocked',()=>{
  const f=createLasipalatsiFAccess(),solidSokos=createSokosWestAccess()
  try{
    assert.equal(lasipalatsiF.id,'n189438734')
    const [u,v]=lasipalatsiF.outward,[x,y,z]=lasipalatsiF.point
    for(const k of [-1,1]){
      const p=shape([x+.43*u-v*k*1.04,y,z+.43*v+u*k*1.04])
      assert.equal(stationStep(f.contact,p,x-.36*u-v*k*1.04,z-.36*v+u*k*1.04),undefined)
    }
    assert.equal(lasipalatsiFContains([-424,6.91,-8]),false)
    assert.match(lasipalatsiFTerrainCut(-576,-192,192),/abs\(w\)<1.145/)
    assert.equal(lasipalatsiFTerrainCut(-192,-192,192),'')
    const p=shape([-398.1,2.77,-37.4])
    assert.equal(stationStep({
      floor:(p,x,z)=>f.contact.floor(p,x,z)??solidSokos.contact.floor(p,x,z),
      obstructed:(p,q)=>f.contact.obstructed(p,q)||solidSokos.contact.obstructed(p,q)
    },p,-395.85,-38.10),undefined)
  }finally{f.dispose();solidSokos.dispose()}
})

test('Sokos S to the island and back via the store, Asematunneli and Kompassi lifts',{skip:!geometryDir},async()=>{
  const city=geometry(['-3_-1','-2_-1'])
  const doors=createCentralStreetPortals('light',true,true,true,true,true,true,true,true,true,true)
  const bank=createMappedCentralBank('light',true,new Set(['A','B']),true)
  const station=city.data.stations.find(s=>s.id==='1000103')!
  const island=platformModels([station],'light',false,city.data.stations,new Map([[station.id,[...centralBankCuts(true),...centralLiftCuts()]]]))
  const start=walkingRoom(city,doors,{contact:bank.contact,contains:centralBankContains},island.obstacles)
  const door=doors.find(d=>d.label==='S')!
  try{
    const fitted=await door.fitTile!(city.ground.tiles.get('-3_-1')!)
    city.ground.tiles.set(fitted.key,fitted)
    for(const offset of [-.14,.14]){
      const direction=offset>0?1:0,w=start(door,offset,direction,1.72)
      const stationIndex=city.service.routes[direction].stations.findIndex(s=>s.id===station.id)
      function resume(){
        const before=w.at()
        w.resume()
        assert.deepEqual(w.at(),before)
      }
      const store:Plan[]=[[-401.13,-29.85],[-403.40,-31.2],[-407.33,-36.62+offset]]
      const underpass:Plan[]=[[-395.58,-45.12+offset],[-392.59,-40.99],[-388.74,-46.48],
        [-377.77,-56.28],[-336.62,-58.1],[-315.69+offset,-58.17],[-315.68+offset,-73.7],[-319.65,-73.7],[-319.65,-84.7]]
      const lower:Plan[]=[[-319.65+offset,-79],[-303.7+offset,-79],[-303.7+offset,-72],
        [-302,-66.2],[-302.3+offset,-54],[-308.6,-55.5],[-312.18+offset,-55.45]]
      const storeCar:Plan=[-405.06,-38.26+offset],aCar:Plan=[-320.05,-86.35],platformCar:Plan=[-312.18+offset,-53.7]
      w.walk(store)
      resume()
      w.go(storeCar)
      assert.equal(w.j.save(),null)
      w.lift(7)
      assert.ok(Math.abs(w.person.y-2.56)<.02)
      w.go(underpass[0])
      resume()
      w.walk(underpass.slice(1))
      assert.ok(Math.abs(w.person.y+.8)<.03)
      if(w.j.mappedWalk?.contact.interaction?.(w.at())?.label==='Call lift')w.lift(10)
      w.walk([[-319.65,-86.35],aCar,rideLift(-.8,-4.2),[-319.65,-86.35],...lower])
      assert.ok(Math.abs(w.person.y+4.2)<.03)
      resume()
      w.walk([platformCar,18,[-312.18+offset,-51.4]])
      assert.ok(w.j.nativePlatformFoot(direction,stationIndex,w.at()))
      w.walk([platformCar,18,...lower.reverse(),[-319.65,-86.35],aCar,rideLift(-.8,-4.2),[-319.65,-86.35],...underpass.reverse(),storeCar,7,...store.reverse()])
      w.go(approach(door.threshold,1.72,offset))
      assert.deepEqual(w.crossings,['in S','out S'])
    }
  }finally{
    island.dispose()
    bank.dispose()
    for(const d of new Map(doors.map(d=>[d.group,d])).values())d.dispose()
  }
})

test('both Sokos doors sit behind glass under one long canopy',()=>{
  const room=createSokosWestAccess()
  try{
    for(const door of [E,S]){
      const [u,v]=door.outward
      const eye=(n:number,d:number)=>new Vector3(...apron(door,n,d))
      for(const side of [-1,1]){
        const face=new Raycaster(eye(2,side*1.62).add(new Vector3(0,1.53,0)),new Vector3(-u,0,-v),0,3)
        const first=face.intersectObject(room.group)[0]
        assert.ok(first&&first.object instanceof Mesh&&first.object.material.transparent,'glazed sidelights flank the walk')
        const roof=new Raycaster(eye(1,side*3.5),new Vector3(0,1,0),2.85,4.2)
        assert.ok(roof.intersectObject(room.group).length,'the canopy continues beyond both jambs')
      }
    }
  }finally{room.dispose()}
})
