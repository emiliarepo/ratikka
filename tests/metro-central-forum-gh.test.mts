import {createSimonkatuDAccess} from '../web/stations/metro/central/forum-simonkatu-access.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {stationStep,type StationContact,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {createForumCrossingAccess,forumCrossingApron,forumCrossingRoute,forumCrossingContains,
  forumGEntrances,forumGAperture,forumGBuilding,forumGTerrainCut,mannerheimHEntrance,
  mannerheimHTerrainCut} from '../web/stations/metro/central/forum-crossing-access.js'
import {createLasipalatsiFAccess,lasipalatsiFSpine,lasipalatsiGHSeam} from '../web/stations/metro/central/lasipalatsi-access.js'
import {createSokosWestAccess,sokosWestSpine} from '../web/stations/metro/central/sokos-access.js'
import {createCentralTramIslandAccess} from '../web/stations/metro/central/tram-island-access.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const pose=([x,y,z]:Point):WalkPose=>({x,y,z,bearing:.7,pitch:.124})
const at=(p:WalkPose,q:Point)=>Math.hypot(p.x-q[0],p.z-q[2])
function walk(p:WalkPose,target:Point,contact:StationContact,hz:number){
  const physics=new StationWalkSurface(contact,{x:0,z:0})
  for(let i=0;i<50*hz&&at(p,target)>.065;i++){
    const y=p.y,a=Math.atan2(target[0]-p.x,p.z-target[2]);p.bearing=a
    physics.step(p,{forward:Math.min(1,at(p,target)*3.8)},1/hz)
    assert.equal(p.bearing,a);assert.equal(p.pitch,.124)
    assert.ok(Math.abs(p.y-y)<.186,'skipped more than one physical tread')
  }
  assert.ok(at(p,target)<.075,`wanted ${JSON.stringify(target)} at ${JSON.stringify(p)}`)
  assert.ok(Math.abs(p.y-target[1])<.199,`bad floor ${JSON.stringify(target)} at ${JSON.stringify(p)}`)
}
function join(...fixtures:{contact:StationContact}[]):StationContact{
  return {floor(p,x,z){for(const {contact} of fixtures){const y=contact.floor(p,x,z);if(y!==undefined)return y}},
    obstructed:(p,q)=>fixtures.some(f=>f.contact.obstructed(p,q)),carry(p){
      for(const f of fixtures){const c=f.contact.carry?.(p);if(c)return c}
    }}
}
const variants=[
  {door:forumGEntrances.west,keys:[...forumCrossingRoute.gWest,...forumCrossingRoute.gLower]},
  {door:forumGEntrances.east,keys:[...forumCrossingRoute.gEast,...forumCrossingRoute.gLower]},
  {door:mannerheimHEntrance,keys:forumCrossingRoute.h.slice(1)},
] as const
for(const hz of [15,60])for(const {door,keys} of variants){
  test(`${door.id} walks into the shared F/Sokos/O level and returns at ${hz}Hz without pose or camera swaps`,()=>{
    const gh=createForumCrossingAccess(),f=createLasipalatsiFAccess(false,true),e=createSokosWestAccess(true),
      o=createCentralTramIslandAccess(true)
    try{
      const c=join(gh,f,e,o),start=forumCrossingApron(door),p=pose(start)
      const route=[door.point,...keys,forumCrossingRoute.toF,...lasipalatsiFSpine.slice(3),
        ...sokosWestSpine.slice(0,3).reverse(),[-334.86,-.8,-58.1] as Point]
      for(const key of [...route,...route.slice(0,-1).reverse(),start])walk(p,key,c,hz)
    }finally{gh.dispose();f.dispose();e.dispose();o.dispose()}
  })
}
test('Forum preserves non-door panels, east building, off-level world and unopened branch',()=>{
  const gh=createForumCrossingAccess(),f=createLasipalatsiFAccess()
  try{
    assert.equal(forumGBuilding,'b739801')
    assert.ok(Math.max(...forumGAperture.vertices.map(p=>p[0]))< -420)
    assert.ok(forumGAperture.y[1]<12)
    assert.equal(forumGTerrainCut(-380,0,192),'')
    assert.equal(mannerheimHTerrainCut(-600,0,192),'')
    for(const {door} of variants){
      const [x,y,z]=door.point,[u,v]=door.outward
      for(const s of [-1,1]) {
        const side=(door.halfWidth+.37)*s,p=pose([x+u*.47-v*side,y,z+v*.47+u*side])
        assert.equal(stationStep(gh.contact,p,x-u*.46-v*side,z-v*.46+u*side),undefined)
      }
      assert.equal(forumCrossingContains([x,y+3.46,z]),false)
    }
    assert.equal(forumCrossingContains([-390,7.23,-1.5]),false)
    const [x,y,z]=lasipalatsiGHSeam[1],p=pose([x+1.16,y,z+1.34])
    assert.equal(stationStep(join(gh,f),p,x-.98,z-1.12),undefined)
    // The middle handrail is not a passable path through the pair.
    const low=pose([-425.26,5.56,28.7])
    assert.equal(stationStep(gh.contact,low,-425.43,29.16),undefined)
  }finally{gh.dispose();f.dispose()}
})

for(const hz of [15,60])test(`Cross directly from Forum west G to eastern H and back at ${hz}Hz; D siding remains separate`,()=>{
  const gh=createForumCrossingAccess('high'),f=createLasipalatsiFAccess(true,true)
  const d=createSimonkatuDAccess()
  try{
    const c=join(gh,f,d),start=forumCrossingApron(forumGEntrances.west),p=pose(start)
    const g=[forumGEntrances.west.point,...forumCrossingRoute.gWest,...forumCrossingRoute.gLower]
    const h=[forumCrossingApron(mannerheimHEntrance),...forumCrossingRoute.h.slice(0,-1)]
    const here:Point=[-413.5,2.56,3.0]
    for(const key of [...g,here,...h.slice().reverse(),...h.slice(1),here,...g.slice().reverse(),start])
      walk(p,key,c,hz)
    const westLane:Point=[-426.05,5.62,29.39],eastLane:Point=[-424.87,5.62,28.55]
    const a=gh.contact.carry?.(westLane),b=gh.contact.carry?.(eastLane)
    assert.ok(a&&b&&a.x*b.x<0&&a.z*b.z<0,'the two belts must actually move in opposite directions')
    assert.equal(gh.contact.carry?.([-425.44,7.84,28.95]),undefined,'no escalator drift on the street above')
  }finally{gh.dispose();f.dispose();d.dispose()}
})
