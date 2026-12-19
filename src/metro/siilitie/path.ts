import {passage,passageCarry,passageFloor,section} from '../access/passage.js'
import type {StationContact} from '../access/walk-surface.js'
import type {eastMeshProbe} from '../east-access/mesh-probe.js'
import {siiliLiftCar,siiliLiftMotion} from './lift.js'
import {siiliLiftViewFootprint,type createSiiliLiftView} from './lift-view.js'
import {bApron,siiliPublicFloor} from './surface.js'
import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {bend,line,join,surface,type XZ} from '../keilaniemi/geometry.js'
import type {Point} from '../stations/frame.js'
import {siiliLocal,siiliWorld,siiliBearing,siiliMainBank,siiliUpper,siiliThresholds,type SiiliLevels} from './survey.js'

const metres=(s:number,z:number):XZ=>{
  const [x,,a]=siiliWorld([s,0,z]);return [x,a]
}
const inbound=siiliBearing+Math.PI

/**
 * Construct the traced street-A approach; no synthetic bend in the actual
 * escalator flight. Rail compiler must pin the final deck threshold to the
 * open eastern end of the island, not a berth or either side of the tracks.
 */
export function siiliAPath(street:Point,deck:Point,levels:SiiliLevels){
  const [a,y,z]=siiliLocal(street),[end,top,e]=siiliLocal(deck)
  const {a:door}=siiliThresholds,bank=siiliMainBank
  if(Math.abs(a-door.s)>3||Math.abs(z-door.z)>.65||
      Math.abs(y-levels.a)>.055||Math.abs(top-levels.platform)>1e-6||end>-.35||end< -4.5||Math.abs(e)>.39)
    throw Error('Siilitie approach outside verified thresholds')
  const straightIn=metres(a,z),lower=metres(bank.lower,bank.centre),upper=metres(bank.upper,bank.centre)
  const enter=bend(straightIn,lower,inbound,inbound,(a-bank.lower)*.35,(a-bank.lower)*.28)
  const flight=line(lower,upper)
  const middle=metres(16,bank.centre)
  const crest=line(upper,middle)
  const exit=bend(middle,metres(end,e),inbound,inbound,6.1,5.0)
  const path=join([surface(enter,y,levels.a,.72,1.52),
    surface(flight,levels.a,levels.platform,1.52,1.52,'bank'),
    surface(crest,levels.platform,levels.platform,1.52,1.74),
    surface(exit,levels.platform,levels.platform,1.74,.94)])
  const s=enter.length,run=flight.length
  const flights=[{s,run,rise:levels.platform-levels.a,base:levels.a,speed:escalatorSpeed(run,levels.rise)}]
  return {...path,flights,breaks:path.cuts,sample(d:number,offset=0){
    const p=path.sample(d,offset)
    const {x,z}=p
    const [u]=siiliLocal([x,p.y,z])
    const absolute=Math.abs(u-door.glazedPlane)
    const half=Math.min(p.half,.74+absolute*.52)
    if(d<s||d>s+run)return {...p,half}
    const t=d-s,y=levels.a+escalatorHeight(t,run,levels.rise)
    const slope=(escalatorHeight(t+.001,run,levels.rise)-escalatorHeight(t-.001,run,levels.rise))/.002
    return {...p,y,slope,half,carry:flights[0].speed}
  }}
}

