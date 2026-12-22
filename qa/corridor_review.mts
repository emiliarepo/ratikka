import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readRC} from './ajot.mjs'
import {measurements,stations,terrain} from './headways.mjs'
import {createPasilansilta} from '../web/town/bridges/pasila/index.js'
import {pasilaData,requiredSpans,structures,surface} from './network.mjs'
import {fittings,record} from './waychecks/paths.mjs'
import {routesFrom,type Route,type Stop} from '../web/core/route.js'
import {dutyRoutes} from '../web/travel/duties.js'
import {shortPlatforms} from '../web/vehicles/compact.js'
import {Ground,cellKey,hydrate,contains,localSurface,levelPaths,offset,type Platform} from '../web/town/ground/spatial.js'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {deck} from '../web/town/bridges/deck.js'
import {x54} from '../web/vehicles/artic/interior.js'
import {valmet} from '../web/vehicles/valmet/interior.js'

type Point={x:number;y:number;z:number}
function walk(ground:Pick<Ground,'move'|'surface'>,points:Point[],hz:number,exit=false){
  const p={...points[0]}
  let steps=0
  for(const q of points.slice(1)){
    const n=Math.ceil(Math.hypot(q.x-p.x,q.z-p.z)*hz/3.8)
    const dx=(q.x-p.x)/n,dz=(q.z-p.z)/n
    for(let i=0;i<n;i++){
      steps++
      if(!ground.move(p,dx,dz)||(!exit||q!==points.at(-1))&&ground.surface(p.x,p.z,p.y).kind!=='platform')
        return {hz,steps,blocked:{...p,dx,dz}}
    }
  }
  if(exit&&ground.surface(p.x,p.z,p.y).kind==='platform')return {hz,steps,blocked:p}
  return {hz,steps}
}

function approaches(ground:Ground,platform:Platform,landings:Point[]){
  const points=platform.points.map(p=>{
    const [x,y,z]=offset(p,platform.side*1.83)
    return {x,y,z}
  })
  const gap=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
  return [points,points.slice().reverse()].map(path=>{
    const [toe,next]=path,k=1/gap(toe,next)
    const start=landings.reduce((a,b)=>gap(a,toe)<gap(b,toe)?a:b)
    const end={x:toe.x+(toe.x-next.x)*k,y:toe.y,z:toe.z+(toe.z-next.z)*k}
    const ramp=path.slice(1).filter(p=>gap(p,toe)<gap(start,toe)).reverse()
    return [15,60].map(hz=>walk(ground,[start,...ramp,end],hz,true))
  })
}

function boarding(route:Route,stop:Stop,ground:Ground,platforms:Platform[],berth:Stop){
  const doors=(shortPlatforms(route.line)?valmet:x54).portals(route,{s:stop.s,doorSide:stop.side})
  const landings:Point[]=[],missed:number[]=[],sources=new Set<string>()
  for(const [index,d] of doors.entries()){
    const hit=[1.73,2.1,2.5,2.9].some(out=>{
      const {x,z}='sill' in d?d.point(out,d.entryOffset):d.point(out)
      const p=ground.surface(x,z,d.y+('sill' in d?d.sill:.27))
      if(p.kind!=='platform'||p.source!==berth.code||p.blocked||Math.abs(p.y-d.y)>=.65)return false
      if(p.source)sources.add(p.source)
      landings.push({x,y:p.y,z})
      return true
    })
    if(!hit)missed.push(index)
  }
  landings.sort((a,b)=>route.nearest(a.x,a.z,stop.s-18,stop.s+18).s-route.nearest(b.x,b.z,stop.s-18,stop.s+18).s)
  const walks=landings.length>1?[15,60].map(hz=>walk(ground,landings,hz)):[]
  const platform=platforms.find(p=>p.code===berth.code&&p.track===route.key)??platforms.find(p=>p.code===berth.code)
  const exits=platform&&landings.length?approaches(ground,platform,landings):[]
  return {exits,berth:berth.code,code:stop.code,name:stop.name,s:stop.s,side:stop.side,sources:[...sources],landings,missed,walks,
    ok:doors.length>1&&!missed.length&&walks.every(w=>!w.blocked)&&
      exits.some(end=>end.every(w=>!w.blocked))}
}

