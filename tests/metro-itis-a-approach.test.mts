import assert from 'node:assert/strict'
import {test} from 'node:test'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {Ground,hydrate,cellKey} from '../web/town/ground/spatial.js'
import {itisAReviewed} from '../web/stations/metro/itakeskus/a-approach-study.js'
import {itisWorld,itisLocal} from '../web/stations/metro/itakeskus/layout.js'
import {itisStreetRoute} from '../web/stations/metro/itakeskus/street-proof.js'
import {streetTie} from './fixtures/itakeskus-walk.mjs'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const dir=process.env.METRO_ITIS_A_CITY
const sha=(data:Buffer)=>createHash('sha256').update(data).digest('hex')
// Stop inside A by 0.53m: the rest of the approach reference overlaps
// the future hall mesh and is not authorized by this floor-only geometry fit.
const tie=itisWorld([streetTie.at[0],streetTie.packedY,streetTie.at[1]])
const w=(x:number,y:number,z:number):Point=>itisWorld([x,y,z])

import {Group} from 'three'
import {buildItisInterchange} from '../web/stations/metro/itakeskus/surface.js'
import {eastMeshProbe} from '../web/stations/metro/admission/mesh-probe.js'

import {easternAccessScene} from '../web/stations/metro/admission/scene.js'

test('exact original Ground supports the public raised forecourt route to B and back at 15/60 Hz',{skip:!dir},()=>{
  assert.ok(dir)
  const read=(p:string)=>readFileSync(join(dir,p)),release=read('../release.json')
  assert.equal(sha(release),itisAReviewed.release)
  const inventory=JSON.parse(String(release)) as Record<string,string>
  const decoded=(p:string)=>{
    const file=read(p)
    assert.equal(sha(file),inventory[p],p)
    return JSON.parse((file[0]===31?gunzipSync(file):file).toString())
  }
  const atlas=withStationCanvas(()=>easternAccessScene('light'))
  try {
    const g=new Ground(decoded('city.json'),decoded('paths.rc')),witness=itisStreetRoute('B').map(itisWorld)
    for(const k of new Set(witness.map(([x,,z])=>cellKey(x,z))))g.tiles.set(k,hydrate(decoded('tiles/'+k+'.rc')))
    const packedNative=g.surface(tie[0],tie[2])
    assert.ok(!packedNative.blocked&&Math.abs(packedNative.y-tie[1])<.06)
    const [bx,by,bz]=witness.at(-1)!
    const below=g.surface(bx,bz)
    assert.ok(Math.abs(below.y-by)>4)
    g.eastAccess=atlas.street
    assert.equal(g.surface(bx,bz,below.y).y,below.y)
    let steps=0
    for(const hz of [15,60]){
      const p={x:packedNative.x,y:packedNative.y,z:packedNative.z}
      for(const route of [witness,witness.toReversed()])for(let i=1;i<route.length;i++){
        const A=route[i-1],B=route[i],n=Math.ceil(Math.hypot(B[0]-A[0],B[2]-A[2])*hz/2.2)
        for(let tick=1;tick<=n;tick++){
          const t=tick/n,x=A[0]+t*(B[0]-A[0]),z=A[2]+t*(B[2]-A[2]),y=p.y
          assert.ok(g.move(p,x-p.x,z-p.z),JSON.stringify({i,tick,local:itisLocal([x,y,z])}))
          assert.equal(g.surface(p.x,p.z,p.y).source,'east-access')
          assert.ok(Math.abs(p.y-y)<.035)
          steps++
        }
        if(i===route.length-1&&route===witness)
          assert.ok(Math.hypot(p.x-bx,p.y-by,p.z-bz)<.035)
      }
      assert.ok(Math.hypot(p.x-packedNative.x,p.y-packedNative.y,p.z-packedNative.z)<.06)
    }
    console.log(steps,'actual archived Ground movement ticks through B bus forecourt')
  }finally{
    atlas.dispose()
  }
})

test('the canopy posts and benches leave room beside the centre of each public approach',()=>{
  const group=new Group(),dispose=buildItisInterchange(group,true,false)
  try{
    const mesh=eastMeshProbe(group)
    for(const door of ['A','B','C','D'] as const){
      const path=itisStreetRoute(door)
      for(let i=1;i<path.length;i++){
        const [x,y,z]=path[i-1],[u,h,v]=path[i],length=Math.hypot(u-x,v-z)
        for(const offset of [-.25,0,.25]){
          const a=offset*(v-z)/length,b=offset*(x-u)/length
          assert.ok(!mesh.body(w(x+a,y,z+b),w(u+a,h,v+b)),door+' '+mesh.debug())
        }
      }
    }
  }finally{dispose()}
})
