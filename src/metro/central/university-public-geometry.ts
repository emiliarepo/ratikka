import {paint,polished} from '../stations/finishes.js'
import {brushedSteel} from './university-finishes.js'
import {universityInterior} from './university-interior.js'
import {createLiftCar} from '../access/lift-car.js'
import {footprint} from '../access/footprint.js'
import {bankLift} from '../access/inclined-lift.js'
import {joinStationContact} from '../access/street-portal.js'
import {inPassage,passage,passageCarry,passageEscalators,passageFloor} from '../access/passage.js'
import type {StationContact} from '../access/walk-surface.js'
import {escalatorHeight} from '../escalator/index.js'
import {Group,ShapeUtils,Vector2} from 'three'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import {createOpintoputki,opintoputkiContains,opintoputkiHallAperture,opintoputkiWaterSections,opintoputkiWalk} from './university-opintoputki.js'
import {appendUniversityEast,universityEastContains,universityEastWaterSections,universityEastHallWalk} from './university-east.js'
import {appendFennia,fenniaBank,fenniaContains,fenniaHallAperture,fenniaRouteC,fenniaRouteG,fenniaWaterSections} from './university-fennia.js'
import {universityFPavilion} from './university-f-pavilion.js'
import {universityStageWaterY,universityWaterSection,universityWaterShader,type WaterCell} from './university-native-water.js'
import {hallPoint,universityA,universityB,universityF,universityFBearing,universityBank as bank,universityHallHeight,universityHallPlan,universityPublicLevels as levels,type PlanPoint} from './university-public-fit.js'

type XY=PlanPoint
type Bay={cornerLevels?:readonly number[];ring:readonly XY[];height:(p:XY)=>number;head:number;kind:'lift-lobby'|'hall'|'b-entrance'|'b-flight'|'bank'|'landing'|'apron'|'kaisa'|'kaisa-stairs'|'kaisa-junction'|'f-upper'|'f-west'|'f-return'}
interface Path {
  start:Point;end:Point;run:number;direction:XY;normal:XY
  point:(s:number,w?:number,y?:number)=>Point
  along:(p:XY)=>number
}
const xy=([x,,z]:Point):XY=>[x,z]
const lift=([x,z]:XY,y:number):Point=>[x,y,z]
const mix=(a:XY,b:XY,t:number):XY=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
const clamp=(t:number)=>Math.max(0,Math.min(1,t))
const minCeiling=2.87
const gate=-15.3
const columns=[
  [-6.93,6.86,0xe0dcd2],[-6.93,-4.21,0x554b48],[gate,-1.11,0x534443],[gate,8.29,0xcdc6ba],
  [1.32,-5.24,0x635655],[4.5,7.88,0xe6e1d8],
] as const
const grey=0xa7a5a0,ink=0x292e31,white=0xfff6dd
function path(start:Point,end:Point):Path{
  const run=Math.hypot(end[0]-start[0],end[2]-start[2])
  const dx=(end[0]-start[0])/run,dz=(end[2]-start[2])/run
  return {start,end,run,direction:[dx,dz],normal:[-dz,dx],
    point:(s,w=0,y=start[1]+(end[1]-start[1])*clamp(s/run))=>[start[0]+dx*s-dz*w,y,start[2]+dz*s+dx*w],
    along:([x,z])=>(x-start[0])*dx+(z-start[2])*dz}
}
const rect=(p:Path,s:number,t:number,left:number,right:number)=>[
  xy(p.point(s,left)),xy(p.point(t,left)),xy(p.point(t,right)),xy(p.point(s,right)),
]
function inside(p:XY,ring:readonly XY[]){
  let result=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,b]=ring[i],[c,d]=ring[j]
    if((b>p[1])!==(d>p[1])&&p[0]<(c-a)*(p[1]-b)/(d-b)+a)result=!result
  }
  return result
}
const orientation=(r:readonly XY[])=>Math.sign(r.reduce((sum,p,i)=>{
  const q=r[(i+1)%r.length]
  return sum+p[0]*q[1]-q[0]*p[1]
},0))
const flat=(y:number)=>(()=>y)
const {door:B,vuorikatu,stairHead,stairFoot}=universityB
const readers=lift(hallPoint(-3.85,0),levels.hall)
const bHall:Point[]=[[86.88,levels.hall,-221.12],lift(hallPoint(-2.87,-4.76),levels.hall),readers,
  bank.from,bank.to,bank.landing]
const bLanding:Point=[67.7,levels.hall,-249.67]
export const universityBWalk=[universityB.sidewalk,B,[B[0],6.077,-256.29],[70.7,6.13,-256.29],
  [70.7,6.13,-266.23],[67.7,6.13,-266.23],stairHead,[67.7,2.885,-258.2],stairFoot,bLanding,
  [75.12,levels.hall,-242.05],universityB.toe,...bHall] satisfies Point[]
const bUpper:Bay={
  kind:'b-entrance',head:3.18,
  ring:[[66.22,-264.90],[69.18,-264.90],[69.33,-264.90],[69.33,-256.99],[69.33,-255.59],[70.055,-255.59],[72.265,-255.59],
    [74.04,-255.59],[74.04,-256.99],[71.885,-256.99],[71.885,-258.85],[74.04,-258.85],
    [74.04,-259.385],[74.04,-261.595],[73.57,-267.73],[66.22,-267.73]],
  height:([,z])=>6.035+.095*clamp((-255.59-z)/1.4),
}
const bEntry=path(B,[B[0],B[1],B[2]-1])
const bCorner=path(vuorikatu.point,[73.04,6.13,-260.49])
const bAprons=[bEntry,bCorner].map((p):Bay=>({ring:rect(p,-.89,0,-1.105,1.105),height:flat(p.start[1]),head:0,kind:'apron'}))
const bStair=path(stairHead,stairFoot)
const bLandings=[0,6,7.40,bStair.run]
const bGrade=(s:number)=>6.13-3.245*(clamp(s/6)+clamp((s-7.40)/6))
const bFlights=bLandings.slice(1).map((end,i):Bay=>{
  const start=bLandings[i]
  return {ring:rect(bStair,start,end,-1.48,1.48),height:p=>bGrade(bStair.along(p)),head:2.86,kind:'b-flight'}
})
export const vilhonkatuCut=footprint([[[66.22,-267.73],[73.57,-267.73],[74.04,-261.595],[74.04,-255.59],[66.22,-255.59]]],5.89,7)
const a=universityA
const aHead=path(a.door,a.intermediate),aTurn=path(a.intermediate,a.comb),aStair=path(a.comb,a.foot)
const shortHead=1.26,shortFoot=.64
const aSections=[-.36,shortHead,aStair.run-shortFoot,aStair.run+.39]
const kaisaBelt=passage([xy(aStair.point(shortHead,1.26)),xy(aStair.point(shortHead,-1.26))],
  [xy(aStair.point(aStair.run-shortFoot,1.26)),xy(aStair.point(aStair.run-shortFoot,-1.26))],
  a.comb[1],levels.hall,{lanes:[-1,1],skirt:'glass'})
