import {frontsOf,type StreetRow} from '../../town/buildings/shopfronts/model.js'
import {cellKey,SIZE,type Tile} from '../../town/ground/spatial.js'

/** Somewhere to stand and look into a shop. */
export interface Spot {id:number;x:number;y:number;z:number;yaw:number;kind:string;look:readonly [turn:number,nod:number]}
export interface Pavement {
  surface(x:number,z:number,y?:number):{y:number;kind?:string;blocked?:boolean;missing?:boolean}
  /** Metres to the nearest crossing. */
  crossing(x:number,z:number):number
  /** Where people walk, as segments near a point. */
  ways(x:number,z:number,reach:number):readonly (readonly [number,number,number,number])[]
  /** Metro entrances, some of which are built in front of a shop. */
  entrances?:readonly {x:number;z:number}[]
}

/** Metres from the wall to whoever looks in, and the free pavement that has to stay behind them. */
const BACK=.95,FREE=1.5
/** Metres to doors, stops and crossings, and to the line that others walk on. Two walkers meet .42 m beside it. */
const CLEAR=2,PASS=1.2
/** Metres to the middle of a metro entrance. Its glass front is up to 8 m wide. */
const ENTRANCE=6
const FOOT=new Set(['pavement','granite','setts','concrete','asphalt pavement','quay','ground'])
const RING=Array.from({length:8},(_,i)=>[CLEAR*Math.cos(i*Math.PI/4),CLEAR*Math.sin(i*Math.PI/4)] as const)

export function hash(text:string){
  let n=2166136261
  for(let i=0;i<text.length;i++)n=Math.imul(n^text.charCodeAt(i),16777619)
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return (n^(n>>>16))>>>0
}
export function apart(x:number,z:number,[a,b,c,d]:readonly [number,number,number,number]){
  const u=c-a,v=d-b,t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)))
  return Math.hypot(a+u*t-x,b+v*t-z)
}

/** Free places in front of the windows of named shops, or null while the ground around them is not loaded. */
export function findSpots(rows:readonly StreetRow[],{surface,crossing,ways,entrances=[]}:Pavement):Spot[]|null{
  const spots:Spot[]=[]
  for(const {wall:[x0,z0,x1,z1],shops,doors} of rows){
    const length=Math.hypot(x1-x0,z1-z0),dx=(x1-x0)/length,dz=(z1-z0)/length
    for(const {id,x:middle,y,width,kind} of shops){
      const panes=Math.max(1,Math.round(width/2.5)),most=1+Math.floor(width/5)
      let found=0
      for(let i=0;i<panes&&found<most;i++){
        const seed=hash(id+' '+i),along=middle-width/2+(i+.5)*width/panes+(seed%64/63-.5)*.7
        if(doors.some(d=>Math.abs(d.x-along)<CLEAR))continue
        const at=(out:number)=>[x0+dx*along-dz*out,z0+dz*along+dx*out] as const
        const [x,z]=at(BACK),floor=surface(x,z,y)
        if(floor.missing)return null
        let free=true
        for(let out=BACK-.35;out<=BACK+FREE+.3&&free;out+=.3){
          const p=surface(...at(out),y)
          if(p.missing)return null
          free=!p.blocked&&FOOT.has(p.kind??'')&&Math.abs(p.y-floor.y)<.2
        }
        if(!free||Math.abs(floor.y-y)>.6||crossing(x,z)<CLEAR+1.5)continue
        if(entrances.some(e=>Math.hypot(e.x-x,e.z-z)<ENTRANCE))continue
        if(RING.some(([u,v])=>surface(x+u,z+v,y).kind==='platform'))continue
        if(ways(x,z,PASS).some(way=>apart(x,z,way)<PASS))continue
        found++
        spots.push({id:20000000+seed%900000,x,y:floor.y,z,yaw:Math.atan2(-dz,dx),kind,
          look:[((seed>>>8)%64/63-.5)*.7,-.06-(seed>>>16)%64/63*.2]})
      }
    }
  }
  return spots
}

/** How likely somebody stands at a window at this hour, from 0 to 1. Most come between work and dinner. */
export function interest(kind:string,hour:number){
  // A stall is only there while it sells.
  if(kind==='market')return .6
  const [open,shut]=kind==='pub'||kind==='restaurant'||kind==='casino'?[11,23]:
    kind==='supermarket'||kind==='convenience'||kind==='cafe'?[8,21]:[9.5,20]
  return hour<open||hour>=shut?0:hour>=15.5&&hour<20?.55:.3
}
/** Whether somebody stands there now. The answer changes every quarter of an hour. */
export function taken({id,kind}:Spot,clock:number){
  const roll=hash(id+' '+Math.floor(clock/900))/2**32
  return roll<interest(kind,clock/3600%24)
}

interface Streets {tiles:ReadonlyMap<string,Tile>;surface:Pavement['surface']}
/** Finds the places tile by tile, once the ground around each is there. */
export function createWindows(ground:Streets,fronts:unknown,ways:Pavement['ways'],entrances:Pavement['entrances']){
  const known=new WeakMap<Tile,readonly Spot[]>(),again=new WeakMap<Tile,number>()
  const pavement:Pavement={surface:(x,z,y)=>ground.surface(x,z,y),ways,entrances,
    crossing(x,z){
      let near=Infinity
      for(let i=-1;i<=1;i+=2)for(let j=-1;j<=1;j+=2)
        for(const p of ground.tiles.get(cellKey(x+i*4,z+j*4))?.props??[])if(p[0]==='zebra')near=Math.min(near,Math.hypot(p[1]-x,p[3]-z))
      return near
    }}
  let round=0
  return {near(focus:{x:number;z:number}):Spot[]{
    const found:Spot[]=[]
    round++
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const tile=ground.tiles.get(cellKey(focus.x+i*SIZE,focus.z+j*SIZE))
      if(!tile)continue
      let spots=known.get(tile)
      if(!spots&&round>=(again.get(tile)??0)){
        const made=findSpots(tile.buildings.flatMap(b=>frontsOf(fronts,tile,b)),pavement)
        if(made)known.set(tile,spots=made)
        else again.set(tile,round+30)
      }
      if(spots)found.push(...spots)
    }
    return found
  }}
}
