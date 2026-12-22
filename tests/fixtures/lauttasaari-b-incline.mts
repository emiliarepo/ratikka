import type {Point} from '../../web/stations/parts/platforms/frame.js'

export const otavantieLiftWitness={
  id:'w489587015',
  sibling:'w489587014',
  hall:[-3642.5105,4.69,1120.1729],
  upper:[-3644.2164,4.69,1120.7937],
  lower:[-3677.9991,-25,1131.7514],
  // Independent OSM protected connector and shared, level glass lobby.
  protectedEnd:[-3695.2255,-25,1138.182],
  lobbyBend:[-3694.0265,-25,1141.471],
  stockWall:[-3693.533,-25,1142.821],
  stockBeyond:[-3693.301,-25,1143.455],
  firstSafeApron:[-3693.2024,-25,1143.7251],
} as const satisfies Record<string,string|Readonly<Point>>

const fit=otavantieLiftWitness
const span=fit.upper.map((v,i)=>fit.lower[i]-v) as Point
const horizontal=Math.hypot(span[0],span[2])
const distance=Math.hypot(...span)
const axis:[number,number]=[span[0]/horizontal,span[2]/horizontal]
export const otavantieLiftEnvelope={
  horizontal,distance,axis,
  // QA minimum fit envelope only; not dimensions from a lift survey.
  halfWidth:.76,halfLength:.96,height:2.45,landingHalfWidth:1.24,
  seconds:1.5*distance/1.6,
} as const

type Level=0|1
type Phase='open'|'closing'|'moving'|'opening'
const other=(deck:Level):Level=>deck===0?1:0
const smooth=(t:number)=>t*t*(3-2*t)
const at=(deck:Level)=>deck===0?fit.upper:fit.lower
const close=.9,open=.9,travel=otavantieLiftEnvelope.seconds

// Exact entrance-side orientation from the B hall photo and the protected
// connector on the platform side: opposite end leaves, not side-loading
// into the parallel shaft or a stationary teleport at the escalator.
export function otavantieLandingNormal(deck:Level){
  const side=deck===0?-1:1
  return [side*axis[0],side*axis[1]] as const
}

// Unmounted CPU design witness. A caller can summon an empty car or
// start an occupied ride *only from its own open cabin*. No scene/world
// router imports it. A pose leaves the car only by walking across an
// open landing; actions do not invent a new sideways position.
export function otavantieInclineCandidate(start:Level=0){
  let level=start,phase:Phase='open',elapsed=0
  let foot:Readonly<Point>|undefined
  function state(){
    const a=at(level),b=at(other(level)),t=phase==='moving'?smooth(elapsed/travel):0
    const center=a.map((v,i)=>v+(b[i]-v)*t) as Point
    const free=phase==='open'?1:phase==='closing'?1-smooth(elapsed/close):phase==='opening'?smooth(elapsed/open):0
    const door:[number,number]=level===0?[free,0]:[0,free]
    const passenger=foot&&center.map((v,i)=>v+foot![i]) as Point|undefined
    return {center,door,phase,level,passenger}
  }
  function request(to:Level,from?:Readonly<Point>){
    if(phase!=='open'||to===level||foot)return false
    if(from){
      if(!from.every(Number.isFinite))return false
      const a=at(level),x=from[0]-a[0],y=from[1]-a[1],z=from[2]-a[2]
      const u=x*axis[0]+z*axis[1],v=z*axis[0]-x*axis[1]
      // Accept only a whole body within the existing cabin footprint,
      // not a click through a closed door, a jamb or another elevation.
      if(Math.abs(y)>.045||Math.abs(u)>.68||Math.abs(v)>.48)return false
      foot=[x,y,z]
    }
    phase='closing';elapsed=0
    return true
  }
  function step(dt:number){
    if(!Number.isFinite(dt)||dt<0)throw Error('Invalid inclined lift clock')
    while(dt>1e-9&&phase!=='open'){
      const limit=phase==='closing'?close:phase==='moving'?travel:open
      const d=Math.min(dt,limit-elapsed)
      elapsed+=d;dt-=d
      if(elapsed+1e-9<limit)break
      if(phase==='moving'){level=other(level);phase='opening'}
      else phase=phase==='closing'?'moving':'open'
      elapsed=0
    }
    return state()
  }
  function disembark(){
    if(phase!=='open'||!foot)return false
    foot=undefined
    return true
  }
  return {state,request,step,disembark}
}
