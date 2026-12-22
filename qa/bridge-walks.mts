import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

type Point={x:number;y:number;z:number}
interface Surface extends Point{
  kind:string
  blocked:boolean
  tile?:string
  source?:string
  object?:object
}
export interface WalkGround{
  surface(x:number,z:number,y:number):Surface
  move(p:Point,dx:number,dz:number):boolean
}
type LandingStatus='deck-not-walkable'|'water-or-unpacked'|'other-level'|'blocked'|
  'height-or-wall'|'never-left-deck'|'return-blocked'|'hard-material-transition'|
  'unmatched-material'|'connected'|'profile-exclusion'
interface LandingResult{
  from:ReturnType<typeof summarize>
  to:ReturnType<typeof summarize>
  status:LandingStatus
  firstBreak?:ReturnType<typeof summarize>
}
type Deck={name:string;way:string}
interface AuditGround extends WalkGround{
  keys:Set<string>
  tiles:Map<string,unknown>
}
type Section=(bridge:Deck,distance:number,lateral:number)=>{y:number;blocked:boolean}

// Audit the requested standalone export rather than importing a second copy
// from this checkout. Only the functions actually used form its QA contract.
export async function loadWeb<T extends object>(web:string,name:string,...keys:(keyof T & string)[]):Promise<T>{
  const module:unknown=await import(pathToFileURL(resolve(web,name)).href)
  if(typeof module!=='object'||!module)throw new Error('Invalid audit module '+name)
  const exports=module as Record<string,unknown>
  for(const key of keys)if(exports[key]===undefined)throw new Error('Missing '+name+' export '+key)
  return module as T
}

export function asRecord(value:unknown,label:string):Record<string,unknown>{
  if(typeof value!=='object'||!value||Array.isArray(value))throw new Error('Invalid '+label)
  return value as Record<string,unknown>
}

const road = /asphalt|pavement|concrete|setts|paved|crossing|stairs|platform|^walk$|^cycle$|^bridge$/
const at=(inset:number,d:number,x:number,y:number,z:number,tx:number,tz:number)=>({x:x+tx*d*inset,y,z:z+tz*d*inset})
function summarize(s:Surface){
  const {x,z,kind,y,blocked,tile,source}=s
  return {x,z,kind,y,blocked,tile,source}
}

// Exercise the same movement gate a player crosses, without permitting a
// snap onto a separate deck, or counting the lower ground as the sidewalk.
export function landingWalk(ground:WalkGround,start:Point,end:Point,expectedDeck:object):LandingResult{
  const first=ground.surface(start.x,start.z,start.y)
  const last=ground.surface(end.x,end.z,start.y)
  const observed={from:summarize(first),to:summarize(last)}
  if(first.object!==expectedDeck||first.blocked)return {...observed,status:'deck-not-walkable'}
  const p={x:first.x,y:first.y,z:first.z}
  const dx=end.x-start.x,dz=end.z-start.z
  const steps=Math.ceil(Math.hypot(dx,dz)/.15)
  for(let i=1;i<=steps;i++){
    const x=start.x+dx*i/steps,z=start.z+dz*i/steps
    const next=ground.surface(x,z,p.y)
    if(next.kind==='water')return {...observed,firstBreak:summarize(next),status:'water-or-unpacked'}
    if(next.object&&next.object!==expectedDeck&&Math.abs(next.y-p.y)>.25)
      return {...observed,firstBreak:summarize(next),status:'other-level'}
    if(!ground.move(p,x-p.x,z-p.z))return {...observed,firstBreak:summarize(next),status:next.blocked?'blocked':'height-or-wall'}
  }
  if(last.object===expectedDeck)return {...observed,status:'never-left-deck'}
  p.x=end.x;p.z=end.z
  for(let i=1;i<=steps;i++){
    const x=end.x-dx*i/steps,z=end.z-dz*i/steps
    const next=ground.surface(x,z,p.y)
    if(!ground.move(p,x-p.x,z-p.z))return {...observed,firstBreak:summarize(next),status:'return-blocked'}
  }
  if(last.kind==='granite'||last.kind==='curb')return {...observed,status:'hard-material-transition'}
  if(!road.test(last.kind))return {...observed,status:'unmatched-material'}
  return {...observed,status:'connected'}
}

