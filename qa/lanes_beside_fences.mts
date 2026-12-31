// node qa/lanes_beside_fences.mjs CITY [PART PARTS] [X,Z ...]
// Every road beside a fence, with the fences and without. Lists the roads that cars lose because of a fence. With places, only the roads within 100 m of them.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {readRC} from './ajot.mjs'
import {openFarView} from './far-land.mjs'
import {routesFrom} from '../web/core/route.js'
import {record} from '../web/core/rc.js'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {cellKey,Ground,hydrate} from '../web/town/ground/spatial.js'
import {FENCE} from '../web/town/streets/fences/record.js'
import {flatWays,packedWays} from '../web/life/traffic/flow/map.js'
import {build} from '../web/life/traffic/flow/net.js'
import {course} from '../web/life/traffic/flow/lanes.js'
import {createSite} from '../web/life/traffic/flow/site.js'
import type {TrafficData} from '../web/life/traffic/index.js'
import {bridgeFittings} from './waychecks/paths.mjs'

const [,,dir='web/city',part='0',parts='1',...near]=process.argv,places=near.map(p=>p.split(',').map(Number))
const paths=readRC(dir,'paths'),meta:unknown=JSON.parse(readFileSync(join(dir,'city.json'),'utf8'))
if(!record(paths))throw Error('Bad paths')
paths.bridges=fitBridges(bridgeFittings(paths.bridges),routesFrom(paths))
const {land,bounds}=await openFarView(dir),roads=readRC(dir,'traffic') as TrafficData
const world=()=>{const ground=new Ground(meta,paths,section);return {ground,site:createSite(ground,land)}}
const fenced=world(),bare=world(),net=build(packedWays(flatWays(roads,true)!),bounds,true,fenced.ground.levels.platforms)

/** Both grounds have the tiles around a road. Few stay, for the memory. */
const has=new Map<string,boolean>()
function open(x0:number,z0:number,x1:number,z1:number){
  let any=false
  for(let x=x0;x<x1+192;x+=192)for(let z=z0;z<z1+192;z+=192){
    const key=cellKey(Math.min(x,x1),Math.min(z,z1))
    if(!fenced.ground.keys.has(key))continue
    if(!has.has(key)){
      if(has.size>120)for(const old of [...has.keys()].slice(0,60)){has.delete(old);fenced.ground.tiles.delete(old);bare.ground.tiles.delete(old)}
      const tile=hydrate(readRC(dir,'tiles/'+key)),plain=hydrate(readRC(dir,'tiles/'+key)),fences=tile.walls?.some(([id])=>id.startsWith(FENCE))??false
      if(plain.walls)plain.walls=plain.walls.filter(([id])=>!id.startsWith(FENCE))
      fenced.ground.tiles.set(key,tile);bare.ground.tiles.set(key,plain);has.set(key,fences)
    }
    any||=has.get(key)!
  }
  return any
}
const order=Array.from(net.rank,(_,e)=>e).map(e=>{
  const q=net.points.subarray(2*net.first[e],2*net.first[e+1])
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
  for(let i=0;i<q.length;i+=2){x0=Math.min(x0,q[i]);x1=Math.max(x1,q[i]);z0=Math.min(z0,q[i+1]);z1=Math.max(z1,q[i+1])}
  return {e,x0,z0,x1,z1,cell:Math.floor(x0/576)*1e4+Math.floor(z0/192)}
}).filter(q=>!places.length||places.some(([x,z])=>x>q.x0-100&&x<q.x1+100&&z>q.z0-100&&z<q.z1+100)).sort((a,b)=>a.cell-b.cell)
const share=order.slice(Math.floor(order.length*Number(part)/Number(parts)),Math.floor(order.length*(Number(part)+1)/Number(parts)))
let seen=0,closed=0
for(const {e,x0,z0,x1,z1} of share){
  if(!open(x0-12,z0-12,x1+12,z1+12))continue
  seen++
  const a=course(net,e,fenced.site),b=course(net,e,bare.site),mid=[(x0+x1)/2,(z0+z1)/2].map(Math.round)
  if(b.open&&!a.open){closed++;console.log(JSON.stringify({lost:'road',at:mid,rank:net.rank[e]}))}
}
console.log(JSON.stringify({done:true,roads:seen,closed}))
