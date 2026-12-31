import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {register} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {alignment,deckIndex,measurements,onHelsinginkatu,stations,terrain} from './headways.mjs'

import {readElevations} from '../web/town/ground/elevations.js'
import {loadWeb} from './bridge-walks.mjs'
import {fittings,isPair,list,numbers,record,type AuditCrossing} from './waychecks/paths.mjs'
import type {Route,Routes,Stop} from '../web/core/route.js'
import type {Levels,contains as containsFn} from '../web/town/ground/spatial.js'
import type {x54} from '../web/vehicles/artic/interior.js'
import type {fitBridges as fitBridgesFn} from '../web/town/bridges/fit.js'
import type {deck as deckFn} from '../web/town/bridges/deck.js'

type Point2=[number,number]
type Rings=Point2[][]
type Solid={
  id:string|number
  base:number
  top:number
  wide?:boolean
  tri?:string|null
  x:number
  z:number
  triangles?:ArrayLike<number>
  uncertain?:boolean
}
type Pasila={rows:number[][];way:string}
type Sample=ReturnType<typeof stations> extends Generator<infer P>?P:never
type Seen=Record<string,{start:number;samples:number;end?:number}>

const shared=['w1182055791','w1315670052','w1119395118']
// Independent cuts from the projected 13-0 survey in compiler/overrides/13.json.
// Project to each directed path so changing a lead cannot shift the gate.
const cuts:Record<string,Point2[]>={
  w1103242090:[[1722.79,-998.47],[1735.52,-1013.14]],
  w637973481:[[1867.19,-1416.3],[1870.92,-1432.9]],
  w1184171057:[[338.58,-3416.09],[324.45,-3408.98]],
  w155457229:[[-622.9,-3150.77],[-921.6,-3080.74]]
}
const northern=Object.keys(cuts)
const primary=['w34140075','w1284482620',...shared,'w443799614']
const offsets=[-.559,-.5345,-.51,-.5,-.468,-.44,-.413,-.3,-.15,0,.15,.3,.413,.44,.468,.5,.51,.5345,.559]
const bin=(x:number,z:number)=>Math.floor(x/16)+65536*Math.floor(z/16)

function add<T>(grid:Map<number,T[]>,points:readonly Point2[],item:T){
  const xs=points.map(p=>Math.floor(p[0]/16)),zs=points.map(p=>Math.floor(p[1]/16))
  const right=Math.max(...xs),bottom=Math.max(...zs)
  for(let i=Math.min(...xs);i<=right;i++)for(let j=Math.min(...zs);j<=bottom;j++){
    const key=i+65536*j
    if(!grid.has(key))grid.set(key,[])
    grid.get(key)?.push(item)
  }
}

export function pasilaData(value:unknown):Pasila|undefined{
  if(value===undefined)return
  if(!record(value)||typeof value.way!=='string'||!list(value.rows)||!value.rows.every(numbers))
    throw Error('Bad Pasila mesh')
  return {way:value.way,rows:value.rows}
}

export function pasilaMesh({rows,way}:Pasila){
  const c=Math.cos(.233),s=Math.sin(.233),index=deckIndex()
  const point=(r:readonly number[],k:number)=>{
    const u=r[0],v=k<0?r[1]:k===0?r[27]:r[k+1]
    return [-700+c*u+s*v,r[14+Math.max(k,0)],-3133-s*u+c*v]
  }
  for(const [i,r] of rows.entries()){
    if(r.length!==28||!r.every(Number.isFinite)||i&&r[0]!==rows[i-1][0]+1)throw Error('Invalid Pasila row '+i)
    if(!i)continue
    for(let k=-1;k<12;k++){
      const a=point(rows[i-1],k),b=point(rows[i-1],k+1),d=point(r,k),e=point(r,k+1)
      index.triangle(a,b,e,way)
      index.triangle(a,e,d,way)
    }
  }
  return index
}

