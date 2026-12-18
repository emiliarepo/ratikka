import {bankLift} from '../access/inclined-lift.js'
import {joinStationContact} from '../access/street-portal.js'
import {inPassage,passage,passageCarry,passageEscalators,passageFloor} from '../access/passage.js'
import type {StationContact} from '../access/walk-surface.js'
import {escalatorHeight} from '../escalator/index.js'
import {CanvasTexture,Float32BufferAttribute,FrontSide,Group,Mesh,RepeatWrapping,ShapeUtils,SRGBColorSpace,Vector2} from 'three'
import {eastMeshProbe} from '../east-access/mesh-probe.js'
import {Batch,type Point} from '../stations/frame.js'
import {createOpintoputki,opintoputkiContains,opintoputkiHallAperture,opintoputkiWaterSections,opintoputkiWalk} from './university-opintoputki.js'
import {appendUniversityEast,universityEastContains,universityEastWaterSections,universityEastHallWalk} from './university-east.js'
import {appendFennia,fenniaContains,fenniaHallAperture,fenniaRouteC,fenniaRouteG,fenniaWaterSections} from './university-fennia.js'
import {universityFPavilion} from './university-f-pavilion.js'
import {universityStageWaterY,universityWaterSection,universityWaterShader,type WaterCell} from './university-native-water.js'
import {universityA,universityB,universityF,universityFBearing,universityBank as bank,universityHallPlan,universityPublicLevels as levels,type PlanPoint} from './university-public-fit.js'

type XY=PlanPoint
type Bay={cornerLevels?:readonly number[];ring:readonly XY[];height:(p:XY)=>number;head:number;kind:'hall'|'ramp'|'bank'|'landing'|'apron'|'kaisa'|'kaisa-stairs'|'kaisa-junction'|'f-upper'|'f-west'|'f-return'}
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
const grey=0xa7a5a0,ink=0x292e31,white=0xfff6dd,red=0xc63b26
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
const B=universityB.door
export const universityBWalk=[universityB.sidewalk,B,[73.07,6.247,-259.04],
  [76.30,6.197,-259.12],[79.38,4.26,-250.91],[85.24,levels.hall,-235.24],universityB.toe,[86.88,levels.hall,-221.12],
  [87.02,levels.hall,-210.02],[88.6,levels.hall,-205.17],bank.from,bank.to,bank.landing] satisfies Point[]
// The entry sill stays flush. A shallow rise over the first four metres
// keeps the actual vestibule slab above the archived pavement mesh.
const bNodes:Point[]=[[B[0],B[1],B[2]+.89],B,...universityBWalk.slice(2,7),[87.08,levels.hall,-228.92]]
const bPaths=bNodes.slice(0,-1).map((from,i)=>path(from,bNodes[i+1]))
const rims=bNodes.map((p,i)=>{
  const a=bPaths[Math.max(0,i-1)].normal,b=bPaths[Math.min(i,bPaths.length-1)].normal
  const x=a[0]+b[0],z=a[1]+b[1],span=i===0?1.13:1.38,n=(x*b[0]+z*b[1])/span
  return [[p[0]-x/n,p[2]-z/n],[p[0]+x/n,p[2]+z/n]] as const
})
const a=universityA
const aHead=path(a.door,a.intermediate),aTurn=path(a.intermediate,a.comb),aStair=path(a.comb,a.foot)
const shortHead=1.37,shortFoot=.54
const aY=(s:number)=>a.comb[1]+(a.foot[1]-a.comb[1])*clamp((s-shortHead)/(aStair.run-shortHead-shortFoot))
const aPassage:Bay[]=[
  {ring:rect(aHead,-1.04,.11,-.782,.782),height:flat(a.door[1]+.026),head:0,kind:'apron'},
  {ring:rect(aHead,-.04,3.57,-.786,.786),height:flat(a.door[1]+.025),head:2.62,kind:'kaisa'},
  {ring:rect(aHead,3.49,aHead.run+1.19,-1.08,1.13),height:flat(a.door[1]+.025),head:3.10,kind:'kaisa'},
  {ring:rect(aTurn,-.12,aTurn.run+1.25,-1.25,1.08),height:flat(a.door[1]+.025),head:3.10,kind:'kaisa'},
  {ring:rect(aStair,-.36,aStair.run+.39,-1.26,1.26),height:p=>aY(aStair.along(p)),head:3.11,kind:'kaisa-stairs'},
  {ring:[[82.10,-154.61],[88.49,-154.61],[89.14,-156.42],[92.44,-156.42],[92.39,-160.89],[82.12,-160.89]],
    height:flat(levels.hall),head:3.46,kind:'kaisa-junction'},
]
export const universityAWalk=[a.sidewalk,a.door,aHead.point(.46),a.intermediate,a.comb,aStair.point(aStair.run*.51,0,aY(aStair.run*.51)),a.foot,a.lowerHall,
  [85.8,levels.hall,-166.72],[86.51,levels.hall,-182.38],[86.97,levels.hall,-188.24],
  [88.6,levels.hall,-197.21],[88.6,levels.hall,-205.17],bank.from,bank.to,bank.landing] satisfies Point[]
