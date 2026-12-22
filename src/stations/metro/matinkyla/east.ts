import {Group} from 'three'
import {stationInterior} from '../../parts/access/street-portal.js'
import {orientedLift} from '../../parts/access/lift-car.js'
import {escalatorHeight,escalatorSpeed} from '../../parts/escalator/index.js'
import type {MappedStationWalk} from '../../../travel/metro/journey.js'
import type {Entrance,Point} from '../../parts/platforms/frame.js'
import {hallContact,insideFloor,type HallFloor} from '../west/contact.js'
import {eastView} from './east-view.js'

// Rounded frame at crossway 5396172664. u points east, v towards Suomenlahdentie.
const c=Math.cos(Math.PI/8),s=Math.sin(Math.PI/8)
export function eastWorld([u,y,v]:Point):Point{
  return [-11466.2+c*u+s*v,y,1097.5-s*u+c*v]
}
function plan(x:number,z:number):[number,number]{
  const a=x+11466.2,b=z-1097.5
  return [a*c-b*s,a*s+b*c]
}
const edge=(v:number)=>1.70262+(v+6.19132)*(2.89229-1.70262)/(7.79932+6.19132)
const platform=-20,turn=-1.5,hall=8.53,bridge=12.92
export const eastBanks=[
  {u:9.6,v:3,north:false,run:40.7,low:platform,high:turn,lanes:3},
  {u:53.2,v:-3.55,north:true,run:22.85,low:turn,high:hall,lanes:3},
  {u:51.8,v:-66.5,north:false,run:10.1,low:hall,high:bridge,lanes:2},
]
export const eastCars=[
  {u:46.7,v:-3.6,low:platform,high:hall},
  {u:46.7,v:-1.3,low:platform,high:hall},
  {u:57.5,v:-71.3,low:hall,high:bridge},
]

type XZ=[number,number]
function threshold(label:'A'|'B'|'C',id:string,x:number,y:number,z:number,index:number,a:XZ,b:XZ,half=1.65){
  const bearing=Math.atan2(b[1]-a[1],b[0]-a[0])
  const dx=Math.cos(bearing),dz=Math.sin(bearing)
  function at(side:number,out=0):XZ{
    return [x+side*dx+out*dz,z+side*dz-out*dx]
  }
  const [px,pz]=at(0,.5)
  const entrance:Entrance={id,label,x,y,z,landing:eastWorld([0,platform,0])}
  const point={station:'2000106',entrance:id,label,x:px,y,z:pz,bearing,key:'15-0'}
  return {entrance,point,half,index,a,b,at,local:(side:number,out=0)=>plan(...at(side,out))}
}

// OSM door centres and the edges of the packed Iso Omena footprint.
const A=threshold('A','n4104714521',-11433.003,hall,1076.267,57,[-11427.17,1072.56],[-11434.19,1077.02],1.2)
const B=threshold('B','n4104714522',-11434.367,bridge,1006.526,47,[-11446,992.39],[-11428.96,1013.1])
const C=threshold('C','n4104715568',-11556.279,hall,1054.7,72,[-11556.35,1059.23],[-11556.21,1050.33])
// Way 410205609 passes under Suomenlahdentie. Hand off at 4120557597,
// after the covered path has cleared the steep edge of the packed deck.
export const underpass=[
  {u:38.8,v:-5,y:hall,half:1.55},
  {u:37.72,v:12.05,y:7.57,half:2.45},
  {u:37.62,v:22.62,y:6.97,half:2.45},
  {u:37.74,v:25.84,y:6.79,half:2.45},
]
const end=underpass.at(-1)!
const [x,y,z]=eastWorld([end.u,end.y,end.v])
export const eastDoors=[{...A,point:{...A.point,x,y,z,bearing:7*Math.PI/8}},B,C]

function lowerPath(u:number,v:number){
  for(let i=1;i<underpass.length;i++){
    const a=underpass[i-1],b=underpass[i]
    if(v<a.v||v>b.v+(b===end ? .6:0))continue
    const t=Math.min(1,(v-a.v)/(b.v-a.v))
    if(Math.abs(u-a.u-t*(b.u-a.u))<a.half+t*(b.half-a.half)-.3)return a.y+t*(b.y-a.y)
  }
}

const mouth=({local,half}:typeof B)=>[local(-half),local(-half,1.1),local(half,1.1),local(half)]