export function structures(paths:ReturnType<typeof fittings> & {routes:Routes;pasila?:Pasila},{fitBridges,deck,contains}:{fitBridges:typeof fitBridgesFn;deck:typeof deckFn;contains:typeof containsFn}){
  const index=deckIndex(),grid=new Map<number,{d:AuditCrossing;mesh:ReturnType<typeof deckIndex>}[]>()
  for(const b of fitBridges(paths.bridges,paths.routes)){
    deck(b,{box(){},along(_a,_b,draw){draw()},quad(a,q,c,d,color,map){
      if(map!=='grain'&&map!=='pave'&&color!==0x79756e&&color!==0xa8a196)return
      index.triangle(a,q,c,b.way)
      index.triangle(a,c,d,b.way)
    }})
  }
  for(const d of paths.crossings){
    const mesh=deckIndex()
    for(const [,,q] of d.faces){
      if(q.length%9||!q.every(Number.isFinite))throw Error('Invalid deck '+d.way)
      for(let i=0;i<q.length;i+=9)mesh.triangle(q.slice(i,i+3),q.slice(i+3,i+6),q.slice(i+6,i+9),d.way)
    }
    add(grid,d.outline,{d,mesh})
  }
  const pasila=paths.pasila&&pasilaMesh(paths.pasila)
  return (x:number,z:number,y:number)=>{
    let top=index.top(x,z),overhead=Infinity,roof:string|undefined,missing:string|undefined
    if(pasila){
      const p=pasila.top(x,z)
      if(p.y>top.y)top=p
    }
    for(const {mesh,d} of grid.get(bin(x,z))??[]){
      const p=mesh.top(x,z)
      if(northern.includes(d.way)&&!p.id&&contains(x,z,d.outline))missing=d.way
      if(p.y>y+1.65){
        const h=p.y-(d.depth??0)
        if(h<overhead){overhead=h;roof=d.way}
      }else if(p.y>top.y)top=p
    }
    return {...top,overhead,roof,missing}
  }
}

// A vertical ray through a closed LoD2 solid encounters alternating floors
// and roofs. An odd count is ambiguous, e.g. an open or clipped shell.
export function meshHit(b:Pick<Solid,'x'|'z'> & Partial<Pick<Solid,'triangles'|'id'|'tri'|'wide'>>,x:number,z:number,y:number){
  if(!b.triangles){
    if(typeof b.tri!=='string')throw Error('Bad mesh '+b.id)
    const bytes=Buffer.from(b.tri,'base64')
    const Type=b.wide?Int32Array:Int16Array
    if(!bytes.length||bytes.length%(9*Type.BYTES_PER_ELEMENT))throw Error('Bad mesh '+b.id)
    b.triangles=new Type(bytes.buffer,bytes.byteOffset,bytes.length/Type.BYTES_PER_ELEMENT)
  }
  const q=b.triangles,hits:number[]=[]
  for(let i=0;i<q.length;i+=9){
    const dx=(x-b.x)*100-q[i],dz=(z-b.z)*100-q[i+2]
    const ax=q[i+3]-q[i],az=q[i+5]-q[i+2],bx=q[i+6]-q[i],bz=q[i+8]-q[i+2]
    const det=ax*bz-az*bx
    if(!det)continue
    const u=(dx*bz-dz*bx)/det,v=(dz*ax-dx*az)/det
    if(u>=0&&v>=0&&u+v<=1)hits.push((q[i+1]+u*(q[i+4]-q[i+1])+v*(q[i+7]-q[i+1]))*.01)
  }
  hits.sort((a,b)=>a-b)
  const levels=hits.filter((h,i)=>!i||h-hits[i-1]>.0001)
  if(levels.length%2)return 'review'
  for(let i=0;i<levels.length;i+=2)if(levels[i]<y+3.6&&levels[i+1]>y+.2)return 'inside'
  return 'clear'
}

