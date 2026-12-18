import type {Point,Station} from '../stations/frame.js'
import type {StreetThreshold} from '../access/street-portal.js'
import type {Tile} from '../../core/spatial.js'
import {cutStreetShell} from '../access/shell-opening.js'

export const kamppiArchive='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'
export const kamppiStation='1000102'
export const kamppiWestOwner='b880669'
type PlanPoint=readonly [number,number]
// Current OSM west bank w1565812297 centre lane with the actual packed
// platform at its toe. Street levels come from the exact archived tiles.
const x0=-871.841780,z0=147.323519
const foot=[-824.670108,-15,115.630827] as const
export const kamppiWestRun=Math.hypot(foot[0]-x0,foot[2]-z0)
export const kamppiWestUpper=16.56,kamppiWestLower=foot[1]
export const westU=(foot[0]-x0)/kamppiWestRun,westV=(foot[2]-z0)/kamppiWestRun
export const kamppiWorld=([s,y,d]:Point):Point=>[x0+s*westU-d*westV,y,z0+s*westV+d*westU]
export const kamppiLocal=([x,y,z]:Point):Point=>[(x-x0)*westU+(z-z0)*westV,y,-(x-x0)*westV+(z-z0)*westU]
type Letter='A'|'B'|'C'
type Door={label:Letter;id:string;name:string;s:number;d:number;
  axis:0|1;side:-1|1;width:number;y:number;approach:number}
export const kamppiWestDoors:readonly Door[]=[
  {label:'A',id:'n14258325022',name:'Salomonkatu',s:-11.639,d:-15.346,axis:1,side:-1,width:1.434,y:16.389,approach:2.48},
  {label:'B',id:'n14258325010',name:'Runeberginkatu',s:-36.150,d:9.116,axis:0,side:-1,width:1.345,y:16.61,approach:1.9},
  {label:'C',id:'n14258325016',name:'Kampinkuja',s:-13.117,d:17.709,axis:1,side:1,width:1.33,y:16.59,approach:1.9},
]
export function kamppiThreshold(d:Door):StreetThreshold{
  return {point:kamppiWorld([d.s,d.y,d.d]),halfWidth:d.width,
    outward:d.axis===0?Math.atan2(d.side*westU,-d.side*westV):Math.atan2(-d.side*westV,-d.side*westU)}
}
// These are fitted outlines, not measured office walls. Corridor ends,
// bank lips and the three distinct door coordinates are the source anchors.
// West branches terminate at their real street thresholds; there is no
// manufactured opening to the E-level bus concourse or parking.
export const kamppiWestHall:readonly PlanPoint[]=[
  [-13.44,-15.346],[-9.83,-15.346],[-9.62,-5.92],[-4.50,-5.92],[-1.72,-4.35],[0,-3.39],
  [0,3.39],[-5.15,3.47],[-5.15,8.08],[-8.96,8.12],[-10.71,10.35],[-11.16,14.07],
  [-11.48,17.709],[-14.77,17.709],[-14.97,14.57],[-15.14,10.37],[-17.05,10.06],
  [-36.150,10.72],[-36.150,7.51],[-17.06,6.97],[-15.78,6.23],[-15.90,1.54],
  [-15.47,-4.98],[-13.88,-8.12],
]
const clamp=(t:number)=>Math.max(0,Math.min(1,t))
export function kamppiHallY(s:number,d:number){
  const a=clamp((-d-7.25)/(15.346-7.25)),b=clamp((-s-18.25)/(36.15-18.25)),c=clamp((d-11.05)/(17.709-11.05))
  return kamppiWestUpper+(16.389-kamppiWestUpper)*a+(16.61-kamppiWestUpper)*b+(16.59-kamppiWestUpper)*c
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
  const at=inward?-.059:.044
  return [a.planar(at,side*d.width),a.planar(at,-side*d.width)] as const
}
const corners=(d:Door,inward:number,outward:number,factor=1)=>{
  const a=kamppiApron(d),half=d.width*factor
  return [a.planar(inward,-half),a.planar(outward,-half),a.planar(outward,half),a.planar(inward,half)]
}
export function kamppiAperturePrisms(){
  const y=[16.245,20.575] as const
  const volumes=[kamppiWestHall,...kamppiWestDoors.map(d=>corners(d,-.17,d.label==='A'?2.19:1.08,1.014)),
    [[-5.17,3.54],[-2.8,3.54],[-2.8,8.03],[-5.17,8.03]] as const,
    [[-.02,-3.405],[8.18,-3.405],[8.18,3.405],[-.02,3.405]] as const]
  return volumes.map(region=>({vertices:region.map(([s,d])=>{
    const [x,,z]=kamppiWorld([s,0,d]);return [x,z] as const
  }),y}))
}
export const fitKamppiWestOwner=(tile:Tile)=>cutStreetShell(tile,{
  owner:kamppiWestOwner,tile:'-5_0',sourceFaces:35,
  sourceSha256:'3a7b477c32895ef1252d3140e5e2ec42c7850278d6657961f72c6b372dac499f',
  prisms:kamppiAperturePrisms(),
})
export function kamppiWestPackMatches(s:Station){
  const entrance=s.entrances.find(p=>p.id===kamppiWestDoors[0].id)
  const east=s.entrances.find(p=>p.id==='n256267084')
  return s.id===kamppiStation&&!s.platforms&&s.platform.length===4&&s.platform.every(p=>Math.abs(p[1]+15)<.004)&&
    !!entrance&&Math.hypot(entrance.landing[0]+826.006,entrance.landing[1]+15,entrance.landing[2]-113.847)<.009&&
    !!east&&Math.hypot(east.landing[0]+746.323,east.landing[1]+15,east.landing[2]-57.921)<.009
}
