import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import type {Point,Station} from '../web/stations/parts/platforms/frame.js'
import {StreetPortals,crossedStreetPortal} from '../web/stations/parts/access/street-portal.js'
import {createUniversityPublicPortals} from '../web/stations/metro/university/public-portal.js'
import {createUniversityPublicGeometry,universityAWalk,universityBWalk,universityDWalk,universityFWalk} from '../web/stations/metro/university/public-geometry.js'
import {stationStep} from '../web/stations/parts/access/walk-surface.js'
import {createOpintoputki,opintoputkiLength,opintoputkiJoin,opintoputkiPlan,opintoputkiHallAperture,opintoputkiPoint,opintoputkiRamp,opintoputkiReplaces,opintoputkiStreet,opintoputkiTerrainCut,verifyOpintoputkiPavilion} from '../web/stations/metro/university/opintoputki.js'
import {universityA,universityBank,universityEntranceEvidence,universityPublicLevels} from '../web/stations/metro/university/public-fit.js'
import {geometryDir} from './fixtures/metro-geometry.mjs'

test('Opintoputki is the distinct mapped D hall-level link, not a platform or campus lift',()=>{
  assert.equal(opintoputkiStreet.marker,'n189427137')
  assert.equal(opintoputkiStreet.reopened,'2025-01-31')
  assert.ok(opintoputkiLength>150&&opintoputkiLength<156)
  assert.deepEqual(opintoputkiPlan.at(-1),universityA.lowerHall)
  assert.equal(opintoputkiPoint(opintoputkiLength)[1],universityPublicLevels.hall)
})

test('the D tunnel has real continuous floors in both directions and both quality tiers',()=>{
  for(const quality of ['light','high'] as const){
    const d=createOpintoputki(quality)
    try{
      const contact={floor:d.mesh.contact,obstructed:d.mesh.body}
      const start=.28,end=opintoputkiJoin-.28
      for(const backwards of [false,true]){
        const [a,b]=backwards?[end,start]:[start,end],first=opintoputkiPoint(a)
        const [x,y,z]=first,pose={x,y,z,bearing:1.81,pitch:-.14}
        for(let i=1,n=2500;i<=n;i++){
          const [x,y,z]=opintoputkiPoint(a+(b-a)*i/n)
          const next=stationStep(contact,pose,x,z)
          assert.ok(next,JSON.stringify({quality,backwards,i,pose,x,z,block:d.mesh.debug()}))
          assert.ok(Math.abs(next[1]-y)<.03)
          assert.ok(Math.abs(next[1]-pose.y)<.015)
          ;[pose.x,pose.y,pose.z]=next
        }
        assert.equal(pose.bearing,1.81)
        assert.equal(pose.pitch,-.14)
      }
      const [x,y,z]=opintoputkiPoint(114)
      assert.equal(d.mesh.contact([x,y+5,z],x,z),undefined)
      assert.equal(d.mesh.contact([x,universityPublicLevels.platform,z],x,z),undefined)
    }finally{d.dispose()}
  }
})


const station:Station={
  id:'1000104',fi:'Helsingin yliopisto',sv:'Helsingfors universitet',
  platform:[[139,-22,-237],[206,-22,-369],[171,-22,-386],[97,-22,-258]],
  entrances:[{id:universityEntranceEvidence.A.id,label:'A',x:87,y:6.28,z:-160,landing:universityBank.landing},
    {id:universityEntranceEvidence.B.id,label:'B',x:73,y:6.01,z:-254,landing:universityBank.landing}],
}
test('D only opens the measured one-hall aperture and preserves existing A/B/F walks and platform',()=>{
  for(const quality of ['light','high'] as const){
    const g=createUniversityPublicGeometry(quality,true,true,true)
    const doors=createUniversityPublicPortals(quality,station,true,true,true)
    try{
      const reg=new StreetPortals(doors,new Set([station.id]),new Set(['3-0']))
      assert.deepEqual(doors.map(d=>d.label),['B','A','F','D'])
      assert.equal(reg.components.length,1)
      assert.equal(reg.components[0].contact,doors[3].contact)
      assert.deepEqual(doors[3].replaces,[opintoputkiReplaces])
      assert.ok(doors[3].streetSight?.(opintoputkiPoint(20)))
      assert.ok(doors[3].streetSight?.(opintoputkiPoint(24.6)),'keep the actual street visible beyond the last pane')
      assert.equal(doors[3].streetSight?.(opintoputkiPoint(30)),false)
      assert.equal(doors[3].terrainCut(0,-384,192).includes('float os='),false)
      const [x,y,z]=opintoputkiStreet.threshold
      assert.equal(crossedStreetPortal(doors[3].threshold,[x,y,z+.06],[x,y,z-.06],true),true)
      assert.equal(crossedStreetPortal(doors[3].threshold,[x+1.52,y,z+.06],[x+1.52,y,z-.06],true),false)
      assert.equal(crossedStreetPortal(doors[3].threshold,[x,y+1,z+.06],[x,y+1,z-.06],true),false)
      assert.equal(opintoputkiHallAperture([85.7,-154.61]),true)
      assert.equal(opintoputkiHallAperture([88.4,-154.61]),false)
      assert.equal(g.contains([135,universityPublicLevels.platform,-278]),false)
      const dpath=universityDWalk.slice(1)
      for(const entrance of [universityAWalk,universityBWalk,universityFWalk]){
        const roundTrip:Point[]=[...dpath,...entrance.slice(1,-1).reverse()]
        for(const path of [roundTrip,[...roundTrip].reverse()]){
          const [x,y,z]=path[0],pose={x,y,z,bearing:.9,pitch:-.17}
          for(let i=1;i<path.length;i++){
            const [a,,b]=path[i-1],q=path[i],n=Math.ceil(Math.hypot(q[0]-a,q[2]-b)/.10)
            for(let j=1;j<=n;j++){
              const x=a+(q[0]-a)*j/n,z=b+(q[2]-b)*j/n,to=stationStep(g.contact,pose,x,z)
              assert.ok(to,JSON.stringify({quality,i,j,pose,x,z,block:g.mesh.debug()}))
              assert.ok(Math.abs(to[1]-pose.y)<.204)
              ;[pose.x,pose.y,pose.z]=to
            }
          }
          assert.equal(pose.bearing,.9);assert.equal(pose.pitch,-.17)
        }
      }
    }finally{g.dispose();doors[0].dispose()}
  }
})

