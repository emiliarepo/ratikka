// Throw passengers off at random stops and prove that each lands somewhere safe.
//   node qa/landings.mjs [CITY] [CATCHES] [SEED]
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {fittings} from './waychecks/paths.mjs'
import {assertPaths,wholeRoutes,routesFrom} from '../web/core/route.js'
import {cellKey,contains,Ground,hydrate} from '../web/town/ground/spatial.js'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {findLanding,flight,type Landing} from '../web/scene/inspectors/landing.js'

export const seasons=['summer','autumn','winter','spring'] as const
export interface Catch {route:string;stop:string;season:string;ms:number;landing:Landing|null}
export interface Report {catches:Catch[];faults:string[];skipped:number}

export function seeded(seed:number){
  let a=seed>>>0
  return ()=>{
    a=a+0x6D2B79F5>>>0
    let t=Math.imul(a^a>>>15,1|a)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}
export function openCity(folder:string){
  const read=(name:string):unknown=>{
    const bytes=readFileSync(resolve(folder,name))
    return JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString())
  }
  const raw=wholeRoutes(read('paths.rc'))
  assertPaths(raw)
  const routes=routesFrom(raw),ground=new Ground(read('city.json'),{...raw,bridges:fitBridges(fittings(raw).bridges,routes)},section)
  const loaded:string[]=[]
  function load(key:string){
    if(ground.tiles.has(key)||!existsSync(resolve(folder,'tiles',key+'.rc')))return
    ground.tiles.set(key,hydrate(read('tiles/'+key+'.rc')))
    loaded.push(key)
    while(loaded.length>60)ground.tiles.delete(loaded.shift()!)
  }
  function around(x:number,z:number){
    for(let i=-1;i<=1;i++)for(let k=-1;k<=1;k++)load(cellKey(x+i*70,z+k*70))
  }
  const platforms=[...new Set([...ground.levels.lookup.values()].flatMap(rows=>rows.flatMap(row=>row.platform?[row.obj]:[])))]
  return {routes,ground,around,load,platforms,paths:raw}
}

type Rings=Parameters<typeof contains>[2][]
const within=(shape:readonly Rings[],x:number,z:number)=>shape.some(r=>contains(x,z,r[0])&&!r.slice(1).some(h=>contains(x,z,h)))

/** Independent of the search: look at the result the way the walking game does. */
function inspect(ground:Ground,{foot,soft,apex}:Landing,door:{x:number;y:number;z:number}):string|null{
  const p=ground.surface(foot.x,foot.z,foot.y),tile=ground.tiles.get(cellKey(foot.x,foot.z))
  if(p.blocked||Math.abs(p.y-foot.y)>.05)return 'no floor'
  for(const spot of [foot,soft]){
    const t=ground.tiles.get(cellKey(spot.x,spot.z))
    if(!t||t.buildings.some(b=>within(b.rings,spot.x,spot.z)))return 'inside a building'
  }
  if(!tile||Math.hypot(foot.x-door.x,foot.z-door.z)>75)return 'too far'
  const path=flight(door,soft,apex)
  for(let t=0;t<path.time;t+=.05){
    const q=path.at(t),over=ground.tiles.get(cellKey(q.x,q.z))
    if(over?.buildings.some(b=>typeof b.top==='number'&&b.top>q.y&&within(b.rings,q.x,q.z)))return 'flies through a building'
  }
  // A player with the stick held one way must be able to leave the spot.
  let ways=0
  for(let i=0;i<12;i++){
    const w={...foot},a=i*Math.PI/6
    let moved=0
    for(let n=0;n<40;n++)if(ground.move(w,Math.cos(a)*.1,Math.sin(a)*.1))moved+=.1
    if(moved>2.5)ways++
  }
  return ways>=3?null:'only '+ways+' ways out'
}

export function audit(folder:string,count:number,seed=1,only?:readonly string[]):Report{
  const {routes,ground,around}=openCity(folder),random=seeded(seed)
  // The client draws the platforms of the trains, so the packed ground has none to stand on.
  const keys=Object.keys(routes).filter(k=>only?only.includes(k):routes[k].vehicle!=='sm5'),report:Report={catches:[],faults:[],skipped:0}
  // Visit stops in order, so neighbouring catches reuse the loaded ground.
  const picks=Array.from({length:count},(_,i)=>({key:keys[i%keys.length],f:random()})).sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:a.f-b.f)
  for(const [i,{key,f}] of picks.entries()){
    const route=routes[key],stop=route.stops[Math.floor(f*route.stops.length)],season=seasons[i%4]
    const s=stop.s+random()*24-12,rail=route.pose(s),side=stop.side||1
    around(rail.x,rail.z)
    let foot
    for(const out of [2.2,2.6,3,3.4]){
      const q=route.pose(s,side*out),p=ground.surface(q.x,q.z,rail.y+.3)
      if(p.kind==='platform'&&!p.blocked){foot={x:q.x,y:p.y,z:q.z};break}
    }
    if(!foot){report.skipped++;continue}
    const q=route.pose(s,side*1.25),door={x:q.x,y:rail.y+1.45,z:q.z}
    const from=performance.now(),landing=findLanding(ground,door,foot,season,random),ms=performance.now()-from
    const item={route:key,stop:stop.name??stop.code??'',season,ms,landing}
    report.catches.push(item)
    const fault=landing&&inspect(ground,landing,door)
    if(fault&&landing)report.faults.push(`${key} ${item.stop} ${season} ${landing.kind} ${landing.foot.x.toFixed(1)},${landing.foot.z.toFixed(1)}: ${fault}`)
  }
  return report
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {catches,faults,skipped}=audit(process.argv[2]??'web/city',Number(process.argv[3]??2000),Number(process.argv[4]??1))
  const kinds:Record<string,number>={},none:Record<string,number>={},ms=catches.map(c=>c.ms).sort((a,b)=>a-b)
  for(const c of catches){
    const kind=c.landing?.kind??'slide'
    kinds[kind]=(kinds[kind]??0)+1
    if(!c.landing)none[c.route+' '+c.stop]=(none[c.route+' '+c.stop]??0)+1
  }
  const at=(f:number)=>ms[Math.floor(f*(ms.length-1))]?.toFixed(1)
  console.log({catches:catches.length,skipped,kinds,faults:faults.length,search:{median:at(.5),p95:at(.95),worst:at(1)}})
  console.log('No clear throw:',Object.entries(none).map(([k,n])=>k+' '+n).join(', '))
  for(const line of faults.slice(0,40))console.log(line)
  process.exitCode=faults.length?1:0
}
