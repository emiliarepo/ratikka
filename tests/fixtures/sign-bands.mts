import {Color} from 'three'
import {Batch as Mesh} from '../../web/render/mesh.js'
import {Batch,fullLight} from '../../web/stations/parts/platforms/frame.js'
import {metroRed} from '../../web/stations/parts/platforms/symbols.js'

type Ink=readonly number[]
type Rect=readonly [number,number,number,number]
type Painted={r:Rect;c?:Ink;from?:Board;s?:Rect}
interface Board{width:number;height:number;ops:Painted[]}
type Kind='red'|'white'
/** One upright, level face: its ends on the ground plan and its lower and upper edge. */
interface Face{lo:number;hi:number;len:number;e:readonly [number,number];f:readonly [number,number];ink:Ink;at:string}
type Corner=readonly [number,number]
interface Sheet extends Face{board:Board;uv:readonly [Corner,Corner,Corner,Corner]}
interface Band extends Face{kind:Kind}
export interface Pair{ends:readonly [Corner,Corner];y:number;at:Corner;kind:Kind;strip:string;panel:string;colours:readonly [Ink,Ink];tops:readonly [number,number]}

const isBoard=(value:unknown):value is Board=>typeof value==='object'&&value!==null&&'ops' in value

/** A canvas that only remembers which plain rectangle was painted where. */
function board():Board{
  const own:Board={width:300,height:150,ops:[]}
  type Turn=readonly [number,number,number,number,number,number]
  const still:Turn=[1,0,0,1,0,0]
  let turn=still,clip:Rect|undefined,path:Rect[]=[]
  const state:Record<PropertyKey,unknown>={fillStyle:'#000',globalAlpha:1}
  const kept:(readonly [Turn,Rect|undefined,Record<PropertyKey,unknown>])[]=[]
  const place=(x:number,y:number,w:number,h:number):Rect=>{
    const at=(a:number,b:number)=>[turn[0]*a+turn[2]*b+turn[4],turn[1]*a+turn[3]*b+turn[5]] as const
    const [p,q]=[at(x,y),at(x+w,y+h)]
    const r:Rect=[Math.min(p[0],q[0]),Math.min(p[1],q[1]),Math.max(p[0],q[0]),Math.max(p[1],q[1])]
    return clip?[Math.max(r[0],clip[0]),Math.max(r[1],clip[1]),Math.min(r[2],clip[2]),Math.min(r[3],clip[3])]:r
  }
  const move=(a:number,b:number,c:number,d:number,e:number,f:number)=>{
    const n=turn
    turn=[n[0]*a+n[2]*b,n[1]*a+n[3]*b,n[0]*c+n[2]*d,n[1]*c+n[3]*d,n[0]*e+n[2]*f+n[4],n[1]*e+n[3]*f+n[5]]
  }
  const tools:Record<PropertyKey,unknown>={
    save(){kept.push([turn,clip,{...state}])},
    restore(){const last=kept.pop();if(last){turn=last[0];clip=last[1];Object.assign(state,last[2])}},
    translate(x:number,y:number){move(1,0,0,1,x,y)},
    scale(x:number,y:number){move(x,0,0,y,0,0)},
    rotate(t:number){move(Math.cos(t),Math.sin(t),-Math.sin(t),Math.cos(t),0,0)},
    transform:move,
    setTransform(a:unknown=1,b=0,c=0,d=1,e=0,f=0){turn=typeof a==='number'?[a,b,c,d,e,f]:still},
    resetTransform(){turn=still},
    beginPath(){path=[]},
    rect(x:number,y:number,w:number,h:number){path.push([x,y,w,h])},
    clip(){if(path[0])clip=place(...path[0])},
    fill(){for(const [x,y,w,h] of path)fillRect(x,y,w,h)},
    fillRect,
    drawImage(image:unknown,...n:number[]){
      if(!isBoard(image))return
      const [sx=0,sy=0,sw=0,sh=0,x=0,y=0,w=0,h=0]=n.length>=8?n:[0,0,image.width,image.height,n[0],n[1],n[2]??image.width,n[3]??image.height]
      own.ops.push({r:place(x,y,w,h),from:image,s:[sx,sy,sw,sh]})
    },
    measureText:()=>({width:200}),
    createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),
    getImageData:(_x:number,_y:number,w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),
    createLinearGradient:()=>({addColorStop(){}}),
    createRadialGradient:()=>({addColorStop(){}}),
    canvas:own,
  }
  function fillRect(x:number,y:number,w:number,h:number){
    const {fillStyle,globalAlpha}=state
    // Only plain opaque colours can be a strip.
    if(Number(globalAlpha)>.95&&typeof fillStyle==='string'&&/^#([\da-f]{3}|[\da-f]{6})$/i.test(fillStyle))
      own.ops.push({r:place(x,y,w,h),c:new Color(fillStyle).toArray()})
  }
  const context=new Proxy(state,{
    get:(_,key)=>key in tools?tools[key]:key in state?state[key]:()=>{},
    set:(_,key,value)=>{state[key]=value;return true},
  })
  return Object.assign(own,{getContext:()=>context})
}

