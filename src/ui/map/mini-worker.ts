import {fetchCity} from '../../town/ground/files.js'
import {draw,type Prepared} from './atlas.js'
import {AtlasReader,CompactWays,trace,type Batch} from './compact.js'
import {dot} from './lettering.js'
import {networkFrom,type Bounds,type XY} from './data.js'
import {drawnLines,linePath,networkLayer,stroke,type DrawnLine} from './network.js'
import {mapPalette} from './palette.js'

// Draws the ground of the minimap: the full map's streets, water and lines, without
// their names. The page only moves the finished picture.
type Service=Parameters<typeof drawnLines>[2][number]
export interface Entrance {x:number;z:number;label:string}
export interface Setup {
  atlas:string
  /** Without them the map has water, lines and stops. */
  streets:boolean
  network:string
  rows:Parameters<typeof drawnLines>[0]
  services:readonly Service[]
  entrances:readonly Entrance[]
  platforms:readonly XY[][]
}
/** The line under the player, along the track it really takes. */
export interface Hero {line:string;path:readonly XY[];stops:readonly XY[]}
/** Where one picture lies: its middle in metres, pixels to a metre and its size. */
export interface Frame {x:number;z:number;k:number;size:number;dpr:number;dark:boolean;under:boolean;hero:string}
type Reading=Pick<Setup,'atlas'|'streets'>
interface Atlas {batches:Batch[];bounds:Bounds}
export type MiniRequest={setup:Setup}|{read:Reading}|{hero:Hero|null}|{frame:Frame}
/** A picture is complete once every file has been read, or has failed for good. */
export type MiniReply={ready:true}|{picture:ImageBitmap;frame:Frame;complete:boolean}

// Metres between the points kept. One pixel is 2.4 m at the closest zoom.
const gaps:Readonly<Record<string,number>>={main:3,street:3,bridge:3,rail:3,buildings:2.5,water:4,green:5,sea:5}
const sea=new Set(['sea']),near=new Set(Object.keys(gaps).filter(kind=>!sea.has(kind))),far=new Set([...near].filter(kind=>kind!=='buildings'))
let ways=new CompactWays()
type Shape=[points:Int16Array,from:number,to:number]
let bounds:Bounds|undefined
let rows:readonly DrawnLine[]=[],hero:Hero|null=null
let entrances:readonly Entrance[]=[],platforms:readonly XY[][]=[]
let lines:ReturnType<typeof networkLayer>|undefined
let missing=2
const post=(value:MiniReply,transfer:Transferable[]=[])=>self.postMessage(value,{transfer})

const PIECE=2**20
/** The file in pieces, each fetched when the last one is used up. A browser that gets
 * all 29 MB at once keeps them in memory, however slowly the page reads. */
async function* pieces(url:string){
  for(let at=0;;at+=PIECE){
    const response=await fetch(url,{headers:{Range:`bytes=${at}-${at+PIECE-1}`}})
    if(at&&response.status===416)return
    if(!response.ok||!response.body)throw Error('Missing map atlas')
    const input=response.body.getReader()
    let length=0
    try{
      for(let part=await input.read();!part.done;part=await input.read()){length+=part.value.length;yield part.value}
    }finally{await input.cancel().catch(()=>{})}
    // Some hosts send only whole files.
    if(response.status!==206||length<PIECE)return
  }
}

/** Feeds the unpacked file to `take` until that has enough. */
async function unpack(url:string,take:(bytes:Uint8Array)=>boolean){
  const input=pieces(url)
  let part=await input.next()
  try{
    // Some hosts unpack the file themselves.
    if(part.value?.[0]!==31){
      for(;!part.done;part=await input.next())if(take(part.value))return
      return
    }
    const gunzip=new DecompressionStream('gzip'),into=gunzip.writable.getWriter(),out=gunzip.readable.getReader()
    const filled=(async()=>{
      for(;!part.done;part=await input.next())await into.write(part.value)
      await into.close()
    })()
    // The reader below reports a broken file, and stopping early breaks this off.
    filled.catch(()=>{})
    for(let ready=await out.read();!ready.done;ready=await out.read())if(take(ready.value))return await out.cancel()
    await filled
  }finally{void input.return(undefined)}
}