const aY=(s:number)=>levels.hall+escalatorHeight(kaisaBelt.len-clamp((s-shortHead)/kaisaBelt.len)*kaisaBelt.len,
  kaisaBelt.len,-kaisaBelt.rise)

const lifts=[
  {id:'B',...universityB.lift},
  {id:'A1',x:90.64,z:-141.79,top:a.comb[1]+.025},
  {id:'A2',x:92.68,z:-141.79,top:a.comb[1]+.025},
]
const shaft=(x:number,z:number):XY[]=>[[x-.91,z-.93],[x+.91,z-.93],[x+.91,z+.93],[x-.91,z+.93]]
const liftCuts=lifts.map(({x,z,top})=>footprint([shaft(x,z)],levels.hall-.05,top+2.42))
export function universityLiftTerrain(kaisa:boolean,x?:number,z?:number,size?:number){
  return liftCuts.slice(0,kaisa?3:1).map(c=>c.terrain(x,z,size)).join('')
}
function lobby(ring:XY[],y:number=levels.hall):Bay{
  return {ring,height:flat(y),head:3.03,kind:'lift-lobby'}
}
const bLobby=lobby([[71.885,-256.99],[73.965,-256.99],[73.965,-248.49],
  [87.11,-234.87],[85.44,-229.44],[82.27,-231.14],[66.22,-247.27],[66.22,-251.5],
  [69.18,-251.5],[71.885,-251.5]])
const aUpper=lobby([[89.6,-142.72],[93.72,-142.72],[93.72,-146.06],[89.6,-146.06]],a.comb[1]+.025)
const aLower=lobby([[89.6,-140.86],[93.72,-140.86],[93.72,-158.34],
  [91.74,-158.34],[91.74,-160.48],[96.03,-160.48],[96.03,-138.51],[89.6,-138.51]])

const aPassage:Bay[]=[
  {ring:rect(aHead,-1.04,.11,-.782,.782),height:flat(a.door[1]+.026),head:0,kind:'apron'},
  {ring:rect(aHead,-.04,3.57,-.786,.786),height:flat(a.door[1]+.025),head:2.62,kind:'kaisa'},
  {ring:rect(aHead,3.49,aHead.run+1.19,-1.08,1.13),height:flat(a.door[1]+.025),head:3.10,kind:'kaisa'},
  {ring:rect(aTurn,-.12,aTurn.run+1.25,-1.25,1.08),height:flat(a.door[1]+.025),head:3.10,kind:'kaisa'},
  {ring:rect(aStair,aSections[0],aSections[3],-1.26,1.26),height:p=>aY(aStair.along(p)),head:3.11,kind:'kaisa-stairs'},
  {ring:[[82.10,-154.61],[88.49,-154.61],[89.14,-156.42],[92.44,-156.42],[92.39,-160.89],[82.12,-160.89]],
    height:flat(levels.hall),head:3.46,kind:'kaisa-junction'},aUpper,aLower,
]
export const universityAWalk=[a.sidewalk,a.door,aHead.point(.46),a.intermediate,aStair.point(.08,.63),aStair.point(aStair.run*.51,.63,aY(aStair.run*.51)),aStair.point(aStair.run+.24,.63,levels.hall),a.lowerHall,
  [85.8,levels.hall,-166.72],[86.51,levels.hall,-182.38],[86.97,levels.hall,-188.24],
  [88.6,levels.hall,-197.21],readers,bank.from,bank.to,bank.landing] satisfies Point[]
const f=universityF
const fUpper=path(f.door,f.intermediate),fTurn=path(f.intermediate,f.comb),fWest=path(f.comb,f.foot),fReturn=path(f.foot,a.lowerHall)
const fAt=(p:Path,s:number,head:number,foot:number)=>p.start[1]+(p.end[1]-p.start[1])*clamp((s-head)/(p.run-head-foot))
const westTreads=39
const westSections=[-.32,1.29,fWest.run-.55,fWest.run+.41]
const fUpY=(s:number)=>fAt(fUpper,s,.74,.60),fLowY=(s:number)=>fAt(fWest,s,1.29,.55)
const fRooms:Bay[]=[
  {ring:rect(fUpper,-1.72,.035,-f.half,f.half),height:flat(f.door[1]+.024),head:0,kind:'apron'},
  {ring:rect(fUpper,-.09,fUpper.run+.46,-f.half,f.half),height:p=>fUpY(fUpper.along(p)),head:0,kind:'f-upper'},
  {ring:rect(fTurn,-.49,fTurn.run+1.21,-1.14,1.25),height:flat(f.comb[1]+.025),head:3.10,kind:'f-return'},
  {ring:rect(fWest,westSections[0],westSections[3],-1.25,1.25),height:p=>fLowY(fWest.along(p)),head:3.18,kind:'f-west'},
  {ring:rect(fReturn,-1.16,fReturn.run+.31,-1.18,1.21),height:flat(levels.hall),head:3.41,kind:'f-return'},
]
export const universityFWalk=[f.sidewalk,f.door,fUpper.point(.46,0,fUpY(.46)),
  fUpper.point(fUpper.run*.5,0,fUpY(fUpper.run*.5)),f.intermediate,f.comb,
  fWest.point(fWest.run*.52,0,fLowY(fWest.run*.52)),f.foot,...universityAWalk.slice(7)] satisfies Point[]
const bankPath=path(bank.from,bank.to),landingPath=path(bank.to,bank.landing)
const bankY=(s:number)=>levels.platform+escalatorHeight(bankPath.run-s,bankPath.run,levels.hall-levels.platform)
const section=(s:number,l:number,r:number)=>[xy(bankPath.point(s,r)),xy(bankPath.point(s,l))] as const
const down=passage(section(0,bank.left,bank.divider),section(bankPath.run,bank.left,bank.divider),
  levels.hall,levels.platform,{lanes:[1],skirt:'metal'})
const up=passage(section(0,-3.6,bank.left),section(bankPath.run,-3.6,bank.left),
  levels.hall,levels.platform,{lanes:[-1,-1],skirt:'metal'})