// Cache height and material grids for the tiles that `near` accepts. Every tile
// still gets its seams checked against its neighbours. Buildings are assigned
// to one owner cell even when their walls extend into neighbouring cells.
export function stream(meta:unknown,read:(name:string)=>unknown,contains:typeof containsFn,
  near:(i:number,k:number)=>boolean=()=>true){
  if(!record(meta)||meta.version!==1||meta.tileSize!==192||meta.partial||typeof meta.sea!=='number'||!Number.isFinite(meta.sea))
    throw Error('Expected complete RC1 city')
  const {cells,sea}=meta
  if(!list(cells)||!cells.every((key):key is string=>typeof key==='string'))throw Error('Invalid city cells')
  const tiles=new Map<string,{h:Int16Array;ground:Buffer;n:number;f:number}>()
  const rims=new Map<string,Int16Array[]>()
  const buildings=new Map<number,{solid:Solid;poly:Rings}[]>()
  for(const key of cells){
    const t=read('tiles/'+key+'.rc')
    if(!record(t)||typeof t.factor!=='number'||typeof t.ground!=='string'||
      typeof t.blocked!=='string'||typeof t.i!=='number'||typeof t.k!=='number'||!list(t.buildings))
      throw Error('Bad tile '+key)
    const n=192*t.factor+2
    const h=readElevations(t.h,t.hPlanes),ground=Buffer.from(t.ground,'base64')
    if(t.version!==1||t.i+'_'+t.k!==key||rims.has(key)||
      !Number.isInteger(t.factor)||t.factor<1||ground.length!==n*n||Buffer.from(t.blocked,'base64').length!==Math.ceil(193**2/8))
      throw Error('Bad tile '+key)
    // West, east, north and south edges.
    const rim=[[0,193],[192,193],[0,1],[193*192,1]].map(([at,step])=>Int16Array.from({length:193},(_,j)=>h[at+j*step]))
    for(const [side,[di,dj]] of [[-1,0],[1,0],[0,-1],[0,1]].entries()){
      const other=rims.get((t.i+di)+'_'+(t.k+dj))
      const j=other?rim[side].findIndex((v,n)=>v!==other[side^1][n]):-1
      if(j>=0)throw Error('Height seam '+key+' at '+j)
    }
    rims.set(key,rim)
    if(!near(t.i,t.k))continue
    tiles.set(key,{h,ground,n,f:t.factor})
    for(const b of t.buildings){
      if(!record(b))throw Error('Bad building')
      const {id,base,top,wide,mesh,tri,rings}=b
      if((typeof id!=='string'&&typeof id!=='number')||typeof base!=='number'||typeof top!=='number'||
         !Number.isFinite(base+top)||top<base||mesh&&typeof tri!=='string'||!list(rings))
        throw Error('Bad building '+id)
      const solid:Solid={id,base,top,wide:!!wide,tri:mesh&&typeof tri==='string'?tri:null,x:t.i*192+96,z:t.k*192+96}
      for(const poly of rings){
        if(!list(poly)||!poly.every((r):r is Point2[]=>list(r)&&r.every(isPair)))throw Error('Bad building rings '+id)
        add(buildings,poly[0],{solid,poly})
      }
    }
  }
  function ground(x:number,z:number){
    const i=Math.floor(x/192),j=Math.floor(z/192),tile=tiles.get(i+'_'+j)
    if(!tile)return null
    const {h,ground,n,f}=tile,u=x-i*192,v=z-j*192
    const y=terrain(h,u,v,1)
    return {y,wet:y<sea+.048||ground[(1+Math.floor(v*f))*n+1+Math.floor(u*f)]===255,
      medium:terrain(h,u,v,2),far:terrain(h,u,v,4)}
  }
  function building(x:number,z:number,y:number){
    let review:Solid|undefined
    for(const {solid:b,poly} of buildings.get(bin(x,z))??[]){
      if(b.top<y+.2||b.base>y+3.6)continue
      if(!contains(x,z,poly[0])||poly.slice(1).some(r=>contains(x,z,r)))continue
      const result=b.tri?meshHit(b,x,z,y):'inside'
      if(result==='inside')return b
      if(result==='review')review={...b,uncertain:true}
    }
    return review
  }
  return {ground,building,cells:rims.size}
}

type SpanRoute=Pick<Route,'key'|'line'> & {nearest(x:number,z:number):Pick<ReturnType<Route['nearest']>,'s'|'distance'>}
type SpanLink={way:string;points:readonly (readonly [number,number,number,...number[]])[]}
export function requiredSpans(route:SpanRoute,bridges:readonly SpanLink[]){
  const ids=route.line==='12'?primary:route.line==='11'?[...shared,...northern]:route.line==='13'?northern:[]
  const spans=[]
  for(const id of ids){
    const b=bridges.find(b=>b.way===id)
    const points=cuts[id]??(b&&[b.points[0],b.points[b.points.length-1]].map(([x,,z]):Point2=>[x,z]))
    if(!points)continue
    const ends=points.map(([x,z])=>route.nearest(x,z))
    const [a,e]=ends.sort((p,q)=>p.s-q.s)
    if(Math.max(a.distance,e.distance)>8||e.s-a.s<2)throw Error(route.key+' misses '+id)
    spans.push({id,a:a.s+1,b:e.s-1})
  }
  return {ids,spans}
}