// Keep the centre trace and mirror samples across the usable width. Never
// push a player's centre into a parapet just to inspect the full strip.
export function lateralSamples(left:number,right:number,radius:number){
  const centre=(left+right)/2
  const usable=(right-left)/2-radius-.03
  if(usable<=0)return [centre]
  const n=Math.ceil(usable/.65)
  return Array.from({length:2*n+1},(_,i)=>centre+usable*(i-n)/n)
}

interface SpatialModule {
  Ground:new(meta:unknown,paths:unknown,section:Section)=>AuditGround
  hydrate:(tile:unknown)=>unknown
}

export async function audit(web:string,{width=false}={}){
  const [{Ground,hydrate},{fitBridges},{frame},{length,profile,section},walls]=await Promise.all([
    loadWeb<SpatialModule>(web,'town/ground/spatial.js','Ground','hydrate'),
    loadWeb<{fitBridges:(bridges:unknown,routes:unknown)=>Deck[]}>(web,'town/bridges/fit.js','fitBridges'),
    loadWeb<{frame:(bridge:Deck,distance:number)=>(lateral:number,height?:number)=>[number,number,number]}>(web,'town/bridges/frame.js','frame'),
    loadWeb<{length:(bridge:Deck)=>number;profile:(bridge:Deck,distance:number)=>{strips:{kind:string;a:number;b:number}[]};section:Section}>(web,'town/bridges/profile.js','length','profile','section'),
    import(pathToFileURL(resolve(web,'town/buildings/walls.js')).href).then((value:unknown)=>asRecord(value,'wall module'))
  ])
  const radius=walls.radius
  if(typeof radius!=='number')throw new Error('Invalid wall radius')
  const packed=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(resolve(web,'city',name+'.rc'))).toString())
  const meta=asRecord(JSON.parse(readFileSync(resolve(web,'city/city.json'),'utf8')),'city metadata')
  const paths=asRecord(packed('paths'),'paths')
  const bridges=fitBridges(paths.bridges,paths.routes)
  paths.bridges=bridges
  const ground=new Ground(meta,paths,section)
  const tileSize=meta.tileSize
  if(typeof tileSize!=='number')throw new Error('Invalid tile size')
  const ensure=(x:number,z:number)=>{
    const key=Math.floor(x/tileSize)+'_'+Math.floor(z/tileSize)
    if(ground.keys.has(key)&&!ground.tiles.has(key))ground.tiles.set(key,hydrate(packed('tiles/'+key)))
  }
  const results=[]
  for(const bridge of bridges)for(const end of [0,1]){
    const len=length(bridge),distance=Math.min(1,len*.2)
    const s=end?len-distance:distance
    const inner=frame(bridge,s),edge=frame(bridge,end?len:0)
    for(const lane of profile(bridge,s).strips){
      if(lane.kind!=='walk'&&lane.kind!=='cycle')continue
      const centre=(lane.a+lane.b)/2
      const offsets=width?lateralSamples(lane.a,lane.b,radius):[centre]
      for(const lateral of offsets){
        const deck=section(bridge,s,lateral)
        const [x,y,z]=inner(lateral,deck.y)
        const [a,,b]=edge(lateral)
        const dx=a-x,dz=b-z,d=Math.hypot(dx,dz)
        if(!d)throw new Error('Degenerate bridge landing '+bridge.way)
        const start={x,y,z},finish=at(2.5,distance,a,y,b,dx/d,dz/d)
        for(let f=0;f<=1;f+=.05){
          const X=x+(finish.x-x)*f,Z=z+(finish.z-z)*f
          for(const ox of [-.6,0,.6])for(const oz of [-.6,0,.6])ensure(X+ox,Z+oz)
        }
        ensure(finish.x,finish.z)
        const result=landingWalk(ground,start,finish,bridge)
        if(result.status==='deck-not-walkable'&&deck.blocked&&ground.surface(x,z,y).object===bridge){
          // The source bridge profile marks parapet, pier or bench setback.
          result.status='profile-exclusion'
        }
        results.push({bridge:bridge.name,way:bridge.way,end,lane:lane.kind,centre,lateral,
          width:lane.b-lane.a,radius,start,finish,...result})
      }
    }
  }
  return results
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const args=process.argv.slice(2)
  const results=await audit(args.find(x=>!x.startsWith('--'))??'web',{width:args.includes('--width')})
  console.log(JSON.stringify({results},null,2))
}