const apronL=bank.apronCentre-bank.apronHalf,apronR=bank.apronCentre+bank.apronHalf
const apron=(end:number)=>{
  const [a,b,c,d]=rect(landingPath,-.16,bank.throat,apronL,apronR)
  return [a,b,...rect(landingPath,bank.throat,end,apronL-bank.wing,apronR+bank.wing),c,d]
}
const landing=apron(landingPath.run+1.86)
const bays:Bay[]=[
  {ring:universityHallPlan,height:flat(levels.hall),head:universityHallHeight,kind:'hall'},
  bUpper,...bAprons,...bFlights,
  bLobby,
  {ring:rect(bankPath,0,bankPath.run,-bank.half,bank.liftEdge),height:p=>bankY(bankPath.along(p)),head:4.20,kind:'bank'},
  {ring:landing,height:flat(levels.platform-.006),head:3.61,kind:'landing'},
]
// Use the existing plan and floor/roof breaks, not an oversized box.
export function universityNativeWaterSections(extended=false){
  const baySection=(bay:Bay)=>{
    const floor=bay.cornerLevels??bay.ring.map(bay.height)
    return universityWaterSection(bay.ring,floor,floor.map(y=>y+bay.head))
  }
  const flight=(p:Path,y:(s:number)=>number,cuts:readonly number[],half:number,head:number,treads=0,right=half)=>{
    const sections:WaterCell[]=[]
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1],b=cuts[i],n=treads&&i===2?treads:1
      const section=(u:number,v:number,lo:number,end:number,top0:number,top1:number)=>
        sections.push(...universityWaterSection(rect(p,u,v,-half,right),[lo,end,end,lo],[top0,top1,top1,top0],true))
      let fullStart:number|undefined,fullEnd=0
      const flush=()=>{
        if(fullStart!==undefined)section(fullStart,fullEnd,universityStageWaterY,universityStageWaterY,
          universityStageWaterY,universityStageWaterY)
        fullStart=undefined
      }
      for(let j=0;j<n;j++){
        const u=a+(b-a)*j/n,v=a+(b-a)*(j+1)/n,lo=y(u),hi=y(v)
        // The walking mesh has level treads and a continuous roof. Merge
        // contiguous fully-wet treads, without widening their true section.
        const end=treads?lo:hi
        if(Math.max(lo,end)<=universityStageWaterY&&Math.min(lo,hi)+head>=universityStageWaterY){
          fullStart??=u;fullEnd=v
        }else{
          flush()
          section(u,v,lo,end,lo+head,hi+head)
        }
      }
      flush()
    }
    return sections
  }
  const bankCuts=[0,bank.flatAtEachEnd,bankPath.run-bank.flatAtEachEnd,bankPath.run]
  return [...[...bays,...aPassage,...fRooms].filter(b=>b.head>0&&!['bank','kaisa-stairs','f-west'].includes(b.kind)).flatMap(baySection),
    ...flight(bankPath,bankY,bankCuts,bank.half,3.65,Math.ceil((bankCuts[2]-bankCuts[1])/.28),bank.liftEdge),
    ...flight(aStair,aY,aSections,1.26,3.11,Math.ceil((aStair.run-shortHead-shortFoot)/.27)),
    ...flight(fWest,fLowY,westSections,1.25,3.18,westTreads),
    ...fenniaWaterSections(),...extended?[...opintoputkiWaterSections(),...universityEastWaterSections()]:[]]
}
export function universityNativeSeaCut(extended=false){
  return universityWaterShader(universityNativeWaterSections(extended))+liftCuts.map(c=>c.water()).join('')
}
function fill(batch:Batch,ring:readonly XY[],height:(p:XY)=>number,colour:number,heights?:readonly number[]){
  for(const [i,j,k] of ShapeUtils.triangulateShape(ring.map(p=>new Vector2(...p)),[])){
    const at=(k:number)=>lift(ring[k],heights?.[k]??height(ring[k]))
    batch.quad(at(i),at(j),at(k),at(k),colour)
  }
}
const hallCeiling=bays[0].head+levels.hall
function stoneBatch(){
  const tx=typeof document==='undefined'?undefined:paint(256,256,g=>{
    g.fillStyle='#e7e1d6';g.fillRect(0,0,256,256)
    let seed=99
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    for(let i=0;i<2100;i++){
      const a=.06+rand()*.18
      g.fillStyle=rand()>.6?'rgba(250,247,233,'+a+')':'rgba(93,89,80,'+a+')'
      g.fillRect(rand()*256,rand()*256,.48+rand()*1.61,.63+rand()*1.74)
    }
    g.fillStyle='#a89f90';g.fillRect(0,0,3,256);g.fillRect(0,0,256,3)
  })
  const batch=new Batch(p=>p,tx,undefined,([x,,z])=>[x/.31,z/.31])
  const lining=new Batch(p=>p,tx,undefined,([x,y,z])=>[(x+z)/.58,y/.393])
  return {batch,lining,dispose:()=>tx?.dispose()}
}
function hallFloor(batch:Batch,group:Group){
  return polished(batch,group,[1,0],`
    vec2 p = vMapUv*.31;
    vec2 toBank = p-vec2(${bank.from[0]},${bank.from[2]});
    vec2 axis = vec2(${bankPath.direction});
    vec2 side = vec2(-axis.y,axis.x);
    vec2 bank = vec2(dot(toBank,axis),dot(toBank,side));
    float lane = smoothstep(-204.,-194.,p.y)*(1.-smoothstep(-163.,-156.,p.y));
    float approach = (1.-smoothstep(3.,4.7,abs(bank.y-.48)))*smoothstep(-17.,-11.,bank.x)*(1.-smoothstep(-1.,1.,bank.x));
    float stripe = abs(fract((bank.x+3.475)/1.4+.5)-.5);
    float ends = smoothstep(-21.05,-21.,bank.x)*(1.-smoothstep(-3.33,-3.32,bank.x));
    float first = max(-3.74,-8.56-bank.x*.51);
    float width = smoothstep(first,first+.023,bank.y);
    float green = ends*width*(1.-smoothstep(5.04,5.06,bank.y))*(1.-smoothstep(.107,.111+min(.21,fwidth(stripe)),stripe));
    vec2 q = p+eyeRay.xz*3.48/max(.12,-eyeRay.y);
    vec2 lights = abs(fract((q-vec2(83.,-233.))/vec2(1.65,1.94)+.5)-.5);
    float lamp = exp(-27.*dot(lights,lights));
    lamp *= .27+.73*smoothstep(-.27,.28,sin(1.63*q.x+1.53*q.y));
    float aisle = 1.-smoothstep(1.1,4.35,abs(p.x-86.5));
    float glint = min(.43,pow(1.-abs(normalize(eyeRay).y),2.));
    float lit = max(approach,lane*aisle);
    float gloss = (.026+glint*.226)*lit;
    float run = max(0.,-bank.x/max(.03,dot(eyeRay.xz,axis)));
    float spread = bank.y+dot(eyeRay.xz,side)*run;
    float rail = (1.-smoothstep(.05,.4,abs(fract((spread+1.59)/1.34)-.5)))*(1.-smoothstep(1.,4.,abs(spread+1.4)));
    float reflected = smoothstep(.1,.45,-run*eyeRay.y)*(1.-smoothstep(1.82,3.8,-run*eyeRay.y));
    vec3 glass = mix(vec3(.05,.09,.08),vec3(.11,.41,.29),rail);
    float edge = smoothstep(2.9,5.53,abs(bank.y-.45));
    float damper = .09*edge+.092*smoothstep(1.,4.7,abs(p.x-86.5))*lane;
    float inlay = 1.-smoothstep(.11,.132,abs(p.x-clamp(83.45+(p.y+194.53)*.20,82.,86.35)));
    inlay *= smoothstep(-195.1,-195.,p.y)*(1.-smoothstep(-163.,-162.9,p.y));
    float pool = .54+.45*cos(p.x*3.8)*cos(p.y*3.24);
    float shade = 0.;
    ${columns.map(([s,w])=>`shade = max(shade,exp(-1.85*length(bank-vec2(${s},${w}))));`).join('\n')}
    float ticket = length((bank-vec2(-6.93,5.84))*vec2(1.,.72));
    shade = max(shade,exp(-2.7*ticket));
    float light = .615+.065*pool+.12*lit-damper-.47*shade;
    vec3 base = outgoingLight*light*mix(vec3(1.),vec3(.39,.62,.44),green);
    vec2 wood = (p-vec2(86.32,-178.4))/vec2(3.82,5.14);
    float panel = 1.-smoothstep(.988,1.,length(wood));
    float seam = abs(fract(p.y*6.2)-.5);
    float plank = .54+.07*sin(p.y*71.)+.05*cos(p.x*3.47+p.y*51.);
    vec3 oak = vec3(.91,.67,.47)*(plank-.13*smoothstep(.48,.498,seam));
    outgoingLight = mix(mix(base,vec3(.039,.032,.038),inlay),oak,panel);
    float lightwell = exp(-3.3*abs(length(wood)-1.));
    outgoingLight += vec3(.21,.096,.07)*lightwell;
    float front = smoothstep(-188.,-181.,p.y)*(1.-smoothstep(-166.,-162.,p.y));
    outgoingLight += vec3(.22,.13,.048)*front*exp(-abs(p.x-89.86)*1.12);
    outgoingLight += vec3(.91,.97,1.)*lamp*gloss + glass*reflected*approach*.23;
    outgoingLight += vec3(.10,.033,.024)*smoothstep(2.5,3.2,-run*eyeRay.y)*(1.-smoothstep(3.2,3.55,-run*eyeRay.y))*approach;
  `)
}
function metalCeiling(batch:Batch,group:Group){
  return polished(batch,group,[1,0],`
    vec2 p = vMapUv*vec2(.79,1.29);
    vec2 cell = (p-vec2(83.,-233.))/vec2(1.65,1.94);
    vec2 d = fract(cell+.5)-.5;
    float lamp = exp(-12.*dot(d,d));
    float opening = exp(-11.*dot(d*vec2(.68,1.),d*vec2(.68,1.)));
    float panel = step(.5,mod(floor(cell.x+.5)+floor(cell.y+.5),2.));
    float key = mix(lamp,opening,panel);
    vec2 q = p+eyeRay.xz*1.1/max(.12,eyeRay.y);
    float lit = exp(-7.*abs(dot(q-vec2(89.45,-204.35),vec2(${bankPath.direction}))));
    lit *= 1.-smoothstep(4.,4.7,abs(dot(q-vec2(89.45,-204.35),vec2(${bankPath.normal}))-.61));
    float shade = .52+.073*sin(p.x*1.1+p.y*.34)+.18*key;
    outgoingLight *= shade;
    outgoingLight += vec3(.19,.187,.213)*key + lit*vec3(.079,.025,.018);
  `)
}
function perforatedMetal(){
  const map=typeof document==='undefined'?undefined:paint(256,256,g=>{
    g.fillStyle='#e2ddcf';g.fillRect(0,0,256,256)
    g.fillStyle='#62584b'
    for(let x=0;x<256;x+=8)for(let y=0;y<256;y+=8){
      g.beginPath();g.arc(x+4,y+4,2.1,0,Math.PI*2);g.fill()
    }
    g.fillStyle='#a5a091';g.fillRect(0,0,1.52,256);g.fillRect(0,0,256,1.52)
  })
  const metal=new Batch(p=>p,map,undefined,([x,,z])=>[x/.79,z/1.29])
  return {metal,dispose:()=>map?.dispose()}
}
function liftLandings(q:Batch,kaisa:boolean){
  for(const {id,x,z,top} of lifts.slice(0,kaisa?3:1)){
    for(const k of [-1,1]){
      const y=k<0?top:levels.hall,p=z+k*.93
      q.box(x,y+2.25,p,2.08,.91,.106,0x646e6d)
      q.box(x,y+2.77,p+k*.062,2.07,.15,.035,0x354549)
      for(const d of [-1,1])q.box(x+d*.977,y,p,.139,2.29,.127,0x606463)
    }
    q.box(x-.28,top+2.98,z-1.64,.52,.021,.34,white)
    if(id==='B')q.box(x,top-.036,z-.98,2.06,.036,.17,0x909597)
  }
  q.box(83.57,levels.hall+2.93,-234.87,.74,.72,.74,0xb5b0a7)
  const lamp=(x:number,z:number)=>{
    q.box(x,levels.hall+2.94,z,.183,.072,1.21,ink)
    q.box(x,levels.hall+2.935,z,.135,.013,1.16,white)
  }
  for(let i=0;i<10;i++)lamp(69.7+i*1.67,-248.33+i*1.67)
  for(const z of [-255.76,-253.45,-251.12])lamp(72.87,z)
  if(kaisa){
    q.box(92.407,levels.hall,-160.55,.18,3.03,.31,0xb7b5ac)
    q.box(89.37,a.comb[1],-143.72,.47,3.1,.42,0xb7b5ac)
    q.box(89.427,levels.hall,-156.39,.12,3.16,.22,0x6e807c)
    for(let i=0;i<8;i++)lamp(94.87,-139.77-i*2.73)
    for(const z of [-139.68,-159.39])lamp(91.07,z)
    for(const x of [83.4,86.7,89.6]){
      q.box(x,levels.hall+3.388,-157.75,1.43,.055,.23,ink)
      q.box(x,levels.hall+3.376,-157.75,1.34,.016,.165,white)
    }
  }
}
function threshold(q:Batch,line:Path,half:number,sill:number,height:number){
  const at=(s:number,w:number,h:number)=>line.point(s,w,line.point(s)[1]+sill+h)
  const mat=(s:number,t:number,w:number,h:number,c:number)=>
    q.quad(at(s,-w,h),at(t,-w,h),at(t,w,h),at(s,w,h),c)
  const metal=0x9ca5a7
  mat(.002,.661,half-.054,.004,0x393d3f)
  for(let i=0;i<20;i++)mat(.019+i*.032,.031+i*.032,half-.096,.006,i%3?0x777e81:0x9a9d9a)
  mat(.008,.066,half-.042,.008,metal)
  mat(-.059,.155,half+.051,height,ink)
  mat(-.018,.127,half*.89,height-.012,white)
  for(const k of [-1,1]){
    const p=(s:number,d:number,y:number)=>at(s,k*(half-d),y)
    q.quad(p(-.061,.049,0),p(-.061,-.053,0),p(-.061,-.053,height),p(-.061,.049,height),metal,[.46,.63,1.44,.81])
    q.quad(p(-.061,.049,0),p(.181,.049,0),p(.181,.049,height),p(-.061,.049,height),0x6a7377)
    for(const [a,b,c] of [[.013,.028,ink],[.036,.051,white],[.082,.139,metal]])
      q.quad(p(a,.051,.02),p(b,.051,.02),p(b,.051,height),p(a,.051,height),c)
    q.quad(p(-.076,.048,.83),p(-.076,-.049,.83),p(-.076,-.049,1.12),p(-.076,.048,1.12),ink)
    q.quad(p(-.079,.024,1.05),p(-.079,-.023,1.05),p(-.079,-.023,1.08),p(-.079,.024,1.08),0x60deac)
  }
}
function vilhonkatuStair(q:Batch){
  for(const [start,count,run] of [[0,20,.30],[6,1,1.4],[7.4,20,.30]]){
    for(let i=0;i<count;i++){
      const s=start+i*run,t=s+run,y=bGrade(s),end=bGrade(t)
      const p=(u:number,w:number,h:number)=>bStair.point(u,w,h)
      q.quad(p(s,-1.48,y),p(t,-1.48,y),p(t,1.48,y),p(s,1.48,y),0xcac4b8,[.61,1,1,.61])
      if(count!==1){
        q.quad(p(t,-1.48,end),p(t,-1.48,y),p(t,1.48,y),p(t,1.48,end),0x726f6d)
        q.quad(p(t-.048,-1.48,y+.002),p(t,-1.48,y+.002),p(t,1.48,y+.002),p(t-.048,1.48,y+.002),0x514b46)
      }
      if(i%6===2){
        const lamp=(u:number,w:number)=>p(u,w,bGrade(u)+2.835)
        q.quad(lamp(s-.042,-1.01),lamp(t+.042,-1.01),lamp(t+.042,1.01),lamp(s-.042,1.01),0x3c3a36)
        const bulb=(u:number,w:number)=>p(u,w,bGrade(u)+2.826)
        for(const v of [-.51,.51])q.quad(bulb(s,v-.456),bulb(t,v-.456),bulb(t,v+.456),bulb(s,v+.456),white,[1.32,1.32,1.32,1.32])
      }
    }
  }
}

