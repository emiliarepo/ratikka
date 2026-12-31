import type {Node} from 'three/webgpu'
import {If,abs,dot,exp,float,max,mix,sin,smoothstep,vec3} from 'three/tsl'
import {mod} from '../core/route.js'
import {four,pair} from './gpu/nodes.js'

type F=Node<'float'>
type V2=Node<'vec2'>

/** How many planes can have drawn something that still hangs there. */
const PLANES=3
/** Metres a second, metres between two crossings of one plane's place, and the clock of the clouds against real seconds, whose wind is about a half. */
const SPEED=235,ROUND=420000,REAL=2
/** Seconds that a trail lasts in dry and in damp air. */
const BRIEF=35,LASTING=1500
/** Half its width in metres, at the plane and for each second after. */
const NARROW=22,SPREADS=.62

/** What planes draw at the height of the ice clouds: a thin line behind each, which lasts in damp air, spreads, and falls apart into lumps. */
export function createPlanes(lasting:F){
  // Where each line runs past the city, which way it goes, and metres that the plane has flown beyond that place.
  const lines=Array.from({length:PLANES},()=>({at:pair(),way:pair(1,0),state:four(0,0,0,0)}))
  return {
    /** The share of the sky that they hide `p` metres beside the middle of the map, with `metre` metres to a pixel. */
    look(p:V2,metre:F,shape:(p:Node<'vec3'>,size:number)=>Node<'vec4'>):F{
      const sum=float(0).toVar(),life=lasting.mul(lasting).mul(LASTING-BRIEF).add(BRIEF).toVar()
      If(lasting.greaterThan(.01),()=>{
        for(const {at,way,state} of lines){
          const off=p.sub(at).toVar(),along=dot(off,way).toVar(),age=state.x.sub(along).div(SPEED).toVar()
          const beside=off.x.mul(way.y).sub(off.y.mul(way.x)).toVar()
          // Close behind the engines there is no trail yet.
          If(age.greaterThan(.35).and(age.lessThan(life.mul(2.6))).and(abs(beside).lessThan(3200)),()=>{
            const lump=shape(vec3(along.mul(.35),state.y,age.mul(.02)),5200).toVar(),fine=shape(vec3(along,state.y.add(77),beside),1400).toVar()
            const bent=beside.add(lump.b.sub(.5).mul(age).mul(1.5)).add(sin(along.div(2600).add(state.y)).mul(age).mul(.28)).toVar()
            const real=age.mul(SPREADS).add(NARROW).toVar(),half=max(real,metre.mul(.8)).toVar(),across=bent.div(half).toVar()
            // Two lines at first, one from each wing, and later a row of soft lumps.
            const young=smoothstep(4,40,age).oneMinus(),pair=exp(abs(across).sub(.5).pow2().mul(-14)).mul(young).add(exp(across.mul(across).mul(-1.6)).mul(young.oneMinus()))
            const torn=smoothstep(.12,.62,mix(fine.r,.5,smoothstep(12,45,metre)).mul(.75).add(lump.r.mul(.5)).add(young.mul(.6)))
            sum.assign(max(sum,pair.mul(torn).mul(exp(age.div(life).mul(-1.5))).mul(real.div(half)).mul(smoothstep(.35,1.6,age)).mul(state.w)))
          })
        }
      })
      return sum as unknown as F
    },
    /** Moves them on to a moment of the clock of the clouds, on a day with such a number. */
    fly(clock:number,day:number){
      lines.forEach(({at,way,state},i)=>{
        const chance=(k:number)=>mod(Math.sin((day+1)*12.9898+i*78.233+k*37.719)*43758.5453,1)
        const turn=chance(1)*Math.PI*2,flown=mod(clock*REAL*SPEED+chance(2)*ROUND,ROUND)-60000
        way.value.set(Math.cos(turn),Math.sin(turn))
        // It never passes right overhead, and the wind takes the line along.
        const beside=(chance(3)-.5)*26000,blown=Math.max(0,flown)/SPEED*14
        at.value.set(-Math.sin(turn)*beside+blown,Math.cos(turn)*beside-blown*.5)
        state.value.set(flown,i*31.7+day,0,.95)
      })
    },
    lines,
  }
}