// Exact off-centre reverse pose from an ordinary Explore failure with all
// five doors mounted. Check beyond the centreline on both light and high.
test('the D/A-F floor joint is supported across its usable width, not just the centreline',()=>{
  for(const quality of ['light','high'] as const){
    const g=createUniversityPublicGeometry(quality,true,true,true,true)
    try{
      for(const x of [84.94,85.2192,85.42381255696922,85.7512,86.126,86.518,86.73]){
        for(const [a,b] of [[-155.48,-153.41],[-153.41,-155.48]]){
          const pose={x,y:-.36,z:a,bearing:3.1552071285838434,pitch:-.048}
          const n=83
          for(let i=1;i<=n;i++){
            const z=a+(b-a)*i/n
            const next=stationStep(g.contact,pose,x,z)
            assert.ok(next,JSON.stringify({quality,i,pose,x,z,block:g.mesh.debug()}))
            assert.ok(Math.abs(next[1]+.36)<.0045)
            ;[pose.x,pose.y,pose.z]=next
          }
          assert.equal(pose.bearing,3.1552071285838434)
          assert.equal(pose.pitch,-.048)
        }
      }
    }finally{g.dispose()}
  }
})

test('only the fingerprinted D pavilion proxy changes and the real archive walks over both approaches', {skip:!geometryDir},async()=>{
  const from=(p:string)=>JSON.parse(readFileSync(geometryDir+'/'+p).toString())
  const rc=(p:string)=>JSON.parse(gunzipSync(readFileSync(geometryDir+'/'+p)).toString())
  const tile=hydrate(rc('tiles/0_-1.rc'))
  assert.equal(await verifyOpintoputkiPavilion(tile),tile)
  const real=tile.buildings.find(b=>b.id===opintoputkiReplaces)!
  const source=real.tri.slice();source[1]+=1
  const revised={...tile,buildings:tile.buildings.map(b=>b===real?{...b,tri:source}:b)}
  await assert.rejects(verifyOpintoputkiPavilion(revised),/revision changed/)
  assert.ok(tile.buildings.some(b=>b.id==='b740003'),'Porthania stays in the city')
  assert.ok(!opintoputkiTerrainCut(192,-192,192).includes('os>'))
  const ground=new Ground(from('city.json'),rc('paths.rc'))
  ground.tiles.set(tile.key,tile)
  const ds=createUniversityPublicPortals('light',station,true,true,true)
  const r=new StreetPortals(ds,new Set([station.id]),new Set(['3-0']))
  ground.passageContact=(from,x,z)=>r.pavement(from,x,z)
  const d=ds.at(-1)!
  try{
    const start=d.streetStart!
    for(const points of [[start,d.threshold.point],[...opintoputkiRamp,d.threshold.point]]){
      for(const path of [points,[...points].reverse()]){
        const [x,y,z]=path[0],p={x,y,z}
        for(let i=1;i<path.length;i++){
          const [a,,b]=path[i-1],q=path[i],n=Math.ceil(Math.hypot(q[0]-a,q[2]-b)/.061)
          for(let j=1;j<=n;j++){
            const x=a+(q[0]-a)*j/n,z=b+(q[2]-b)*j/n
            assert.ok(ground.move(p,x-p.x,z-p.z),JSON.stringify({i,j,p,x,z}))
          }
        }
        assert.ok(Math.abs(p.y-path.at(-1)![1])<.20)
      }
    }
  }finally{d.dispose()}
})
