import {cityResponse,fetchCity} from '../../town/ground/files.js'
import {draw,neighbourhoods,seaPath,streamAtlas,type Prepared} from './atlas.js'
import {dot} from './lettering.js'
import {networkFrom,type XY} from './data.js'
import {drawnLines,linePath,networkLayer,stroke,type DrawnLine} from './network.js'
import {mapPalette} from './palette.js'

// Draws the ground of the minimap: the full map's streets, water and lines, without
// their names. The page only moves the finished picture.
type Service=Parameters<typeof drawnLines>[2][number]
export interface Entrance {x:number;z:number;label:string}
export interface Setup {
  atlas:string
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
export type MiniRequest={setup:Setup}|{hero:Hero|null}|{frame:Frame}
export type MiniReply={ready:true}|{picture:ImageBitmap;frame:Frame}

// About one pixel at the closest zoom, and most of the park outlines go.
const detail=2.5
let ground:Prepared|undefined,rows:readonly DrawnLine[]=[],hero:Hero|null=null
let entrances:readonly Entrance[]=[],platforms:readonly XY[][]=[]
let lines:ReturnType<typeof networkLayer>|undefined
const post=(value:MiniReply,transfer:Transferable[]=[])=>self.postMessage(value,{transfer})

async function streets(url:string){
  const {body}=await cityResponse(new URL(url))
  if(!body)throw Error('Missing map atlas')
  const {groups,append}=neighbourhoods(detail)
  const {sea,bounds}=await streamAtlas(body,(kind,ways)=>{if(kind!=='lane')append(kind,ways)})
  ground={groups,water:seaPath(sea),bounds,platforms:[]}
}

async function begin(setup:Setup){
  ({entrances,platforms}=setup)
  // Without one of the two files the other still makes a useful map.
  const loaded=[fetchCity(new URL(setup.network)).then(data=>{
    const network=networkFrom(data)
    rows=drawnLines(setup.rows,network,setup.services)
    lines=networkLayer(network,()=>true)
  }),streets(setup.atlas)]
  for(const part of loaded)part.then(()=>post({ready:true}),error=>console.warn('Minimap incomplete',error))
}

function paint(frame:Frame){
  const {x,z,k,size,dpr,dark,under}=frame,colours=mapPalette(dark?'dark':'light')
  const canvas=new OffscreenCanvas(Math.round(size*dpr),Math.round(size*dpr))
  // Kept off the graphics chip, which the city needs.
  const context=canvas.getContext('2d',{willReadFrequently:true})
  if(!context)throw Error('Minimap canvas unavailable')
  // The map's drawing code uses only what both kinds of canvas have.
  const c=context as unknown as CanvasRenderingContext2D
  c.scale(dpr,dpr)
  c.lineCap=c.lineJoin='round'
  c.fillStyle=under?colours.paper:ground?colours.edge:colours.land
  c.fillRect(0,0,size,size)
  const screen=(u:number,v:number):XY=>[(u-x)*k+size/2,(v-z)*k+size/2]
  const seen=([u,v]:XY)=>u>-9&&v>-9&&u<size+9&&v<size+9
  if(!under&&ground)draw(c,ground,x,z,k,size,size,colours)
  if(under&&k>.1)for(const platform of platforms){
    linePath(c,platform.map(p=>screen(...p)))
    c.closePath();stroke(c,colours.platformEdge,2)
    c.fillStyle=colours.platform;c.fill()
  }
  const drawn=under?rows.filter(r=>r.rail):rows
  // On board the other lines step back behind the player's own.
  c.globalAlpha=hero&&!under?.5:1
  if(lines&&drawn.length)lines.overview(c,{x,z,k,w:size,h:size,screen},hero?.line??'',drawn,colours)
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
  post({picture,frame},[picture])
}

self.onmessage=({data}:MessageEvent<MiniRequest>)=>{
  if('setup' in data)void begin(data.setup)
  else if('hero' in data)hero=data.hero
  else paint(data.frame)
}
