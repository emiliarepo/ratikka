import {SIZE,cellKey} from '../../town/ground/spatial.js'
import {mapColours} from './palette.js'
import {record,list,finite} from '../../core/rc.js'
import {bounds,path,samples,context,type Bounds,type XY,type MapMeta,type Projection,type Viewport} from './data.js'
import {asset,cityResponse,file} from '../../town/ground/files.js'

type Street=[string,number,number,number,number]
type Bucket={path:Path2D;l:number;r:number;t:number;b:number}
type Colours=ReturnType<typeof mapColours>
/** What the drawing needs. A small map leaves out the relief and the paths. */
export interface Prepared {
  groups:Record<string,Bucket[]>
  water:Path2D
  bounds:Bounds
  relief?:{image:CanvasImageSource;bounds:Bounds}
  platforms:AtlasData['platforms']
}
interface Frame extends Viewport {dpr:number}
interface AtlasData {
  bounds:Bounds
  sea:XY[][]
  layers:Record<string,[number|`hsy:${string}`,XY[],string|null][]>
  names:[number,string,number,number,string][]
  relief:{bounds:Bounds;png:string}
  platforms:{points:number[][];width:number}[]
}

type Ways=AtlasData['layers'][string]
function assertWays(key:string,ways:unknown):asserts ways is Ways{
  if(key in Object.prototype||!list(ways))throw Error('Invalid layer '+key)
  for(const way of ways){
    if(!list(way))throw Error('Invalid way in '+key)
    const id=way[0]
    const municipal=key==='green'&&typeof id==='string'&&/^hsy:\S+$/.test(id)
    if((!finite(id)&&!municipal)||!path(way[1])||!(way[2]===null||typeof way[2]==='string'))
      throw Error('Invalid way in '+key)
  }
}

// Frame only the two objects and layer arrays. JSON.parse handles values,
// including escaped street names. Keep the remaining fields for assertAtlas.
export async function streamAtlas(body:ReadableStream<Uint8Array>,append:(key:string,ways:Ways)=>void){
  const reader=body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
  let chunk='',pos=0,bytes:Uint8Array=new Uint8Array()
  function invalid():never{throw Error('Invalid map atlas framing')}
  async function more(){
    while(!bytes.length){
      const next=await reader.read()
      if(next.done){decoder.decode();return false}
      bytes=next.value
    }
    chunk=decoder.decode(bytes.subarray(0,65536),{stream:true})
    bytes=bytes.subarray(65536)
    pos=0
    return true
  }
  async function peek(){
    for(;;){
      while(pos<chunk.length&&/[ \r\n\t]/.test(chunk[pos]))pos++
      if(pos<chunk.length)return chunk[pos]
      if(!await more())return ''
    }
  }
  async function expect(c:string){
    if(await peek()!==c)invalid()
    pos++
  }
  async function read(mode:'key'|'field'|'ways'):Promise<unknown>{
    // The regional relief PNG alone occupies 7.5 MB. Bound malformed
    // values too, so a missing delimiter cannot buffer the rest of the city.
    const limit=mode==='field'?16*1024*1024:1024*1024
    const end=mode==='key'?':':mode==='field'?'}':']'
    let text='',depth=0,quoted=false,escaped=false
    do{
      const start=pos
      while(pos<chunk.length){
        const c=chunk[pos]
        if(escaped)escaped=false
        else if(quoted&&c==='\\')escaped=true
        else if(c==='"')quoted=!quoted
        else if(!quoted){
          const split=c===','&&(mode==='field'||(mode==='ways'&&text.length+pos-start>=65536))
          if(!depth&&(c===end||split)){
            text+=chunk.slice(start,pos)
            if(text.length>limit)invalid()
            return JSON.parse(mode==='ways'?'['+text+']':text)
          }
          if(c==='['||c==='{')depth++
          if((c===']'||c==='}')&&--depth<0)invalid()
        }
        pos++
      }
      text+=chunk.slice(start)
      if(text.length>limit)invalid()
    }while(await more())
    return invalid()
  }
  async function object(entry:(key:string)=>Promise<unknown>){
    const result:Record<string,unknown>=Object.create(null)
    await expect('{')
    if(await peek()!=='}'){
      for(;;){
        const key=await read('key')
        if(typeof key!=='string'||key in result)return invalid()
        await expect(':')
        result[key]=await entry(key)
        if(await peek()!==',')break
        pos++
      }
    }
    await expect('}')
    return result
  }
  async function layer(key:string){
    await expect('[')
    if(await peek()===']'){
      assertWays(key,[])
      append(key,[])
    }else{
      for(;;){
        const ways=await read('ways')
        assertWays(key,ways)
        if(!ways.length)invalid()
        append(key,ways)
        if(await peek()!==',')break
        pos++
      }
    }
    await expect(']')
    return []
  }
  try{
    const raw=await object(key=>key==='layers'?object(layer):read('field'))
    if(await peek())invalid()
    assertAtlas(raw)
    return raw
  }finally{
    await reader.cancel().catch(()=>{})
    reader.releaseLock()
  }
}