function entryLighting(q:Batch,kaisa:boolean,vuori:boolean){
  for(const p of [bEntry,bCorner])threshold(q,p,1.105,0,2.47)
  for(const [x,z] of [[70.54,-257.09],[70.56,-260.66],[70.56,-263.48],[72.88,-260.46],[67.73,-266.34]]){
    q.box(x,9.24,z,.395,.067,1.31,ink)
    q.box(x,9.225,z,.31,.015,1.23,white)
  }
  if(kaisa){
    threshold(q,aHead,a.half,.025,2.5)
    for(const p of vuori?[aHead,aTurn,fTurn]:[aHead,aTurn]){
      for(let i=.84;i<p.run-.18;i+=1.58){
        const h=p===aHead&&i<3.63?2.62:3.10
        const lamp=(s:number,d:number,y:number)=>p.point(s,d,p.start[1]+h+y)
        q.quad(lamp(i-.47,-.13,.011),lamp(i+.47,-.13,.011),lamp(i+.47,.13,.011),lamp(i-.47,.13,.011),
          0x6e6759,[.91,.91,.91,.91])
        q.quad(lamp(i-.44,-.077,.004),lamp(i+.44,-.077,.004),lamp(i+.44,.077,.004),lamp(i-.44,.077,.004),
          white,[1.2,1.2,1.2,1.2])
      }
    }
  }
}
function floorDetails(q:Batch,metal:Batch,fine:boolean){
  const at=(s:number,w:number,h:number)=>lift(hallPoint(s,w),levels.hall+h)
  for(const [s,w,colour] of columns){
    const radius=.382,n=fine?24:12
    const p=(j:number,h:number,r:number)=>at(s+r*Math.cos(j*2*Math.PI/n),w+r*Math.sin(j*2*Math.PI/n),h)
    const glint=(j:number)=>.47+.21*Math.cos(j*4*Math.PI/n)+.36*Math.pow(Math.sin(j*2*Math.PI/n),8)
    for(let i=0;i<n;i++){
      q.quad(p(i,0,.39),p(i+1,0,.39),p(i+1,.144,.39),p(i,.144,.39),0xc7c5c0,[glint(i),glint(i+1),glint(i+1)+.46,glint(i)+.46])
      q.quad(p(i,.144,radius),p(i+1,.144,radius),p(i+1,3.66,radius),p(i,3.66,radius),colour,
        [glint(i),glint(i+1),glint(i+1)+.32,glint(i)+.32])
    }
  }
  const span=(s:number,h:number,w:number,r:number,tone:number)=>q.quad(at(s,w,h),at(s,r,h),at(s,r,3.66),at(s,w,3.66),tone)
  for(const k of [-1,1]){
    span(gate+k*.204,3.24,-1.11,8.29,0xddd8cd)
    span(gate+k*.104,3.04,-.91,8.12,0x443d3b)
    for(let i=0;i<5;i++){
      const y=3.046+i*.038
      q.quad(at(gate+k*.117,-.92,y),at(gate+k*.117,8.12,y),at(gate+k*.117,8.12,y+.023),at(gate+k*.117,-.92,y+.023),0xb9b2a7)
    }
  }
  q.quad(at(gate-.2,-1.11,3.24),at(gate+.2,-1.11,3.24),at(gate+.2,8.29,3.24),at(gate-.2,8.29,3.24),0x554e46)
  const edgeZ=(x:number)=>5.14*Math.sqrt(Math.max(0,1-x*x))*(1.02+.18*x)
  const curve=(x:number,z:number,r:number,y:number):Point=>[86.32+x*r*3.75,hallCeiling+y,-178.4+z*r]
  const n=fine?64:36
  for(let i=0;i<n;i++){
    const edge=(j:number,r:number,h:number)=>{
      const x=Math.cos(j*2*Math.PI/n)
      return curve(x,edgeZ(x)*(j<n/2?1:-1),r,h)
    }
    q.quad(edge(0,0,-.106),edge(i,1,-.106),edge(i+1,1,-.106),edge(0,0,-.106),0x3f3026)
    q.quad(edge(i,1,-.267),edge(i+1,1,-.267),edge(i+1,1.034,-.25),edge(i,1.034,-.25),0xffd5bc,[1.84,1.94,.97,.92])
    q.quad(edge(i,1.034,-.25),edge(i+1,1.034,-.25),edge(i+1,1.08,-.013),edge(i,1.08,-.013),0xffb594,[.51,.59,1.33,1.28])
  }
  for(let i=1;i<n;i++){
    const t=i*2/n-1,r=edgeZ(t)
    q.box(86.32+t*3.75,hallCeiling-.26,-178.4,.061,.16,2*r,0xc58a5a)
    q.box(86.32+t*3.75,hallCeiling-.267,-178.4,.061,.007,2*r,0xffd5a5)
  }
  // Off-white perforated-metal field with black lamp recesses and folded
  // louvres, and short polished soffit margins along the actual hall run.
  for(let z=-233;z<-161;z+=1.94)for(let x=83;x<104;x+=1.65){
    const s=bankPath.along([x,z])
    if((Math.abs(s+3.32)<.62||Math.abs(s-gate)<.59)&&Math.abs(x-90)<6)continue
    if(Math.hypot((x-86.32)/3.75,(z+178.4)/5.14)<1.31)continue
    if(![[-.42,0],[0,-.34],[.42,0],[0,.34]].every(([u,v])=>inside([x+u,z+v],universityHallPlan)))continue
    const id=Math.round((x-83)/1.65)+Math.round((z+233)/1.94)
    if(id%2){
      if(fine){
        q.box(x-.59,hallCeiling-.087,z+.48,.039,.084,.039,0x787272)
        q.box(x-.59,hallCeiling-.096,z+.48,.073,.018,.073,0xb7b9b4)
      }
      for(let j=0;j<(fine?8:4);j++){
        const n=fine?8:4,a=-1+2*j/n,b=a+2/n
        const wing=(d:number,sz:number):Point=>[x+d*.51,hallCeiling-.018-.161*(1-d*d),z+sz]
        metal.quad(wing(a,-.29),wing(b,-.29),wing(b,.29),wing(a,.29),0xfffaf7,[1.33+a*.58,1.33+b*.58,1.33+b*.58,1.33+a*.58])
        for(const k of [-1,1])q.quad(wing(a,k*.29),wing(b,k*.29),
          [x+b*.51,hallCeiling-.01,z+k*.42],[x+a*.51,hallCeiling-.01,z+k*.42],0xedeaf5,[1.52,1.52,.47,.47])
      }
      continue
    }
    q.box(x,hallCeiling-.027,z,.41,.024,.27,ink)
    for(const k of [-1,1]){
      const dot=(i:number,r:number):Point=>[x+k*.095+r*Math.cos(i),hallCeiling-.031,z+r*Math.sin(i)]
      for(let j=0;j<10;j++){
        const a=j*Math.PI/5,b=a+Math.PI/5
        q.quad(dot(a,.091),dot(b,.091),dot(b,.064),dot(a,.064),0x8c8275,[.82,.81,1.78,1.96])
        q.quad(dot(0,0),dot(a,.064),dot(b,.064),dot(0,0),white,[2.2,1.18,.92,2.2])
      }
    }
  }
}
const matching=(bay:Bay,p:XY)=>inside(p,bay.ring)
function stepKaisa(q:Batch){
  const y=aY
  for(const [l,r] of [aSections.slice(0,2),aSections.slice(2)]){
    fill(q,rect(aStair,l,r,-1.26,1.26),flat(y(l)),0x999992)
  }
  for(let j=0;j<20;j++){
    const u=shortHead+kaisaBelt.len*j/20,v=u+kaisaBelt.len/20
    const base=(s:number,w:number)=>aStair.point(s,w,y(s)-.44)
    q.quad(base(u,-1.26),base(v,-1.26),base(v,1.26),base(u,1.26),ink)
  }
  for(let j=.8;j<aStair.run-.7;j+=1.7){
    const t=j+.56,u=j-.56
    const p=(s:number,w:number)=>aStair.point(s,w,y(s)+3.043)
    q.quad(p(u,-.09),p(t,-.09),p(t,.09),p(u,.09),white,[1.18,1.18,1.18,1.18])
  }
}

