import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {hydrate} from '../web/town/ground/spatial.js'
import {vuorikatuLegacyCover,type KaisaPart} from '../web/town/landmarks/kaisa/index.js'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {createUniversityPublicPortals} from '../web/stations/metro/university/public-portal.js'
import {stationStep} from '../web/stations/parts/access/walk-surface.js'
import {universityAWalk as kaisa,universityBWalk as walk,universityFWalk as vuori,createUniversityPublicGeometry} from '../web/stations/metro/university/public-geometry.js'
import {universityA as a,universityB as recess,universityF as f,universityBank as bank,universityEntranceEvidence as entries,universityPublicLevels as levels,universityPublicPackMatches as matches} from '../web/stations/metro/university/public-fit.js'
import type {Point,Station} from '../web/stations/parts/platforms/frame.js'

test('University inventory retains all seven separate doors and their HSL access distinctions',()=>{
  assert.deepEqual(Object.keys(entries),['A','B','C','D','E','F','G'])
  assert.equal(new Set(Object.values(entries).map(x=>x.id)).size,7)
  assert.deepEqual(Object.entries(entries).filter(([,door])=>door.stepFree).map(([key])=>key),['A','B','D','G'])
  assert.equal(entries.D.approach,'opintoputki')
  assert.equal(entries.C.approach,'fennia-east')
  assert.equal(entries.G.approach,'fennia-west')
  const [x,,z]=bank.from,[u,,v]=bank.to
  assert.ok(Math.abs(Math.hypot(u-x,v-z)-34.76)<.04)
  assert.deepEqual(bank.landing,[113.841,-22,-254.267])
})

test('B jamb to packed landing stays supported by one physical hall, both ways and both graphics tiers',()=>{
  for(const quality of ['high','light'] as const){
    const g=createUniversityPublicGeometry(quality)
    try{
      for(const outbound of [false,true])for(const stride of [.06,.14]){
        const [x0,y0,z0]=recess.door
        const path:Point[]=[[x0-.01,y0,z0+.5],...walk.slice(1)]
        if(outbound)path.reverse()
        const [x,y,z]=path[0],pose={x,y,z,bearing:-1.61,pitch:.18}
        let count=0
        for(const [i,b] of path.entries()){
          if(!i)continue
          const [x,,z]=path[i-1]
          const n=Math.ceil(Math.hypot(b[0]-x,b[2]-z)/stride)
          for(let j=1;j<=n;j++){
            const dest=[x+(b[0]-x)*j/n,z+(b[2]-z)*j/n] as const
            const to=stationStep(g.contact,pose,...dest)
            assert.ok(to,JSON.stringify({quality,outbound,stride,i,j,pose,dest,block:g.mesh.debug()}))
            assert.ok(Math.abs(to[1]-pose.y)<.203)
            ;[pose.x,pose.y,pose.z]=to
            count++
          }
        }
        assert.ok(count>800)
        assert.equal(pose.bearing,-1.61)
        assert.equal(pose.pitch,.18)
        const last=path.at(-1)!
        assert.ok(Math.hypot(pose.x-last[0],pose.y-last[1],pose.z-last[2])<.015)
      }
    }finally{g.dispose()}
  }
})

test('wrong-floor and central spine coordinates are not alternate passage supports',()=>{
  const g=createUniversityPublicGeometry('high')
  try{
    assert.equal(g.contact.floor([86.525,6.9,-229.21],86.525,-229.21),undefined)
    assert.equal(g.contains([86.525,6.9,-229.21]),false)
    assert.equal(g.contact.floor([135,levels.platform,-278],135,-278),undefined)
    assert.equal(g.contains([135,levels.platform,-278]),false)
    assert.equal(g.contact.floor([97.96,5.8,-5.812],97.96,-5.812),undefined,'D is a distinct future passage')
  }finally{g.dispose()}
})