function painted(board:Board,x:number,y:number,deep=0):Ink|undefined{
  for(let i=board.ops.length-1;i>=0;i--){
    const {r,c,from,s}=board.ops[i]!
    if(x<r[0]||x>r[2]||y<r[1]||y>r[3])continue
    if(c)return c
    if(!from||!s||deep>4)return
    const below=painted(from,s[0]+(x-r[0])/(r[2]-r[0])*s[2],s[1]+(y-r[1])/(r[3]-r[1])*s[3],deep+1)
    if(below)return below
  }
}

const mean=(inks:readonly Ink[])=>[0,1,2].map(i=>inks.reduce((sum,ink)=>sum+ink[i]!/inks.length,0))
const times=(a:Ink,b:Ink)=>a.map((x,i)=>x*b[i]!)
const least=(ink:Ink)=>Math.min(...ink),most=(ink:Ink)=>Math.max(...ink)
const isRed=([r=0,g=0,b=0]:Ink)=>r>.03&&r>4*g&&r>4*b
const isPale=(ink:Ink)=>least(ink)>.09&&most(ink)<1.5*least(ink)
const letters=new Color(metroRed).toArray(),isSignRed=(ink:Ink)=>most(ink.map((x,i)=>Math.abs(x-letters[i]!)))<.02

/** The place in the source that drew a face, for the message of a failing test. */
const drawer=()=>(new Error().stack??'').split('\n').filter(line=>/stations\/(metro|parts)/.test(line)&&!/platforms\/frame\.js/.test(line))
  .slice(0,2).map(line=>line.replace(/.*stations\//,'').replace(/:\d+\)?$/,'')).join(' < ')

/** Run `build`, and give back every place where a red and white strip meets the panel with the name of the station. */
export async function signBands(build:()=>Promise<unknown>){
  const flat:Face[]=[],sheets:Sheet[]=[]
  const face=(q:readonly (readonly number[])[],ink:Ink,limit:number):Face|undefined=>{
    const points=q.map(([x=0,y=0,z=0])=>[x,y,z] as const)
    const lo=Math.min(...points.map(p=>p[1])),hi=Math.max(...points.map(p=>p[1]))
    if(hi-lo<.09||hi-lo>limit)return
    let len=0,e:readonly [number,number]=[0,0],f=e
    for(const p of points)for(const o of points){
      const d=Math.hypot(p[0]-o[0],p[2]-o[2])
      if(d>len){len=d;e=[p[0],p[2]];f=[o[0],o[2]]}
    }
    if(len<.5||points.some(p=>Math.abs((p[0]-e[0])*(f[1]-e[1])-(p[2]-e[1])*(f[0]-e[0]))>.03*len))return
    return {lo,hi,len,e,f,ink,at:drawer()}
  }
  const tint=new Color(),lit=Batch.prototype.quad,plain=Mesh.prototype.quad
  const page=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:board}})
  Batch.prototype.quad=function(...args){
    const [a,b,c,d,color,light=fullLight,u=1,v=1,offset=0,startU=0]=args
    if(!this.projectUV){
      const ink=mean([0,1,2,3].map(j=>tint.setHex(typeof color==='number'?color:color[j]!).toArray().map(x=>x*light[j]!)))
      const sheet=this.map?.image,q=[a,b,c,d].map(p=>this.world(p))
      if(!this.map){if(isRed(ink)||isPale(ink)){const f=face(q,ink,.5);if(f)flat.push(f)}}
      else if(isBoard(sheet)){
        const f=face(q,ink,2)
        if(f)sheets.push({...f,board:sheet,uv:[[startU,offset],[u,offset],[u,v+offset],[startU,v+offset]]})
      }
    }
    return lit.apply(this,args)
  }
  Mesh.prototype.quad=function(...args){
    const [a,b,c,d,color]=args
    const ink=(typeof color==='object'?tint.setRGB(color.r,color.g,color.b):tint.set(color)).toArray()
    if(isRed(ink)||isPale(ink)){const f=face([a,b,c,d],ink,.5);if(f)flat.push(f)}
    return plain.apply(this,args)
  }
  try{await build()}finally{
    Batch.prototype.quad=lit
    Mesh.prototype.quad=plain
    if(page)Object.defineProperty(globalThis,'document',page)
    else Reflect.deleteProperty(globalThis,'document')
  }
  return meetings(flat.map(f=>({...f,kind:isRed(f.ink)?'red':'white'})),sheets.flatMap(panels))
}