function stepVuorikatu(q:Batch){
  const render=(line:Path,level:(s:number)=>number,head:number,foot:number,w:number,n:number,upper:boolean)=>{
    const ext=upper?[ -.09,line.run+.46]:[-.32,line.run+.41]
    const divides=[ext[0],head,line.run-foot,ext[1]]
    for(let i=1;i<divides.length;i++){
      const a=divides[i-1],b=divides[i],count=i===2?n:4
      for(let j=0;j<count;j++){
        const s=a+(b-a)*j/count,t=a+(b-a)*(j+1)/count,y=level(s),v=level(t)
        const p=(d:number,x:number,h=y)=>line.point(d,x,h)
        if(upper||i===2)q.quad(p(s,-w),p(t,-w),p(t,w),p(s,w),upper?0xa8a398:0x8d918e,[.86,.86,.91,.91])
        else q.quad(p(s,-w,y-.004),p(t,-w,y-.004),p(t,w,y-.004),p(s,w,y-.004),0x8d918e)
        if(y-v>.001){
          q.quad(p(t,-w),p(t,w),p(t,w,v),p(t,-w,v),0x5b6364)
          for(const [l,r,c] of [[.084,.033,0x44484a],[.032,.003,0xe3dbbe]]){
            const edge=(u:number,d:number)=>p(t-u,d*(w-.12),y+.003)
            q.quad(edge(l,-1),edge(r,-1),edge(r,1),edge(l,1),c)
          }
        }
        for(const k of [-1,1]){
          const d=k*w
          if(!upper&&i===2&&t>line.run-1.6){
            q.quad(p(s,d),p(t,d),p(t,d,levels.hall-.025),p(s,d,levels.hall-.025),0x67696a)
          }
          if(upper&&s<line.run-.6){
            // Closed retaining walls below pavement; the canopy is glazing
            // above the fixed exterior stone curb, not a second hallway.
            const cap=f.door[1]+.34
            q.quad(p(s,d,y),p(t,d,v),p(t,d,cap),p(s,d,cap),0xa8a298,[.57,.57,.95,.95])
          }
          const rail=(u:number,h:number,b:number)=>p(u,d-k*b,level(u)+h)
          for(const [low,high,l,r,c] of [[.891,.93,.094,.133,0x596366],[.93,.958,.133,.123,0xb9c0bd],[.958,.967,.123,.082,white],[.967,.934,.082,.062,0x939b9a]])
            q.quad(rail(s,low,l),rail(t,low,l),rail(t,high,r),rail(s,high,r),c)
          if(j%4===0){
            q.quad(rail(s,.827,.112),rail(s+.047,.827,.112),rail(s+.047,.919,.112),rail(s,.919,.112),ink)
            q.quad(rail(s,.838,0),rail(s+.047,.838,0),rail(s+.047,.838,.117),rail(s,.838,.117),0xb3b6b2)
          }
        }
        if(!upper&&i===2&&j%6===3){
          const lamp=(d:number,x:number,h:number)=>p(d,x,h+level(d))
          q.quad(lamp(s,-.12,3.128),lamp(t+.56,-.12,3.128),lamp(t+.56,.12,3.128),lamp(s,.12,3.128),white)
        }
      }
    }
  }
  const beam=(s:number,w:number,h:number)=>fUpper.point(s,w,f.intermediate[1]+h)
  const width=f.half,roof=f.door[1]-f.intermediate[1]+.34,end=fUpper.run-.6
  q.quad(beam(end,-width,3.045),beam(end,width,3.045),beam(end,width,roof),beam(end,-width,roof),grey,[.36,.41,.82,.88])
  q.quad(beam(end,-width,3.045),beam(end,width,3.045),beam(end+.61,width,3.045),beam(end+.61,-width,3.045),0x72695e)
  q.quad(beam(end,-width,roof),beam(end,width,roof),beam(end+.59,width,roof),beam(end+.59,-width,roof),0xaaa799)
  for(const k of [-1,1]){
    const p=(s:number,h:number)=>beam(s,k*width,h)
    q.quad(p(end-.55,0),p(end,0),p(end,roof),p(end-.55,roof),grey,[.46,.38,.99,.96])
    q.quad(p(end,0),p(end+.11,0),p(end+.11,3.05),p(end,3.05),0x525b60)
  }
  for(const h of [3.18,3.88,4.58])q.quad(beam(end-.011,-width,h),beam(end-.011,width,h),
    beam(end-.011,width,h+.016),beam(end-.011,-width,h+.016),0x616661)
  q.quad(beam(end-.035,-.79,3.077),beam(end-.035,.79,3.077),beam(end-.035,.79,3.16),beam(end-.035,-.79,3.16),white)
  threshold(q,fUpper,f.half,0,1.967)
  render(fUpper,fUpY,.74,.60,f.half,f.stepCount,true)
  render(fWest,fLowY,1.29,.55,1.25,westTreads,false)
}