export function assertAtlas(raw:unknown):asserts raw is AtlasData{
  if(!record(raw)||raw.version!==1||!bounds(raw.bounds)||!record(raw.layers)||
     !record(raw.relief)||!bounds(raw.relief.bounds)||typeof raw.relief.png!=='string'||!raw.relief.png||
     !list(raw.sea)||!list(raw.names)||!list(raw.platforms))throw Error('Invalid map atlas')
  for(const key of ['green','street','main','lane','rail','buildings','water','bridge']){
    if(!list(raw.layers[key]))throw Error('Missing layer '+key)
  }
  for(const [key,ways] of Object.entries(raw.layers))assertWays(key,ways)
  for(const ring of raw.sea)if(!path(ring)||ring.length<3)throw Error('Invalid sea ring')
  for(const n of raw.names){
    if(!list(n)||!finite(n[0])||typeof n[1]!=='string'||!finite(n[2])||!finite(n[3])||typeof n[4]!=='string')
      throw Error('Invalid place label')
  }
  for(const p of raw.platforms){
    if(!record(p)||!finite(p.width)||p.width<=0||!samples(p.points))throw Error('Invalid map platform')
  }
}


function add(path:Path2D,points:XY[]){
  path.moveTo(...points[0])
  for(let i=1;i<points.length;i++)path.lineTo(...points[i])
}

// Group paths by neighbourhood, retaining the actual extents of long ways.
// `gap` drops points closer than that many metres to the last one kept.
export function neighbourhoods(gap=0){
  const groups:Record<string,Bucket[]>={}, streets:Street[]=[]
  const buckets=new Map<number,Bucket>()
  let current=''
  function append(kind:string,ways:Ways){
    if(current!==kind){current=kind;buckets.clear()}
    const group=groups[kind]??=[]
    for(const [,whole,name] of ways){
      const points=gap?thinned(whole,gap):whole
      const [x,z]=points[0],id=Math.floor(x/512)*1000+Math.floor(z/512)
      let g=buckets.get(id)
      if(!g){g={path:new Path2D(),l:x,r:x,t:z,b:z};buckets.set(id,g);group.push(g)}
      add(g.path,points)
      let best=0,anchor:Street|undefined
      for(let i=0;i<points.length;i++){
        const [u,v]=points[i]
        g.l=Math.min(g.l,u);g.r=Math.max(g.r,u);g.t=Math.min(g.t,v);g.b=Math.max(g.b,v)
        if(i&&name){
          const [a,b]=points[i-1], length=Math.hypot(u-a,v-b)
          if(length>best){
            best=length
            anchor=[name,(u+a)/2,(b+v)/2,Math.atan((v-b)/(u-a)),length]
          }
        }
      }
      if(best>38&&anchor)streets.push(anchor)
    }
  }
  return {groups,streets,append}
}
function thinned(points:XY[],gap:number){
  let kept=points[0]
  return points.filter((p,i)=>{
    if(i&&i<points.length-1&&Math.hypot(p[0]-kept[0],p[1]-kept[1])<gap)return false
    kept=p
    return true
  })
}
export function seaPath(rings:readonly XY[][]){
  const water=new Path2D()
  for(const ring of rings){add(water,ring);water.closePath()}
  return water
}

