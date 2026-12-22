import {CanvasTexture,Group,Mesh,MeshBasicMaterial,ShapeUtils,SRGBColorSpace,Vector2} from 'three'
import {createLiftCar} from '../../parts/access/lift-car.js'
import {joinStationContact} from '../../parts/access/street-portal.js'
import {eastMeshProbe} from '../admission/mesh-probe.js'
import {Batch,type Point} from '../../parts/platforms/frame.js'
import type {StationContact} from '../../parts/access/walk-surface.js'
import {lasipalatsiDJoinFoot,lasipalatsiDSeam} from './lasipalatsi-access.js'

type XZ=readonly [number,number]
const plus=(p:Point,y:number):Point=>[p[0],p[1]+y,p[2]]
const lerp=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
const norm=(x:number,z:number):XZ=>{const a=Math.hypot(x,z);return [x/a,z/a]}
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const floor0=(x:number,z:number)=>8.273+.0292*(x+457.46)+.066*(z-9.15)
const floor1=2.56,H=2.65
// Shell footprint b784838 and roof 11.95m from the same published city pack
// that provides apron heights; separate adjacent b831677 is NOT touched.
export const simonkatuDCanopy='b784838'
const shell:readonly Point[]=[[-458.33,0,9.47],[-451.73,0,4.59],[-448.87,0,8.47],[-455.47,0,13.34]]
interface Threshold {id:string;point:Point;outward:XZ;halfWidth:number;edge:number}
// OSM n4642650077/n296044102 are distinct sliding STREETSIDE leaves.
// The two perpendicular shell sides, not averaged or moved to Forum.
function threshold(id:string,x:number,z:number,edge:number,halfWidth:number):Threshold{
  const a=shell[edge],b=shell[(edge+1)%4],[u,v]=norm(b[0]-a[0],b[2]-a[2])
  return {id,point:[x,floor0(x,z),z],outward:[v,-u],halfWidth,edge}
}
export const simonkatuDEntrances={
  north:threshold('n4642650077',-457.46,9.15,0,.93),
  west:threshold('n296044102',-456.17,12.65,3,.88),
} as const
const doors=Object.values(simonkatuDEntrances)
export function simonkatuDApron(e:Threshold,o=.93,lateral=0):Point{
  const [x,y,z]=e.point,[u,v]=e.outward
  const grade=e.edge===0?-.06:.05
  return [x+u*o-v*lateral,y+o*grade,z+v*o+u*lateral]
}
const bottom:Point=[-445.63,floor1,4.56],top:Point=[-455.0,floor0(-455,11.74),11.74]
const [tx,tz]=norm(top[0]-bottom[0],top[2]-bottom[2]),run=distance(top,bottom),rise=top[1]-bottom[1],half=1.08
const at=(s:number,y:number,d:number):Point=>[bottom[0]+s*tx-d*tz,y,bottom[2]+s*tz+d*tx]
function flight([x,,z]:Point):XZ{
  const a=x-bottom[0],b=z-bottom[2]
  return [a*tx+b*tz,-a*tz+b*tx]
}
export const simonkatuDLift={way:'w470014072',upper:[-452.75,floor0(-452.75,7.27),7.27] as Point,
  lower:[-450.88,floor1,5.83] as Point}
const carS=6.12,carD=2.19,carDepth=1.18,carWidth=.87
const carLocal=(p:Point):Point=>{
  const [s,d]=flight(p)
  return [carD-d,p[1],s-carS]
}
const [J0,J1,J2]=lasipalatsiDSeam
const lowerA=at(0,floor1,-half),lowerB=at(0,floor1,half)
const bendA:Point=[-440.84,floor1,2.45],bendB:Point=[-441.51,floor1,-.31]
const leg:Point[]=[lowerA,lowerB,bendB,bendA]
const hall:Point[]=[bendB,[-429.7,2.54,-.88],J0,J1,J2,[-428.6,2.55,3.18],bendA]
const liftJoinA:Point=lerp(lowerB,bendB,.02),liftJoinB:Point=lerp(lowerB,bendB,.50)
const liftBend:Point=[-446.91,floor1,2.83]
const lowerLift:Point[]=[liftJoinA,liftJoinB,[-446.18,floor1,1.11],[-450.25,floor1,4.22],
  at(carS-carDepth,floor1,carD+.96),at(carS-carDepth,floor1,carD-.96),[-447.38,floor1,4.06],liftBend]