const panelCount=(length:number,fine:boolean)=>Math.ceil(length/(fine?.29:.43))
function walls(q:Batch,lining:Batch,fine:boolean,rooms:readonly Bay[],opintoputki=false,fennia=false){
  for(const bay of rooms){
    if(bay.kind==='apron'||bay.kind==='f-upper'||bay.kind==='landing')continue
    const orientationSign=orientation(bay.ring)
    for(const [i,a] of bay.ring.entries()){
      const b=bay.ring[(i+1)%bay.ring.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)
      if(bay.kind==='bank'&&(i===1||i===3))continue
      if(bay===bUpper&&[0,5,10,12].includes(i)||bay===bLobby&&i===7||
          bay.kind==='b-flight'&&(i===1||i===3)||
          bay===aPassage[1]&&i===3||(bay.kind==='kaisa-stairs'||bay.kind==='f-west')&&(i===1||i===3))continue
      const heights=bay.cornerLevels
      const floor=heights?([x,z]:XY)=>heights[i]+(heights[(i+1)%heights.length]-heights[i])*((x-a[0])*dx+(z-a[1])*dz)/(len*len):bay.height
      const n=panelCount(len,fine)
      const outside=(bay===bUpper||bay.kind==='b-flight' ? .055 : .15)*orientationSign/len
      for(let j=0;j<n;j++){
        const u=mix(a,b,j/n),v=mix(a,b,(j+1)/n),m=mix(u,v,.5)
        const p:XY=[m[0]+outside*dz,m[1]-outside*dx]
        if(opintoputki&&bay===aPassage[5]&&i===0&&opintoputkiHallAperture(m))continue
        if(fennia&&bay.kind==='hall'&&i===17&&fenniaHallAperture(m))continue
        if(bay.kind==='lift-lobby'&&i===0)continue
        const level=floor(m)
        if(bay.kind==='hall'&&(i===8||i===9||i===10))continue
        const near=rooms.find(o=>o!==bay&&o.kind!=='apron'&&Math.abs(o.height(p)-level)<
          (bay===fRooms[4]&&o===fRooms[3] ? .91 : .306)&&matching(o,p))
        const h=(a:XY,d:number)=>lift(a,floor(a)+d)
        const span=(lo:number,hi:number,c:number,l?:number[])=>q.quad(h(u,lo),h(v,lo),h(v,hi),h(u,hi),c,l)
        if(near){
          const margin=near.head+near.height(p)-level
          if(margin<bay.head-.02)span(Math.max(minCeiling,margin-.069),bay.head,0xb6b1a7)
          continue
        }
        if(bay.kind==='hall'){
          span(0,.138,ink)
          span(.138,2.73,0xbbb5a8,[.71,.71,1,.99])
          span(2.73,2.81,0xa9a59b)
          span(2.81,bay.head,0xd3cfc5)
        }else{
          span(0,.146,ink)
          const corner=bay===bUpper||bay.kind==='lift-lobby'||bay.kind==='b-flight'||bay.kind==='f-return'||bay.kind==='kaisa-junction'||bay.kind==='f-west'
          if(corner){
            const glow=(p:XY)=>.785+.16*Math.cos((p[0]+p[1]+.65)*1.79)
            lining.quad(h(u,.146),h(v,.146),h(v,.761),h(u,.761),0xc7c0b9,[.47,.47,glow(v),glow(u)])
            span(.761,.79,0x928172)
            lining.quad(h(u,.79),h(v,.79),h(v,2.58),h(u,2.58),0xebe8e3,[.69,.69,glow(v),glow(u)])
            span(2.58,2.616,0x655a54)
            span(2.616,bay.head,0xc4b9ad,[.78,.78,.41,.41])
          }else{
            span(.146,2.54,bay.kind==='bank'?0x777a75:bay.kind==='kaisa'?0xa79583:bay.kind==='kaisa-stairs'?0x6e807c:grey,[.69,.69,.95,.95])
            span(2.54,bay.head,0xcac6b9)
          }
          if(bay.kind==='b-flight'||bay.kind==='lift-lobby'||bay.kind==='kaisa'){
            const shift=(a:XY,d:number):XY=>[a[0]-d*dz*orientationSign/len,a[1]+d*dx*orientationSign/len]
            const at=(a:XY,d:number,z:number)=>lift(shift(a,d),floor(a)+z)
            if(!corner&&j%4===0){
              const t=mix(u,v,.055)
              q.quad(at(u,.003,.15),at(t,.003,.15),at(t,.003,2.54),at(u,.003,2.54),0x6b706d)
            }
            if(fine&&corner&&j%5===1){
              const t=mix(u,v,.16)
              q.quad(at(u,.009,.78),at(t,.009,.78),at(t,.051,.886),at(u,.051,.886),0x474446)
            }
            q.quad(at(u,.032,.87),at(v,.032,.87),at(v,.056,.915),at(u,.056,.915),0x646663)
            q.quad(at(u,.056,.915),at(v,.056,.915),at(v,.021,.946),at(u,.021,.946),0xcfd4d2)
          }

        }
      }
    }
  }
}
export const universityDWalk=[...opintoputkiWalk,...universityAWalk.slice(8)] satisfies Point[]

