import {limitedMemory} from '../../render/levels.js'
import {SIZE,cellKey} from '../../town/ground/spatial.js'
import {mapColours} from './palette.js'
import {record,list,finite} from '../../core/rc.js'
import {bounds,path,samples,context,type Bounds,type XY,type MapMeta,type Projection,type Viewport} from './data.js'
import {asset,cityResponse} from '../../town/ground/files.js'
import {patiently} from '../../core/patient.js'
import {prepareLight} from './light.js'
import {Squares} from './squares.js'

export type Street=[string,number,number,number,number]
export type Labels=AtlasData['names']
/** A finished path, or a way to draw one that is needed only once. */
type Outline=Path2D|((c:CanvasRenderingContext2D)=>void)
export type Bucket<P=Outline>={path:P;l:number;r:number;t:number;b:number}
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

const QUOTE=34,COMMA=44,MINUS=45,DOT=46,COLON=58,OPEN=91,SLASH=92,CLOSE=93,NULL=110,CURLY=123,SHUT=125
const digit=(c:number)=>c>47&&c<58
const space=(c:number)=>c===32||c===10||c===13||c===9
/** The x and z of `count` points. The next way overwrites them. */
export type TakeWay=(layer:string,id:number|string,points:Float64Array,count:number,name:string|null)=>void

/** Reads the millions of points of the map straight from the bytes. An array for each of them would
 * be hundreds of megabytes that a phone does not get back in time. Only the small rest is parsed as usual.
 * `enter` hears of every layer before its ways, of an empty one too. */