/** The red and the white part of a sheet that shows the name of a station. */
function panels(sheet:Sheet):Band[]{
  const rows=40,parts:Record<Kind,{v:number;ink:Ink}[]>={red:[],white:[]},{board,uv,ink,lo,hi}=sheet
  const [p,q,,o]=uv
  // Four columns, so that a letter cannot hide the paper.
  for(let i=0;i<rows;i++)for(const s of [.004,.35,.65,.996]){
    const v=(i+.5)/rows
    const c=painted(board,(p[0]+(q[0]-p[0])*s)*board.width,(1-p[1]-(o[1]-p[1])*v)*board.height)
    if(!c)continue
    if(isSignRed(c))parts.red.push({v,ink:c})
    else if(isPale(c)&&least(c)>.7)parts.white.push({v,ink:c})
  }
  if(parts.red.length<8)return []
  return (['red','white'] as const).filter(kind=>parts[kind].length>=8).map(kind=>{
    const at=parts[kind].map(part=>part.v),edge=.5/rows
    return {...sheet,kind,ink:times(mean(parts[kind].map(part=>part.ink)),ink),
      lo:lo+(Math.min(...at)-edge)*(hi-lo),hi:lo+(Math.max(...at)+edge)*(hi-lo)}
  })
}

/** Where b lies along a, from end to end, when the two share a line on the ground plan. */
function along(a:Face,b:Face,gap:number):readonly [number,number]|undefined{
  const t=[(a.f[0]-a.e[0])/a.len,(a.f[1]-a.e[1])/a.len] as const
  const at=(p:readonly [number,number])=>[(p[0]-a.e[0])*t[0]+(p[1]-a.e[1])*t[1],(p[0]-a.e[0])*t[1]-(p[1]-a.e[1])*t[0]] as const
  const [s0,d0]=at(b.e),[s1,d1]=at(b.f)
  if(Math.abs(d0-d1)>.12*b.len)return
  const lo=Math.max(0,Math.min(s0,s1)),hi=Math.min(a.len,Math.max(s0,s1))
  if(hi-lo<-.12||Math.abs(d0+(d1-d0)*((lo+hi)/2-s0)/(s1-s0))>gap)return
  return [lo,hi]
}

function meetings(flat:readonly Band[],signs:readonly Band[]){
  const cell=(p:readonly [number,number])=>[Math.floor(p[0]/100),Math.floor(p[1]/100)] as const
  const near=new Map<string,Band[]>()
  for(const f of flat){
    const n=Math.ceil(f.len/50),keys=new Set<string>()
    for(let i=0;i<=n;i++)keys.add(cell([f.e[0]+(f.f[0]-f.e[0])*i/n,f.e[1]+(f.f[1]-f.e[1])*i/n]).join())
    for(const key of keys)near.set(key,[...near.get(key)??[],f])
  }
  const around=(f:Face)=>{
    const [x,z]=cell(f.e),all=new Set<Band>()
    for(const i of [-1,0,1])for(const j of [-1,0,1])for(const band of near.get([x+i,z+j].join())??[])all.add(band)
    return all
  }
  const pairs:Pair[]=[],reds=new Map<Band,boolean>()
  // White counts as a strip only right under a red one. Walls, doors and lintels are pale too.
  const underRed=(white:Band)=>{
    let known=reds.get(white)
    if(known===undefined){
      known=[...around(white)].some(red=>red.kind==='red'&&Math.abs(red.lo-white.hi)<.04&&along(white,red,.05))
      reds.set(white,known)
    }
    return known
  }
  for(const sign of signs)for(const strip of around(sign)){
    if(strip.kind!==sign.kind||!isRed(sign.ink)&&!isPale(sign.ink))continue
    const over=Math.min(sign.hi,strip.hi)-Math.max(sign.lo,strip.lo)
    if(over<.4*Math.min(sign.hi-sign.lo,strip.hi-strip.lo)||!along(sign,strip,.22)||strip.kind==='white'&&!underRed(strip))continue
    pairs.push({ends:[sign.e,sign.f],y:sign.lo,at:[(sign.e[0]+sign.f[0])/2,(sign.e[1]+sign.f[1])/2],kind:sign.kind,strip:strip.at,panel:sign.at,
      colours:[strip.ink,sign.ink],tops:[strip.hi,sign.hi]})
  }
  return pairs
}
