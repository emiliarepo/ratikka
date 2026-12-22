import {Group} from 'three'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'

// Mapped square-side stair from the compass hall to the next level (OSM
// 193449883, projected into the city grid). Deck elevations and the width
// are fit values, not surveyed measurements. The street is a level higher.
export const squareStairFoot=[-310.967,-4.2,-70.167] as const
export const squareStairHead=[-305.416,-.8,-70.362] as const
const dx=squareStairHead[0]-squareStairFoot[0],dz=squareStairHead[2]-squareStairFoot[2]
export const squareStairRun=Math.hypot(dx,dz)
const rise=squareStairHead[1]-squareStairFoot[1]
const tx=dx/squareStairRun,tz=dz/squareStairRun
const half=1.44,count=Math.ceil(rise/.177),landing=1.5
export const squareStairWorld=([s,y,d]:Point):Point=>
  [squareStairFoot[0]+s*tx-d*tz,squareStairFoot[1]+y,squareStairFoot[2]+s*tz+d*tx]
export function squareStairLocal([x,y,z]:Point):Point{
  const a=x-squareStairFoot[0],b=z-squareStairFoot[2]
  return [a*tx+b*tz,y-squareStairFoot[1],-a*tz+b*tx]
}
export function createSquareStair(){
  const group=new Group(),batch=new Batch(squareStairWorld)
  group.name='Rautatientori · Asema-aukio side stair to Asematunneli'
  const floor=(l:number,r:number,y:number)=>
    batch.quad([l,y,-half],[r,y,-half],[r,y,half],[l,y,half],0xc2bbb0)
  floor(-landing,0,0)
  for(let i=0;i<count;i++){
    const s=i*squareStairRun/count,h=(i+1)*rise/count
    floor(s,(i+1)*squareStairRun/count,h)
    batch.quad([s,h-rise/count,-half],[s,h-rise/count,half],[s,h,half],[s,h,-half],0x8c8275)
    batch.quad([s,h+.001,half],[s+.027,h+.001,half],[s+.027,h+.001,-half],[s,h+.001,-half],0x56514c)
  }
  floor(squareStairRun,squareStairRun+landing,rise)
  for(const d of [-half,half]){
    batch.quad([0,0,d],[squareStairRun,rise,d],[squareStairRun,rise+1.01,d],[0,1.01,d],0x746e64)
    for(let i=0;i<=count;i+=4){
      const s=i*squareStairRun/count,h=i*rise/count
      batch.box(s,h,d,.06,1.04,.08,0x444648)
    }
  }
  const dispose=batch.finish(group),probe=eastMeshProbe(group)
  const contact:StationContact={
    floor(from,x,z){
      const [s,,d]=squareStairLocal([x,from[1],z])
      if(s< -landing+.18||s>squareStairRun+landing-.18||Math.abs(d)>half-.26)return
      const y=probe.renderedFloor(from,x,z)
      if(y===undefined)return
      for(const [a,b] of [[-.17,0],[.17,0],[0,-.17],[0,.17]]){
        if(probe.renderedFloor([x,y,z],x+a,z+b)===undefined)return
      }
      return y
    },
    obstructed(from,to){return probe.body(from,to,false)},
  }
  return {group,contact,renderedFloor:probe.renderedFloor,dispose(){dispose();group.removeFromParent()}}
}
