import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {Group,Ray,Raycaster,Vector3} from 'three'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {stationStep} from '../web/stations/parts/access/walk-surface.js'
import {StreetPortals,crossedStreetPortal} from '../web/stations/parts/access/street-portal.js'
import {universityA,universityBank as bank,universityB,universityEntranceEvidence as entries} from '../web/stations/metro/university/public-fit.js'
import {createUniversityPublicGeometry,universityAWalk,universityBWalk,universityDWalk,universityEWalk,universityFWalk} from '../web/stations/metro/university/public-geometry.js'
import {createUniversityPublicPortals} from '../web/stations/metro/university/public-portal.js'
import {appendUniversityEast,fitUniversityEastThreshold,universityEast as e,universityEastTerrainCut,universityEastCutsTerrain} from '../web/stations/metro/university/east.js'
import type {Point,Station} from '../web/stations/parts/platforms/frame.js'
import {geometryDir} from './fixtures/metro-geometry.mjs'
const station:Station={
  id:'1000104',fi:'Helsingin yliopisto',sv:'Helsingfors universitet',
  platform:[[139,-22,-237],[206,-22,-369],[171,-22,-386],[97,-22,-258]],
  entrances:[{id:entries.A.id,label:'A',x:87,y:6.28,z:-160,landing:bank.landing},
    {id:entries.B.id,label:'B',x:73,y:6.01,z:-254,landing:bank.landing}],
}

test('E is the physical stairs at Kaisaniemenkatu 9–11 and not a private lift, bank, or duplicate island',()=>{
  assert.equal(e.landmarkId,entries.E.id)
  assert.equal(e.cityRecord,57961)
  assert.equal(e.stepFree,false)
  assert.equal(e.addr,'Kaisaniemenkatu 9–11')
  assert.deepEqual(e.ways,{head:'95846367',steps:'300629901',east:'300629897',returnB:'300629898',bankBranch:'300629900'})
  assert.equal(e.supportedBankBranch,false)
  assert.ok(Math.hypot(e.door[0]-e.outerPlane[0],e.door[2]-e.outerPlane[2])>1.8)
  assert.deepEqual(e.points.at(-1),universityB.toe)
  assert.deepEqual(universityEWalk.at(-1),bank.landing)
  const inactive=createUniversityPublicPortals('light',station,true,true,true)
  const active=createUniversityPublicPortals('light',station,true,true,true,true)
  try{
    assert.deepEqual(inactive.map(d=>d.label),['B','A','F','D'])
    const r=new StreetPortals(active,new Set([station.id]),new Set(['3-0']))
    assert.deepEqual(active.map(d=>d.label),['B','A','F','D','E'])
    assert.equal(r.components.length,1)
    assert.equal(active[4].contact,active[0].contact)
    assert.ok(!active[4].contains([e.east[0],-22,e.east[2]]))
    const {point:[x,y,z],outward}=active[4].threshold
    const edge=(s:number,w:number):Point=>[x+Math.sin(outward)*s+Math.cos(outward)*w,y,z-Math.cos(outward)*s+Math.sin(outward)*w]
    assert.ok(crossedStreetPortal(active[4].threshold,edge(.05,0),edge(-.05,0),true))
    assert.ok(!crossedStreetPortal(active[4].threshold,edge(.05,1.4),edge(-.05,1.4),true))
  }finally{inactive[0].dispose();active[0].dispose()}
})

test('E traverses two fixed flights to the original hall, then the unchanged packed island, in both directions and tiers',()=>{
  for(const quality of ['light','high'] as const){
    const g=createUniversityPublicGeometry(quality,true,true,true,true)
    try{
      for(const support of [universityEWalk,universityAWalk,universityBWalk,universityDWalk,universityFWalk]){
        assert.deepEqual(support.at(-1),bank.landing)
        for(const path of [support.slice(1),support.slice(1).reverse()]){
          const [x,y,z]=path[0],p={x,y,z,bearing:1.27,pitch:-.12}
          let count=0
          for(let i=1;i<path.length;i++){
            const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/.074)
            for(let j=1;j<=n;j++){
              const x=a[0]+(b[0]-a[0])*j/n,z=a[2]+(b[2]-a[2])*j/n
              const m=stationStep(g.contact,p,x,z)
              assert.ok(m,JSON.stringify({quality,i,j,p,x,z,path:path[0],trace:g.mesh.debug()}))
              assert.ok(Math.abs(m[1]-p.y)<.206)
              assert.equal(g.contains(m),true)
              ;[p.x,p.y,p.z]=m
              count++
            }
          }
          assert.ok(count>900)
          assert.equal(p.bearing,1.27);assert.equal(p.pitch,-.12)
        }
      }
      assert.ok(!g.contains([e.door[0],-22,e.door[2]]))
      assert.ok(!g.contains([135,-22,-278]))
    }finally{g.dispose()}
  }
})

