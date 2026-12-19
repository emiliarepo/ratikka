import type {Scene} from 'three'
import {treadClearance} from '../escalator/index.js'
import type {StreetPortal} from '../access/street-portal.js'
import {eastHead,eastHeight,eastHalf,eastRun,eastV,kamppiArchive,kamppiD,kamppiStation,narinkkaAxis,narinkkaLocal,narinkkaWorld} from './east-fit.js'
import {eastLiftDepth,eastLiftHalf,eastShafts,eastLiftV} from './east-lift-fit.js'

export function localKamppiEastNativeDepth(revision:string|undefined,{hostname,search}:Pick<Location,'hostname'|'search'>){
  if(revision!==kamppiArchive||!['localhost','127.0.0.1','[::1]'].includes(hostname))return false
  const f=new URLSearchParams(search)
  return ['qa','kamppi-east-street','kamppi-east-lift','kamppi-native-depth'].every(x=>f.has(x))
}
export function kamppiEastNativeFrame(optIn:boolean,fromD:boolean,walking:boolean,station:string,
    scene:Scene,doors:readonly StreetPortal[]){
  // A/B/C share another bank. Presence of H72153 in this city doesn't
  // retarget someone who started from the west or a regular Ride/Continue.
  return optIn&&fromD&&walking&&station===kamppiStation&&doors.some(d=>
    d.entrance===kamppiD&&d.station===station&&d.group.parent===scene&&
    !!d.contact.advanceSupport&&!!d.additionalStationRoomCuts)
}

// Real +0.20 m Stage sea plane intersects both cabin footprints in
// transit and the already fitted Gekko bank's sloped public air volume.
// E and M landings, terminal K, west bank and
// the normal square's ground/collision remain untouched.
const waterY=.20
const liftR=eastLiftHalf+.024,liftZ=eastLiftDepth+.035
const h0=eastHeight(18),slant=eastHeight(19)-h0
const roofHeight=3.44
const origin=narinkkaWorld([0,0,0])
function crossesBank(u:number,v:number){
  const d=eastHead-u,w=(v-eastV)/eastHalf
  if(d<0||d>eastRun||Math.abs(w)>=1)return false
  const h=waterY-eastHeight(d)
  return h>-treadClearance&&h<Math.max(1.15,roofHeight*Math.sqrt(Math.max(0,1-w*w)))+.055
}
export function kamppiEastNativeSeaContains(x:number,z:number){
  const [u,,v]=narinkkaLocal([x,waterY,z])
  return eastShafts.some(x=>Math.abs(u-x)<liftR)&&Math.abs(v-eastLiftV)<liftZ||crossesBank(u,v)
}
export function kamppiEastNativeSeaCut(){
  const n=(x:number)=>x.toFixed(8),{x,z}=narinkkaAxis
  // The +.20m intersection lies in the linear run, away from both
  // eased combs. Cross-check its dry bounds and roof with CPU probes.
  return `{vec2 keastDelta=vSurface.xz-vec2(${n(origin[0])},${n(origin[2])});
  vec2 keastUV=vec2(dot(keastDelta,vec2(${n(x)},${n(z)})),dot(keastDelta,vec2(${n(-z)},${n(x)})));
  if((${eastShafts.map(u=>`abs(keastUV.x-(${n(u)}))<${n(liftR)}`).join(' || ')})&&abs(keastUV.y-${n(eastLiftV)})<${n(liftZ)})discard;
  float keastRun=${n(eastHead)}-keastUV.x,keastW=(keastUV.y-${n(eastV)})/${n(eastHalf)};
  if(keastRun>1.7&&keastRun<${n(eastRun-1.7)}&&abs(keastW)<1.){
    float keastH=${n(waterY)}-(${n(h0)}+(${n(slant)})*(keastRun-18.));
    if(keastH>-${treadClearance}&&keastH<max(1.15,${n(roofHeight)}*sqrt(max(0.,1.-keastW*keastW)))+.055)discard;
  }}`
}