test('a fresh pack may not casually reuse a moved University sill or boarding level',()=>{
  const fixture:Station={
    id:'1000104',fi:'Helsingin yliopisto',sv:'Helsingfors universitet',
    platform:[[139.5761,-22,-237.0139],[206.4835,-22,-369.0268],[171.6629,-22,-385.9954],[97.4807,-22,-257.929]],
    entrances:[{id:entries.B.id,label:'B',x:73,y:6.01,z:-254,landing:[113.841,-22,-254.267]}],
  }
  assert.ok(matches(fixture))
  assert.ok(!matches({...fixture,platform:fixture.platform.map(([x,y,z])=>[x,y+.2,z])}))
  assert.ok(!matches({...fixture,entrances:[{...fixture.entrances[0],landing:[113.49,-22,-254.267]}]}))
  assert.ok(!matches({...fixture,entrances:[]}))
})

test('A and B have separate physical sills but share one hall and the unchanged packed landing',()=>{
  const entrances=[
    {id:entries.A.id,label:'A',x:87,y:6.28,z:-160,landing:bank.landing},
    {id:entries.B.id,label:'B',x:73,y:6.01,z:-254,landing:bank.landing},
  ]
  const station:Station={id:'1000104',fi:'Helsingin yliopisto',sv:'Helsingfors universitet',
    platform:[[139,-22,-237],[206,-22,-369],[171,-22,-386],[97,-22,-258]],entrances}
  for(const quality of ['high','light'] as const){
    const doors=createUniversityPublicPortals(quality,station,true),r=new StreetPortals(doors,new Set([station.id]),new Set(['3-0']))
    try{
      assert.deepEqual(doors.map(d=>d.label),['B','A'])
      assert.equal(r.components.length,1)
      assert.equal(doors[0].group,doors[1].group)
      assert.equal(doors[0].contact,doors[1].contact)
      assert.equal(doors[0].stationRoomCut,doors[1].stationRoomCut)
      assert.deepEqual(doors[1].threshold.point,a.door)
      assert.ok(doors[1].contains(a.foot))
      assert.ok(!doors[1].contains([88.412,10.5,-131.418]),'F is unbuilt, not a second alias of A')
      assert.ok(!doors[1].contains([97.96,5.8,-5.812]),'D is not part of this component')
      assert.ok(doors[0].terrainCut(0,-192,192).includes('worldPos.y<9.16'))
      assert.ok(!doors[0].terrainCut(0,-384,192).includes('worldPos.y<9.16'))
      for(const path of [[...kaisa.slice(1),...walk.slice(1,-1).reverse()],
                         [...walk.slice(1),...kaisa.slice(1,-1).reverse()]]){
        const [x,y,z]=path[0],p={x,y,z,bearing:2.1,pitch:-.21}
        for(let i=1;i<path.length;i++){
          const start=path[i-1],end=path[i],n=Math.ceil(Math.hypot(end[0]-start[0],end[2]-start[2])/.07)
          for(let j=1;j<=n;j++){
            const x=start[0]+(end[0]-start[0])*j/n,z=start[2]+(end[2]-start[2])*j/n
            const to=stationStep(doors[0].contact,p,x,z)
            assert.ok(to,JSON.stringify({quality,i,j,p,x,z}))
            assert.ok(Math.abs(p.y-to[1])<.204)
            ;[p.x,p.y,p.z]=to
          }
        }
        assert.equal(p.bearing,2.1)
        assert.equal(p.pitch,-.21)
      }
    }finally{doors[0].dispose()}
  }
  const noA=createUniversityPublicPortals('light',{...station,entrances:entrances.slice(1)},true)
  try{
    assert.deepEqual(noA.map(d=>d.label),['B'])
    assert.ok(!noA[0].contains(a.foot))
    assert.ok(!noA[0].terrainCut(0,-192,192).includes('worldPos.y<9.16'))
  }finally{noA[0].dispose()}
})


