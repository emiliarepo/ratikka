import {east as churchX,south as churchZ,yaw as churchYaw} from '../../town/landmarks/kallio/ground.js'
import {east as cathedralX,south as cathedralZ,yaw as cathedralYaw} from '../../town/landmarks/tuomiokirkko/ground.js'
import type {Shell} from './houses.js'

/** Blocks around a place, in metres of its own frame. */
function site(x:number,z:number,yaw:number){
  const c=Math.cos(yaw),s=Math.sin(yaw),at=(u:number,v:number)=>[x+c*u+s*v,z-s*u+c*v]
  const shell=(corners:readonly number[][],height:number):Shell=>[0,height,'landmark',corners.flatMap(([u,v])=>at(u,v))]
  return {
    /** Whether a house of the skyline covers the place. */
    under([,,,ring]:Shell){
      const xs=ring.filter((_,i)=>i%2===0),zs=ring.filter((_,i)=>i%2)
      return xs.some(v=>v<x)&&xs.some(v=>v>x)&&zs.some(v=>v<z)&&zs.some(v=>v>z)
    },
    block:(u:number,v:number,wide:number,deep:number,height:number)=>
      shell([[u-wide/2,v-deep/2],[u+wide/2,v-deep/2],[u+wide/2,v+deep/2],[u-wide/2,v+deep/2]],height),
    round:(u:number,v:number,radius:number,height:number)=>
      shell(Array.from({length:10},(_,i)=>[u+radius*Math.cos(i*Math.PI/5),v+radius*Math.sin(i*Math.PI/5)]),height),
  }
}
const cathedral=site(cathedralX,cathedralZ,cathedralYaw),church=site(churchX,churchZ,churchYaw)
/** The skyline has the same churches as plain boxes, which would hide these. */
export const plain=(shell:Shell)=>cathedral.under(shell)||church.under(shell)
/** Churches that stand over the city. Their heights are from the ground. */
export const landmarks:readonly Shell[]=[
  cathedral.block(0,0,57,26,23),cathedral.block(0,0,26,57,23),
  ...[-1,1].flatMap(a=>[-1,1].map(b=>cathedral.round(a*17,b*17,3.6,34))),
  cathedral.round(0,0,8.6,48),cathedral.round(0,0,7.4,53),cathedral.round(0,0,5,57),cathedral.round(0,0,1.6,62),
  church.block(0,-27,28,34,15),church.block(0,-9,40,13,15),church.round(0,0,8,24),
  church.block(0,-8.7,13,13,54),church.block(0,-8.7,9.5,9.5,63),church.round(0,-8.7,3.8,69),
]