type World={
  ground:ReturnType<typeof stream>['ground']
  deck(x:number,z:number,y:number):{y:number;id?:string;overhead:number;roof?:string;missing?:string}
  building(x:number,z:number,y:number):(Pick<Solid,'id'> & Partial<Pick<Solid,'base'|'top'|'uncertain'>>)|null|undefined
  levels:Pick<Levels,'at'>;portals:typeof x54.portals;angle:(a:number,b:number)=>number
}
type Check=ReturnType<typeof measurements>['check']
export function surface(p:Sample,world:Pick<World,'ground'|'deck'>,required:string|undefined,seen:Seen,check:Check,warn:Check){
  const {s,y}=p
  for(const side of offsets){
    const x=p.x-p.tz*side,z=p.z+p.tx*side
    const g=world.ground(x,z),d=world.deck(x,z,y)
    if(g){
      check('terrainMm',(g.y-y)*1000,s,-13+1e-6,side)
      warn('mediumMm',(g.medium-y)*1000,s,-13+1e-6,side)
      warn('farMm',(g.far-y)*1000,s,-13+1e-6,side)
    }
    if(d.id){
      check('deckMm',(d.y-y)*1000,s,-13+1e-6,{side,id:d.id})
      if(side===0&&Math.abs(d.y-y)<=.15){
        const item=seen[d.id]??={start:s,samples:0}
        item.end=s
        item.samples++
      }
    }
    if(d.roof)check('overheadDeficitM',3.6+y-d.overhead,s,0,{side,id:d.roof})
    if(d.missing||required&&d.id!==required||(!g||g.wet)&&!d.id)
      check('missingSupport',1,s,0,{side,expected:d.missing??required,actual:d.id,x,z})
    const support=required?d.y:Math.max(g&&!g.wet?g.y:-Infinity,d.y)
    if(Number.isFinite(support))check('gapMm',(y-support)*1000,s,150,{side,id:d.id})
  }
}

export function doorsAt(route:Route,stop:Stop,{portals,levels}:Pick<World,'portals'|'levels'>){
  const doors=portals(route,{s:stop.s,doorSide:stop.side,flip:false})
  if(doors.length!==5)throw Error('Missing door geometry at '+stop.name)
  const missed=[]
  for(const d of doors){
    const hit=[1.73,2.1,2.5,2.9].some(out=>{
      const {x,z}=d.point(out),p=levels.at(x,z,d.y+.27)
      return p?.kind==='platform'&&!p.blocked&&Math.abs(p.y-d.y)<.65
    })
    if(!hit)missed.push(d.z)
  }
  return {name:stop.name,code:stop.code,s:stop.s,reachable:doors.length-missed.length,missed}
}