async function read({atlas,streets}:Reading){
  const ways=new CompactWays(),reader=new AtlasReader(ways,streets?gaps:{sea:gaps.sea})
  await unpack(atlas,bytes=>reader.feed(bytes))
  const value:Atlas={batches:ways.batches,bounds:reader.finish()}
  self.postMessage(value,{transfer:ways.batches.flatMap(b=>[b.points.buffer,b.ends.buffer,b.boxes.buffer])})
}

/** Another of these workers reads the file and ends, and what reading left behind goes with it. */
async function streets({atlas,streets}:Setup){
  const reader=new Worker(self.location.href,{type:'module',name:'Minimap streets'})
  try{
    const value=await new Promise<Atlas>((resolve,reject)=>{
      reader.onmessage=({data}:MessageEvent<Atlas|{error:string}>)=>'error' in data?reject(Error(data.error)):resolve(data)
      reader.onerror=event=>{event.preventDefault();reject(Error(event.message||'Unreadable map atlas'))}
      reader.postMessage({read:{atlas,streets}} satisfies MiniRequest)
    })
    ways=new CompactWays(value.batches);bounds=value.bounds
  }finally{reader.terminate()}
}

/** What one picture shows. The canvas draws it from the packed numbers: a browser cannot
 * tell how large a finished path is, and is slow to clear away the old ones. */
function around({x,z,k,size}:Frame):Prepared|undefined{
  if(!bounds)return
  const reach=size/2/k+40,box:Bounds=[x-reach,z-reach,x+reach,z+reach],gap=.7/k
  const groups:Prepared['groups']={},[l,t,r,b]=box
  // The full map's squares of 512 m, so that shapes on top of each other look the same.
  const squares=new Map<string,Map<number,Shape[]>>()
  ways.near(box,k>.105?near:far,(kind,points,from,to)=>{
    let own=squares.get(kind)
    if(!own)squares.set(kind,own=new Map())
    const id=(points[from]>>9)*1000+(points[from+1]>>9),shapes=own.get(id)
    if(shapes){shapes.push([points,from,to]);return}
    const first:Shape[]=[[points,from,to]]
    own.set(id,first)
    const path=(c:CanvasRenderingContext2D)=>{for(const shape of first)trace(c,...shape,gap,box)}
    ;(groups[kind]??=[]).push({path,l,t,r,b})
  },1/k)
  const water=new Path2D()
  ways.near(box,sea,(_,points,from,to)=>{trace(water,points,from,to,gap,box);water.closePath()})
  return {bounds,water,groups,platforms:[]}
}

// At one zoom the lines only slide under the picture. Projecting the whole region
// for every picture would leave 4 MB behind each time.
let sketch:{id:string;strokes:{path:Path2D;line:string;size:number}[][]}|undefined
function network(c:CanvasRenderingContext2D,{x,z,k,size,under}:Frame,drawn:readonly DrawnLine[],colours:ReturnType<typeof mapPalette>){
  if(!lines||!drawn.length)return
  const active=hero?.line??'',id=[k,size,under,active].join()
  if(sketch?.id!==id){
    const {trams,rails,width}=lines.drawing({k,w:size,screen:(u,v)=>[u*k,v*k]},active,drawn)
    const paths=(group:typeof rails,size:number)=>group.map(({line,points})=>{
      const path=new Path2D()
      points.forEach((p,i)=>i?path.lineTo(...p):path.moveTo(...p))
      return {path,line,size}
    })
    sketch={id,strokes:[paths(trams,width),paths(rails,Math.max(2.6,width))]}
  }
  c.save()
  c.translate(size/2-x*k,size/2-z*k)
  for(const group of sketch.strokes){
    c.strokeStyle=colours.paper
    for(const {path,size} of group){c.lineWidth=size+2.2;c.stroke(path)}
    for(const {path,line,size} of group){c.lineWidth=size;c.strokeStyle=colours.route(line);c.stroke(path)}
  }
  c.restore()
}

