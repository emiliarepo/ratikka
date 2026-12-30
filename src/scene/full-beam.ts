import type {Route} from '../core/route.js'
import {streetPool,type LightCity} from '../render/optics/lamps.js'
import {falling} from '../render/wetness.js'
import type {SkyTime} from '../render/weather.js'

const TILE=192
/** Metres of dark track ahead of the middle of a tram before its driver takes the full beam, and how near a lit place makes them dip it. */
const FROM=20,DARK=130,LIT=65,APART=9
/** A driver also dips for others on the track and for people at a stop, this many metres ahead. */
const OTHERS=230,STOP=90
/** Seconds between two looks ahead, and those that the lamps take to change. */
const EVERY=.4,CHANGE=.7

type Lights=Pick<LightCity,'active'|'places'|'poles'|'rata'|'square'>
/** The full beam of the tram that the player drives, from 0 to 1. On a street the lamps show the track, in the woods only the tram does. */
export function createFullBeam(city:Lights){
  let share=0,on=false,since=Infinity,last:Route|undefined,at=0
  function* around(x:number,z:number){
    const i=Math.floor(x/TILE),k=Math.floor(z/TILE)
    for(let n=-1;n<=1;n++)for(let m=-1;m<=1;m++){
      const key=(i+m)+'_'+(k+n)
      yield* city.places?.(key)??city.active.get(key)?.lights??[]
    }
    yield* city.poles??[]
    yield* city.rata?.lamps??[]
    for(const {lamps} of city.square)yield* lamps??[]
  }
  /** Whether a street lamp lights any of the track between two distances ahead. */
  function lit(route:Route,s:number,to:number){
    const ahead=[]
    for(let d=FROM;d<=to;d+=APART)ahead.push(route.pose(s+d))
    const middle=ahead[ahead.length>>1]
    for(const [x,,z,reach] of around(middle.x,middle.z)){
      // Little light is left at the edge of a pool.
      const near=(reach*streetPool.reach*.7)**2
      if(ahead.some(p=>(p.x-x)**2+(p.z-z)**2<near))return true
    }
    return false
  }
  return {
    update(dt:number,route:Route,s:number,others:readonly {pos:{x:number;z:number}}[],sky:Pick<SkyTime,'weather'|'turning'>){
      since+=dt
      const fresh=route!==last||Math.abs(s-at)>50
      at=s
      if(since>EVERY||fresh){
        const here=route.pose(s)
        // Mist and falling snow throw a full beam back into the eyes of the driver.
        on=sky.weather!=='mist'&&!(sky.weather==='snow'&&falling(sky)>.2)
          &&!route.stops.some(stop=>stop.s>s-10&&stop.s<s+STOP)
          &&!others.some(({pos})=>{
            const dx=pos.x-here.x,dz=pos.z-here.z
            return dx*here.tx+dz*here.tz>0&&dx*dx+dz*dz<OTHERS*OTHERS
          })
          &&!lit(route,s,on?LIT:DARK)
        if(fresh)share=Number(on)
        since=0
        last=route
      }
      share=Math.min(1,Math.max(0,share+(on?dt:-dt)/CHANGE))
      return share*share*(3-2*share)
    }
  }
}
