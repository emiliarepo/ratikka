import {firstWay} from '../../render/ruts.js'
import {DECK,streetsOf,type Street} from '../streets/roads/record.js'
import {SPREAD,shelf,turned} from './shelf.js'
import type {Tile} from './spatial.js'

/** A short piece of a street or a track, for the stones in it. At either end a row of stones lies along the normal, so that rows fan out in a bend. */
export interface Way {
  ax:number;az:number;bx:number;bz:number
  /** The way across at either end, to the right of whoever goes from `a` to `b`. */
  anx:number;anz:number;bnx:number;bnz:number
  /** Metres along the whole street, or the whole track, to where this piece begins. */
  s:number
  /** Metres from the middle to the edge. */
  half:number
  /** The share of red granite among the grey, from 0 to 1. A track says -1. */
  red:number
}
/** Metres past the edge of a street where its pavement still follows it, and half the width of the stones of a track. */
export const FOOTWAY=6,BED=1.28
/** Metres after which the count along a street begins again. Whole rows of every stone fit into it. */
export const LAP=64
/** How far a piece may leave a bend, and how long it is at most, in metres. */
const ASTRAY=.03,LONGEST=16

interface Point {x:number;z:number;nx:number;nz:number;s:number;half:number}
/** Draw a line through points with as few pieces as follow its bends. A piece ends at every sixteenth metre of the line, so that the same
 * pieces come back wherever the eye stands. */
export function* pieces(points:readonly Point[],red:number):Generator<Way>{
  for(let i=0;i<points.length-1;){
    const a=points[i],lap=Math.floor(a.s/LONGEST+.001)
    let k=i+1
    for(;k+1<points.length;k++){
      const b=points[k+1],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1
      if(Math.floor(points[k].s/LONGEST+.001)!==lap||Math.abs(b.half-a.half)>.4)break
      if(points.slice(i+1,k+1).some(p=>Math.abs((p.x-a.x)*dz-(p.z-a.z)*dx)/l>ASTRAY))break
    }
    const b=points[k]
    yield {ax:a.x,az:a.z,bx:b.x,bz:b.z,anx:a.nx,anz:a.nz,bnx:b.nx,bnz:b.nz,s:a.s,half:(a.half+b.half)/2,red}
    i=k
  }
}

/** The share of red stone in a street. A street has one mix from end to end, because it hangs on its class and its speed: the large streets
 * were laid in the red granite of the coast, and lanes in what was left. */
export const redOf=({rank,speed}:Pick<Street,'rank'|'speed'>)=>(rank<4?.28:.48)+(rank*.618+speed*.047)%1*.3

type Place=Pick<Tile,'x'|'z'|'ground'>&{streets?:unknown}
const known=new WeakMap<object,readonly Way[]>()
/** The pieces of all streets of a tile, the widest first, because its rows run on over a crossing. */
export function streetWays(tile:Place):readonly Way[]{
  let ways=known.get(tile.ground)
  if(!ways){
    ways=streetsOf(tile.streets).filter(street=>!(street.flags&DECK)&&street.length>.5).sort((a,b)=>b.rank-a.rank).flatMap(street=>{
      const n=Math.max(1,Math.round(street.length/2)),points:Point[]=[]
      for(let i=0,s=street.start;i<=n;i++){
        const p=street.at(street.length*i/n),off=(p.right-p.left)/2,x=tile.x+p.x+p.nx*off,z=tile.z+p.z+p.nz*off,last=points.at(-1)
        // The middle between the kerbs has its own length.
        if(last)s+=Math.hypot(x-last.x,z-last.z)
        points.push({x,z,nx:p.nx,nz:p.nz,s,half:(p.left+p.right)/2})
      }
      return [...pieces(points,redOf(street))]
    })
    known.set(tile.ground,ways)
  }
  return ways
}
/** The pieces of tracks, from short ones that follow each other. `s` says how far along its line each of those begins. */
export function* trackWays(track:Iterable<{a:{x:number;z:number};b:{x:number;z:number};s:number;bridge?:boolean}>):Generator<Way>{
  let line:Omit<Point,'nx'|'nz'>[]=[]
  function* close(){
    if(line.length>1)yield* pieces(line.map((p,i)=>{
      const a=line[Math.max(0,i-2)],b=line[Math.min(line.length-1,i+2)],l=Math.hypot(b.x-a.x,b.z-a.z)||1
      return {...p,nx:(a.z-b.z)/l,nz:(b.x-a.x)/l}
    }),-1)
    line=[]
  }
  for(const {a,b,s,bridge} of track){
    const last=line.at(-1),l=Math.hypot(b.x-a.x,b.z-a.z)
    if(last&&(bridge||Math.hypot(a.x-last.x,a.z-last.z)>.1))yield* close()
    if(bridge||!l)continue
    if(!line.length)line.push({x:a.x,z:a.z,s,half:BED})
    line.push({x:b.x,z:b.z,s:s+l,half:BED})
  }
  yield* close()
}

/** Write the pieces around an eye below the picture of the wheel tracks, after the marks. The tracks come first and then the widest streets. */
export function* packWays(data:Uint8Array,tiles:Iterable<Tile>,x:number,z:number,track:Iterable<Way>=[]){
  const near=(w:Way)=>Math.max(Math.abs((w.ax+w.bx)/2-x),Math.abs((w.az+w.bz)/2-z))<SPREAD/2+w.half+FOOTWAY+LONGEST/2
  const {squares,free,put,word,place}=shelf(data,firstWay,x,z),ways=[...track].filter(near)
  yield
  for(const tile of tiles)ways.push(...streetWays(tile).filter(near))
  yield
  for(const {ax,az,bx,bz,anx,anz,bnx,bnz,s,half,red} of ways){
    const dx=bx-ax,dz=bz-az,l=Math.hypot(dx,dz)
    if(l<.02)continue
    // On the outside of a bend a piece is longer than along its middle.
    const wide=half+(red<0?0:FOOTWAY),long=l/2+wide*Math.abs(anx*bnz-anz*bnx)/2+.05
    const cells=squares({x:(ax+bx)/2,z:(az+bz)/2,tx:dx/l,tz:dz/l,long,wide}).filter(free)
    if(!cells.length)continue
    const at=put(cells)
    if(at===undefined)return
    place(at,ax,az)
    place(at+4,bx,bz)
    word(at+8,turned(anx,anz))
    word(at+10,turned(bnx,bnz))
    word(at+12,((s%LAP+LAP)%LAP)*1000)
    data[at+14]=Math.min(255,Math.round(half*10))
    data[at+15]=red<0?255:Math.round(red*200)
  }
}
