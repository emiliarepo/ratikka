import type {Stock} from '../../vehicles/stock.js'
import {clamp,mix} from '../../core/route.js'
import type {Clearance,Place} from '../clearance.js'
import {blocked,weight} from '../hours/window.js'
import type {View} from '../hours/way.js'

/** Seconds from the place beside the vehicle into the seat. */
export const BOARD=4.4
/** Metres between the eye and the side of the vehicle while it flies along, and above the head of whoever sits there. */
const ASIDE=[2.4,1.7],ABOVE=.5
/** It comes from behind the seat at this angle to the pane, so that the seat behind the glass is the middle of the picture. */
const SLANT=.9,MOST=1.17
/** Room that the eye needs around poles, and that it leaves before the pane when it has come down to the seat. */
const ROOM=.4,LEVEL=.35
/** Room that the eye needs beside another tram or train. Places along it are looked at twice `ALONG` apart. */
const BESIDE=.45
export const ALONG=2.5
/** And around a sign or a lamp that shines. */
export const LAMP=2
/** Seconds between two places of the way that are looked at. */
export const STEP=.5
export const smoother=(x:number)=>{const t=clamp(x,0,1);return t*t*t*(t*(6*t-15)+10)}
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))

/** How the vehicle stands at the seat: its direction, how far the seat is to the right of its middle, and half its width. */
export interface Hull {tx:number;tz:number;aside:number;half:number}
interface Scene {
  walls:Float32Array
  people:readonly Place[]
  clearance:Pick<Clearance,'reach'|'crossed'|'glare'>
  /** Where the vehicle will be, as far as it goes and turns, every `STEP` seconds from one second before the eye sets off for the pane. */
  later:readonly {x:number;y:number;z:number;turn:number}[]
  /** Places every `ALONG`*2 metres along all other trams and trains near by, at each of these moments. */
  others?:readonly (readonly Hulk[])[]
}
/** A piece of another tram or train, and half its width. */
export interface Hulk extends Place {tx:number;tz:number;half:number}
const bearing=({tx,tz}:Pick<Hull,'tx'|'tz'>)=>Math.atan2(tx,-tz)
/** Metres from the seat to the side of the vehicle in this direction. */
export function wallAt({tx,tz,aside,half}:Hull,dx:number,dz:number){
  const across=dz*tx-dx*tz
  return Math.abs(across)<1e-3?Infinity:(half-Math.sign(across)*aside)/Math.abs(across)
}

/** Seats with nothing but glass before the eye. By the others a post, or the end of a wall, stands at arm's length in the picture.
 * `company` is for a window with somebody next to it, `alone` for one without, where one sits further back, and `aisle` for a place at the aisle. */
const VIEWS:Partial<Record<Stock,Record<'company'|'alone'|'aisle',readonly number[]>>>={
  x54:{company:[8,11,32,35,56,59],alone:[4,7,60,63],aisle:[21,22,25,26,41,42,45,46]},
  x34:{company:[4,8,58,62],alone:[],aisle:[13,53,55,67]},
  valmet:{company:[31,37,43],alone:[21,23,24,25,26],aisle:[19,29]},
}
/** Trains have wide windows. Only by these does a wall end. */
const WALLS:Partial<Record<Stock,readonly number[]>>={sm5:[105,109,110,114]}

/** The free seats with a clear view, the best first: at a window next to somebody, rather with company before it too, and not the ones behind the driver. */
export function places(stock:Stock,seats:readonly Readonly<{x:number;z:number;section:number}>[],free:(i:number)=>boolean){
  const views=VIEWS[stock],found:{i:number;worth:number}[]=[]
  for(const [i,a] of seats.entries()){
    if(!free(i)||WALLS[stock]?.includes(i))continue
    let worth=a.section?0:-.6,window=true,company=false
    for(const [k,b] of seats.entries())if(k!==i&&b.section===a.section&&b.x*a.x>0){
      const gap=Math.abs(b.z-a.z)
      if(gap<.25){if(Math.abs(b.x)>Math.abs(a.x))window=false;if(!free(k))company=true}
      else if(gap<1.1&&!free(k))worth+=.5
    }
    if(views?!views[!window?'aisle':company?'company':'alone'].includes(i):!window)continue
    found.push({i,worth:worth+(window?company?4:2:0)})
  }
  return found.sort((a,b)=>b.worth-a.worth).map(({i})=>i)
}

