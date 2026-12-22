// Offline QA against both solved X54 section orders, including the crossover.
import assert from 'node:assert/strict'
import {routesFrom} from '../web/core/route.js'
import {finite,list,record} from '../web/core/rc.js'
import {dutyRoutes,bodySections} from '../web/travel/duties.js'
import {buildSupports,networkWires,type ContactEmit} from '../web/town/track/wires/index.js'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'

const source=process.argv[2]??new URL('../web/city/paths.rc',import.meta.url)
if(!existsSync(source))process.exit(0)
const paths:unknown=JSON.parse(gunzipSync(readFileSync(source)).toString())
if(!record(paths))throw Error('Expected compiled contact path data')
const routes=routesFrom(paths)
const block:ContactEmit<null>=(mesh,_,centre)=>{
  if(!mesh)return
  const p=mesh.geometry.attributes.position
  for(let i=0;i<p.count;i++){
    assert.ok(Number.isFinite(p.getY(i)))
    assert.ok(Math.hypot(p.getX(i)-centre.x,p.getZ(i)-centre.z)<200)
  }
}
const bases=buildSupports(routes,paths.contact,block,null,undefined,undefined,paths.contactNetwork)
const extra=record(paths.contactNetwork)?paths.contactNetwork.rows:[]
if(!list(paths.contact)||!list(extra))throw Error('Expected compiled contact supports')
const expected=[...paths.contact,...extra].flatMap(row=>{
  if(!record(row)||!list(row.bases))throw Error('Expected compiled support bases')
  return row.bases
})
assert.deepEqual(bases,expected)
assert.ok(bases.length>150)
if(paths.contactNetwork){
  // Check endpoints and interior samples in both orientation orders. A route
  // with no independent track must add no wire geometry.
  const network=paths.contactNetwork
  const point=networkWires(routes,network,()=>{},null)
  if(!record(network)||!record(network.shared))throw Error('Expected compiled shared contact spans')
  for(const [key,runs] of Object.entries(network.shared)){
    if(!list(runs))throw Error('Expected compiled contact runs')
    for(const run of runs){
      if(!list(run))throw Error('Expected compiled contact run')
      const [a,b,owner,c,d]=run
      if(!finite(a)||!finite(b)||typeof owner!=='string'||!finite(c)||!finite(d))
        throw Error('Expected compiled contact run endpoints')
      for(const t of [0,.25,.5,.75,1]){
        const p=point(key,a+(b-a)*t),q=point(owner,c+(d-c)*t)
        assert.ok(Math.hypot(...p.map((x,i)=>x-q[i]))<1e-5)
      }
    }
  }
  const route=routes['12-0']
  let vertices=0
  const count:ContactEmit<null>=mesh=>{if(mesh)vertices+=mesh.geometry.attributes.position.count}
  networkWires(routes,{shared:{'12-0':[]}},count,null)
  const original=vertices
  vertices=0
  networkWires({...routes,'13-0':route},{shared:{'13-0':[[0,route.length,'12-0',0,route.length]],'12-0':[]}},count,null)
  assert.ok(original>0)
  assert.equal(vertices,original)
}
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
