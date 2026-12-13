// Offline QA against both solved X54 section orders, including the crossover.
import assert from 'node:assert/strict'
import {routesFrom} from '../core/route.js'
import {dutyRoutes,bodySections} from '../core/duties.js'
import {buildSupports} from './index.js'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

const source=new URL('../city/paths.rc',import.meta.url)
if(!existsSync(source))process.exit(0)
const paths=JSON.parse(gunzipSync(readFileSync(source)))
const routes=routesFrom(paths)
const block=(mesh,_,centre)=>{
  if(!mesh)return
  const p=mesh.geometry.attributes.position
  for(let i=0;i<p.count;i++){
    assert.ok(Number.isFinite(p.getY(i)))
    assert.ok(Math.hypot(p.getX(i)-centre.x,p.getZ(i)-centre.z)<200)
  }
}
const bases=buildSupports(routes,paths.contact,block)
assert.deepEqual(bases,paths.contact.flatMap(r=>r.bases))
assert.ok(bases.length>150)
const lengths=[8.8,5.15,6.1,5.15,8.8]
for(const route of Object.values(dutyRoutes(routes,paths.turns))){
  let gap=Infinity
  for(let s=route.first;s<=route.last;s+=.25){
    const p=route.pose(s)
    const near=bases.filter(([x,,z])=>(x-p.x)**2+(z-p.z)**2<400)
    if(!near.length)continue
    for(const flip of [true,false]){
      const sections=bodySections(route,s,lengths,flip)
      for(const [x,,z] of near)for(const [i,b] of sections.entries()){
        const dx=x-b.x,dz=z-b.z,u=Math.sin(b.yaw),v=Math.cos(b.yaw)
        const along=Math.max(0,Math.abs(dx*u+dz*v)-lengths[i]/2)
        const across=Math.max(0,Math.abs(dx*v-dz*u)-1.25)
        gap=Math.min(gap,Math.hypot(along,across)-.18)
      }
    }
  }
  console.log(route.key,'minimum base clearance (m)',gap)
  assert.ok(gap>.10)
}
