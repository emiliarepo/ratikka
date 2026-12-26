import {rutCentre,rutSide as SIDE,rutSpan,ruts} from '../../render/ruts.js'
import {lanes} from '../streets/roads/layout.js'
import {DECK,readStreets,type Street} from '../streets/roads/record.js'
import {SIZE,type Tile} from './spatial.js'

const SCALE=SIDE/rutSpan,RADIUS=rutSpan/2
const data=new Uint8Array(SIDE*SIDE)

/** Darkest at the tyre, fading into the ridge between the wheels. Overlapping paths share the deeper rut. */
function tyre(x:number,z:number,width:number,pressure:number){
  for(let j=Math.max(0,Math.floor(z)-3);j<=Math.min(SIDE-1,z+3);j++)
    for(let i=Math.max(0,Math.floor(x)-3);i<=Math.min(SIDE-1,x+3);i++){
      const depth=1-((i+.5-x)**2+(j+.5-z)**2)/(width*width),k=j*SIDE+i
      if(depth>0)data[k]=Math.max(data[k],255*pressure*depth*depth)
    }
}

interface Road {street:Street;x:number;z:number}
interface Path {x:number;z:number;nx:number;nz:number;width:number}
const fade=(d:number)=>Math.min(1,Math.max(0,d))

// Let a through street keep its wheel marks. Where other traffic crosses it,
// several turns share the snow and leave only a shallow trace.
function* draw(roads:Road[]){
  const busy=new Map<number,Path[]>()
  const cell=(x:number,z:number)=>Math.floor(x/16)+32*Math.floor(z/16)
  const priority=({street:s}:Road)=>100*s.rank+10*s.lanes+Math.min(s.length,100)/100
  roads.sort((a,b)=>priority(b)-priority(a))
  for(const {street,x,z} of roads){
    const paths:Path[]=[],weight=[.25,.33,.47,.65,.88,1][street.rank]??1
    const atEdge=(s:number)=>{
      const p=street.at(s)
      return Math.min(p.x,p.z,SIZE-p.x,SIZE-p.z)<.02
    }
    const start=atEdge(0),end=atEdge(street.length)
    // Sample crossing traffic every metre and interpolate between those samples.
    const influence=(s:number)=>{
      const p=street.at(s),a=x+p.x,b=z+p.z
      const width=Math.min(9,(p.left+p.right)/2)
      if(a< -16||b< -16||a>rutSpan+16||b>rutSpan+16)return 1
      paths.push({x:a,z:b,nx:p.nx,nz:p.nz,width})
      let clear=1
      const key=cell(a,b)
      for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
        const others=busy.get(key+i+32*j)
        if(!others)continue
        for(const q of others){
          if(Math.abs(p.nx*q.nx+p.nz*q.nz)>.86)continue
          const d=(a-q.x)**2+(b-q.z)**2
          if(d<(q.width+6)**2)clear=Math.min(clear,.16+.84*fade((Math.sqrt(d)-q.width)/6))
        }
      }
      return clear
    }
    let from=1,to=influence(0)
    for(let s=0;s<street.length;s+=.125){
      if(s%8===0)yield
      if(Number.isInteger(s)){from=to;to=influence(s+1)}
      const p=street.at(s),a=x+p.x,b=z+p.z
      if(a< -p.left-p.right||b< -p.left-p.right||a>rutSpan+p.left+p.right||b>rutSpan+p.left+p.right)continue
      const {lines,centre}=lanes(street,p)
      const ends=fade(Math.min(start?8:s,end?8:street.length-s)/8)
      const pressure=weight*ends*(from+(to-from)*(s%1))
      for(let l=1;l<lines.length;l++){
        // Keep right. The passing lane sees fewer wheels.
        const use=l===lines.length-1||centre!==undefined&&l===1?1:.73
        const phase=(street.start+s)*.39+l*4.3
        const mid=(lines[l-1]+lines[l])/2+.09*Math.sin(phase*.47)
        for(const side of [-1,1]){
          const d=mid+side*.78
          const depth=pressure*use*(.84+.12*Math.sin(phase+side*.6)+.04*Math.sin(phase*2.7))
          const width=2.24+.38*Math.sin(phase*.76+side)
          tyre((a+p.nx*d)*SCALE,(b+p.nz*d)*SCALE,width,depth)
        }
      }
    }
    for(const p of paths){
      const key=cell(p.x,p.z),group=busy.get(key)
      if(group)group.push(p)
      else busy.set(key,[p])
    }
  }
}

const loaded=new Map<string,unknown>()
function* redraw(tiles:ReadonlyMap<string,Tile>,x:number,z:number){
  const west=x-RADIUS,north=z-RADIUS
  loaded.clear()
  data.fill(0)
  const roads:Road[]=[]
  for(let i=Math.floor(west/SIZE);i<=Math.floor((west+rutSpan)/SIZE);i++)
    for(let k=Math.floor(north/SIZE);k<=Math.floor((north+rutSpan)/SIZE);k++){
      const key=i+'_'+k,tile=tiles.get(key)
      loaded.set(key,tile?.streets)
      if(!tile)continue
      for(const street of readStreets(tile.streets)){
        if(!(street.flags&DECK))roads.push({street,x:tile.x-west,z:tile.z-north})
      }
    }
  yield* draw(roads)
  rutCentre.value.set(x,z)
  ruts.image.data!.set(data)
  ruts.needsUpdate=true
}

// Build the next map off screen. Swap it together with its centre so no half-drawn tracks appear.
let pending:Generator<void>|undefined
export function wheelTracks(tiles:ReadonlyMap<string,Tile>,{x,z}:{x:number;z:number}){
  if(!pending){
    const centre=rutCentre.value
    if(Math.abs(x-centre.x)<=12&&Math.abs(z-centre.y)<=12&&loaded.size){
      let changed=false
      for(const [key,streets] of loaded)if(tiles.get(key)?.streets!==streets)changed=true
      if(!changed)return true
    }
    pending=redraw(tiles,Math.round(x),Math.round(z))
  }
  const until=performance.now()+.85
  do{
    if(pending.next().done){
      pending=undefined
      return true
    }
  }while(performance.now()<until)
  return false
}
