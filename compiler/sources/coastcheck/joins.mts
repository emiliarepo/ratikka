// Exercise the active checkout's actual Ground.move and fitted profiles.
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const web=resolve(process.argv[2]||'web')
type Input=Record<string,unknown>
type Point=[x:number,z:number,y?:number]
type BridgePoint=[x:number,y:number,z:number,dx:number,dz:number]
type Bridge={name:string,kind:string,a:number,b:number,left:number,right:number,points:BridgePoint[]}
type Surface={x:number,y:number,z:number,blocked:boolean,kind:string}
type Tile={x:number,z:number,h:Int16Array}
type GroundSampler={
  keys:ReadonlySet<string>,tiles:Map<string,Tile>,
  surface(x:number,z:number,y?:number):Surface,move(p:Surface,dx:number,dz:number):boolean
}
type Spatial={
  Ground:new(meta:Input,paths:Input,section:BridgeAPI['section'])=>GroundSampler,
  hydrate(tile:unknown):Tile,cellKey(x:number,z:number):string
}
type BridgeAPI={
  fitBridges(bridges:unknown,routes:unknown):Bridge[],
  section(bridge:Bridge,s:number,side:number):{blocked:boolean,kind:string}
}
type Marker={
  x:number,z:number,ok:boolean,reason?:string,dy?:number
}

function record(value:unknown,label:string):Input{
  if(typeof value!=='object'||value===null||Array.isArray(value))throw Error('Invalid '+label)
  return value as Input
}

function linesFromStdin(){
  const data=record(JSON.parse(readFileSync(0,'utf8')),'lines')
  return Object.entries(data).map(([id,line])=>{
    if(!Array.isArray(line))throw Error('Invalid points for '+id)
    const points:Point[]=line.map((value:unknown)=>{
      if(!Array.isArray(value)||value.length<2||value.length>3)
        throw Error('Invalid point for '+id)
      const [x,z,y]=value as unknown[]
      if(typeof x!=='number'||typeof z!=='number'||(y!==undefined&&typeof y!=='number'))
        throw Error('Invalid point for '+id)
      return [x,z,y]
    })
    return [id,points] as const
  })
}