/** The way into a seat: beside the vehicle at the height of its windows, then straight through a pane. All of it moves with the vehicle. */
export class Landing {
  private readonly start:number
  private dx=0
  private dz=0
  private long=0
  /** Metres from the seat to the pane. */
  pane=0
  /** How many metres it comes too near to something that shines. */
  glare=0
  /** At how many of these moments another tram or train is where the eye would be. */
  struck=0
  constructor(seat:View,hull:Hull,{walls,people,clearance,later,others=[]}:Scene){
    this.start=bearing(hull)
    // Behind the seat is behind whoever sits there, also where the seats look back.
    const facing=Math.sin(seat.yaw)*hull.tx-Math.cos(seat.yaw)*hull.tz<-.2?-1:1
    let least=Infinity
    for(const side of [1,-1])for(let slant=0;slant<=MOST;slant+=.045)for(const aside of ASIDE){
      const back=-facing*Math.sin(slant),out=side*Math.cos(slant),dx=hull.tx*back-hull.tz*out,dz=hull.tz*back+hull.tx*out
      const pane=wallAt(hull,dx,dz),long=pane+aside/Math.cos(slant)
      // The other track is on the left.
      let cost=1.1*Math.abs(slant-SLANT)+.8*Math.max(0,pane*Math.cos(slant)-.5)+(side<0?.25:0)+(aside<2?.4:0)
      if(blocked(walls,dx,dz))cost+=3+Math.min(6,weight(walls,dx,dz))
      for(const p of people){
        const x=p.x-seat.x,z=p.z-seat.z,along=x*dx+z*dz
        if(along>.1&&along<pane+.2&&Math.abs(x*dz-z*dx)<.36)cost+=2
      }
      let last:Place|undefined,glare=0,struck=0
      for(const [i,{x,y,z,turn}] of later.entries()){
        const c=Math.cos(turn),s=Math.sin(turn),far=long*(1-smoother((i*STEP-1)/(BOARD*.88))),from={x:seat.x+x,y:seat.y+y+ABOVE,z:seat.z+z},now={x:from.x+(dx*c-dz*s)*far,y:from.y,z:from.z+(dx*s+dz*c)*far}
        if(far>pane&&clearance.reach(from,now)<far-.02)cost+=1
        if(far>pane&&others[i]?.some(o=>Math.abs(o.y-now.y)<4&&Math.abs((now.x-o.x)*o.tx+(now.z-o.z)*o.tz)<=ALONG&&Math.abs((now.z-o.z)*o.tx-(now.x-o.x)*o.tz)<o.half+BESIDE))struck++
        if(last&&far>pane)glare=Math.max(glare,clearance.glare(last,now,LAMP))
        if(last)cost+=clearance.crossed(last,now,ROOM)+(clearance.reach(last,now)<Math.hypot(now.x-last.x,now.z-last.z)-.02?2:0)
        last=now
      }
      cost+=4*glare+8*struck
      if(cost<least){least=cost;Object.assign(this,{dx,dz,long,pane,glare,struck})}
    }
  }
  /** Metres that are left at a moment, straight to the seat. */
  left(t:number){return this.long*(1-smoother(t/(BOARD*.88)))}
  /** How far the picture is the one of the seat. */
  seated(t:number){return smoother((t/BOARD-.6)/.4)}
  /** The picture `t` seconds after the eye has set off for the pane. `fov` is the lens from above. */
  at(t:number,seat:View,hull:Pick<Hull,'tx'|'tz'>,fov:number):View{
    const turn=wrap(bearing(hull)-this.start),c=Math.cos(turn),s=Math.sin(turn),dx=this.dx*c-this.dz*s,dz=this.dx*s+this.dz*c
    // It is level with the seat before it comes to the pane.
    const d=this.left(t),level=this.pane+LEVEL,up=ABOVE*smoother((d-level)/(this.long-level)),u=t/BOARD
    const yaw=Math.atan2(-dx,dz),turned=smoother((u-.4)/.6)
    return {x:seat.x+dx*d,y:seat.y+up,z:seat.z+dz*d,yaw:yaw+wrap(seat.yaw-yaw)*turned,
      pitch:mix(-Math.atan(ABOVE/this.long),seat.pitch,smoother(u/.8)),fov:mix(fov,seat.fov,smoother((u-.3)/.7))}
  }
}