export const universityEWalk=[...universityEastHallWalk,...bHall] satisfies Point[]

export const universityCWalk=[...fenniaRouteC,...universityAWalk.slice(11)] satisfies Point[]
export const universityGWalk=[...fenniaRouteG,...universityAWalk.slice(11)] satisfies Point[]

export function createUniversityPublicGeometry(quality:'high'|'light',kaisa=false,vuori=false,opintoputki=false,kaisaniemenkatu=false,fennia=false){
  const group=new Group(),q=new Batch(p=>p),stone=stoneBatch(),ceiling=perforatedMetal(),fine=quality==='high'
  group.name='Helsingin yliopisto • shared hall'
  const rooms=[...bays,...kaisa?aPassage:[],...kaisa&&vuori?fRooms:[]]
  for(const bay of rooms){
    if(!['bank','b-flight','kaisa-stairs','f-upper','f-west'].includes(bay.kind))fill(stone.batch,bay.ring,bay.height,0xffffff,bay.cornerLevels)
    if(bay.kind==='hall')fill(ceiling.metal,bay.ring,flat(hallCeiling),0xffffff)
    else if(bay.kind==='kaisa-stairs'||bay.kind==='f-west'){
      const [a,b,c,d]=bay.ring,n=panelCount(Math.hypot(b[0]-a[0],b[1]-a[1]),fine)
      const roof=(a:XY,b:XY,i:number)=>{
        const p=mix(a,b,i/n)
        return lift(p,bay.height(p)+bay.head)
      }
      for(let j=0;j<n;j++)ceiling.metal.quad(roof(a,b,j),roof(a,b,j+1),roof(d,c,j+1),roof(d,c,j),0xf2eee6)
    }else if(bay===bUpper||bay.kind==='lift-lobby'||bay.kind==='b-flight'||bay.kind==='kaisa-junction'||bay.kind==='kaisa'||bay.kind==='f-return')
      fill(ceiling.metal,bay.ring,p=>bay.height(p)+bay.head,0xe9e5e0)
    else if(bay.kind==='landing'){
      fill(q,apron(bank.mouth+.04),flat(levels.platform+3.61),ink)
      for(const w of [apronL,bank.divider,apronR]){
        const [x,y,z]=bankPath.point(bankPath.run,w,levels.platform)
        q.box(x,y,z,.192,3.62,.192,0x46525a)
      }
    }else if(bay.kind==='bank'){
      const at=(s:number,d:number)=>bankPath.point(s,d,bankY(s)+bay.head)
      for(let j=0;j<32;j++){
        const s=bankPath.run*j/32,t=bankPath.run*(j+1)/32
        q.quad(at(s,-bank.half),at(t,-bank.half),at(t,bank.liftEdge),at(s,bank.liftEdge),0x29354b)
      }
    }else if(bay.head)fill(q,bay.ring,p=>bay.height(p)+bay.head,0xc8bfb0,bay.cornerLevels?.map(y=>y+bay.head))
  }
  // The ticket-hall ceiling remains above the open bank throat. The
  // sloping well lining alone leaves a view through the missing soffit.
  fill(q,rect(bankPath,0,23,-bank.half-.012,bank.liftEdge+.012),flat(hallCeiling),0xc7c2b7)
  vilhonkatuStair(q)
  liftLandings(q,kaisa)
  entryLighting(q,kaisa,vuori)
  if(kaisa)stepKaisa(q)
  if(kaisa&&vuori)stepVuorikatu(q)
  floorDetails(q,ceiling.metal,fine)
  const connect=kaisa&&opintoputki
  walls(q,stone.lining,fine,rooms,connect,fennia)
  const cladding=stone.lining.finish(group)
  const ground=q.finish(group),tiles=hallFloor(stone.batch,group),panels=metalCeiling(ceiling.metal,group)
  // D's signs are not collidable. As with A/B/F, insert the solid scope
  // before building the shared collision index rather than a second room.
  const d=connect?createOpintoputki(quality):undefined
  if(d)group.add(d.group)
  const e=kaisaniemenkatu?appendUniversityEast(group,quality):undefined
  const cg=fennia?appendFennia(group,quality):undefined
  const interior=universityInterior(group,bankY,fine,kaisa,vuori,kaisaniemenkatu)
  const belts=[down,up]
  if(kaisa)belts.push(kaisaBelt)
  if(fennia)belts.push(fenniaBank)
  const mesh=eastMeshProbe(group),escalators=new Group()
  const ramps=passageEscalators(escalators,belts,quality)
  const rails=eastMeshProbe(escalators)
  group.add(escalators)
  d?.addSigns();e?.addSigns();cg?.addSigns()
  interior.finish()
  const canopy=kaisa&&vuori?universityFPavilion(group,fine):()=>{}
  const incline=bank.lifts.map((v,i)=>bankLift(down,v-bank.down,{name:'Helsingin yliopisto '+(i+1),
    glazedSide:i===0?-1:undefined, hint:'Helsingin yliopisto · Hissi '+(i+1),upper:'Lippuhalli · Biljetthall'}))
  const vertical=lifts.slice(0,kaisa?3:1).map(({id,x,z,top})=>createLiftCar({
    cx:x,cz:z,depth:.93,width:.91,door:.61,levels:[top,levels.hall],upperSide:-1,travel:5.7,
    name:'Helsingin yliopisto · '+id,cab:'Katu / Gata · '+id,hint:'Hissi · Hiss '+id,
    destinations:[id==='B'?'B · Vilhonkatu / Vilhelmsgatan':'A · Kaisaniemenkatu / Kajsaniemigatan','Lippuhalli · Biljetthall'],
    atBottom:id==='A2',
  }))
  const cars=[...incline,...vertical]
  group.add(...cars.map(c=>c.group))
  if(fine)for(const g of [escalators,...cars.map(c=>c.group)])brushedSteel(g)
  const support:StationContact['floor']=(p,x,z)=>{
    const y=p[1],t:XY=[x,z]
    for(const belt of belts)if(inPassage(belt,t)){
      const h=passageFloor(belt,t)
      if(h!==undefined&&Math.abs(h-y)<.205)return h
    }
    for(const car of cars){
      const h=car.contact.floor(p,x,z)
      if(h!==undefined)return h
    }
    const u=landingPath.along([x,z])
    const [a,,b]=landingPath.point(u,bank.apronCentre)
    if(u>=landingPath.run+1.85&&u<=landingPath.run+2.10&&Math.hypot(x-a,z-b)<bank.apronHalf+bank.wing&&Math.abs(y-levels.platform)<.03)
      return levels.platform
  }
  const main:StationContact={
    ownsFloor:([x,y,z])=>Math.abs(y-levels.platform)<.03&&inside([x,z],landing),
    floor:(from,x,z)=>support(from,x,z)??mesh.contact(from,x,z,support),
    obstructed:(a,b)=>mesh.body(a,b)||rails.body(a,b,false),
    carry:([x,y,z])=>{
      for(const belt of belts)if(inPassage(belt,[x,z])){
        const h=passageFloor(belt,[x,z])
        if(h!==undefined&&Math.abs(y-h)<.22)return passageCarry(belt,[x,z])
      }
    },
  }
  const contact=cars.reduce((active,c)=>joinStationContact(c.contact,active),main)
  const contains=([x,y,z]:Point)=>cars.some(c=>c.contains([x,y,z]))||
    rooms.some(o=>Math.abs(o.height([x,z])-y)<.311&&(o.kind==='bank'?inPassage(down,[x,z])||inPassage(up,[x,z]):matching(o,[x,z])))||
    connect&&opintoputkiContains([x,y,z])||kaisaniemenkatu&&universityEastContains([x,y,z])||fennia&&fenniaContains([x,y,z])
  return {group,contact,contains,mesh,update(clock:number){ramps.update(clock);interior.update(clock)},dispose(){
    ground();tiles();cladding();stone.dispose();panels();ceiling.dispose();interior.dispose();canopy();d?.dispose();e?.dispose();cg?.dispose()
    ramps.dispose()
    for(const car of cars)car.dispose()
  }}
}