export async function streamAtlas(body:ReadableStream<Uint8Array>,take:TakeWay,enter?:(layer:string)=>void){
  const reader=body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
  // Not read yet: from `pos` to `end`. A zero follows, which fits nowhere.
  let bytes=new Uint8Array(1<<18),pos=0,end=0,at=0
  let points=new Float64Array(4096),count=0
  function invalid(what='Invalid map atlas framing'):never{throw Error(what)}
  async function more(){
    const next=await reader.read()
    if(next.done)return false
    const {value}=next,left=end-pos
    if(end+value.length>=bytes.length){
      const from=bytes
      if((left+value.length)*2>=from.length)bytes=new Uint8Array((left+value.length)*3)
      bytes.set(from.subarray(pos,end))
      pos=0;end=left
    }
    bytes.set(value,end)
    end+=value.length
    bytes[end]=0
    return true
  }
  async function peek(){
    for(;;){
      while(pos<end&&space(bytes[pos]))pos++
      if(pos<end)return bytes[pos]
      if(!await more())return -1
    }
  }
  async function expect(c:number){
    if(await peek()!==c)invalid()
    pos++
  }
  /** Any value, up to what follows it. The regional relief alone has 7.5 MB. */
  async function read(limit:number,...stops:number[]):Promise<unknown>{
    let n=0,depth=0,quoted=false
    for(;;n++){
      while(pos+n>=end)if(!await more())return invalid()
      if(n>limit)return invalid()
      const c=bytes[pos+n]
      if(quoted){
        if(c===SLASH)n++
        else if(c===QUOTE)quoted=false
      }else if(c===QUOTE)quoted=true
      else if(!depth&&stops.includes(c))break
      else if(c===OPEN||c===CURLY)depth++
      else if((c===CLOSE||c===SHUT)&&--depth<0)return invalid()
    }
    const value:unknown=JSON.parse(decoder.decode(bytes.subarray(pos,pos+n)))
    pos+=n
    return value
  }
  async function object(entry:(key:string)=>Promise<unknown>){
    const result:Record<string,unknown>=Object.create(null)
    await expect(CURLY)
    if(await peek()!==SHUT){
      for(;;){
        const key=await read(1024*1024,COLON)
        if(typeof key!=='string'||key in result)return invalid()
        await expect(COLON)
        result[key]=await entry(key)
        if(await peek()!==COMMA)break
        pos++
      }
    }
    await expect(SHUT)
    return result
  }

  // These read at `at`. They throw `short` where the bytes that are here end.
  const short=Symbol('short')
  function wrong(layer:string):never{
    if(at>=end)throw short
    return invalid('Invalid way in '+layer)
  }
  function next(layer:string,c:number){
    while(space(bytes[at]))at++
    if(bytes[at]!==c)wrong(layer)
    at++
  }
  function number(layer:string){
    while(space(bytes[at]))at++
    const from=at
    if(bytes[at]===MINUS)at++
    let whole=0,digits=0,places=0
    for(;digit(bytes[at]);at++,digits++)whole=whole*10+bytes[at]-48
    if(!digits)wrong(layer)
    if(bytes[at]===DOT){
      at++
      for(;digit(bytes[at]);at++,digits++,places++)whole=whole*10+bytes[at]-48
      if(!places)wrong(layer)
    }
    if(at>=end)throw short
    // Beyond 15 digits the sum above is no longer exact.
    if(digits>15||bytes[at]===69||bytes[at]===101){
      while(digit(bytes[at])||[43,MINUS,69,101].includes(bytes[at]))at++
      if(at>=end)throw short
      const value=Number(decoder.decode(bytes.subarray(from,at)))
      return Number.isFinite(value)?value:wrong(layer)
    }
    const value=whole/10**places
    return bytes[from]===MINUS?-value:value
  }
  function text(layer:string){
    const from=at++
    while(at<end&&bytes[at]!==QUOTE)at+=bytes[at]===SLASH?2:1
    if(at>=end)throw short
    const value:unknown=JSON.parse(decoder.decode(bytes.subarray(from,++at)))
    return typeof value==='string'?value:wrong(layer)
  }
  function peekWay(){
    while(space(bytes[at]))at++
    return bytes[at]
  }
  function way(layer:string){
    next(layer,OPEN)
    const id=peekWay()===QUOTE?text(layer):number(layer)
    if(typeof id==='string'&&(layer!=='green'||!/^hsy:\S+$/.test(id)))invalid('Invalid way in '+layer)
    next(layer,COMMA);next(layer,OPEN)
    for(count=0;;at++){
      if(count*2+2>points.length){
        const longer=new Float64Array(points.length*2)
        longer.set(points)
        points=longer
      }
      next(layer,OPEN)
      const x=number(layer)
      next(layer,COMMA)
      const z=number(layer)
      next(layer,CLOSE)
      if(Math.abs(x)>100000||Math.abs(z)>100000)invalid('Invalid way in '+layer)
      points[count*2]=x;points[count*2+1]=z
      count++
      if(peekWay()!==COMMA)break
    }
    next(layer,CLOSE)
    if(count<2)invalid('Invalid way in '+layer)
    next(layer,COMMA)
    let name:string|null=null
    if(peekWay()===QUOTE)name=text(layer)
    else{
      next(layer,NULL)
      for(const c of [117,108,108])if(bytes[at++]!==c){at--;wrong(layer)}
    }
    next(layer,CLOSE)
    take(layer,id,points,count,name)
  }
  function whole(layer:string){
    at=pos
    try{way(layer)}catch(error){
      if(error!==short)throw error
      if(end-pos>1024*1024)invalid()
      return false
    }
    pos=at
    return true
  }
  async function layer(key:string){
    if(key in Object.prototype)throw Error('Invalid layer '+key)
    enter?.(key)
    await expect(OPEN)
    if(await peek()!==CLOSE){
      for(;;){
        while(!whole(key))if(!await more())invalid()
        if((pos<end?bytes[pos]:0)!==COMMA&&await peek()!==COMMA)break
        pos++
      }
    }
    await expect(CLOSE)
    return []
  }
  try{
    const raw=await object(key=>key==='layers'?object(layer):read(16*1024*1024,COMMA,SHUT))
    if(await peek()>=0)invalid()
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
  assertLabels(raw.names)
  assertPlatforms(raw.platforms)
}
export function assertLabels(names:unknown):asserts names is Labels{
  if(!list(names))throw Error('Invalid place labels')
  for(const n of names){
    if(!list(n)||!finite(n[0])||typeof n[1]!=='string'||!finite(n[2])||!finite(n[3])||typeof n[4]!=='string')
      throw Error('Invalid place label')
  }
}
export function assertPlatforms(platforms:unknown):asserts platforms is AtlasData['platforms']{
  if(!list(platforms))throw Error('Invalid map platforms')
  for(const p of platforms){
    if(!record(p)||!finite(p.width)||p.width<=0||!samples(p.points))throw Error('Invalid map platform')
  }
}


function add(path:Path2D,points:XY[]){
  path.moveTo(...points[0])
  for(let i=1;i<points.length;i++)path.lineTo(...points[i])
}

// Group paths by neighbourhood, retaining the actual extents of long ways.
function neighbourhoods(){
  const groups:Record<string,Bucket<Path2D>[]>={}, streets:Street[]=[]
  const buckets=new Map<number,Bucket<Path2D>>()
  let current=''
  const append:TakeWay=(kind,_id,points,count,name)=>{
    if(current!==kind){current=kind;buckets.clear()}
    const group=groups[kind]??=[]
    const x=points[0],z=points[1],id=Math.floor(x/512)*1000+Math.floor(z/512)
    let g=buckets.get(id)
    if(!g){g={path:new Path2D(),l:x,r:x,t:z,b:z};buckets.set(id,g);group.push(g)}
    let best=0,anchor:Street|undefined
    for(let i=0;i<count*2;i+=2){
      const u=points[i],v=points[i+1]
      if(i)g.path.lineTo(u,v)
      else g.path.moveTo(u,v)
      g.l=Math.min(g.l,u);g.r=Math.max(g.r,u);g.t=Math.min(g.t,v);g.b=Math.max(g.b,v)
      if(i&&name){
        const a=points[i-2],b=points[i-1],length=Math.hypot(u-a,v-b)
        if(length>best){
          best=length
          anchor=[name,(u+a)/2,(b+v)/2,Math.atan((v-b)/(u-a)),length]
        }
      }
    }
    if(best>38&&anchor)streets.push(anchor)
  }
  return {groups,streets,append}
}
export function seaPath(rings:readonly XY[][]){
  const water=new Path2D()
  for(const ring of rings){add(water,ring);water.closePath()}
  return water
}

async function prepare(signal?:AbortSignal){
  const {groups,streets,raw}=await patiently(async()=>{
    const {groups,streets,append}=neighbourhoods()
    const {body}=await cityResponse(asset('kartta.rc'),signal)
    if(!body)throw Error('Missing map atlas')
    return {groups,streets,raw:await streamAtlas(body,append)}
  })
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
  function ink(path:Outline,colour:string,width=0){
    if(typeof path==='function'){
      c.beginPath();path(c)
      if(width){c.strokeStyle=colour;c.lineWidth=width;c.stroke()}
      else{c.fillStyle=colour;c.fill('evenodd')}
    }else if(width){c.strokeStyle=colour;c.lineWidth=width;c.stroke(path)}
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

/** `reached` hears how far a map on a phone has come, for the session report. */
export function atlas(meta:MapMeta,refresh:()=>void,reached:(step:string)=>void=()=>{}){
  if(!bounds(meta.bounds))throw Error("Invalid city bounds")
  let squares:Squares|undefined,data:Prepared&Partial<Pick<Awaited<ReturnType<typeof prepare>>,'names'|'streets'>>|null=null,scale=1,backup:HTMLImageElement|null=null,cache:(Frame&{palette:ReturnType<typeof mapColours>})|null=null,requested=false,closed=false,drawn=false
  const buffer=document.createElement('canvas')
  let pending:AbortController|undefined
  function request(){
    if(requested||closed)return
    requested=true
    if(Squares.has(meta)){
      const own=squares=new Squares(meta,()=>{cache=null;refresh()},reached)
      own.open().then(()=>{if(squares===own)refresh()}).catch(()=>{
        // The whole file, or the small one on a phone, still makes a map.
        if(squares!==own)return
        own.close();squares=undefined
        whole()
      })
    }else whole()
  }
  function whole(){
    const controller=pending=limitedMemory?new AbortController():undefined
    const light=limitedMemory&&meta.extras?.includes('minimap.rc')
    ;(light?prepareLight(()=>scale,controller?.signal,reached):prepare(controller?.signal)).then(result=>{
      if(closed||controller?.signal.aborted)return
      data=result
      refresh()
    }).catch(()=>{
      // Keep the network usable without decoding the regional 190 MP fallback.
      if(closed||limitedMemory)return
      const img=new Image()
      img.onload=()=>{backup=img;refresh()}
      img.src=asset('map.webp').href
    })
  }
  function paint(c:CanvasRenderingContext2D,{x,z,k,w,h,dpr}:Frame,moving:boolean){
    request()
    c.fillStyle=mapColours().edge;c.fillRect(0,0,w,h)
    if(!data&&!squares?.ready){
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
      scale=k
      const shown=squares?.look({x,z,k,w:bw,h:bh})??data
      if(shown)draw(g,shown,x,z,k,bw,bh,palette)
      cache={w:bw,h:bh,x,z,k,dpr,palette}
      if(!drawn){drawn=true;reached('drawn')}
    }
    const a=cache.w*k/cache.k,b=cache.h*k/cache.k
    c.drawImage(buffer,(w-a)/2+(cache.x-x)*k,(h-b)/2+(cache.z-z)*k,a,b)
    margins(c,{x,z,k,w,h},data?.bounds??meta.bounds as Bounds)
  }
  function release(){
    if(limitedMemory){
      pending?.abort()
      pending=undefined
      requested=drawn=false
      data=null
      squares?.close()
      squares=undefined
    }
    buffer.width=0
    cache=null
  }
  return {paint,release,get names(){return squares?.names??data?.names??[]},get streets(){return squares?.streets??data?.streets??[]},
    close(){closed=true;release();squares?.close();squares=undefined;data=backup=null}}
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
