import type {Work} from '../../../core/works.js'
import type {Solid} from '../../ground/solids.js'

export interface Floor {y:number;kind?:string;blocked?:boolean;missing?:boolean}
export interface Plaza {
  surface(x:number,z:number):Floor
  /** Whether a tram, a lamp post, a tree or a crossing leaves this place free. */
  clear(x:number,y:number,z:number):boolean
  /** Where people walk across, as segments near a point. */
  ways(x:number,z:number,reach:number):readonly (readonly [number,number,number,number])[]
}
export const goods=['coffee','berries','roots','fish','knits','flowers'] as const
export type Goods=typeof goods[number]
/** `fx` and `fz` lead from the seller to the customers. */
export interface Stall {x:number;y:number;z:number;fx:number;fz:number;goods:Goods;seed:number}
/** A name on the map, with the middle, the angle and the length of its lettering. */
export type Name=readonly [name:string,x:number,z:number,angle:number,length:number]

/** Half the width and depth of a tent, and the lane that people share between two rows of counters. */
export const TENT={half:1.5,deep:1.15},LANE=4.6
const PITCH=3.7,PAIR=2*(LANE/2+2*TENT.deep)+1.1
/** A stall leaves this much between itself and the edge of the square. */
const EDGE=2.6
const STEP=2
const open=new Set(['pavement','granite','setts','concrete','asphalt pavement'])
const hash=(x:number,z:number,n=0)=>{
  let h=(Math.imul(Math.round(x*10)+n*977,73856093)^Math.imul(Math.round(z*10)-n,19349663))>>>0
  h=Math.imul(h^(h>>>15),0x846ca68b)
  return (h^(h>>>16))>>>0
}
const roll=(seed:number,n:number)=>hash(seed%9973,seed%7919,n)/2**32

export const isMarket=(name:string)=>/tori$/i.test(name)

/** Metres from a point to a segment. */
function apart(x:number,z:number,[a,b,c,d]:readonly [number,number,number,number]){
  const u=c-a,v=d-b,t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)))
  return Math.hypot(a+u*t-x,b+v*t-z)
}

/** Stalls on a square with this name, or null while some of the ground is not there yet.
 * A square by the water has a market. Others have the few stalls that sell berries and coffee. */
