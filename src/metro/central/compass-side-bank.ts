import {Group} from 'three'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import type {StationContact} from '../access/walk-surface.js'

// Follow the node order and incline=down on OSM ways 193449883 / 193449885.
// Both west mezzanine landings descend east into the compass atrium; this
// agrees with the as-built floor plan in Ark-byroo 2025, pp. 76 and 80.
// Width and elevations are model fits; the lateral pair is not a survey.
export const compassSideBanks={
  A:{source:193449883,head:[-310.9674,-.8,-70.1667],foot:[-305.416,-4.2,-70.3623]},
  B:{source:193449885,head:[-311.802,-.8,-49.6559],foot:[-304.5852,-4.2,-49.772]},
} as const satisfies Record<'A'|'B',{source:number,foot:Point,head:Point}>
export type CompassSide=keyof typeof compassSideBanks
const half=1.8,pad=1.46,stone=0xb8a99b

export function compassSideFrame(side:CompassSide){
  const {foot,head,source}=compassSideBanks[side]
  const dx=head[0]-foot[0],dz=head[2]-foot[2],rise=head[1]-foot[1]
  const run=Math.hypot(dx,dz),tx=dx/run,tz=dz/run
  const world=([s,y,d]:Point):Point=>[foot[0]+s*tx-d*tz,foot[1]+y,foot[2]+s*tz+d*tx]
  function local([x,y,z]:Point):Point{
    const a=x-foot[0],b=z-foot[2]
    return [a*tx+b*tz,y-foot[1],-a*tz+b*tx]
  }
  const contains=(p:Point)=>{
    const [s,y,d]=local(p)
    return s>=-pad&&s<=run+pad&&Math.abs(d)<=half+.04&&
      Math.abs(y-escalatorHeight(Math.max(0,Math.min(s,run)),run,rise))<.25
  }
  return {foot,head,source,run,rise,tx,tz,world,local,contains}
}

export function createCompassSideBank(side:CompassSide,quality:'light'|'high'){
  const frame=compassSideFrame(side)
  const {foot,run,rise,tx,tz,world,local}=frame
  const group=new Group(),batch=new Batch(world)
  group.name='Rautatientori · west compass bank '+side
  const belt=createEscalator({run,rise,width:2*half,quality,lanes:2})
  belt.group.position.set(foot[0],foot[1],foot[2])
  belt.group.rotation.y=Math.atan2(-tz,tx)
  group.add(belt.group)
  const apron=(a:number,b:number,y:number)=>
    batch.quad([a,y,-half],[b,y,-half],[b,y,half],[a,y,half],stone)
  apron(-pad,.008,0)
  apron(run-.008,run+pad,rise)
  // Low stone kerbs flank both narrow public banks. The centre divider and
  // handrails belong to the moving escalator assembly.
  const n=Math.ceil(run/.6)
  for(const d of [-half,half])for(let i=0;i<n;i++){
    const a=i*run/n,b=(i+1)*run/n
    const u=escalatorHeight(a,run,rise),v=escalatorHeight(b,run,rise)
    batch.quad([a,u-.19,d],[b,v-.19,d],[b,v+.19,d],[a,u+.19,d],0x8e7567)
  }
  const dispose=batch.finish(group),probe=eastMeshProbe(group)
  const contact:StationContact={
    floor(from,x,z){
      const p:Point=[x,from[1],z]
      if(!frame.contains(p))return
      const [s,,d]=local(p),[, ,old]=local(from)
      if(s>0&&s<run){
        if(Math.abs(Math.abs(d)-.9)>.52||Math.abs(old)<half&&Math.sign(d)!==Math.sign(old))return
        const y=foot[1]+escalatorHeight(s,run,rise)
        return Math.abs(y-from[1])<=.204?y:undefined
      }
      return probe.contact(from,x,z)
    },
    obstructed(from,to){return probe.body(from,to,false)},
    carry(p){
      const [s,,d]=local(p)
      if(s<=.48||s>=run-.48||Math.abs(Math.abs(d)-.9)>.52)return
      const speed=escalatorSpeed(run,rise)*Math.sign(d)
      return {x:tx*speed,z:tz*speed}
    },
  }
  return {group,contact,frame,renderedFloor:probe.renderedFloor,
    update(clock:number){belt.update(clock);group.updateMatrixWorld(true)},
    dispose(){dispose();belt.dispose();group.removeFromParent();group.clear()}}
}
