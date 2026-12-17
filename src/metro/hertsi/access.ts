import type {Point} from '../stations/frame.js'
import {HERTSI_BANKS,HERTSI_LEVELS,HERTSI_PORTALS,hertsiLocal,hertsiWorld} from './survey.js'

export const HERTTONIEMI='1000109'
export type HertsiEntrance=keyof typeof HERTSI_PORTALS
type PlanePoint=readonly [number,number]
type Leg={from:Point;to:Point;lift:false;stairs:boolean;half:number}
export const hertsiPortal=(id:string)=>Object.entries(HERTSI_PORTALS).find(([,e])=>e.id===id)?.[0] as HertsiEntrance|undefined
export const hertsiOutward=(name:HertsiEntrance)=>{
  const d=name==='A'||name==='C1'?1:-1
  const p=hertsiWorld([0,0,0]),q=hertsiWorld([0,0,d])
  return Math.atan2(q[0]-p[0],p[2]-q[2])
}

const {hall,platform}=HERTSI_LEVELS
const A_B=[[-6.35,5.6],[-6.35,-5.6]] as const
const X_C=-111.79
const hertsiOutsideY={A:11.85,B:11.69728,C1:11.80723,C2:11.84623} as const
// From the documented threshold to a safe spot on the correct level.
// C has two doors but only one public exit name. The lower hall is a real
// gallery; we keep a walk to its island landing after the stairs.
export function hertsiWalkingPlan(name:HertsiEntrance){
  const [x,y,z]=hertsiLocal(HERTSI_PORTALS[name].position),ab=name==='A'||name==='B'
  const upper:readonly PlanePoint[]=ab?
    [[x,z],[0,name==='A'?5.6:-5.6],A_B[name==='A'?0:1],[-6.35,-.72]]:
    [[x,z],[x,z>0?3.11:-2.45],[X_C,z>0?3.11:-2.45],[X_C,name==='C1'?1.93:-.93]]
  const stair=ab?HERTSI_BANKS[0]:HERTSI_BANKS[2]
  const lane=stair.lanes[name==='C1'?1:0]
  const lo:[number,number]=[stair.lower,lane.z],hi:[number,number]=[stair.upper,lane.z]
  const after:readonly PlanePoint[]=ab?
    [[lo[0]-1.71,lo[1]],[lo[0]-3.03,lo[1]]]:
    [[-101.11,lane.z],[-100.22,lane.z],[-99.18,.43],[-97.05,.43]]
  const leg=(from:Point,to:Point,stairs=false,half=.44):Leg=>({from,to,lift:false,stairs,half})
  const w=(p:PlanePoint,height:number)=>hertsiWorld([p[0],height,p[1]])
  const steps:Leg[]=[]
  const betweenZ=z-Math.sign(z)*(ab?.82:.35)
  const at=[upper[0],[x,betweenZ] as const,...upper.slice(1),hi]
  for(let i=1;i<at.length;i++)steps.push(leg(w(at[i-1],i===1?y:hall),w(at[i],hall),false,i===1?.44:.37))
  steps.push(leg(w(hi,hall),w(lo,platform),true,lane.width/2-.337))
  const lower=[lo,...after]
  for(let i=1;i<lower.length;i++)steps.push(leg(w(lower[i-1],platform),w(lower[i],platform),false,.44))
  return {entrance:HERTSI_PORTALS[name].id,label:HERTSI_PORTALS[name].label,station:HERTTONIEMI,
    outward:hertsiOutward(name),landing:steps[steps.length-1].to,legs:steps}
}

export function hertsiRoute(name:HertsiEntrance,deck:0|1){
  const plan=hertsiWalkingPlan(name), street=HERTSI_PORTALS[name].position, outward=plan.outward
  const outside:Point=[street[0]+1.6*Math.sin(outward),hertsiOutsideY[name],street[2]-1.6*Math.cos(outward)]
  return {key:`Hertsi ${name}` as const,station:plan.station,id:plan.entrance,door:plan.label as 'A'|'B'|'C',
    deck,outside,street,outward,landing:plan.landing,legs:[[street,...plan.legs.map(l=>l.to)]]}
}