export function scan(route:Route,paths:{bridges:readonly SpanLink[]},world:World){
  if(!route.line||!route.stops.length||route.points.length<2||!Number.isFinite(route.length)||route.length<=0||
    route.speed.length!==route.points.length||[...route.points].some(p=>!p.every(Number.isFinite))||
    route.stops.some((p,i)=>!Number.isFinite(p.s)||p.s<17||p.s>route.length-17||
      ![-1,1].includes(p.side)||i&&p.s<=route.stops[i-1].s))throw Error('Invalid path '+route.key)
  const stats=measurements(route),reviews=measurements(route),{check}=stats,warn=reviews.check
  const visit=alignment(route,world.angle,check),seen:Seen={},required=requiredSpans(route,paths.bridges)
  let samples=0
  for(let i=1;i<route.points.length;i++){
    const a=route.points.at(i-1),b=route.points.at(i),s=i*route.step
    const ds=Math.hypot(b[0]-a[0],b[2]-a[2])
    check('adjacentErrorMm',Math.abs(ds-route.step)*1000,s,10,i)
    // Helsinginkatu east of the railway is the one steep street, as in CLIMB of compiler/korkeus.py.
    const hill=onHelsinginkatu(b[0],b[2])
    check('adjacentGrade',Math.abs(b[1]-a[1])/ds,s,hill?.072:.051,i)
  }
  for(const p of stations(route)){
    samples++
    visit(p)
    surface(p,world,required.spans.find(r=>p.s>=r.a&&p.s<=r.b)?.id,seen,check,warn)
    for(const side of [0,-.6,.6,-1.2,1.2,-1.6,1.6]){
      const x=p.x-side*p.tz,z=p.z+side*p.tx,b=world.building(x,z,p.y)
      if(b)(b.uncertain||Math.abs(side)>1.2?warn:check)('buildingM',1.65-Math.abs(side),p.s,0,{id:b.id,x,z,side,base:b.base,top:b.top})
    }
  }
  const doors=route.stops.map(stop=>doorsAt(route,stop,world))
  for(const d of doors){
    if(!d.reachable)check('noLanding',1,d.s,0,d.code)
    else if(d.missed.length)warn('missedDoors',d.missed.length,d.s,0,d.code)
  }
  const missing=required.ids.filter(id=>!seen[id])
  const {peaks,failures}=stats.report()
  return {samples,peaks,seen,missing,doors,failures,warnings:reviews.report().failures}
}

export async function inspect(city:string){
  const root=resolve(city,'..'),vendor=resolve(root,'vendor/build/three.webgpu.js')
  register('./waychecks/web.mjs',import.meta.url,{data:{root:pathToFileURL(root+'/').href,
    three:existsSync(vendor)?pathToFileURL(vendor).href:import.meta.resolve('three')}})
  const [{routesFrom,angle},{fitBridges},{deck},{contains,Levels},{x54:{portals}}]=await Promise.all([
    loadWeb<typeof import('../web/core/route.js')>(root,'core/route.js','routesFrom','angle'),
    loadWeb<typeof import('../web/town/bridges/fit.js')>(root,'town/bridges/fit.js','fitBridges'),
    loadWeb<typeof import('../web/town/bridges/deck.js')>(root,'town/bridges/deck.js','deck'),
    loadWeb<typeof import('../web/town/ground/spatial.js')>(root,'town/ground/spatial.js','contains','Levels'),
    loadWeb<typeof import('../web/vehicles/artic/interior.js')>(root,'vehicles/artic/interior.js','x54')
  ])
  const read=(name:string):unknown=>{
    const data=readFileSync(resolve(city,name))
    return JSON.parse((data[0]===31?gunzipSync(data):data).toString())
  }
  const paths=read('paths.rc')
  // Commuter trains share the paths but have their own doors, spans and grades.
  const routes=Object.fromEntries(Object.entries(routesFrom(paths)).filter(([,r])=>r.vehicle!=='sm5'))
  const close=new Set<string>()
  for(const r of Object.values(routes))for(const [x,,z] of r.points)
    for(const a of [-60,60])for(const b of [-60,60])close.add(Math.floor((x+a)/192)+'_'+Math.floor((z+b)/192))
  if(!Object.keys(routes).length)throw Error('No routes')
  if(!record(paths))throw Error('Missing audit paths')
  const pasila=pasilaData(paths.pasila)
  const geometry=fittings(paths)
  const world:World & {cells:number}={...stream(read('city.json'),read,contains,(i,k)=>close.has(i+'_'+k)),angle,portals,
    levels:new Levels({bridges:[],platforms:paths.platforms}),deck:structures({...geometry,routes,pasila},{fitBridges,deck,contains})}
  const results:Record<string,ReturnType<typeof scan>>={}
  for(const route of Object.values(routes))results[route.key]=scan(route,geometry,world)
  return {ok:Object.values(results).every(r=>!r.failures.length&&!r.missing.length),cells:world.cells,results}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv.length!==3)throw Error('Usage: node qa/network.mjs web/city')
  const report=await inspect(process.argv[2])
  console.log(JSON.stringify(report,(_,v)=>typeof v==='number'?Math.round(v*1e6)/1e6:v))
  if(!report.ok)process.exitCode=1
}