const HALLS=[leg,hall,lowerLift]
const polyIn=(p:readonly Point[],x:number,z:number)=>{
  let state=false
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,,b]=p[i],[c,,d]=p[j]
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)state=!state
  }
  return state
}
function clip(poly:readonly Point[],dist:(p:Point)=>number){
  const out:Point[]=[]
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],da=dist(a),db=dist(b)
    if(da>=0)out.push(a)
    if((da>=0)!==(db>=0))out.push(lerp(a,b,da/(da-db)))
  }
  return out
}
const raised=shell.map(([x,,z]):Point=>[x,floor0(x,z),z])
const d=(p:Point)=>flight(p)[1],s=(p:Point)=>flight(p)[0]
const mids=clip(clip(raised,p=>half-d(p)),p=>half+d(p))
const upperWing=clip(raised,p=>d(p)-half)
const upperFloors=[
  clip(upperWing,p=>s(p)-carS-carDepth),clip(upperWing,p=>carS-carDepth-s(p)),
  ...[-1,1].map(k=>clip(clip(clip(upperWing,p=>k*(d(p)-carD)-carWidth),p=>s(p)-carS+carDepth),p=>carS+carDepth-s(p))),clip(raised,p=>-half-d(p)),clip(mids,p=>s(p)-run),
]
// The exact packed terrain can only be trimmed under the closed footprint
// owned by the narrow physical well, never the surrounding roads.
export function simonkatuDTerrainCut(x?:number,z?:number,w=0){
  if(x!==undefined&&z!==undefined&&(x>-446||x+w<-458||z>14||z+w<5.5))return ''
  const inside=shell.map((a,i)=>{
    const b=shell[(i+1)%shell.length],u=b[0]-a[0],v=b[2]-a[2]
    return `dot(worldPos.xz-vec2(${a[0]},${a[2]}),vec2(${-v},${u}))>0.`
  }).join("&&")
  return `{vec2 a=worldPos.xz-vec2(${bottom[0]},${bottom[2]});float j=dot(a,vec2(${tx},${tz}));float h=dot(a,vec2(${-tz},${tx}));if((j>4.65&&j<${run-.018}&&abs(h)<${half-.014}||abs(j-${carS})<${carDepth}&&abs(h-${carD})<${carWidth})&&${inside})discard;}`
}
const inward=(e:Threshold,[x,,z]:Point)=>-(x-e.point[0])*e.outward[0]-(z-e.point[2])*e.outward[1]
export function simonkatuDContains(p:Point){
  const [x,y,z]=p,[a,b]=flight(p)
  if(Math.abs(a-carS)<=carDepth+.02&&Math.abs(b-carD)<=carWidth+.02&&y>=floor1-.18&&y<=simonkatuDLift.upper[1]+.18)return true
  if(a>=-.018&&a<=run+.018&&Math.abs(b)<half+.02&&Math.abs(y-(floor1+rise*a/run))<.33)return true
  if(Math.abs(y-floor1)<.35&&(HALLS.some(q=>polyIn(q,x,z))||lasipalatsiDJoinFoot(x,z)!==undefined))return true
  return Math.abs(y-floor0(x,z))<.31&&(upperFloors.some(q=>polyIn(q,x,z))||
    doors.some(e=>Math.abs(inward(e,p))<.49&&Math.abs((x-e.point[0])*-e.outward[1]+(z-e.point[2])*e.outward[0])<e.halfWidth))
}
export const simonkatuDRoute={
  fromNorth:[[-456.62,8.36,10.27],[-455.87,8.44,11.27],[-455.61,8.48,12.07]] as Point[],
  fromWest:[[-455.78,8.54,12.35],[-455.61,8.48,12.07]] as Point[],
  stair:[top,bottom] as Point[],
  toF:[[-440.43,2.56,.90],[-427.9,2.54,.94],[-422.0,2.53,1.87],[-419.33,2.53,1.36],
    [-417.16,2.54,.7],[-413.84,2.55,.53]] as Point[],
}
function label(g:Group,at:(u:number,v:number)=>Point,short:string,main:string,sub:string){
  if(typeof document==='undefined')return
  const c=document.createElement('canvas');c.width=640;c.height=100
  const p=c.getContext('2d')
  if(!p)return
  p.fillStyle='#a73624';p.fillRect(0,0,640,100);p.fillStyle='#2e577d';p.fillRect(544,0,96,100)
  p.fillStyle='#fff8e8';p.font='700 44px sans-serif';p.fillText('M',23,64);p.fillText(short,573,64)
  p.font='600 31px sans-serif';p.fillText(main,95,41)
  p.font='500 22px sans-serif';p.fillText(sub,95,73)
  const map=new CanvasTexture(c);map.colorSpace=SRGBColorSpace
  const batch=new Batch(x=>x,map);batch.quad(at(0,0),at(1,0),at(1,1),at(0,1),0xffffff)
  const dispose=batch.finish(g);return ()=>{dispose();map.dispose()}
}
export function createSimonkatuDAccess(){
  const group=new Group(),stone=new Batch(p=>p),glass=new Batch(p=>p)
  group.name='Rautatientori · Simonkatu D (two leaves, one stair & vestibule)'
  const terrazzo=0xbcb7aa,rock=0x4d5049,ivory=0xcac7b9,green=0x277758,bronze=0x4b4640,
    silver=0x929b95,line=0xded6bd,upper=0xb5aea2
  const fill=(poly:readonly Point[],b:Batch,c:number,height=0)=>{
    if(poly.length<3)return
    for(const [a,d,e] of ShapeUtils.triangulateShape(poly.map(([x,,z])=>new Vector2(x,z)),[])){
      const p=plus(poly[a],height),q=plus(poly[d],height),r=plus(poly[e],height)
      b.quad(p,q,r,r,c)
    }
  }
  function band(a:Point,b:Point,p:number,q:number,c:number,m=stone){
    m.quad(plus(a,p),plus(b,p),plus(b,q),plus(a,q),c,[.74,.81,1,.94])
  }
  function corridorWall(a:Point,b:Point,k:number) {
    band(a,b,-.09,.14,rock);band(a,b,.14,2.05,k);band(a,b,2.05,H,ivory)
    const n=Math.floor(distance(a,b)/2.05)
    if(n<2)return
    for(let j=1;j<n;j++){
      const t=j/n,one=lerp(a,b,t-.022/distance(a,b)),two=lerp(a,b,t+.022/distance(a,b))
      const [u,v]=norm(b[0]-a[0],b[2]-a[2])
      const forward=(p:Point,sign:number):Point=>[p[0]-v*sign*.005,p[1],p[2]+u*sign*.005]
      for(const sign of [-1,1])band(forward(one,sign),forward(two,sign),.15,2.04,0x646762)
    }
  }
  for(const [i,h] of HALLS.entries()){
    fill(h,stone,terrazzo);fill(h,stone,ivory,H)
    for(let k=0;k<h.length;k++){
      const a=h[k],b=h[(k+1)%h.length]
      if(i===0&&(k===0||k===2)||i===1&&(k===2||k===3||k===6)||i===2&&k===0)continue
      if(i===0&&k===1){
        corridorWall(a,liftJoinA,rock);corridorWall(liftJoinB,b,rock);continue
      }
      if(i===2&&k===4)continue
      corridorWall(a,b,i===1&&k>=4?0x748477:rock)
    }
  }
  // Contrast in the real 2019 walkthrough: green column casings, ivory
  // panels, low linear lights and gray terrazzo stripe, not a tiled tube.
  for(const [x,z] of [[-439.12,1.79],[-433.82,2.07],[-429.63,2.35]] as const){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,b=(i+1)*Math.PI/6
      const p:Point=[x+.19*Math.cos(a),floor1,z+.19*Math.sin(a)],
        q:Point=[x+.19*Math.cos(b),floor1,z+.19*Math.sin(b)]
      band(p,q,0,.15,silver);band(p,q,.15,1.87,green);band(p,q,1.87,H,ivory)
    }
  }
  for(let x=-440;x<=-425;x+=1.9){
    const z=x<-434?.50:.97,p:Point=[x,floor1+H-.044,z-.46]
    stone.quad(p,[x+.055,p[1],z-.46],[x+.055,p[1],z+.46],[x,p[1],z+.46],line)
  }
  // A matte gray inlay in the public way, inferred from the municipal
  // photographs. Deliberately flush and no additional locomotion surface.
  const stripe=new Batch(p=>p)
  for(let x=-439;x< -429;x+=.5){
    const center=(q:number)=>1.04-.008*(q+435)*(q+435)
    const y=floor1+.005,z=center(x),b=center(x+.5)
    stripe.quad([x,y,z-.19],[x+.5,y,b-.19],[x+.5,y,b+.19],[x,y,z+.19],0xa4aaa4)
  }

  const N=Math.ceil(rise/.174),step=run/N,h=rise/N
  for(let i=0;i<N;i++){
    const a=i*step,b=(i+1)*step,y=floor1+(i+1)*h,prev=y-h
    stone.quad(at(a,y,-half),at(b,y,-half),at(b,y,half),at(a,y,half),upper)
    stone.quad(at(a,prev,-half),at(a,prev,half),at(a,y,half),at(a,y,-half),0x797164)
    stone.quad(at(a,y+.001,-half),at(a+.037,y+.001,-half),at(a+.037,y+.001,half),at(a,y+.001,half),rock)
  }
  // The upper side of the stair is a low guard inside the glazed pavilion,
  // not a full-height wall cutting across the front. Below the exterior
  // apron, the same well stays enclosed up to street datum.
  const cap=4.65
  for(const k of [-1,1]){
    const rim=k*half,a=at(0,floor1,rim),b=at(run,top[1],rim),mid=at(cap,floor1+rise*cap/run,rim)
    corridorWall(a,mid,0x827f75)
    const m=at(cap,0,rim),q=at(run,0,rim),level=(p:Point)=>floor0(p[0],p[2])
    stone.quad(plus(mid,-.09),plus(b,-.09),plus(q,level(q)+.44),plus(m,level(m)+.44),0x77766d,[.58,.69,1,.95])
    const upperRail=(p:Point):Point=>plus(p,level(p)+.44)
    band(upperRail(m),upperRail(q),0,.046,bronze)
    band(at(.004,floor1,k*(half-.064)),at(run,top[1],k*(half-.064)),.89,.952,silver)
  }
  // The stairs emerge inside the real pavilion. Only the first 4.65m
  // remain behind the tunnel soffit; the bounded cut never extends onto Simonkatu.
  stone.quad(at(0,floor1+H,-half),at(cap,floor1+rise*cap/run+H,-half),
    at(cap,floor1+rise*cap/run+H,half),at(0,floor1+H,half),ivory)
  const front=at(cap,0,-half),back=at(cap,0,half),soffit=floor1+rise*cap/run+H
  stone.quad(plus(front,soffit),plus(back,soffit),plus(back,Math.max(soffit+.32,floor0(back[0],back[2]))),
    plus(front,Math.max(soffit+.32,floor0(front[0],front[2]))),rock)
  for(const p of upperFloors)fill(p,stone,terrazzo)
  fill(shell,stone,bronze,11.95);fill(shell,stone,ivory,11.72)
  for(let i=0;i<shell.length;i++){
    const a=raised[i],b=raised[(i+1)%4],door=doors.find(e=>e.edge===i)
    const [u,v]=norm(b[0]-a[0],b[2]-a[2]),L=distance(a,b)
    const q=(s:number):Point=>lerp(a,b,s/L)
    const D=door?(door.point[0]-a[0])*u+(door.point[2]-a[2])*v:0
    const spans=door?[[0,Math.max(0,D-door.halfWidth)],[Math.min(L,D+door.halfWidth),L]]:[[0,L]]
    for(const [k,g] of spans){
      if(g-k<.004)continue
      const n=Math.max(1,Math.ceil((g-k)/1.44))
      for(let t=0;t<n;t++){
        const p=q(k+(g-k)*t/n),r=q(k+(g-k)*(t+1)/n)
        band(p,r,-.1,.38,rock);band(p,r,.38,2.39,0x87a0a1,glass)
        const gap=.035/distance(p,r);band(p,lerp(p,r,gap),.35,2.47,bronze)
      }
    }
    const fascia=(p:Point):Point=>[p[0],11.95,p[2]]
    stone.quad(plus(a,2.43),plus(b,2.43),fascia(b),fascia(a),bronze)
    if(door){
      const wall=q(D),start=q(Math.max(0,D-door.halfWidth)),end=q(Math.min(L,D+door.halfWidth))
      const o=door.outward
      const align=(p:Point,y:number):Point=>{
        const X=p[0]+o[0]*.98,Z=p[2]+o[1]*.98
        return [X,floor0(X,Z)+y,Z]
      }
      stone.quad(start,end,align(end,0),align(start,0),terrazzo)
      const prefix=door.edge===0?1:-1
      for(const k of [-1,1]){
        const b=prefix*k<0?start:end,edge=lerp(b,wall,.028)
        band(b,edge,-.01,2.47,silver)
      }
    }
  }
  const done=[stone.finish(group),glass.finish(group)]
  const glazing=(group.children[1] as Mesh).material as MeshBasicMaterial
  glazing.transparent=true;glazing.opacity=.34;glazing.depthWrite=false
  const probe=eastMeshProbe(group)
  const lift=createLiftCar({cx:0,cz:0,depth:carDepth,width:carWidth,door:.56,upperSide:1,
    levels:[simonkatuDLift.upper[1],floor1],travel:5.74,name:'Simonkatu D · Hissi',cab:'D · Hiss',
    destinations:['Simonkatu · Simonsgatan','Forum']})
  lift.group.position.set(...at(carS,0,carD))
  lift.group.rotation.y=Math.atan2(tx,tz)
  group.add(lift.group)
  const car=lift.contact
  const ride:StationContact={
    floor(from,x,z){
      const [u,,v]=carLocal([x,from[1],z])
      return car.floor(carLocal(from),u,v)
    },
    obstructed:(p,q)=>car.obstructed(carLocal(p),carLocal(q)),
    advanceSupport:(p,dt)=>car.advanceSupport?.(carLocal(p),dt),
    interaction:(p,apply)=>car.interaction?.(carLocal(p),apply),
    ownsFloor:p=>!!car.ownsFloor?.(carLocal(p)),
    canSave:p=>!!car.canSave?.(carLocal(p)),
  }
  const contact:StationContact={
    floor(from,x,z){
      return probe.contact(from,x,z,(p,x,z)=>{
        const w=lasipalatsiDJoinFoot(x,z)
        if(w!==undefined&&Math.abs(p[1]-w)<.18)return w
        for(const e of doors){
          const off=-inward(e,[x,0,z]),d=(x-e.point[0])*-e.outward[1]+(z-e.point[2])*e.outward[0]
          if(off>.55&&off<1.37&&Math.abs(d)<e.halfWidth+.02&&Math.abs(p[1]-floor0(x,z))<.19)return floor0(x,z)
        }
      })
    },
    obstructed:(from,to)=>probe.body(from,to,false),
  }
  done.push(stripe.finish(group))
  for(const e of doors){
    const a=raised[e.edge],b=raised[(e.edge+1)%4],[x,z]=norm(b[0]-a[0],b[2]-a[2])
    const s=(e.point[0]-a[0])*x+(e.point[2]-a[2])*z
    const l=distance(a,b),start=Math.max(.045,s-.79),end=Math.min(l-.05,s+.79)
    const sign=label(group,(u,v)=>{
      const p=lerp(a,b,(end-(end-start)*u)/l)
      return [p[0]+e.outward[0]*.009,p[1]+2.52+v*.28,p[2]+e.outward[1]*.009]
    },
      'D','Rautatientori','Järnvägstorget')
    if(sign)done.push(sign)
  }
  return {group,contact:joinStationContact(ride,contact),update:lift.update,renderedFloor:probe.renderedFloor,contains:simonkatuDContains,
    dispose(){lift.dispose();done.forEach(d=>d());group.removeFromParent();group.clear()}}
}