const f=universityF
const fUpper=path(f.door,f.intermediate),fTurn=path(f.intermediate,f.comb),fWest=path(f.comb,f.foot),fReturn=path(f.foot,a.lowerHall)
const fAt=(p:Path,s:number,head:number,foot:number)=>p.start[1]+(p.end[1]-p.start[1])*clamp((s-head)/(p.run-head-foot))
const westTreads=39
const fUpY=(s:number)=>fAt(fUpper,s,.74,.60),fLowY=(s:number)=>fAt(fWest,s,1.29,.55)
const fRooms:Bay[]=[
  {ring:rect(fUpper,-1.72,.035,-f.half,f.half),height:flat(f.door[1]+.024),head:0,kind:'apron'},
  {ring:rect(fUpper,-.09,fUpper.run+.46,-f.half,f.half),height:p=>fUpY(fUpper.along(p)),head:0,kind:'f-upper'},
  {ring:rect(fTurn,-.49,fTurn.run+1.21,-1.14,1.25),height:flat(f.comb[1]+.025),head:3.10,kind:'f-return'},
  {ring:rect(fWest,-.32,fWest.run+.41,-1.25,1.25),height:p=>fLowY(fWest.along(p)),head:3.18,kind:'f-west'},
  {ring:rect(fReturn,-1.16,fReturn.run+.31,-1.18,1.21),height:flat(levels.hall),head:3.41,kind:'f-return'},
]
export const universityFWalk=[f.sidewalk,f.door,fUpper.point(.46,0,fUpY(.46)),
  fUpper.point(fUpper.run*.5,0,fUpY(fUpper.run*.5)),f.intermediate,f.comb,
  fWest.point(fWest.run*.52,0,fLowY(fWest.run*.52)),f.foot,...universityAWalk.slice(7)] satisfies Point[]
const bankPath=path(bank.from,bank.to),landingPath=path(bank.to,bank.landing)
const bankY=(s:number)=>levels.platform+escalatorHeight(bankPath.run-s,bankPath.run,levels.hall-levels.platform)
const belt=passage([xy(bankPath.point(0,.72)),xy(bankPath.point(0,-3.6))],
  [xy(bankPath.point(bankPath.run,.72)),xy(bankPath.point(bankPath.run,-3.6))],
  levels.hall,levels.platform,{lanes:[-1,-1,1],skirt:'metal'})