async function prepare(signal?:AbortSignal){
  const {groups,streets,append}=neighbourhoods()
  let raw:AtlasData
  if(signal){
    const {body}=await cityResponse(asset('kartta.rc'),signal)
    if(!body)throw Error('Missing map atlas')
    raw=await streamAtlas(body,append)
  }else{
    const value=await file('kartta.rc')
    assertAtlas(value)
    raw=value
    for(const [kind,ways] of Object.entries(raw.layers))append(kind,ways)
  }
  const {sea:rings,names,bounds,relief,platforms}=raw
  streets.sort((a,b)=>b[4]-a[4])
  const image=new Image()
  image.src='data:image/png;base64,'+relief.png
  await image.decode()
  return {groups,water:seaPath(rings),names,streets,bounds,relief:{image,bounds:relief.bounds},platforms}
}

// Small wavelets on the sea chart stay anchored to the ground during a pan.
// Batch the two inks on the retained atlas, including its overscan margin.
function wavelets(c:CanvasRenderingContext2D,x:number,z:number,k:number,w:number,h:number,{wave,foam}:Colours){
  const spacing=2**Math.round(Math.log2(79/k)),u=spacing/80
  const glints=new Path2D(),troughs=new Path2D()
  for(let i=Math.floor((x-w/2/k)/spacing)-1;i<=(x+w/2/k)/spacing+1;i++){
    for(let j=Math.floor((z-h/2/k)/spacing)-1;j<=(z+h/2/k)/spacing+1;j++){
      let seed=Math.imul(i,374761393)^Math.imul(j,668265263)^0x5ca1
      seed=Math.imul(seed^(seed>>>13),1274126177)
      seed^=seed>>>16
      const a=i*spacing+(seed&255)*spacing/255,b=j*spacing+((seed>>>8)&255)*spacing/255
      const length=(8+((seed>>>16)&7))*u
      for(let f=0;f<1+((seed>>>19)&1);f++){
        const sx=a+f*length*.4,sz=b+f*3.1*u,l=length*(1-f*.41)
        const path=f?glints:troughs
        path.moveTo(sx,sz)
        path.quadraticCurveTo(sx+l*.25,sz+1.6*u,sx+l*.5,sz)
        path.quadraticCurveTo(sx+l*.75,sz+1.6*u,sx+l,sz)
      }
    }
  }
  c.lineWidth=1/k;c.strokeStyle=wave;c.stroke(troughs)
  c.strokeStyle=foam;c.stroke(glints)
}

