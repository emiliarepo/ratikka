import {SIZE,cellKey,type Ground} from '../../../town/ground/spatial.js'
import {roof} from '../../../town/buildings/roofs.js'
import {frame} from '../../../town/places/junatie/surface.js'
import {fenceWalls} from '../../../town/streets/fences/record.js'
import {occupied,type WallTile} from '../../../town/buildings/walls.js'
import {close,type Net} from './net.js'
import type {Site} from './lanes.js'

const PAVEMENT=10,SQUARE=4
// Metres along a parked car and to its side: to stand clear of it, and to drive past it and the gap in front.
// Match the largest bumpers and body in coachwork.ts. Passing traffic also clears the mirrors.
const STAND=[2.43,.95] as const,PASS=[3.2,1.125] as const,REACH=Math.hypot(...PASS)+.01
const parked=new WeakMap<object,ReadonlyMap<number,Float64Array>|null>(),square=(i:number,j:number)=>i*1e5+j
let lastTile:object|undefined,lastCars:ReadonlyMap<number,Float64Array>|null|undefined
let lastSq=NaN,lastNear:Float64Array|undefined
/** Whether a car placed at the kerb stands within these metres. Roads ask this every few decimetres, so each square
 * of the tile knows the cars that can reach into it. */
function taken(tile:{kerbParking?:boolean;props?:readonly (readonly [string,number,number,number,number,number,string,...unknown[]])[]},x:number,z:number,[along,side]:typeof STAND|typeof PASS){
  let cars:ReadonlyMap<number,Float64Array>|null|undefined
  if(tile===lastTile){
    cars=lastCars
  }else{
    cars=parked.get(tile)
    if(cars===undefined){
      const rows=new Map<string,{seat:number;x:number;z:number;c:number;s:number}[]>()
      for(const [kind,x,,z,yaw,,id] of tile.props??[])if(kind==='parked_car'&&(id.startsWith('bay:')||tile.kerbParking===true&&id.startsWith('offroute-car:'))){
        const cut=id.lastIndexOf(':'),row=id.slice(0,cut),car={seat:+id.slice(cut+1),x,z,c:Math.cos(yaw),s:Math.sin(yaw)}
        rows.get(row)?.push(car)??rows.set(row,[car])
      }
      const all:number[]=[]
      for(const row of rows.values()){
        row.sort((a,b)=>a.seat-b.seat)
        for(const [i,{x,z,c,s}] of row.entries()){
          all.push(x,z,c,s)
          // An empty bay between two cars is no way through either.
          const next=row[i+1],gap=next?Math.hypot(next.x-x,next.z-z):0
          if(gap<20)for(let d=1.5;d<gap;d+=1.5)all.push(x+(next.x-x)*d/gap,z+(next.z-z)*d/gap,c,s)
        }
      }
      if(!all.length){
        cars=null
      }else{
        const raw=new Map<number,number[]>(),at=(v:number)=>Math.floor(v/SQUARE)
        for(let q=0;q<all.length;q+=4){
          const cx=all[q],cz=all[q+1],cc=all[q+2],cs=all[q+3]
          for(let i=at(cx-REACH);i<=at(cx+REACH);i++)for(let j=at(cz-REACH);j<=at(cz+REACH);j++){
            const key=square(i,j),list=raw.get(key)
            if(list)list.push(cx,cz,cc,cs)
            else raw.set(key,[cx,cz,cc,cs])
          }
        }
        const packed=new Map<number,Float64Array>()
        for(const [key,list] of raw)packed.set(key,Float64Array.from(list))
        cars=packed
      }
      parked.set(tile,cars)
    }
    lastTile=tile;lastCars=cars;lastSq=NaN;lastNear=undefined
  }
  if(!cars)return false
  const sq=square(Math.floor(x/SQUARE),Math.floor(z/SQUARE))
  if(sq!==lastSq){lastSq=sq;lastNear=cars.get(sq)}
  const near=lastNear
  if(near)for(let i=0;i<near.length;i+=4){
    const dx=x-near[i],dz=z-near[i+1],c=near[i+2],s=near[i+3]
    if(Math.abs(dx*c+dz*s)<along&&Math.abs(dz*c-dx*s)<side)return true
  }
  return false
}

// The rebuilt motorway at Kalasatama brings its own cars on its own deck.
export function reserveMotorway(net:Net,ground:Ground){
  if(!ground.junatie)return
  const c=Math.cos(frame.angle),s=Math.sin(frame.angle)
  close(net,(x,z,tx,tz)=>{
    const dx=x-frame.x,dz=z-frame.z,u=c*dx+s*dz,v=c*dz-s*dx
    return u>-500&&u<700&&v>-75&&v<45&&Math.abs(tx*c+tz*s)>.9
  })
}

// Tiles near the player and the distant relief everywhere else.
const fences=new WeakMap<object,WallTile>()

export function createSite(ground:Ground,far:Pick<Site,'relief'>):Site{
  // Questions follow each other along a road, so the next one is nearly always about the same tile.
  let ti=NaN,tk=NaN,key=''
  const tileAt=(x:number,z:number)=>{
    const i=Math.floor(x/SIZE),k=Math.floor(z/SIZE)
    if(i!==ti||k!==tk){ti=i;tk=k;key=cellKey(x,z)}
    return ground.tiles.get(key)
  }
  return {
    surface:(x,z,y)=>ground.surface(x,z,y),
    roadDeck:ground.pasilaDeck,
    platformEdge:(x,z,nx,nz)=>ground.levels?.platformEdge(x,z,nx,nz,far.relief(x,z)??NaN),
    deck:(x,z,y)=>ground.pasilaDeck?.(x,z)??(ground.levels.at(x,z,y)??ground.levels.secondary(x,z,y)??ground.levels.at(x,z)??ground.levels.secondary(x,z))?.y,
    parked(x,z){
      const tile=tileAt(x,z)
      return !!tile&&taken(tile,x,z,STAND)
    },
    fenced(x,z){
      const tile=tileAt(x,z)
      if(!tile?.enclosures)return false
      let own=fences.get(tile)
      if(!own)fences.set(tile,own={walls:fenceWalls(tile)})
      return occupied(own,x,z)
    },
    // The camera can be some way above the street, so a low house or a wall hides nothing.
    hidden(x,y,z,from){
      const dx=from.x-x,dz=from.z-z,d=Math.hypot(dx,dz)
      for(let s=12;s<d-12;s+=6)if(roof(ground.tiles,x+dx*s/d,z+dz*s/d)>y+5+14*s/d)return true
      return false
    },
    relief:(x,z)=>far.relief(x,z),
    paving(x,z){
      const tile=tileAt(x,z)
      if(!tile)return
      const last=SIZE*tile.factor-1,f=tile.factor
      const u=Math.max(0,Math.min(last,Math.floor((x-tile.x)*f))),v=Math.max(0,Math.min(last,Math.floor((z-tile.z)*f)))
      // Traffic keeps to what the parked cars and the gaps in front of them leave of the road.
      return taken(tile,x,z,PASS)?PAVEMENT:tile.ground[(1+v)*tile.dim+u+1]
    },
  }
}
