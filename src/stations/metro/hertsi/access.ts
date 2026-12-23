import {Group} from 'three'
import {orientedLift} from '../../parts/access/lift-car.js'
import {inPassage,passage,passageCarry,passageFloor,section,type Plan} from '../../parts/access/passage.js'
import {joinStationContact,type DepartureScreen} from '../../parts/access/street-portal.js'
import type {StreetWalls} from '../../parts/access/street-walls.js'
import type {Point} from '../../parts/platforms/frame.js'
import {HERTSI_BANKS,HERTSI_HALLS,HERTSI_LEVELS,HERTSI_LIFTS,HERTSI_PORTALS,hertsiBearing as bearing,hertsiLocal,hertsiWorld} from './survey.js'

export const HERTTONIEMI='1000109'
export type HertsiEntrance=keyof typeof HERTSI_PORTALS
type Leg={from:Point;to:Point;lift:false;stairs:boolean;half:number}
export const hertsiPortal=(id:string)=>Object.entries(HERTSI_PORTALS).find(([,e])=>e.id===id)?.[0] as HertsiEntrance|undefined
export const hertsiOutward=(name:HertsiEntrance)=>{
  const d=name==='A'||name==='C1'?1:-1
  const p=hertsiWorld([0,0,0]),q=hertsiWorld([0,0,d])
  return Math.atan2(q[0]-p[0],p[2]-q[2])
}

const {hall,platform}=HERTSI_LEVELS
export const hertsiDepartureScreens:readonly DepartureScreen[]=[
  {at:hertsiWorld([-7.95,hall+2.173,4.52]),bearing:bearing-.42,width:1.32,roof:HERTSI_HALLS.AB.ceiling},
  {at:hertsiWorld([1.21,hall+2.173,-4.06]),bearing:bearing-.42,width:1.32,roof:HERTSI_HALLS.AB.ceiling},
]
const A_B=[[-6.35,5.6],[-6.35,-5.6]] as const
const X_C=-111.79
const hertsiOutsideY={A:11.85,B:11.69728,C1:11.80723,C2:11.84623} as const
// From the documented threshold to a safe spot on the correct level.
// C has two doors but only one public exit name. The lower hall is a real
// gallery; we keep a walk to its island landing after the stairs.
export function hertsiWalkingPlan(name:HertsiEntrance){
  const [x,y,z]=hertsiLocal(HERTSI_PORTALS[name].position),ab=name==='A'||name==='B'
  const stair=ab?HERTSI_BANKS[0]:HERTSI_BANKS[2]
  const lane=stair.lanes[name==='C1'?1:0]
  const upper:readonly Plan[]=ab?
    [[x,z],[0,name==='A'?5.6:-5.6],A_B[name==='A'?0:1],[-6.35,lane.z]]:
    [[x,z],[x,z>0?3.11:-2.45],[X_C,z>0?3.11:-2.45],[X_C,lane.z]]
  const lo:[number,number]=[stair.lower,lane.z],hi:[number,number]=[stair.upper,lane.z]
  const after:readonly Plan[]=ab?
    [[lo[0]-1.71,lo[1]],[lo[0]-3.03,lo[1]]]:
    [[-101.11,lane.z],[-100.22,lane.z],[-99.18,.43],[-97.05,.43]]
  const leg=(from:Point,to:Point,stairs=false,half=.44):Leg=>({from,to,lift:false,stairs,half})
  const w=(p:Plan,height:number)=>hertsiWorld([p[0],height,p[1]])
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

/** The glass round the hall of C, with a gap for a body in the open middle of each door. */
export const hertsiGlassC=():StreetWalls=>{
  const {x1,x2,z1,z2}=HERTSI_HALLS.C,open=.65,door=HERTSI_PORTALS.C1.position
  const [u,,v]=hertsiLocal(door),[u2]=hertsiLocal(HERTSI_PORTALS.C2.position)
  // Seen from C1, out runs along the hall's z axis and side runs against its x axis.
  const line=(a:number,b:number,c:number,d:number):StreetWalls['walls'][number]=>[[b-v,u-a],[d-v,u-c]]
  return {door,outward:hertsiOutward('C1'),walls:[
    line(x1,z2,u-open,z2),line(u+open,z2,x2,z2),line(x1,z1,u2-open,z1),line(u2+open,z1,x2,z1),
    line(x1,z1,x1,z2),line(x2,z1,x2,z2),
  ]}
}

// The packed east routes call the southeast sill A. HSL labels that bus-side
// sill B and the opposite Hiihtomäentie sill A. Both route IDs stay intact.
export function hertsiPublicLabel(id:string){
  const key=hertsiPortal(id)
  return key==='A'?'B':key==='B'?'A':key?'C':undefined
}

export const hertsiBelts=HERTSI_BANKS.flatMap(bank=>bank.lanes.flatMap(lane=>{
  if(lane.shape!=='escalator')return []
  const axis:Plan=[Math.sign(bank.lower-bank.upper),0]
  const end=(x:number)=>section([x,lane.z],axis,(lane.width+.19)/2)
  return [passage(end(bank.upper),end(bank.lower),hall,platform,
    {lanes:[bank.id==='AB-east'?1:-1],skirt:'metal'})]
}))

export function hertsiBeltAt(at:Point){
  const [x,y,z]=hertsiLocal(at),p:Plan=[x,z]
  for(const belt of hertsiBelts){
    if(!inPassage(belt,p))continue
    const height=passageFloor(belt,p)
    if(height!==undefined&&Math.abs(y-height)<=.203)return {belt,p,height}
  }
}

function hertsiLift(name:keyof typeof HERTSI_LIFTS){
  const {x,z,width,depth,door}=HERTSI_LIFTS[name],ab=name==='AB'
  const [u,,v]=hertsiWorld([x,0,z])
  return orientedLift({cx:0,cz:0,width,depth,door,levels:[hall,platform],upperSide:1,
    travel:5,atBottom:true,glazed:ab,name:'Herttoniemi '+name+' · Hissi / Hiss',cab:'Herttoniemi '+name+' · Kori / Korg',
    destinations:[ab?'A B · Lippuhalli / Biljetthall':'C · Hertta','Laituri / Plattform']},
    [u,v],[-Math.cos(bearing),-Math.sin(bearing)])
}

export function hertsiTransport(){
  const dynamic=new Group(),ab=hertsiLift('AB'),c=hertsiLift('C')
  dynamic.add(ab.group,c.group)
  const contact=joinStationContact(ab.contact,c.contact)
  contact.carry=at=>{
    const location=hertsiBeltAt(at)
    const v=location&&passageCarry(location.belt,location.p)
    if(!v)return
    const [x,,z]=hertsiWorld([v.x,0,v.z]),[u,,w]=hertsiWorld([0,0,0])
    return {x:x-u,z:z-w}
  }
  return {dynamic,contact,dispose(){ab.dispose();c.dispose()}}
}