export function draw(c:CanvasRenderingContext2D,{groups,water,bounds,relief,platforms}:Prepared,x:number,z:number,k:number,w:number,h:number,colours:Colours){
  c.save()
  c.translate(w/2-x*k,h/2-z*k)
  c.scale(k,k)
  const {land,sea}=colours
  const [l,t,r,b]=bounds
  c.beginPath();c.rect(l,t,r-l,b-t);c.clip()
  c.fillStyle=land;c.fillRect(l,t,r-l,b-t)
  c.lineCap=c.lineJoin='round'
  const visible:Record<string,Bucket[]>={}
  for(const [key,items] of Object.entries(groups))
    visible[key]=items.filter(i=>i.l<x+w/2/k&&i.r>x-w/2/k&&i.t<z+h/2/k&&i.b>z-h/2/k)
  function ink(path:Path2D,colour:string,width=0){
    if(width){c.strokeStyle=colour;c.lineWidth=width;c.stroke(path)}
    else{c.fillStyle=colour;c.fill(path,'evenodd')}
  }
  function layer(key:string,...args:[string,number?]){for(const {path} of visible[key]??[])ink(path,...args)}
  layer('green',colours.park)
  if(relief){
    const [west,north,east,south]=relief.bounds
    c.drawImage(relief.image,west,north,east-west,south-north)
  }
  if(k>.11){
    layer('street',colours.streetEdge,Math.max(11,2/k))
    layer('main',colours.mainEdge,Math.max(17,2.7/k))
  }
  if(k>.44)layer('lane',colours.lane,3)
  layer('rail',colours.rail,Math.max(4,.7/k))
  if(k>.07)layer('street',colours.street,Math.max(9,1.3/k))
  layer('main',colours.main,Math.max(14,1.9/k))
  if(k>.105){
    if(k>.45){
      c.save();c.translate(1,1.7)
      layer('buildings',colours.shadow);c.restore()
      layer('buildings',colours.outline,.85)
    }
    layer('buildings',colours.building)
  }
  layer('water',sea)
  ink(water,colours.quay,2/k)
  ink(water,sea)
  c.save();c.clip(water,'evenodd')
  wavelets(c,x,z,k,w,h,colours)
  ink(water,colours.foam,Math.min(70,23/k))
  ink(water,sea,Math.min(66,21/k))
  ink(water,colours.shallow,Math.min(28,9/k))
  ink(water,colours.rim,Math.min(10,3/k))
  c.restore()
  layer('bridge',colours.bridge,Math.max(7,2/k))
  layer('bridge',colours.lane,Math.max(5,1.3/k))
  if(k>.7){
    for(const {points,width} of platforms){
      const path=new Path2D()
      add(path,points.map(([x,,z])=>[x,z]))
      ink(path,colours.platformEdge,width+1.4/k)
      ink(path,colours.platform,width)
    }
  }
  c.restore()
}

// Feather finite source boundaries onto the paper at regional scales.
function margins(c:CanvasRenderingContext2D,{x,z,k,w,h}:Viewport,bounds:Bounds){
  const [l,t,r,b]=bounds
  const L=w/2+(l-x)*k,T=h/2+(t-z)*k,R=w/2+(r-x)*k,B=h/2+(b-z)*k
  const size=Math.min(48,(B-T)*.15)
  for(const [a,d,u,v] of [[L,T,L+size,T],[R,B,R-size,B],[L,T,L,T+size],[R,B,R,B-size]]){
    if(a!==u&&(Math.max(a,u)<0||Math.min(a,u)>w))continue
    if(d!==v&&(Math.max(d,v)<0||Math.min(d,v)>h))continue
    const fade=c.createLinearGradient(a,d,u,v)
    const edge=mapColours().edge
    fade.addColorStop(0,edge);fade.addColorStop(1,edge+'00')
    c.fillStyle=fade;c.fillRect(L,T,R-L,B-T)
  }
}