// The CLI loads the caller-selected compiled web tree, not the worktree
// that built this CLI. Check its runtime entrypoints before using them.
async function moduleAt<T>(name:string, keys:readonly string[]):Promise<T>{
  const loaded=record(await import(pathToFileURL(resolve(web,name)).href),name)
  if(keys.some(key=>typeof loaded[key]!=='function'))throw Error('Invalid module '+name)
  return loaded as T
}
const {Ground,hydrate,cellKey}=await moduleAt<Spatial>('town/ground/spatial.js',['Ground','hydrate','cellKey'])
const {fitBridges,section}=await moduleAt<BridgeAPI>('town/bridges/index.js',['fitBridges','section'])
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(resolve(web,'city',name+'.rc'))).toString('utf8'))
const meta=record(JSON.parse(readFileSync(resolve(web,'city/city.json'),'utf8')),'city.json')
const paths=record(read('paths'),'paths.rc')
const bridges=fitBridges(paths.bridges,paths.routes)
paths.bridges=bridges
const g=new Ground(meta,paths,section)
function sample(x:number,z:number,y?:number){
  const key=cellKey(x,z)
  if(g.keys.has(key)&&!g.tiles.has(key))g.tiles.set(key,hydrate(read('tiles/'+key)))
  return g.surface(x,z,y)
}
// A scratch variant only. Change centimetre samples in memory, never the RC.
if(process.argv.includes('--trial')){
  if(typeof meta.sea!=='number')throw Error('Invalid sea height')
  for(const b of bridges){
    const ends=b.kind==='slab'?[0,1]:b.kind==='cable'?[1]:b.kind==='passage'&&b.left<5?[0]:[]
    for(const end of ends){
      const point=b.points.at(-end)
      if(!point)throw Error('Missing endpoint for '+b.name)
      const [x,y,z,u,v]=point
      for(let i=Math.floor(x)-32;i<x+32;i++)for(let k=Math.floor(z)-32;k<z+32;k++){
        const d=((i-x)*u+(k-z)*v)*(end?1:-1)
        const side=(k-z)*u-(i-x)*v
        if(d< -1.5||d>17||side<5||side>b.right+4)continue
        sample(i,k)
        const t=g.tiles.get(cellKey(i,k))
        if(!t)continue
        const idx=(k-t.z)*193+i-t.x
        const h=t.h[idx]/100
        if(h<=meta.sea+.048)continue
        const fade=(a:number)=>Math.min(1,Math.max(0,a))
        const weight=fade((17-d)/16)*fade((side-5)/3)*fade((b.right+4-side)/3)
        t.h[idx]=Math.round(100*(h+weight*Math.max(0,y-.035-h)))
      }
    }
  }
}
if(process.argv.includes('--walk')){
  const lines=linesFromStdin()
  const results=[]
  for(const [id,points] of lines)for(const direction of [1,-1]){
    const ordered=direction===1?points:points.slice().reverse()
    const start=ordered[0]
    if(!start)throw Error('Missing start for '+id)
    const p={...sample(...start)}
    const row:Marker & {id:string,direction:number}={id,direction,x:p.x,z:p.z,ok:!p.blocked}
    if(p.blocked)row.reason='start '+p.kind
    for(const [x,z] of ordered.slice(1)){
      if(!row.ok)break
      const q=sample(x,z,p.y)
      if(!g.move(p,x-p.x,z-p.z)){
        Object.assign(row,{ok:false,x,z,reason:q.blocked?'blocked '+q.kind:'step '+q.kind,dy:q.y-p.y})
      }
    }
    results.push(row)
  }
  console.log(JSON.stringify(results))
  process.exit(0)
}
if(process.argv.includes('--lines')){
  const lines=linesFromStdin()
  const results=[]
  for(const [id,points] of lines){
    let wet=0,blocked=0,maxDrop=0
    let last:Surface|null=null,worst:[number,number]|null=null,firstWet:[number,number]|null=null
    for(const [x,z] of points){
      const q=sample(x,z)
      if(q.blocked)blocked++
      if(q.kind==='water'){wet++;firstWet??=[x,z]}
      if(last&&Math.abs(q.y-last.y)>maxDrop){
        maxDrop=Math.abs(q.y-last.y)
        worst=[x,z]
      }
      last=q
    }
    results.push({id,samples:points.length,wet,blocked,maxDrop,firstWet,worst})
  }
  console.log(JSON.stringify(results))
  process.exit(0)
}
const rows=[]
for(const b of bridges){
  if(b.kind==='passage'&&b.left>5)continue
  for(const end of [0,1]){
    const point=b.points.at(-end)
    if(!point)throw Error('Missing endpoint for '+b.name)
    const [x,,z,u,v]=point
    for(let side=Math.ceil(-b.left*2)/2;side<b.right;side+=.5){
      const lane=section(b,end?b.b-b.a-1:1,side)
      if(lane.blocked)continue
      for(const step of [.1,.3])for(const direction of [1,-1]){
        const position=(d:number):Point=>[x-v*side+u*d,z+u*side+v*d]
        const start=direction*(end?1:-1)*-3
        const p={...sample(...position(start))}
        const row:Marker & {bridge:string,end:number,side:number,lane:string,step:number,direction:number}=
          {bridge:b.name,end,side,lane:lane.kind,step,direction,x:p.x,z:p.z,ok:!p.blocked}
        if(p.blocked)row.reason='start '+p.kind
        for(let i=1;row.ok&&i<=Math.round(6/step);i++){
          const [a,c]=position(start*(1-i*step/3))
          const q=sample(a,c,p.y)
          if(!g.move(p,a-p.x,c-p.z)){
            Object.assign(row,{ok:false,x:a,z:c,reason:q.blocked?'blocked '+q.kind:'step '+q.kind,dy:q.y-p.y})
          }
        }
        rows.push(row)
      }
    }
  }
}
console.log(JSON.stringify(rows))