export function* layMarket([name,x0,z0,angle,length]:Name,{surface,clear,ways}:Plaza):Work<Stall[]|null>{
  if(!isMarket(name))return []
  const tx=Math.cos(angle),tz=Math.sin(angle),n=Math.ceil(Math.min(84,Math.max(30,length*.75))/STEP)
  const at=(a:number,b:number)=>({x:x0+tx*a-tz*b,z:z0+tz*a+tx*b}),size=2*n+1
  // How far each place lies from the next road, wall or lawn, counted over the open ground around the name.
  const room=new Float32Array(size*size)
  let water=false
  for(let j=0;j<size;j++){
    yield
    for(let i=0;i<size;i++){
      const p=at((i-n)*STEP,(j-n)*STEP),floor=surface(p.x,p.z)
      if(floor.missing)return null
      if(floor.kind==='water')water=true
      if(open.has(floor.kind??'')&&!floor.blocked)room[j*size+i]=99
    }
  }
  const spread=(step:number)=>{
    for(let k=0;k<size*size;k++){
      const q=step>0?k:size*size-1-k,i=q%size,j=(q-i)/size
      if(!i||!j||i===size-1||j===size-1){room[q]=0;continue}
      room[q]=Math.min(room[q],room[q-step]+STEP,room[q-step*size]+STEP,room[q-step*(size+1)]+STEP*1.4,room[q-step*(size-1)]+STEP*1.4)
    }
  }
  spread(1)
  spread(-1)
  // Only the ground that hangs together with the name. A courtyard behind the houses is no market.
  let start=-1,best=Infinity
  for(let q=0;q<size*size;q++)if(room[q]>=STEP*2){
    const d=(q%size-n)**2+(Math.floor(q/size)-n)**2
    if(d<best){best=d;start=q}
  }
  if(start<0||best>(14/STEP)**2)return []
  const own=new Uint8Array(size*size),queue=[start]
  own[start]=1
  for(let q=queue.pop();q!==undefined;q=queue.pop())for(const s of [1,-1,size,-size])
    if(!own[q+s]&&room[q+s]>=STEP){own[q+s]=1;queue.push(q+s)}
  const inside=(a:number,b:number,edge:number)=>{
    const q=Math.round(b/STEP+n)*size+Math.round(a/STEP+n)
    return own[q]===1&&room[q]>=edge
  }
  const found:(Stall&{d:number})[]=[],wide=n*STEP
  for(let pair=-Math.ceil(wide/PAIR);pair<=wide/PAIR;pair++)for(const side of [-1,1]){
    // Rows are what the market hall marks on the ground. The sellers come close.
    const row=pair*PAIR+side*(LANE/2+TENT.deep),shift=roll(hash(x0,z0,pair*2+side),1)*PITCH
    for(let k=-Math.ceil(wide/PITCH);k<=wide/PITCH;k++){
      if((k+pair*2+600)%6===0)continue // the lanes across
      yield
      const seed=hash(x0+k,z0+row,k),a=k*PITCH+shift+(roll(seed,2)-.5)*.4,b=row+(roll(seed,3)-.5)*.3
      const turn=(roll(seed,4)-.5)*.09,c=Math.cos(turn),s=Math.sin(turn)
      // Everybody faces the lane that the pair shares.
      const fx0=side*tz,fz0=-side*tx,fx=fx0*c-fz0*s,fz=fz0*c+fx0*s,{x,z}=at(a,b),y=surface(x,z).y
      let fits=roll(seed,5)<.82,low=y,high=y
      for(let u=-TENT.half-.2;u<=TENT.half+.21&&fits;u+=.68)for(let v=-TENT.deep-.2;v<=TENT.deep+1.7&&fits;v+=.76){
        const px=x-fz*u+fx*v,pz=z+fx*u+fz*v,floor=surface(px,pz)
        low=Math.min(low,floor.y);high=Math.max(high,floor.y)
        fits=!floor.missing&&!floor.blocked&&open.has(floor.kind??'')&&clear(px,floor.y,pz)
      }
      if(!fits||high-low>.3||!inside(a,b,EDGE))continue
      if(ways(x,z,TENT.half+3).some(way=>apart(x,z,way)<TENT.half+.9))continue
      const pick=roll(seed,6)
      found.push({x,y,z,fx,fz,seed,goods:goods[water?pick<.26?0:pick<.5?1:pick<.66?2:pick<.8?3:pick<.93?4:5:pick<.4?0:pick<.75?1:pick<.88?2:5],
        d:Math.hypot(x-x0,z-z0)})
    }
  }
  found.sort((a,b)=>a.d-b.d||a.seed-b.seed)
  return found.slice(0,water?44:5).map(({d:_,...stall})=>stall)
}

/** The share of the sellers who come at this time of the year, and their hours. */
const seasons:Record<string,readonly [share:number,from:number,to:number]>={spring:[.6,8,17],summer:[1,7,18],autumn:[.6,8,17],winter:[.32,9,16]}
export function trading(stall:Stall,season:string,hour:number,rain:boolean){
  const [share,from,to]=seasons[season]??seasons.summer
  // They pack up one after the other.
  return hour>=from-roll(stall.seed,11)&&hour<to-roll(stall.seed,12)*1.2&&roll(stall.seed,10)<share*(rain?.8:1)&&
    !(season==='winter'&&(stall.goods==='berries'||stall.goods==='flowers'))
}

/** The counter, which is what people walk into. The seller has the room behind it. */
export function counterOf({x,y,z,fx,fz}:Stall):Solid[]{
  const at=TENT.deep-.45,half=TENT.half-.5
  const post=(u:number,v:number):Solid=>({x:x-fz*u+fx*v,y,z:z+fx*u+fz*v,r:.1})
  return [{x:x+fx*at,y,z:z+fz*at,dx:-fz*half,dz:fx*half,r:.42},post(-1.42,-1.05),post(1.42,-1.05)]
}
export function sellerOf({x,y,z,fx,fz,seed}:Stall){
  const u=(roll(seed,20)-.5)*1.1
  return {x:x-fz*u-fx*.28,y,z:z+fx*u-fz*.28,yaw:Math.atan2(-fx,-fz)}
}
/** Where people stand to look at what there is. */
export function browsers({x,y,z,fx,fz,seed}:Stall){
  const out=[]
  for(const side of [-1,1]){
    const u=side*(.45+roll(seed,22+side)*.45),v=TENT.deep+.42,number=hash(x+side,z,3)
    out.push({id:21000000+number%900000,x:x-fz*u+fx*v,y,z:z+fx*u+fz*v,yaw:Math.atan2(fx,fz),kind:'market',
      look:[(roll(seed,24+side)-.5)*.5,-.3-roll(seed,26+side)*.2] as const})
  }
  return out
}
