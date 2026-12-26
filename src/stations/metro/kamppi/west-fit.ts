import type {Point,Station} from '../../parts/platforms/frame.js'
import type {StreetThreshold} from '../../parts/access/street-portal.js'
import type {Tile} from '../../../town/ground/spatial.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'

export const kamppiArchive='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'
export const kamppiStation='1000102'
export const kamppiWestOwner='b880669'
type PlanPoint=readonly [number,number]
const x0=-871.841780,z0=147.323519
const foot=[-824.670108,-15,115.630827] as const
export const westToe=Math.hypot(foot[0]-x0,foot[2]-z0)
export const kamppiWestUpper=16.56,kamppiWestLower=foot[1]
export const westU=(foot[0]-x0)/westToe,westV=(foot[2]-z0)/westToe
export const westOffset=8.3742
export const kamppiWorld=([s,y,d]:Point):Point=>[x0+s*westU-(d+westOffset)*westV,y,z0+s*westV+(d+westOffset)*westU]
export const kamppiLocal=([x,y,z]:Point):Point=>[(x-x0)*westU+(z-z0)*westV,y,-(x-x0)*westV+(z-z0)*westU-westOffset]
const inclination=()=>{
  const length=Math.hypot(westToe,westOffset)
  const c=westToe/length,s=westOffset/length
  const apron=3.35
  const plan=(u:number,v:number):PlanPoint=>{
    const over=Math.max(0,u-length)
    const blend=Math.max(0,1-over/apron)
    return over?[westToe+over-v*s*blend,v*(1+(c-1)*blend)]:[u*c-v*s,u*s+v*c-westOffset]
  }
  const world=([u,y,v]:Point):Point=>{
    const [x,z]=plan(u,v)
    return kamppiWorld([x,y,z])
  }
  const local=(p:Point):Point=>{
    const [x,y,z]=kamppiLocal(p)
    return [x*c+(z+westOffset)*s,y,(z+westOffset)*c-x*s]
  }
  return {length,apron,plan,world,local,lane:1.78,edge:3.405,axis:[westU*c-westV*s,westV*c+westU*s] as const}
}
export const westBank=inclination()
export const kamppiWestRun=westBank.length
type Letter='A'|'B'|'C'
type Door={label:Letter;id:string;name:string;s:number;d:number;
  axis:0|1;side:-1|1;width:number;y:number;approach:number}