const canvas=new OffscreenCanvas(1,1)
// Kept off the graphics chip, which the city needs.
const context=canvas.getContext('2d',{willReadFrequently:true})

async function begin(setup:Setup){
  ({entrances,platforms}=setup)
  // Without one of the two files the other still makes a useful map.
  const loaded=[fetchCity(new URL(setup.network)).then(data=>{
    const network=networkFrom(data)
    rows=drawnLines(setup.rows,network,setup.services)
    lines=networkLayer(network,()=>true);sketch=undefined
  }),streets(setup)]
  for(const part of loaded)void part.catch(error=>console.warn('Minimap incomplete',error)).then(()=>{
    missing--
    post({ready:true})
  })
}

function paint(frame:Frame){
  const {x,z,k,size,dpr,dark,under}=frame,colours=mapPalette(dark?'dark':'light')
  const map=under?undefined:around(frame)
  // Setting the size also clears the canvas and its state.
  canvas.width=canvas.height=Math.round(size*dpr)
  if(!context)throw Error('Minimap canvas unavailable')
  // The map's drawing code uses only what both kinds of canvas have.
  const c=context as unknown as CanvasRenderingContext2D
  c.scale(dpr,dpr)
  c.lineCap=c.lineJoin='round'
  c.fillStyle=under?colours.paper:map?colours.edge:colours.land
  c.fillRect(0,0,size,size)
  const screen=(u:number,v:number):XY=>[(u-x)*k+size/2,(v-z)*k+size/2]
  const seen=([u,v]:XY)=>u>-9&&v>-9&&u<size+9&&v<size+9
  if(map)draw(c,map,x,z,k,size,size,colours)
  if(under&&k>.1)for(const platform of platforms){
    linePath(c,platform.map(p=>screen(...p)))
    c.closePath();stroke(c,colours.platformEdge,2)
    c.fillStyle=colours.platform;c.fill()
  }
  const drawn=under?rows.filter(r=>r.rail):rows
  // On board the other lines step back behind the player's own.
  c.globalAlpha=hero&&!under?.5:1
  network(c,frame,drawn,colours)
  c.globalAlpha=1
  if(hero){
    linePath(c,hero.path.map(p=>screen(...p)))
    stroke(c,colours.paper,8);stroke(c,colours.route(hero.line),4.5)
  }
  const spots=new Set<string>()
  function stop(at:XY,line:string,r:number){
    const [u,v]=screen(...at),id=Math.round(u/9)+' '+Math.round(v/9)
    if(!seen([u,v])||spots.has(id))return
    spots.add(id)
    dot(c,u,v,r,colours.paper,colours.route(line),r*.6)
  }
  for(const at of hero?.stops??[])stop(at,hero!.line,3.4)
  if(k>.14||under)for(const row of drawn)for(const s of row.stops)stop([s.x,s.z],row.line,2.6)
  if(k>.3){
    c.textAlign='center';c.textBaseline='middle';c.font='800 10px sans-serif'
    for(const {x:a,z:b,label} of entrances){
      const [u,v]=screen(a,b)
      if(!seen([u,v]))continue
      c.beginPath();c.roundRect(u-7,v-7,14,14,3)
      stroke(c,colours.paper,2);c.fillStyle='#cf3915';c.fill()
      c.fillStyle='#fff';c.fillText(under?label.slice(0,2):'M',u,v+.5)
    }
  }
  const picture=canvas.transferToImageBitmap()
  post({picture,frame,complete:!missing},[picture])
}

self.onmessage=({data}:MessageEvent<MiniRequest>)=>{
  if('setup' in data)void begin(data.setup)
  else if('read' in data)read(data.read).catch(error=>self.postMessage({error:String(error)}))
  else if('hero' in data)hero=data.hero
  else paint(data.frame)
}