test('The exact University B archive fits only its recessed ground owner and preserves the recorded platform',{
  skip:!process.env.RATIKKA_METRO_PRIVATE_PACK,
},async()=>{
  const root=process.env.RATIKKA_METRO_PRIVATE_PACK!
  const packed=(file:string)=>{
    const bytes=readFileSync(join(root,'city',file))
    return JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString())
  }
  const station=(packed('metro.rc').stations as Station[]).find(s=>s.id==='1000104')!
  const tile=hydrate(packed('tiles/'+recess.shellTile+'.rc'))
  const doors=createUniversityPublicPortals('light',station,true)
  const r=new StreetPortals(doors,new Set([station.id]),new Set(['3-0']))
  try{
    assert.ok(station.platform.every(p=>p[1]===-22))
    assert.deepEqual(r.doors.map(d=>d.entrance),[entries.B.id,entries.A.id])
    assert.equal(r.components.length,1)
    const fitted=await r.fitTile(tile),owner=tile.buildings.find(b=>b.id===recess.recessOwner)!
    assert.ok(owner)
    assert.equal(fitted.walls,tile.walls)
    for(const [i,b] of tile.buildings.entries()){
      if(b===owner){
        assert.notEqual(fitted.buildings[i],b)
        assert.equal(fitted.buildings[i].tri,b.tri)
        assert.equal(fitted.buildings[i].rings,b.rings)
      }else assert.equal(fitted.buildings[i],b)
    }
    const moved={...owner,tri:owner.tri.slice()}
    moved.tri[0]++
    await assert.rejects(r.fitTile({...tile,buildings:tile.buildings.map(b=>b===owner?moved:b)}),/revision changed/)
  }finally{for(const d of r.components)d.dispose()}
})

test('F has 31 upper treads and an independent west stair, not a renamed A sill',()=>{
  assert.equal(f.stepCount,31)
  assert.equal(f.ways.upper,'303856353')
  assert.equal(f.ways.lower,'303856356')
  assert.equal(f.intermediate,a.intermediate)
  assert.ok(Math.hypot(a.comb[0]-f.comb[0],a.comb[2]-f.comb[2])>9)
  const station:Station={id:'1000104',fi:'Helsingin yliopisto',sv:'Helsingfors universitet',
    platform:[[139,-22,-237],[206,-22,-369],[171,-22,-386],[97,-22,-258]],
    entrances:[{id:entries.A.id,label:'A',x:87,y:6.28,z:-160,landing:bank.landing},
               {id:entries.B.id,label:'B',x:73,y:6.01,z:-254,landing:bank.landing}]}
  for(const quality of ['high','light'] as const){
    const doors=createUniversityPublicPortals(quality,station,true,true)
    const r=new StreetPortals(doors,new Set([station.id]),new Set(['3-0']))
    try{
      assert.deepEqual(doors.map(d=>d.label),['B','A','F'])
      assert.equal(r.components.length,1)
      assert.deepEqual(doors[2].threshold.point,f.door)
      assert.ok(doors[2].contains(f.foot))
      assert.ok(!doors[2].contains([98,5.5,-5.81]),'D remains outside the F pilot')
      for(const src of [vuori,kaisa,walk]){
        for(const path of [src.slice(1),src.slice(1).reverse()]){
          const [x,y,z]=path[0],p={x,y,z,bearing:3.11,pitch:.14}
          for(let i=1;i<path.length;i++){
            const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/.07)
            for(let j=1;j<=n;j++){
              const x=a[0]+(b[0]-a[0])*j/n,z=a[2]+(b[2]-a[2])*j/n
              const to=stationStep(doors[0].contact,p,x,z)
              assert.ok(to,JSON.stringify({quality,i,j,p,x,z}))
              assert.ok(Math.abs(to[1]-p.y)<.204)
              ;[p.x,p.y,p.z]=to
            }
          }
          assert.equal(p.bearing,3.11)
          assert.equal(p.pitch,.14)
        }
      }
    }finally{doors[0].dispose()}
  }
})

test('a replacement F canopy identifies only its known legacy pieces, or fails shut',()=>{
  const cover=Array.from({length:17},(_,i):KaisaPart=>
    [86.6,89.3,-145.2+i/2,-144.9+i/2,11.83,11.83,.09,6911096])
  const other:KaisaPart=[167.45,168,-273,-271,6,6,.08,6911096]
  const rows=vuorikatuLegacyCover([...cover,other])
  assert.equal(rows?.size,17)
  assert.ok(!rows?.has(other))
  assert.equal(vuorikatuLegacyCover([...cover.slice(1),other]),undefined)
  assert.equal(vuorikatuLegacyCover(undefined),undefined)
})