function review(dir:string,keys:string[]){
  const paths=readRC(dir,'paths'),meta:unknown=JSON.parse(readFileSync(join(dir,'city.json'),'utf8'))
  assert(record(paths)&&record(meta)&&!meta.partial&&typeof meta.sea==='number','Expected a complete packed city')
  const routes=routesFrom(paths),geometry=fittings(paths),sea=meta.sea
  const duties=paths.turns?dutyRoutes(routes,paths.turns):undefined
  const mesh=structures({...geometry,routes,pasila:pasilaData(paths.pasila)},{fitBridges,deck,contains})
  paths.bridges=fitBridges(geometry.bridges,routes)
  assert(levelPaths(paths))
  const ground=new class extends Ground{
    override surface(x:number,z:number,y=NaN){
      tileAt(x,z)
      return super.surface(x,z,y)
    }
  }(meta,paths,section)
  ground.pasila=createPasilansilta(paths)??undefined
  function tileAt(x:number,z:number):ReturnType<typeof hydrate>|undefined{
    const key=cellKey(x,z)
    if(!ground.keys.has(key))return
    let tile=ground.tiles.get(key)
    if(!tile){
      tile=hydrate(readRC(dir,'tiles/'+key))
      assert.equal(tile.key,key)
      const oldest=ground.tiles.keys().next()
      if(ground.tiles.size>=16&&!oldest.done)ground.tiles.delete(oldest.value)
      ground.tiles.set(key,tile)
    }
    return tile
  }
  function raw(x:number,z:number){
    const t=tileAt(x,z)
    if(!t)return null
    const {y,id}=localSurface(t,x,z)
    return {y,wet:y<sea+.048||id===255,medium:terrain(t.h,x-t.x,z-t.z,2),far:terrain(t.h,x-t.x,z-t.z,4)}
  }
  return keys.map(key=>{
    const route=duties?.[key]??routes[key]
    assert(route?.stops.length,'Missing service '+key)
    assert(route.stops.every(stop=>stop.code),'Missing stop code on '+key)
    const stats=measurements(route),lod=measurements(route),required=requiredSpans(route,geometry.bridges)
    const seen:Parameters<typeof surface>[3]={}
    const sections:{id:string;start:number;end:number}[]=[]
    const active=new Map<string,typeof sections[number]>()
    function mark(id:string,s:number){
      let row=active.get(id)
      if(!row||s-row.end>(id==='grade'||id==='bend'?1:.2)){
        row={id,start:s,end:s}
        sections.push(row)
        active.set(id,row)
      }
      row.end=s
    }
    let samples=0
    const world={ground:raw,deck:mesh}
    for(const p of stations(route)){
      if(p.s<route.first-17||p.s>route.last+17)continue
      samples++
      const {s}=p
      surface(p,world,required.spans.find(r=>s>=r.a&&s<=r.b)?.id,seen,stats.check,lod.check)
      const d=mesh(p.x,p.z,p.y)
      if(d.id)mark('deck-'+d.id,s)
      if(d.roof){
        mark('under-'+d.roof,s)
        if(route.line==='15')stats.check('wireDeficitM',7.1+p.y-d.overhead,s,.005,{id:d.roof})
      }
      const pose=route.pose(s)
      if(Math.abs(pose.grade)>=.04)mark('grade',s)
      if(Math.abs(pose.curvature)>=1/45)mark('bend',s)
    }
    const {peaks,failures}=stats.report()
    for(const f of failures)sections.push({id:f.name,start:f.start,end:f.end})
    const turn=duties?.[key].turn
    const stops=route.stops.map((stop,i)=>{
      const berth=duties&&turn?.reverse&&i===route.stops.length-1?duties[turn.to].stops[0]:stop
      const published=routes[key].stops[i]
      return {...boarding(route,stop,ground,paths.platforms,berth),published:published.code}
    })
    const missing=required.ids.filter(id=>!seen[id])
    return {key,first:route.first,last:route.last,samples,peaks,failures,missing,lod:lod.report().failures,stops,sections,
      ok:!missing.length&&!failures.length&&stops.every(p=>p.ok)}
  })
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [dir,...keys]=process.argv.slice(2)
  assert(keys.length,'Usage: node qa/corridor_review.mjs CITY KEY [KEY ...]')
  const report=review(dir,keys)
  console.log(JSON.stringify(report))
  if(report.some(r=>!r.ok))process.exitCode=1
}
