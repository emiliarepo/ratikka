// Replay the same surveyed targets with the client's walking acceleration and collision sweep.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {readRC} from './ajot.mjs'
import {fittings} from './waychecks/paths.mjs'
import {assertPaths,wholeRoutes,routesFrom} from '../web/core/route.js'
import {numbers,list} from '../web/core/rc.js'
import {Ground,hydrate,cellKey} from '../web/town/ground/spatial.js'
import {stepWalker} from '../web/core/stride.js'
import {fitBridges,section} from '../web/town/bridges/index.js'

const dir=process.argv[2]
const paths=wholeRoutes(readRC(dir,'paths'))
assertPaths(paths)
const meta:unknown=JSON.parse(readFileSync(join(dir,'city.json'),'utf8'))
const ground=new class extends Ground{
  override surface(x:number,z:number,y=NaN){
    const key=cellKey(x,z)
    if(this.keys.has(key)&&!this.tiles.has(key)){
      const oldest=this.tiles.keys().next()
      if(this.tiles.size>=24&&!oldest.done)this.tiles.delete(oldest.value)
      this.tiles.set(key,hydrate(readRC(dir,'tiles/'+key)))
    }
    return super.surface(x,z,y)
  }
}(meta,{...paths,bridges:fitBridges(fittings(paths).bridges,routesFrom(paths))},section)

function walk(points:number[][],hz:number){
  const [x,y,z]=points[0],p={x,y,z,bearing:0},v={x:0,z:0}
  const kinds=new Set<string>()
  const trace=[[x,y,z]]
  let length=0,steps=0
  for(const [a,,b] of points.slice(1)){
    const gap=()=>Math.hypot(a-p.x,b-p.z)
    const limit=steps+Math.ceil((gap()/1.76+1)*hz)
    while(gap()>.13){
      if(++steps>limit)return {hz,blocked:p}
      p.bearing=Math.atan2(a-p.x,p.z-b)
      length+=stepWalker<typeof p>(p,v,{forward:1},1/hz,ground)
      const last=trace[trace.length-1]
      if(Math.hypot(last[0]-p.x,last[2]-p.z)>.2)trace.push([p.x,p.y,p.z])
      kinds.add(ground.surface(p.x,p.z,p.y).kind)
    }
  }
  trace.push([p.x,p.y,p.z])
  return {hz,length,trace,kinds:[...kinds],end:p,finish:ground.surface(p.x,p.z,p.y).kind}
}

const jobs:unknown=JSON.parse(readFileSync(0,'utf8'))
assert(list(jobs))
console.log(JSON.stringify(jobs.map(points=>{
  assert(list(points)&&points.length>=2&&points.every((q):q is number[]=>numbers(q)&&q.length===3))
  return [15,60].map(hz=>walk(points,hz))
})))
