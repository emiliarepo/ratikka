import assert from 'node:assert/strict'
import {test} from 'node:test'
import {stationStep,type StationContact,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {createSimonkatuDAccess,simonkatuDApron,simonkatuDContains,simonkatuDEntrances,
  simonkatuDLift,simonkatuDRoute,simonkatuDTerrainCut} from '../web/stations/metro/central/forum-simonkatu-access.js'
import {createLasipalatsiFAccess,lasipalatsiDSeam,lasipalatsiFSpine} from '../web/stations/metro/central/lasipalatsi-access.js'
import {createSokosWestAccess,sokosWestSpine} from '../web/stations/metro/central/sokos-access.js'
import {createCentralTramIslandAccess} from '../web/stations/metro/central/tram-island-access.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const pose=([x,y,z]:Point):WalkPose=>({x,y,z,bearing:.7,pitch:.124})
const at=(p:WalkPose,q:Point)=>Math.hypot(p.x-q[0],p.z-q[2])
function walk(p:WalkPose,target:Point,contact:StationContact,hz:number) {
  const physics=new StationWalkSurface(contact,{x:0,z:0})
  for(let i=0;i<50*hz&&at(p,target)>.067;i++){
    const y=p.y,a=Math.atan2(target[0]-p.x,p.z-target[2])
    p.bearing=a
    physics.step(p,{forward:Math.min(1,at(p,target)*3.2)},1/hz)
    assert.equal(p.bearing,a);assert.equal(p.pitch,.124)
    assert.ok(Math.abs(p.y-y)<.182,'skipped more than one physical tread')
  }
  assert.ok(at(p,target)<.071,`wanted ${JSON.stringify(target)} at ${JSON.stringify(p)}`)
  assert.ok(Math.abs(p.y-target[1])<.202,`bad floor ${JSON.stringify(target)} at ${JSON.stringify(p)}`)
}
function join(...fixtures:{contact:StationContact}[]):StationContact{
  return {floor(p,x,z){for(const {contact} of fixtures){const y=contact.floor(p,x,z);if(y!==undefined)return y}},
    obstructed:(p,q)=>fixtures.some(({contact})=>contact.obstructed(p,q))}
}
for(const hz of [15,60])for(const which of ['north','west'] as const){
  test(`Simonkatu D ${which} is an actual distinct leaf to the shared O balcony and returns at ${hz} Hz`,()=>{
    const d=createSimonkatuDAccess(),f=createLasipalatsiFAccess(true),e=createSokosWestAccess(true),
      o=createCentralTramIslandAccess(true)
    try {
      const door=simonkatuDEntrances[which],begin=simonkatuDApron(door),p=pose(begin),contact=join(d,f,e,o)
      const inner=which==='north'?simonkatuDRoute.fromNorth:simonkatuDRoute.fromWest
      const route=[door.point,...inner,...simonkatuDRoute.stair,...simonkatuDRoute.toF,
        ...lasipalatsiFSpine.slice(3),...sokosWestSpine.slice(0,3).reverse(),[-334.86,-.8,-58.10] as Point]
      for(const target of [...route,...route.slice(0,-1).reverse(),begin])walk(p,target,contact,hz)
    }finally{d.dispose();f.dispose();e.dispose();o.dispose()}
  })
}

test('D only opens the two small documented doors, not the far corner, shaft lids, or a closed branch',()=>{
  const d=createSimonkatuDAccess(),f=createLasipalatsiFAccess()
  try {
    assert.notEqual(simonkatuDEntrances.north.id,simonkatuDEntrances.west.id)
    assert.equal(simonkatuDLift.way,'w470014072')
    for(const e of Object.values(simonkatuDEntrances)){
      const before=pose(simonkatuDApron(e,.29)),inside=simonkatuDApron(e,-.24)
      assert.ok(stationStep(d.contact,before,inside[0],inside[2]))
      for(const side of [-1.22,1.19]){
        const outside=pose(simonkatuDApron(e,.27,side)),through=simonkatuDApron(e,-.42,side)
        assert.equal(stationStep(d.contact,outside,through[0],through[2]),undefined)
      }
    }
    assert.equal(simonkatuDContains([-430,8.44,.95]),false)
    assert.equal(simonkatuDTerrainCut(-192,0,192),'')
    assert.match(simonkatuDTerrainCut(-576,0,192),/j>4.65/)
    const [x,y,z]=lasipalatsiDSeam[1]
    const p=pose([x-.66,y,z+.04])
    assert.equal(stationStep(join(d,f),p,x+.86,z-.76),undefined,'branch must stay closed when not registered')
    const lift=pose([-450.07,2.56,5.38])
    assert.equal(stationStep(d.contact,lift,-452.02,6.65),undefined,'no invisible lift transfer')
  }finally{d.dispose();f.dispose()}
})