const apronL=-3.68,apronR=bank.liftEdge+.06
const bays:Bay[]=[
  {ring:universityHallPlan,height:flat(levels.hall),head:3.66,kind:'hall'},
  ...bPaths.map((p,i):Bay=>({
    ring:[rims[i][0],rims[i+1][0],rims[i+1][1],rims[i][1]],
    cornerLevels:[p.start[1],p.end[1],p.end[1],p.start[1]],
    height:q=>p.point(p.along(q))[1],head:3.03,kind:'ramp',
  })),
  {ring:rect(bankPath,0,bankPath.run,-bank.half,bank.liftEdge),height:p=>bankY(bankPath.along(p)),head:4.20,kind:'bank'},
  {ring:rect(landingPath,-.16,landingPath.run+1.86,apronL,apronR),height:flat(levels.platform),head:3.61,kind:'landing'},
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
    ...flight(aStair,aY,[-.36,shortHead,aStair.run-shortFoot,aStair.run+.39],1.26,3.11,Math.ceil((aStair.run-shortHead-shortFoot)/.27)),
    ...flight(fWest,fLowY,[-.32,1.29,fWest.run-.55,fWest.run+.41],1.25,3.18,westTreads),
    ...fenniaWaterSections(),...extended?[...opintoputkiWaterSections(),...universityEastWaterSections()]:[]]
}
export function universityNativeSeaCut(extended=false){return universityWaterShader(universityNativeWaterSections(extended))}
function fill(batch:Batch,ring:readonly XY[],height:(p:XY)=>number,colour:number,heights?:readonly number[]){
  for(const [i,j,k] of ShapeUtils.triangulateShape(ring.map(p=>new Vector2(...p)),[])){
    const at=(k:number)=>lift(ring[k],heights?.[k]??height(ring[k]))
    batch.quad(at(i),at(j),at(k),at(k),colour)
  }
}
const hallCeiling=bays[0].head+levels.hall
function stoneBatch(){
  if(typeof document==='undefined')return {batch:new Batch(p=>p),seal:(g:Group,b:Batch)=>b.finish(g)}
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const paint=canvas.getContext('2d')!
  paint.fillStyle='#c4bfb2';paint.fillRect(0,0,256,256)
  let seed=99
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let i=0;i<2100;i++){
    const a=.06+rand()*.18
    paint.fillStyle=rand()>.6?'rgba(250,247,233,'+a+')':'rgba(93,89,80,'+a+')'
    paint.fillRect(rand()*256,rand()*256,.48+rand()*1.61,.63+rand()*1.74)
  }
  paint.fillStyle='#aea89b';paint.fillRect(0,0,2,256);paint.fillRect(0,0,256,2)
  const tx=new CanvasTexture(canvas)
  tx.wrapS=tx.wrapT=RepeatWrapping
  tx.colorSpace=SRGBColorSpace;tx.anisotropy=4
  const batch=new Batch(p=>p,tx)
  function seal(g:Group,b:Batch){
    const dispose=b.finish(g),m=g.children.at(-1)
    if(m instanceof Mesh){
      const p=m.geometry.getAttribute('position'),uv=new Float32Array(p.count*2)
      for(let i=0;i<p.count;i++){
        uv[i*2]=p.getX(i)/.47
        uv[i*2+1]=p.getZ(i)/.47
      }
      m.geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
    }
    return ()=>{dispose();tx.dispose()}
  }
  return {batch,seal}
}
function entryLighting(q:Batch,kaisa:boolean){
  for(const p of bPaths){
    for(let i=.66;i<p.run-.44;i+=1.57){
      const plane=(s:number,w:number)=>p.point(s,w,p.point(s)[1]+2.992)
      q.quad(plane(i-.56,-.10),plane(i+.56,-.10),plane(i+.56,.10),plane(i-.56,.10),0xfff4de,[1.15,1.15,1.15,1.15])
    }
  }
  if(kaisa){
    for(const p of [aHead,aTurn]){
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
function floorDetails(q:Batch,fine:boolean){
  const h=levels.hall
  const p=path(bank.from,[84.3,h,-193.68]),n=fine?16:8
  for(let i=0;i<n;i++){
    const a=.6+i*1.40,b=a+.23
    if(b>16.0)break
    const w:number[]=[3.36,3.52,3.86,4.14,4.17,4.09,3.96,3.82,3.7,3.57,3.16].slice(0,n)
    const width=w[i]??2.89
    const r=rect(p,a,b,-width,width)
    if(r.every(s=>inside(s,universityHallPlan)))fill(q,r,flat(h+.004),0xa5b39a)
  }
  // Off-white perforated-metal field with black lamp recesses and folded
  // louvres, and short polished soffit margins along the actual hall run.
  for(let z=-233;z<-161;z+=1.37)for(let x=83;x<104;x+=1.29){
    if(![[-.42,0],[0,-.34],[.42,0],[0,.34]].every(([u,v])=>inside([x+u,z+v],universityHallPlan)))continue
    if((Math.floor((x-81)/1.29)+Math.floor((z+235)/1.37))%3===1){
      for(let j=0;j<(fine?8:4);j++){
        const n=fine?8:4,a=-1+2*j/n,b=a+2/n
        const wing=(d:number,sz:number):Point=>[x+d*.51,hallCeiling-.04-.13*(1-d*d),z+sz]
        q.quad(wing(a,-.29),wing(b,-.29),wing(b,.29),wing(a,.29),0xeae5d9)
        for(const k of [-1,1])q.quad(wing(a,k*.29),wing(b,k*.29),
          [x+b*.51,hallCeiling-.09,z+k*.42],[x+a*.51,hallCeiling-.09,z+k*.42],white,[1.26,1.26,.89,.89])
      }
      continue
    }
    q.box(x,hallCeiling-.084,z,.41,.071,.27,ink)
    for(const k of [-1,1])q.box(x+k*.096,hallCeiling-.086,z,.117,.014,.15,white)
  }
}
function lightBank(q:Batch){
  const n=19
  for(let i=0;i<n;i++){
    const a=bankPath.run*i/n,b=bankPath.run*(i+1)/n
    const l=bankPath.point(a,-3.6,bankY(a)+3.62),r=bankPath.point(a,.72,bankY(a)+3.62)
    const u=bankPath.point(b,-3.6,bankY(b)+3.62),v=bankPath.point(b,.72,bankY(b)+3.62)
    q.quad(l,r,v,u,i%2?0x4f565e:0x57595b,[.54,.56,.82,.84])
    for(const k of [-3.35,.49]){
      const light=(s:number,z:number)=>bankPath.point(s,k+z,bankY(s)+3.568)
      q.quad(light(a+.05,-.055),light(b-.05,-.055),light(b-.05,.055),light(a+.05,.055),white)
    }
  }
}

const matching=(bay:Bay,p:XY)=>inside(p,bay.ring)
function stepKaisa(q:Batch){
  const y=(s:number)=>aY(s)
  const flatStart=shortHead,flatEnd=aStair.run-shortFoot,edge=1.26
  const cuts=[-.36,flatStart,flatEnd,aStair.run+.39]
  for(let i=1;i<cuts.length;i++){
    const start=cuts[i-1],end=cuts[i],n=Math.ceil((end-start)/.27)
    for(let j=0;j<n;j++){
      const u=start+(end-start)*j/n,v=start+(end-start)*(j+1)/n
      function p(s:number,w:number,h=y(u)){return aStair.point(s,w,h)}
      q.quad(p(u,-edge),p(v,-edge),p(v,edge),p(u,edge),0x8c908b)
      if(y(u)>y(v)+.005)q.quad(p(v,-edge),p(v,edge),p(v,edge,y(v)),p(v,-edge,y(v)),0x4b5355)
      if(i===2){
        q.quad(p(v-.027,-edge+.12,y(u)+.002),p(v,-edge+.12,y(u)+.002),p(v,edge-.12,y(u)+.002),p(v-.027,edge-.12,y(u)+.002),
          0xa6aaa5,[.9,.9,.9,.9])
        for(const w of [-edge+.032,edge-.032]){
          const from=y(u)+.96,to=y(v)+.96
          q.quad(p(u,w,from),p(v,w,to),p(v,w,to+.045),p(u,w,from+.045),0xcacbc6)
        }
      }
    }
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
        q.quad(p(s,-w),p(t,-w),p(t,w),p(s,w),upper?0xa8a398:0x8d918e,[.86,.86,.91,.91])
        if(y-v>.001){
          q.quad(p(t,-w),p(t,w),p(t,w,v),p(t,-w,v),0x5b6364)
          q.quad(p(t-.023,-w+.12,y+.002),p(t,-w+.12,y+.002),p(t,w-.12,y+.002),p(t-.023,w-.12,y+.002),
            0xc3bba7)
        }
        for(const k of [-1,1]){
          const d=k*w
          if(upper&&t<=line.run-1.22){
            // Closed retaining walls below pavement; the canopy is glazing
            // above the fixed exterior stone curb, not a second hallway.
            const cap=f.door[1]+.34
            q.quad(p(s,d,y),p(t,d,v),p(t,d,cap),p(s,d,cap),0xa8a298,[.57,.57,.95,.95])
          }
          q.quad(p(s,d-k*.038,y+.928),p(t,d-k*.038,v+.928),
            p(t,d-k*.038,v+.974),p(s,d-k*.038,y+.974),0xd1c9b5)
        }
        if(!upper&&i===2&&j%6===3){
          const lamp=(d:number,x:number,h:number)=>p(d,x,h+level(d))
          q.quad(lamp(s,-.12,3.128),lamp(t+.56,-.12,3.128),lamp(t+.56,.12,3.128),lamp(s,.12,3.128),white)
        }
      }
    }
  }
  render(fUpper,fUpY,.74,.60,f.half,f.stepCount,true)
  render(fWest,fLowY,1.29,.55,1.25,westTreads,false)
}

function walls(q:Batch,fine:boolean,rooms:readonly Bay[],opintoputki=false,fennia=false){
  for(const bay of rooms){
    if(bay.kind==='apron'||bay.kind==='f-upper')continue
    const orientationSign=orientation(bay.ring)
    for(const [i,a] of bay.ring.entries()){
      const b=bay.ring[(i+1)%bay.ring.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)
      if(bay.kind==='bank'&&(i===1||i===3)||bay.kind==='landing'&&i===3)continue
      if(bay.kind==='ramp'&&(i===1||i===3)||bay.kind==='landing'&&i===1||
          bay===aPassage[1]&&i===3||(bay.kind==='kaisa-stairs'||bay.kind==='f-west')&&(i===1||i===3))continue
      const n=Math.ceil(len/(fine?.29:.43))
      for(let j=0;j<n;j++){
        const u=mix(a,b,j/n),v=mix(a,b,(j+1)/n),m=mix(u,v,.5)
        const p:XY=[m[0]+.15*dz*orientationSign/len,m[1]-.15*dx*orientationSign/len]
        if(opintoputki&&bay===aPassage[5]&&i===0&&opintoputkiHallAperture(m))continue
        if(fennia&&bay.kind==='hall'&&i===17&&fenniaHallAperture(m))continue
        const level=bay.height(m)
        if(bay.kind==='hall'&&(i===8||i===9||i===10))continue
        const near=rooms.find(o=>o!==bay&&o.kind!=='apron'&&Math.abs(o.height(p)-level)<
          (bay===fRooms[4]&&o===fRooms[3] ? .91 : .306)&&matching(o,p))
        const h=(a:XY,d:number)=>lift(a,bay.height(a)+d)
        const span=(lo:number,hi:number,c:number,l?:number[])=>q.quad(h(u,lo),h(v,lo),h(v,hi),h(u,hi),c,l)
        if(near){
          const margin=near.head+near.height(p)-level
          if(margin<bay.head-.085)span(Math.max(minCeiling,margin-.04),bay.head,0xb6b1a7)
          continue
        }
        if(bay.kind==='hall'){
          // Varied actual retail front: glazed runs, warm accent ribbon,
          // solid returns, and feet behind the public circulation line.
          const shop=(i===2||i===5||i===6||i===12||i===13)
          const ribbon=i===5?0xecb554:i===6?0xb24666:0x858775
          span(0,.138,ink)
          span(.138,2.41,shop?0x657270:0xb5aea1,shop?[.69,.69,1.03,1.03]:[.72,.72,.99,.99])
          span(2.41,2.64,shop?ribbon:0xb4ad9d)
          span(2.64,bay.head,0xbeb7ab)
          if(shop){

            if(j%4===0)q.quad(h(u,.14),h(mix(u,v,.16),.14),h(mix(u,v,.16),2.43),h(u,2.43),0xa5a5a0)
            if(i===5&&j%5<4){
              const inward=(p:XY):XY=>[p[0]-.014*dz*orientationSign/len,p[1]+.014*dx*orientationSign/len]
              const l=inward(u),r=inward(v)
              for(const [a,b,c] of [[.38,.43,0xb29a77],[.95,1.032,0xbbab8b],[1.46,1.535,0xd5bf9a]])
                q.quad(h(l,a),h(r,a),h(r,b),h(l,b),c)
            }
          }
        }else{
          span(0,.146,ink)
          span(.146,2.54,bay.kind==='bank'?0x777a75:bay.kind==='kaisa'?0xa79583:bay.kind==='kaisa-stairs'?0x6e807c:grey,[.69,.69,.95,.95])
          span(2.54,bay.head,0xacaa9c)

        }
      }
    }
  }
}
function universitySigns(group:Group,kaisa:boolean,vuori:boolean){
  const board=(centre:Point,bearing:number,width:number,tall:number,paint:(ctx:CanvasRenderingContext2D)=>void,single=false)=>{
    if(typeof document==='undefined')return ()=>{}
    const canvas=document.createElement('canvas')
    canvas.height=160;canvas.width=Math.round(160*width/tall)
    const ctx=canvas.getContext('2d')!
    ctx.scale(canvas.width/1080,1);paint(ctx)
    const tx=new CanvasTexture(canvas)
    tx.colorSpace=SRGBColorSpace;tx.anisotropy=4
    const batch=new Batch(p=>p,tx),sn=Math.sin(bearing),cs=Math.cos(bearing)
    const at=(w:number,h:number):Point=>[centre[0]+w*cs+sn*.008,centre[1]+h,centre[2]+w*sn-cs*.008]
    batch.quad(at(width/2,0),at(-width/2,0),at(-width/2,tall),at(width/2,tall),0xffffff)
    const done=batch.finish(group),face=group.children.at(-1)
    if(single&&face instanceof Mesh)face.material.side=FrontSide
    return ()=>{done();tx.dispose()}
  }
  const band=(g:CanvasRenderingContext2D,subtitle:string,dark:boolean)=>{
    g.fillStyle='#292927';g.fillRect(0,0,1080,160)
    g.fillStyle=dark?'#bc2e1f':'#ca3420';g.fillRect(7,6,1066,76)
    g.fillStyle='#eeede6';g.fillRect(7,82,1066,72)
    g.fillStyle='#fffdf5';g.font='600 62px sans-serif'
    g.fillText('M  Helsingin yliopisto',30,62,1030)
    g.fillStyle='#21373e';g.font='600 49px sans-serif';g.fillText(subtitle,35,134,997)
  }
  const [x,y,z]=B,signs=[
    board([x,y+2.25,z],Math.PI,2.26,.49,g=>band(g,'B   Vilhonkatu · Vilhelmsgatan',false)),
    board([90.52,levels.hall+2.61,-206.66],2.69,5.32,.39,g=>band(g,'↓    Laiturit  ·  Plattformar',true)),
    board([90.46,levels.hall+2.61,-206.61],2.69-Math.PI,5.32,.39,g=>band(g,'↑   Kaisaniemenkatu                Vilhonkatu B  →',true)),
  ]
  if(kaisa){
    signs.push(board([a.comb[0]-.73,a.comb[1]+2.37,a.comb[2]+.72],
      -.05,1.98,.37,g=>band(g,'↓   Laiturit  ·  Plattformar',true)))
    signs.push(board([a.foot[0]-.026,a.foot[1]+2.31,a.foot[2]-.89],
      Math.PI,1.91,.37,g=>band(g,'↑   A Kaisaniemenkatu',true)))
  }
  if(vuori){
    signs.push(board([f.door[0],f.door[1]+1.98,f.door[2]+.094],universityFBearing,2.53,.48,
      g=>band(g,'F   Vuorikatu · Berggatan',false),true))
    signs.push(board([f.intermediate[0]-.325,f.intermediate[1]+2.38,f.intermediate[2]+.17],
      -.05,1.94,.37,g=>band(g,'F   Vuorikatu · Berggatan  ↑',true),true))
  }
  return ()=>signs.forEach(d=>d())
}

export const universityDWalk=[...opintoputkiWalk,...universityAWalk.slice(8)] satisfies Point[]

export const universityEWalk=[...universityEastHallWalk,...universityBWalk.slice(7)] satisfies Point[]

export const universityCWalk=[...fenniaRouteC,...universityAWalk.slice(11)] satisfies Point[]
export const universityGWalk=[...fenniaRouteG,...universityAWalk.slice(11)] satisfies Point[]

export function createUniversityPublicGeometry(quality:'high'|'light',kaisa=false,vuori=false,opintoputki=false,kaisaniemenkatu=false,fennia=false){
  const group=new Group(),q=new Batch(p=>p),stone=stoneBatch(),fine=quality==='high'
  group.name='Helsingin yliopisto • shared hall'
  const rooms=[...bays,...kaisa?aPassage:[],...kaisa&&vuori?fRooms:[]]
  for(const bay of rooms){
    if(!['bank','kaisa-stairs','f-upper','f-west'].includes(bay.kind))fill(stone.batch,bay.ring,bay.height,0xffffff,bay.cornerLevels)
    if(bay.head)fill(q,bay.ring,p=>bay.height(p)+bay.head,bay.kind==='bank'?0x747a72:0xc8bfb0,bay.cornerLevels?.map(y=>y+bay.head))
  }
  // The ticket-hall ceiling remains above the open bank throat. The
  // sloping well lining alone leaves a view through the missing soffit.
  fill(q,rect(bankPath,0,23,-bank.half-.012,bank.liftEdge+.012),flat(hallCeiling),0xc7c2b7)
  entryLighting(q,kaisa)
  if(kaisa)stepKaisa(q)
  if(kaisa&&vuori)stepVuorikatu(q)
  floorDetails(q,fine)
  lightBank(q)
  const connect=kaisa&&opintoputki
  walls(q,fine,rooms,connect,fennia)
  const ground=q.finish(group),tiles=stone.seal(group,stone.batch)
  // D's signs are not collidable. As with A/B/F, insert the solid scope
  // before building the shared collision index rather than a second room.
  const d=connect?createOpintoputki(quality):undefined
  if(d)group.add(d.group)
  const e=kaisaniemenkatu?appendUniversityEast(group,quality):undefined
  const cg=fennia?appendFennia(group,quality):undefined
  const mesh=eastMeshProbe(group)
  d?.addSigns();e?.addSigns();cg?.addSigns()
  const signage=universitySigns(group,kaisa,vuori)
  const canopy=kaisa&&vuori?universityFPavilion(group,fine):()=>{}
  const ramps=passageEscalators(group,[belt],quality)
  const cars=[1.73,3.75].map((v,i)=>bankLift(belt,v+1.44,{name:'Helsingin yliopisto '+(i+1),
    hint:'Helsingin yliopisto · Hissi '+(i+1),upper:'Lippuhalli · Biljetthall'}))
  group.add(...cars.map(c=>c.group))
  const support:StationContact['floor']=(p,x,z)=>{
    const y=p[1],t:XY=[x,z]
    if(inPassage(belt,t)){
      const h=passageFloor(belt,t)
      if(h!==undefined&&Math.abs(h-y)<.205)return h
    }
    for(const car of cars){
      const h=car.contact.floor(p,x,z)
      if(h!==undefined)return h
    }
    const u=landingPath.along([x,z])
    const [a,,b]=landingPath.point(u)
    if(u>=landingPath.run+1.85&&u<=landingPath.run+2.10&&Math.hypot(x-a,z-b)<apronR&&Math.abs(y-levels.platform)<.03)
      return levels.platform
  }
  const main:StationContact={
    floor:(from,x,z)=>support(from,x,z)??mesh.contact(from,x,z,support),
    obstructed:mesh.body,
    carry:([x,y,z])=>inPassage(belt,[x,z])&&Math.abs(y-bankY(bankPath.along([x,z])))<.22?
      passageCarry(belt,[x,z]):undefined,
  }
  const contact=cars.reduce((active,c)=>joinStationContact(c.contact,active),main)
  const contains=([x,y,z]:Point)=>cars.some(c=>c.contains([x,y,z]))||
    rooms.some(o=>Math.abs(o.height([x,z])-y)<.311&&(o.kind==='bank'?inPassage(belt,[x,z]):matching(o,[x,z])))||
    connect&&opintoputkiContains([x,y,z])||kaisaniemenkatu&&universityEastContains([x,y,z])||fennia&&fenniaContains([x,y,z])
  return {group,contact,contains,mesh,update:ramps.update,dispose(){
    ground();tiles();signage();canopy();d?.dispose();e?.dispose();cg?.dispose()
    ramps.dispose()
    for(const car of cars)car.dispose()
  }}
}
