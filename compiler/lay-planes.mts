// Lays the ground of a finished stage as planes. Reads a job from stdin and writes the heights of each tile that changed to `out`,
// 193 by 193 whole centimetres. scripts/ground_planes.py starts it and puts the heights into the tiles.
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {hydrate,type Building} from '../web/town/ground/spatial.js'
import {trackFinder} from '../web/town/streets/signals/tracks.js'
import {list} from '../web/core/rc.js'
import {moor} from './moorings.mjs'
import {DIM,FINE,MARGIN,N,SIZE,layPlanes} from './planes.mjs'

/** `cells` are columns and rows. Tiles in `frozen` keep every height, and `doors` are x, z and metres that stay. */
interface Job {city:string;out:string;cells:[number,number][];frozen:[number,number][];doors:[number,number,number][]}
interface Part {h:Int16Array;changed:boolean;frozen:boolean;ground:Uint8Array;factor:number;held:number[];buildings:readonly Building[];steps:unknown;retaining:unknown;quays:unknown}
const T=192,SIDE=T+1
const {city,out,cells,frozen,doors}:Job=JSON.parse(readFileSync(0,'utf8'))
const read=(name:string)=>JSON.parse(gunzipSync(readFileSync(join(city,name))).toString())
const paths=read('paths.rc'),metro:{stations:{entrances:{x:number;z:number}[]}[]}|undefined=existsSync(join(city,'trunk/metro.rc'))?read('trunk/metro.rc'):undefined
const find=trackFinder(paths.routes??{},T),moored=moor(paths,metro?.stations.flatMap(s=>s.entrances)??[],T)
const still=new Set(frozen.map(String)),parts=new Map<string,Part|undefined>()

function load(i:number,k:number){
  const key=i+'_'+k
  if(parts.has(key))return parts.get(key)
  let part:Part|undefined
  if(existsSync(join(city,'tiles',key+'.rc'))){
    // What stands on the ground says nothing about it, and takes most of the time to read.
    const {h,ground,factor,shift,buildings,...rest}=hydrate({...read('tiles/'+key+'.rc'),props:[],plants:[],walls:undefined}) as ReturnType<typeof hydrate>&Record<'steps'|'retaining'|'quays',unknown>
    const newer=join(out,key+'.i2'),held=new Set(shift?.points.keys())
    for(const n of shift?.split?.keys()??[]){const p=Math.floor(n/2/T)*SIDE+Math.floor(n/2)%T;for(const q of [p,p+1,p+SIDE,p+SIDE+1])held.add(q)}
    part={h:existsSync(newer)?new Int16Array(new Uint8Array(readFileSync(newer)).buffer):Int16Array.from(h),changed:false,frozen:still.has(i+','+k),
      ground,factor,held:[...held],buildings,steps:rest.steps,retaining:rest.retaining,quays:rest.quays}
  }
  parts.set(key,part)
  return part
}
function drop(keep:(i:number)=>boolean){
  for(const [key,part] of parts)if(!keep(parseInt(key))){
    if(part?.changed)writeFileSync(join(out,key+'.i2'),new Uint8Array(part.h.buffer))
    parts.delete(key)
  }
}
/** Every lattice point that the window shares with the tile `a`, `b` steps away: its index in the window and in the tile. */
function shared(a:number,b:number,each:(p:number,q:number)=>void){
  const left=MARGIN+a*T,top=MARGIN+b*T
  for(let k=Math.max(0,top);k<=Math.min(SIZE,top+T);k++)for(let i=Math.max(0,left);i<=Math.min(SIZE,left+T);i++)each(k*N+i,(k-top)*SIDE+i-left)
}
const all=(rows:unknown[])=>rows.flatMap(row=>list(row)?row:[])
const flat=(rows:Float32Array[])=>Float32Array.from(rows.flatMap(row=>[...row]))
let done=0
cells.sort(([a,b],[c,d])=>a-c||b-d)
for(const [i,k] of cells){
  drop(at=>at>=i-1)
  const middle=load(i,k)
  if(!middle||middle.frozen)continue
  const x=i*T-MARGIN,z=k*T-MARGIN,h=new Int16Array(N*N),ground=new Uint8Array(DIM*DIM).fill(255),held:number[]=[],near:{a:number;b:number;part:Part}[]=[]
  for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){const part=load(i+a,k+b);if(part)near.push({a,b,part})}
  for(const {a,b,part} of near){
    shared(a,b,(p,q)=>{h[p]=part.h[q]})
    const inside=new Set(part.held)
    if(inside.size)shared(a,b,(p,q)=>{if(inside.has(q))held.push(p)})
    if(part.frozen)continue
    const dim=T*part.factor+2,left=(MARGIN+a*T)*FINE,top=(MARGIN+b*T)*FINE
    for(let v=Math.max(0,top);v<Math.min(DIM,top+T*FINE);v++)for(let u=Math.max(0,left);u<Math.min(DIM,left+T*FINE);u++)
      ground[v*DIM+u]=part.ground[(Math.floor((v-top)*part.factor/FINE)+1)*dim+Math.floor((u-left)*part.factor/FINE)+1]
  }
  const of=(name:'steps'|'retaining'|'quays')=>all(near.map(n=>n.part[name]))
  const ties=[...near.map(({a,b})=>moored(`${i+a}_${k+b}`)),Float32Array.from(doors.flatMap(([u,v,r])=>[u,v,u,v,r]))]
  const laid=layPlanes({x,z,h,ground,held,buildings:near.flatMap(n=>n.part.buildings),steps:of('steps'),retaining:of('retaining'),quays:of('quays')},
    flat(ties),flat(near.map(({a,b})=>find((i+a)*T,(k+b)*T).tracks)))
  if(laid)for(const {a,b,part} of near)if(!part.frozen)shared(a,b,(p,q)=>{if(laid.moved[p]){part.h[q]=h[p];part.changed=true}})
  done++
}
drop(()=>false)
process.stdout.write(String(done))
