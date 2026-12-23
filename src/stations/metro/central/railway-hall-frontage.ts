import {Group} from 'three'
import {railFrontage as frontage,railFrontLocal as local,railFrontWorld as world} from '../../../town/landmarks/asema/hall-frontage.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'

// The extant front portico has four shallow stone treads. Ground height
// is left to the packed square beyond them, including the tram reservation.
const steps=[
  {end:3.14,y:4.15},{end:3.59,y:4.022},{end:4.04,y:3.894},{end:4.49,y:3.766},
]
export function railwayForecourtHeight(x:number,z:number,y:number,up=.24){
  const [u,,v]=local([x,y,z])
  if(v<frontage.face||Math.abs(u-frontage.archCenter)>6.24)return
  const top=steps.find(({end})=>v<=end)?.y
  if(top===undefined||y-top>.24||top-y>up)return
  // The compiled Kaivokatu square already covers portions of the two
  // lowest decorative treads. Leave those spots on real pavement rather
  // than lowering the walker through the overlapping street triangles.
  const mix=Math.max(0,Math.min(1,(u-frontage.leaves[0].x)/(frontage.leaves[1].x-frontage.leaves[0].x)))
  const sample=[
    [3.10,3.968,4.039],[3.59,4.014,4.095],[4.04,4.055,4.134],[4.49,4.093,4.156],
  ]
  for(let i=1;i<sample.length;i++){
    const [a,west,east]=sample[i-1],[b,nextW,nextE]=sample[i]
    if(v<a||v>b)continue
    const t=(v-a)/(b-a),before=west+(east-west)*mix,after=nextW+(nextE-nextW)*mix
    if(top<=before+(after-before)*t+.008)return
    break
  }
  return top
}
/** The street falls away beside the portico. A body climbs its low side but never walks in under the stone. */
export function railwayForecourtStep(x:number,z:number,y:number){
  const top=railwayForecourtHeight(x,z,y,.9)
  return top!==undefined&&top-y>.41?false:top
}
export const railwayStreetDoors=frontage.leaves.map(({id,x,side})=>({
  id,side,
  threshold:{point:world([x,frontage.floor,frontage.face]),outward:frontage.outward,halfWidth:frontage.leafHalf},
  start:world([x,4.15,1.72]),
}))

export function createRailwayFrontage(){
  const group=new Group(),g=new Batch(world),base=frontage.archCenter
  group.name='Rautatientori · railway arch front threshold and floor'
  // Ceiling and glazed front rise above the preserved exterior. Fill
  // only the supporting floor between its actual sill and the J hall.
  const a=frontage.face-.44,b=frontage.face+.71,l=base-6.34,r=base+6.34
  g.quad([l,frontage.floor,a],[r,frontage.floor,a],[r,frontage.floor,b],[l,frontage.floor,b],0x999389)
  const dispose=g.finish(group)
  const floor=(from:Point,x:number,z:number)=>{
    const [u,,v]=local([x,from[1],z])
    if(v<a-.25||v>b||Math.abs(u-base)>6.21||Math.abs(from[1]-frontage.floor)>.20)return
    return frontage.floor
  }
  const obstructed=(from:Point,to:Point)=>{
    const [u,y,v]=local(from),[a,b,w]=local(to)
    if(Math.max(y,b)<frontage.floor-.2||Math.min(y,b)>frontage.floor+.35)return false
    const cross=Math.abs(w-v)>.00001
    if(cross&&Math.min(v,w)<=frontage.face&&Math.max(v,w)>=frontage.face){
      const x=u+(a-u)*(frontage.face-v)/(w-v)
      return frontage.leaves.every(l=>Math.abs(x-l.x)>frontage.leafHalf-.23)
    }
    return false
  }
  const contact:StationContact={floor,obstructed}
  return {group,contact,dispose,contains:(p:Point)=>floor(p,p[0],p[2])!==undefined}
}