export function atlas(meta:MapMeta,refresh:()=>void){
  if(!bounds(meta.bounds))throw Error("Invalid city bounds")
  let data:Awaited<ReturnType<typeof prepare>>|null=null,backup:HTMLImageElement|null=null,cache:(Frame&{palette:ReturnType<typeof mapColours>})|null=null,requested=false,closed=false
  const buffer=document.createElement('canvas')
  const touch=matchMedia('(pointer:coarse)').matches
  let pending:AbortController|undefined
  function request(){
    if(requested||closed)return
    requested=true
    const controller=pending=touch?new AbortController():undefined
    prepare(controller?.signal).then(result=>{
      if(closed||controller?.signal.aborted)return
      data=result
      refresh()
    }).catch(()=>{
      // Keep the network usable without decoding the regional 190 MP fallback.
      if(closed||touch)return
      const img=new Image()
      img.onload=()=>{backup=img;refresh()}
      img.src=asset('map.webp').href
    })
  }
  function paint(c:CanvasRenderingContext2D,{x,z,k,w,h,dpr}:Frame,moving:boolean){
    request()
    c.fillStyle=mapColours().edge;c.fillRect(0,0,w,h)
    if(!data){
      if(backup){
        const [l,t,r,b]=meta.bounds
        c.save();c.globalAlpha=.73;c.filter=document.documentElement.dataset.theme==='dark'?'brightness(37%) saturate(72%)':'brightness(119%) saturate(78%)'
        c.drawImage(backup,w/2+(l-x)*k,h/2+(t-z)*k,(r-l)*k,(b-t)*k);c.restore()
        margins(c,{x,z,k,w,h},meta.bounds)
      }
      return
    }
    // A small bleed keeps drag frames a single blit, including pinch movement.
    const palette=mapColours()
    const reuse=cache&&cache.palette===palette&&cache.dpr===dpr&&
      (moving?Math.abs(Math.log(k/cache.k))<.32:cache.k===k)&&
      Math.abs(cache.x-x)+w/(2*k)<=cache.w/(2*cache.k)&&
      Math.abs(cache.z-z)+h/(2*k)<=cache.h/(2*cache.k)
    if(!cache||!reuse){
      const bw=Math.ceil(w*1.35),bh=Math.ceil(h*1.35)
      buffer.width=Math.ceil(bw*dpr);buffer.height=Math.ceil(bh*dpr)
      const g=context(buffer)
      g.scale(dpr,dpr)
      draw(g,data,x,z,k,bw,bh,palette)
      cache={w:bw,h:bh,x,z,k,dpr,palette}
    }
    const a=cache.w*k/cache.k,b=cache.h*k/cache.k
    c.drawImage(buffer,(w-a)/2+(cache.x-x)*k,(h-b)/2+(cache.z-z)*k,a,b)
    margins(c,{x,z,k,w,h},data.bounds)
  }
  function release(){
    if(touch){
      pending?.abort()
      pending=undefined
      requested=false
      data=null
    }
    buffer.width=0
    cache=null
  }
  return {paint,release,get names(){return data?.names||[]},get streets(){return data?.streets||[]},
    close(){closed=true;release();data=backup=null}}
}

// Emit each exposed side once. The same directed edges form closed contours
// around missing cells, detached islands and diagonally touching corners.
export function coverage(keys:readonly string[]){
  const cells=new Set(keys)
  const edges=new Map<string,string[]>()
  function edge(x:number,z:number,u:number,v:number){
    const from=x+'_'+z,to=u+'_'+v
    const next=edges.get(from)??[]
    next.push(to)
    edges.set(from,next)
  }
  const bounds:Bounds=[Infinity,Infinity,-Infinity,-Infinity]
  for(const key of cells){
    const [x,z]=key.split('_').map(Number)
    if(!Number.isSafeInteger(x)||!Number.isSafeInteger(z)||key!==x+'_'+z)throw Error('Invalid map cell '+key)
    bounds[0]=Math.min(bounds[0],x*SIZE);bounds[1]=Math.min(bounds[1],z*SIZE)
    bounds[2]=Math.max(bounds[2],(x+1)*SIZE);bounds[3]=Math.max(bounds[3],(z+1)*SIZE)
    if(!cells.has(x+'_'+(z-1)))edge(x,z,x+1,z)
    if(!cells.has((x+1)+'_'+z))edge(x+1,z,x+1,z+1)
    if(!cells.has(x+'_'+(z+1)))edge(x+1,z+1,x,z+1)
    if(!cells.has((x-1)+'_'+z))edge(x,z+1,x,z)
  }
  if(!cells.size)throw Error('Missing map cells')
  const rings:XY[][]=[]
  for(const [start,out] of edges){
    while(out.length){
      const ring:XY[]=[]
      let vertex=start
      do{
        const [x,z]=vertex.split('_').map(Number)
        ring.push([x*SIZE,z*SIZE])
        const next=edges.get(vertex)?.pop()
        if(!next)throw Error('Open map boundary')
        vertex=next
      }while(vertex!==start)
      rings.push(ring)
    }
  }
  function path({screen}:Projection){
    const shape=new Path2D()
    for(const ring of rings){
      shape.moveTo(...screen(...ring[0]))
      for(let i=1;i<ring.length;i++)shape.lineTo(...screen(...ring[i]))
      shape.closePath()
    }
    return shape
  }
  return {bounds,rings,path,contains:(x:number,z:number)=>cells.has(cellKey(x,z))}
}