export const eastFloors:HallFloor[]=[
  {y:platform,plan:[[edge(-4.75),-4.75],[45.55,-4.75],[45.55,-.15],[9.6,-.15],
    [9.6,.2],[9.6,5.8],[edge(5.8),5.8]],open:[1,4,6]},
  {y:turn,plan:[[50.3,-3.55],[50.4,-3.55],[56,-3.55],[56,5.8],[50.3,5.8],[50.3,.2]],open:[1,4]},
  {y:hall,plan:[
    [47.85,-.15],[47.85,-4.75],[47.85,-36],[42,-36],[42,-7.55],A.local(-1.2),[40.35,-5],[37.25,-5],A.local(1.2),[37.34,-8.12],[36.6,-9],
    [36.6,-40],[45,-46],[43,-63.5],[-44.5,-63.5],C.local(-2.35),...mouth(C),C.local(2.35),
    [-44,-69],[42,-69],[44,-73.5],[56.35,-73.5],[56.35,-72.45],[56.35,-70.15],
    [56.35,-68.4],[51.8,-68.4],[51.8,-64.6],[50,-64.6],[52,-46],[56,-41],
    [56,-26.4],[50.4,-26.4],[50.4,-.15],
  ],open:[0,6,17,25,28,33]},
  {y:bridge,plan:[[58.65,-72.45],[58.65,-74],B.local(-2.15),...mouth(B),B.local(7.6),[61.9,-64.6],
    [61.9,-68.4],[58.65,-68.4],[58.65,-70.15]],open:[4,8,11]},
]

function belt(u:number,v:number,y:number){
  for(const {u:x,v:z,north,run,low,high,lanes} of eastBanks){
    const along=north?z-v:u-x,across=north?u-x:v-z
    if(along<0||along>run)continue
    const lane=Math.round(across/1.8+(lanes-1)/2)
    if(lane<0||lane>=lanes||Math.abs(across-(lane-(lanes-1)/2)*1.8)>.5)continue
    const height=low+escalatorHeight(along,run,high-low)
    if(Math.abs(y-height)>.18)continue
    const speed=(lane===0?-1:1)*escalatorSpeed(run,high-low)
    return {height,x:(north?-s:c)*speed,z:(north?-c:-s)*speed}
  }
}

export function eastHall(quality:'light'|'high',defer=false){
  const origin=eastWorld([0,0,0])
  const view=stationInterior(origin,defer,function*(host){
    const hall=yield* eastView(quality,eastFloors,eastBanks,eastCars,eastDoors,underpass)
    hall.group.position.set(...origin)
    hall.group.rotation.y=Math.PI/8
    host.add(hall.group)
    return hall
  })
  const group=new Group()
  const lifts=eastCars.map(({u,v,low,high})=>{
    const [x,,z]=eastWorld([u,0,v])
    return orientedLift({cx:0,cz:0,width:1.04,depth:1.15,door:.77,upperSide:1,
      levels:[high,low],travel:low===hall?4:18,atBottom:true,glazed:true,
      name:'Matinkylä · Mattby',cab:'Hissi · Hiss',
      destinations:low===hall?['B · Piispansilta · Biskopsbron','Bussiterminaali · Bussterminal']:
        ['Lippuhalli · Biljetthall','Metro']},[x,z],[c,-s])
  })
  group.add(view.group,...lifts.map(l=>l.group))
  function surface([,y]:Point,x:number,z:number){
    const [u,v]=plan(x,z)
    const lane=belt(u,v,y)
    if(lane)return lane.height
    const path=lowerPath(u,v)
    if(path!==undefined&&Math.abs(path-y)<.15)return path
    if(Math.abs(y-platform)<.15&&u<=edge(v)+.01&&u>edge(v)-.85&&v> -4.51&&v<5.56)return platform
    return eastFloors.find(f=>Math.abs(f.y-y)<.15&&insideFloor(f,u,v))?.y
  }
  function contains(p:Point){
    return lifts.some(l=>l.contains(p))||surface(p,p[0],p[2])!==undefined
  }
  const walk:MappedStationWalk={contains,contact:hallContact(lifts,contains,
    surface,([x,y,z])=>{
      const [u,v]=plan(x,z)
      return belt(u,v,y)
    })}
  return {station:'2000106',group,walk,residency:view.residency,update:view.update,
    dispose(){group.removeFromParent();view.dispose();for(const lift of lifts)lift.dispose()}}
}