test('the exact E fit cuts only b740978 at the recess and negotiates the original street in both directions', {skip:!geometryDir},async()=>{
  const json=(p:string)=>JSON.parse(readFileSync(geometryDir+'/'+p).toString())
  const rc=(p:string)=>JSON.parse(gunzipSync(readFileSync(geometryDir+'/'+p)).toString())
  const tile=hydrate(rc('tiles/0_-2.rc'))
  const src=tile.buildings.find(b=>b.id==='b740978')!
  const out=await fitUniversityEastThreshold(tile)
  const cut=out.buildings.find(b=>b.id==='b740978')!
  assert.equal(src.tri,cut.tri)
  assert.ok(out.buildings.filter(b=>b!==cut).every(b=>tile.buildings.includes(b)))
  assert.equal(universityEastTerrainCut(192,-384,192),'')
  assert.ok(universityEastTerrainCut(0,-384,192).includes('worldPos.y<10.32'))
  for(const p of [[117.60,7.8,-240.70],[120.18,8.9,-239.52],[119.02,9.35,-237.30]] as const)
    assert.ok(universityEastCutsTerrain(p),p.join(','))
  for(const p of [[114.5,6.5,-242.7],[119.5,8.2,-241.5],[120.18,12,-239.52],[130.2,8.1,-239.52]] as const)
    assert.ok(!universityEastCutsTerrain(p),p.join(','))
  const x=Math.sin(e.outward),z=-Math.cos(e.outward),cx=Math.cos(e.outward),cz=Math.sin(e.outward)
  function hits(positions:ArrayLike<number>,height:number,across:number){
    const ray=new Ray(new Vector3(e.door[0]+x*5+cx*across,height,e.door[2]+z*5+cz*across),new Vector3(-x,0,-z)),results:number[]=[]
    for(let i=0;i<positions.length;i+=9){
      const at=(j:number)=>new Vector3(tile.x+96+positions[j]/100,positions[j+1]/100,tile.z+96+positions[j+2]/100)
      const p=ray.intersectTriangle(at(i),at(i+3),at(i+6),false,new Vector3())
      if(p&&p.distanceTo(ray.origin)<5)results.push(p.distanceTo(ray.origin))
    }
    return results
  }
  assert.ok(hits(src.tri,7.4,0).length>0)
  assert.deepEqual(hits(cut.renderTri!,7.4,0),[])
  for(const [h,a] of [[11.5,0],[7.4,1.8],[7.4,-1.8]]){
    const before=hits(src.tri,h,a),after=hits(cut.renderTri!,h,a)
    assert.ok(before.length)
    assert.equal(after.length,before.length)
    assert.ok(after.every((v,i)=>Math.abs(v-before[i])<1e-8))
  }
  const ground=new Ground(json('city.json'),rc('paths.rc'))
  // The station probe needs floor outside the doorway. Only the
  // pavement should be visible there, all the way across the slope.
  ground.tiles.set(tile.key,tile)
  const group=new Group(),east=appendUniversityEast(group,'light')
  const front=Math.hypot(e.outerPlane[0]-e.door[0],e.outerPlane[2]-e.door[2])
  try{
    for(const w of [-1,0,1])for(const offset of [-.08,.14,.75]){
      const d=front+offset,u=e.door[0]+x*d+cx*w,v=e.door[2]+z*d+cz*w
      const ray=new Raycaster(new Vector3(u,e.door[1]+.5,v),new Vector3(0,-1,0),0,.7)
      const [hit]=ray.intersectObject(group)
      assert.ok(hit)
      if(offset>0)assert.ok(hit.point.y<ground.surface(u,v).y,`station floor above pavement at ${u}, ${v}`)
      else assert.ok(hit.point.y>e.door[1]-.025)
    }
  }finally{east.dispose()}
  const doors=createUniversityPublicPortals('light',station,true,true,true,true),d=doors.at(-1)!
  const r=new StreetPortals(doors,new Set([station.id]),new Set(['3-0']))
  ground.tiles.set(tile.key,await d.fitTile!(tile));ground.passageContact=(from,x,z)=>r.pavement(from,x,z)
  try{
    const from=d.streetStart!,to=d.threshold.point
    const distance=Math.hypot(from[0]-to[0],from[2]-to[2])
    assert.ok(!ground.surface(from[0],from[2]).blocked)
    for(const [start,end] of [[from,to],[to,from]]){
      const [x,y,z]=start,p={x,y,z},n=Math.ceil(distance/.058)
      for(let i=1;i<=n;i++){
        const x=start[0]+(end[0]-start[0])*i/n,z=start[2]+(end[2]-start[2])*i/n
        assert.ok(ground.move(p,x-p.x,z-p.z),JSON.stringify({i,p,x,z}))
      }
      assert.ok(Math.abs(p.y-end[1])<.12)
    }
    assert.ok(!d.contains([universityA.door[0],universityA.door[1]+5,universityA.door[2]]))
  }finally{d.dispose()}
})