export const kamppiWestDoors:readonly Door[]=[
  {label:'A',id:'n14258325022',name:'Salomonkatu',s:-11.639,d:-15.346-westOffset,axis:1,side:-1,width:1.434,y:16.389,approach:2.48},
  {label:'B',id:'n14258325010',name:'Runeberginkatu',s:-36.150,d:9.116-westOffset,axis:0,side:-1,width:1.345,y:16.61,approach:1.9},
  {label:'C',id:'n14258325016',name:'Kampinkuja',s:-13.117,d:17.709-westOffset,axis:1,side:1,width:1.33,y:16.59,approach:1.9},
]
export function kamppiThreshold(d:Door):StreetThreshold{
  return {point:kamppiWorld([d.s,d.y,d.d]),halfWidth:d.width,
    outward:d.axis===0?Math.atan2(d.side*westU,-d.side*westV):Math.atan2(-d.side*westV,-d.side*westU)}
}
const [aDoor,bDoor,cDoor]=kamppiWestDoors
const curveS=-24.4,curveD=-10.8,radius=8.4
const turn=7.4,straight=turn+radius*Math.PI/2
export const blueWall=(distance:number,offset=0):PlanPoint=>{
  const angle=Math.max(0,Math.min(Math.PI/2,(distance-turn)/radius))
  return [curveS+(radius+offset)*Math.sin(angle)+Math.min(0,distance-turn),
    curveD+(radius+offset)*Math.cos(angle)-Math.max(0,distance-straight)]
}
const curve=Array.from({length:13},(_,i)=>blueWall(turn+(straight-turn)*i/12))
export const kamppiWestHall:readonly PlanPoint[]=[
  [-13.44,aDoor.d],[-9.83,aDoor.d],[-7.52,-12.16],[-4.50,-12.16],[-1.73,-12.08],westBank.plan(0,-westBank.edge),
  westBank.plan(0,westBank.edge),[-5.15,3.47],[-5.15,8.08],[-8.48,8.12],[-9.42,7.83],[-9.63,8.04],
  [-9.75,cDoor.d],[-16.65,cDoor.d],[-16.65,7.14],[-16.67,3.36],[-17.05,2.38],
  [bDoor.s,bDoor.d+1.605],[bDoor.s,bDoor.d-1.862],[-34.34,-2.4],blueWall(0),...curve,blueWall(28),
  [-16,-20.56],[-13.44,-20.56],
]
const clamp=(t:number)=>Math.max(0,Math.min(1,t))
export function kamppiHallY(s:number,d:number){
  const a=clamp((-d-12.31)/(-aDoor.d-12.31)),b=clamp((-s-18.25)/(-bDoor.s-18.25)),c=clamp((d-8.08)/(cDoor.d-8.08))
  return kamppiWestUpper+(aDoor.y-kamppiWestUpper)*a+(bDoor.y-kamppiWestUpper)*b+(cDoor.y-kamppiWestUpper)*c
}
export function kamppiInHall(s:number,d:number){
  return kamppiWestHall.reduce((inside,[x,z],i)=>{
    const [a,b]=kamppiWestHall[(i+1)%kamppiWestHall.length]
    return inside!==((z>d)!==(b>d)&&s<(a-x)*(d-z)/(b-z)+x)
  },false)
}
export function kamppiApron(d:Door){
  const remote=d.label==='A'?2.12:1.03,half=d.width-.019
  const planar=(u:number,v:number):PlanPoint=>d.axis===0?[d.s+u*d.side,d.d+v]:[d.s+v,d.d+u*d.side]
  return {d,remote,half,planar}
}
export function kamppiDoorFascia(d:Door,inward=false){
  const a=kamppiApron(d),side=(d.axis===0?d.side:-d.side)*(inward?-1:1)
  const at=inward?-.16:.044
  return [a.planar(at,side*d.width),a.planar(at,-side*d.width)] as const
}
const corners=(d:Door,inward:number,outward:number,factor=1)=>{
  const a=kamppiApron(d),half=d.width*factor
  return [a.planar(inward,-half),a.planar(outward,-half),a.planar(outward,half),a.planar(inward,half)]
}
export const busLights=[13.52,15.92] as const
export const busBank={left:-33.59,head:-29.54,toe:-16.92,right:-13.07,near:2.35,far:8.59} as const
export function kamppiAperturePrisms(withBusHall=false){
  const y=[16.245,20.575] as const
  const volumes=[kamppiWestHall,...kamppiWestDoors.map(d=>corners(d,-.17,d.label==='A'?2.19:1.08,1.014)),
    [westBank.plan(-.02,-3.41),westBank.plan(8.43,-3.41),westBank.plan(8.43,3.41),westBank.plan(-.02,3.41)]]
  const prism=(region:readonly PlanPoint[],y:readonly[number,number])=>({vertices:region.map(([s,d])=>{
    const [x,,z]=kamppiWorld([s,0,d]);return [x,z] as const
  }),y})
  const cuts=volumes.map(region=>prism(region,y))
  cuts.push(prism([[-5.17,3.54],[-2.8,3.54],[-2.8,8.03],[-5.17,8.03]],[11.3,y[1]]),
    prism([westBank.plan(9.18,-3.41),westBank.plan(17.31,-3.41),westBank.plan(17.31,3.41),westBank.plan(9.18,3.41)],[11.3,11.8]))
  if(withBusHall){
    const {left,toe,right,near,far}=busBank
    cuts.push(prism([[left,near-.08],[toe,near-.08],[toe,far],[left,far]],[10.27,20.56]),
      prism([[left,far],[toe,far],[toe,near],[right,near],[right,11.02],[left,11.02]],[10.27,14.18]))
  }
  return cuts
}
export const fitKamppiWestOwner=(tile:Tile,withBusHall=false)=>cutStreetShell(tile,{
  owner:kamppiWestOwner,tile:'-5_0',sourceFaces:35,
  sourceSha256:'3a7b477c32895ef1252d3140e5e2ec42c7850278d6657961f72c6b372dac499f',
  prisms:kamppiAperturePrisms(withBusHall),
})
export function kamppiWestPackMatches(s:Station){
  const entrance=s.entrances.find(p=>p.id===kamppiWestDoors[0].id)
  const east=s.entrances.find(p=>p.id==='n256267084')
  return s.id===kamppiStation&&!s.platforms&&s.platform.length===4&&s.platform.every(p=>Math.abs(p[1]+15)<.004)&&
    !!entrance&&Math.hypot(entrance.landing[0]+826.006,entrance.landing[1]+15,entrance.landing[2]-113.847)<.009&&
    !!east&&Math.hypot(east.landing[0]+746.323,east.landing[1]+15,east.landing[2]-57.921)<.009
}