export function siiliWalk(levels:SiiliLevels,probe:ReturnType<typeof eastMeshProbe>,lift:ReturnType<typeof createSiiliLiftView>){
  const bank=siiliMainBank,shaft=siiliLiftViewFootprint,c=siiliLiftCar
  const motion=siiliLiftMotion(levels)
  const comb=(s:number)=>section([s,bank.centre],[1,0],bank.pitch*1.5)
  const flight=passage(comb(bank.upper),comb(bank.lower),levels.platform,levels.a,{lanes:[-1,-1,1]})
  const inShaft=(s:number,z:number)=>s>=shaft.start&&s<=shaft.end&&z>=shaft.left&&z<=shaft.right
  const onFlight=(s:number,z:number)=>s>=bank.upper&&s<=bank.lower&&Math.abs(z-bank.centre)<bank.pitch*1.5
  const contains=(at:Point)=>{
    const [s,y,z]=siiliLocal(at)
    if(inShaft(s,z))return Math.abs(motion.state().y-y)<.15
    if(s>=shaft.end&&s<=siiliThresholds.b.s&&Math.abs(z-c.z)<.86&&Math.abs(y-levels.b)<.13)return true
    if(s>=-2&&s<=bank.upper&&z>siiliUpper.negative&&z<siiliUpper.positive&&Math.abs(y-levels.platform)<.13)return true
    if(onFlight(s,z))return Math.abs((passageFloor(flight,[s,z])??Infinity)-y)<.13
    const base=siiliPublicFloor(at,levels)
    return base!==undefined&&Math.abs(y-base)<.17
  }
  const contact:StationContact={
    floor(from,x,z){
      const [s,y,d]=siiliLocal([x,from[1],z])
      if(onFlight(s,d)){
        const foot=passageFloor(flight,[s,d])
        if(foot===undefined||Math.abs(foot-y)>.203||probe.renderedFloor([x,foot,z],x,z)===undefined)return
        return foot
      }
      const foot=probe.contact(from,x,z)
      if(foot!==undefined&&contains([x,foot,z]))return foot
    },
    obstructed(from,to){
      const [s,y,d]=siiliLocal(from),[u,,v]=siiliLocal(to)
      if(inShaft(s,d)||inShaft(u,v)){
        const state=motion.state()
        if(!state.available||Math.abs(y-state.y)>.15)return true
        if(inShaft(s,d)!==inShaft(u,v)){
          const [a,b]=inShaft(s,d)?[u,v]:[s,d]
          if(state.available==='street'?a<shaft.end||Math.abs(b-c.z)>shaft.streetHalf-.24:
            b<shaft.right||Math.abs(a-shaft.hallX)>shaft.hallHalf-.24)return true
        }
      }
      return probe.body(from,to)
    },
    carry(at){
      const [s,,d]=siiliLocal(at)
      if(!onFlight(s,d)||!contains(at))return
      const drift=passageCarry(flight,[s,d])
      if(drift)return {x:Math.sin(siiliBearing)*drift.x,z:-Math.cos(siiliBearing)*drift.x}
    },
    interaction(at,apply){
      const [s,y,d]=siiliLocal(at),r=motion.state(),hint='B · Hissi · Hiss'
      if(inShaft(s,d)){
        if(Math.abs(y-r.y)>.13)return
        if(!r.available)return {hint:'Lift moving'}
        if(s<shaft.start+.23||s>shaft.end-.23||d<shaft.left+.23||d>shaft.right-.23)return {hint:'Step inside the lift'}
        const to=r.available==='street'?'hall':'street'
        return {hint,label:to==='hall'?'Ride lift to ticket hall':'Ride lift to street',handled:apply?motion.ride(to,true):undefined}
      }
      const target=Math.abs(y-levels.b)<.13&&Math.abs(d-c.z)<.77&&s>shaft.end&&s<siiliThresholds.b.walkFrom+.07?'street':
        Math.abs(y-levels.platform)<.13&&Math.abs(s-shaft.hallX)<.85&&d>shaft.right&&d<shaft.right+1.15?'hall':undefined
      if(!target)return
      if(!r.available)return {hint:'Wait for lift'}
      if(target===r.available)return {hint:'Enter lift'}
      return {hint,label:'Call lift',handled:apply?motion.summon(target):undefined}
    },
    advanceSupport(at,dt){
      const before=motion.state()
      if(before.available)return
      const [s,y,d]=siiliLocal(at)
      const riding=before.passengerY!==undefined&&inShaft(s,d)&&Math.abs(before.y-y)<.15
      const r=motion.step(dt)
      lift.update(r)
      lift.group.updateMatrixWorld(true)
      if(r.available&&r.passengerY!==undefined)motion.leave()
      if(riding)return r.y
    },
    canSave(at){
      const [s,,d]=siiliLocal(at)
      return !!motion.state().available&&!inShaft(s,d)
    },
    ownsFloor:contains,
  }
  function streetBlocked(at:Point){
    const [s,y,z]=siiliLocal(at)
    const sweep=(ds:number,dz:number,dy=0)=>probe.body(
      siiliWorld([s-ds,y+dy,z-dz]),siiliWorld([s+ds,y+dy,z+dz]))
    const shoulder=.26,rackHeight=.66
    if(sweep(shoulder,0)||sweep(0,shoulder))return true
    return s<=bApron.end&&(sweep(shoulder,0,rackHeight-.31)||sweep(0,shoulder,rackHeight-.31))
  }
  return {contact,contains,streetBlocked}
}
