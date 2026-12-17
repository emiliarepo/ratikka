import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {bend,line,join,surface,type XZ} from '../keilaniemi/geometry.js'
import type {Point} from '../stations/frame.js'
import {siiliLocal,siiliWorld,siiliBearing,siiliMainBank,siiliThresholds,type SiiliLevels} from './survey.js'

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
  const path=join([surface(enter,levels.a,levels.a,.72,1.52),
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
