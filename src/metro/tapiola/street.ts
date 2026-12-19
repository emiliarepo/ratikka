import type {Tile} from '../../core/spatial.js'
import {cutStreetShell} from '../access/shell-opening.js'
import {footprint} from '../access/footprint.js'
import {add,inPassage,passage,passageFloor,point,section,unit,type Plan} from '../access/passage.js'
import type {Point} from '../stations/frame.js'
import {outside,publicDoors,publicLifts,publicPlan} from './public-plan.js'

const pavement:Record<string,Point>={
  A:[-7957.26,8.84,-606.54],B:[-7965,7.72,-573.82],
  C:[-7787,4.33,-647],D:[-7861,12.12,-660],E:[-7978,6,-549],
  F:[-7970,6.2,-525],G:[-7831.52,1.6,-546.073],I:[-7972,5.1,-518],
}
export const approaches=publicDoors.filter(d=>d.label!=='H').map(({threshold,label})=>{
  const [x,y,z]=outside(threshold,label==='B'?8.95:2.4),[a,h,b]=pavement[label],u:Plan=[x,z],v:Plan=[a,b]
  const axis=unit(u,v),normal:Plan=[Math.sin(threshold.outward),-Math.cos(threshold.outward)]
  const q:Plan=[threshold.point[0],threshold.point[2]]
  const deck=passage(section(q,normal,1.56),section(u,axis,1.56),y,y,{kind:'street'})
  const steps=passage(section(u,axis,1.56),section(v,axis,1.56),y,h)
  return {label,deck,steps,streetStart:point(add(v,axis,-.12),h),streetStartBearing:Math.atan2(-axis[0],axis[1])}
})
export function streetSurface(x:number,z:number,y:number){
  for(const {deck,steps} of approaches){
    const p:Plan=[x,z]
    const path=inPassage(deck,p)?deck:inPassage(steps,p)?steps:undefined
    if(!path)continue
    const h=passageFloor(path,p)
    if(h!==undefined&&(!Number.isFinite(y)||Math.abs(y-h)<.38))
      return {x,y:h,z,kind:'ainoa',blocked:false,object:path}
  }
}

function volumes(){
  const {rooms,banks}=publicPlan()
  const strips:{vertices:Plan[];y:readonly[number,number]}[]=rooms.filter(r=>r.waypoints[0][1]>=1).flatMap(({waypoints,half})=>
    waypoints.slice(1).map(([x,y,z],i)=>{
      const [a,,b]=waypoints[i],p:Plan=[a,b],q:Plan=[x,z],dir=unit(p,q)
      const [l,r]=section(p,dir,half),[u,v]=section(q,dir,half)
      return {vertices:[l,r,v,u],y:[y-.06,y+3.46] as const}
    }))
  for(const {deck,steps} of approaches)for(const {poly,y,rise} of [deck,steps])
    strips.push({vertices:[...poly],y:[Math.min(y,y+rise)-.08,Math.max(y,y+rise)+2.96]})
  for(const {cx,cz,levels} of publicLifts)if(levels[0]>=1&&cx!==publicLifts[0].cx)
    strips.push({vertices:[[cx-1,cz-1.2],[cx+1,cz-1.2],[cx+1,cz+1.2],[cx-1,cz+1.2]],y:[levels[1],levels[0]+2.5]})
  for(const {low:[a,y,b],high:[x,h,z]} of banks)if(h>=1){
    const p:Plan=[a,b],q:Plan=[x,z],axis=unit(p,q)
    const [l,r]=section(p,axis,1.82),[u,v]=section(q,axis,1.82)
    strips.push({vertices:[l,r,v,u],y:[y,h+3.44]})
  }
  return strips
}
const strips=volumes()
const terrain=strips.map(({vertices,y:[low,high]})=>footprint([vertices],low,high))
export const seaCut=footprint(strips.filter(s=>s.y[0]<0).map(s=>s.vertices),-.1,.5).water
export const nearTerrainFragment=(x:number,z:number,size:number)=>terrain.map(t=>t.terrain(x,z,size)).join('')

const shells:readonly [string,string,number,string][]=[
  ['-41_-3','bw1012764543',10,'1404bca95764a9ecc443ecb86eddcb720e0c83c3ab840796e593c7fd3405beec'],
  ['-42_-3','bw1012764546',13,'2756f1aed624ff4b8f4e41689ec8c8d040d0126c53f8b008d6e1e828860ce203'],
  ['-42_-3','bw1234020175',10,'f13d0a54dab7faed3ac9c0aa4ffb13f3d18784a409650287a7f34876c8348a28'],
  ['-42_-3','bw713901958',23,'0d629ab12744cff5411fbf31b64b701c9c08c0bbff8f2192692f325c89a921de'],
  ['-42_-3','bw713901961',22,'9cf6c50e22b9f40a456526a792d1a4a2e15138a8ec3affeee25061ab49b6587e'],
  ['-42_-3','bw713931445',10,'babde42b5e94241f85652d4d6a681c30de6796b79b8e44a857d5518602623271'],
  ['-42_-3','bw716013374',22,'6d92a071765f9fc917be2701edf88034616c51b6986fc8f29a5129b84ffd33db'],
  ['-41_-4','bw496361774',22,'5199ec405494d953e937b8567b0b44afb6f687762f285238df178ac5d8d696e7'],
  ['-41_-4','bw496361775',22,'bb77a6d47b6f4dcb939f95fc744280860f46e295d568307666b4d4d52329de0d'],
  ['-41_-4','bw496361776',10,'894dcf078155c9c7a5bcf8c69647c83988978ee90d9f4ce79b58d2f3ade18285'],
  ['-41_-4','bw542372266',28,'aff33a5d72ac04ec9e48f7964cae363d1a9bf2ae7fa45c8d9db44d4c2b74dcf9'],
  ['-42_-4','br384628',63,'872dea257473f714452b3dfb0d009724c5de27d00bef08ee64ea7e46d608da8d'],
  ['-42_-4','bw408585872',34,'31a9b5179489cf23bdc6760d2f99a35d21a66665337ea8fcd6f3aa5c7dc86716'],
  ['-42_-4','bw45768278',46,'b36b8ca6d623e39671cb86d8fcf33048ab2f56982351ea822c2e06b83c43493c'],
  ['-42_-4','bw713901959',22,'46ff0d09636d21f61d62fc0a8c0d9a20513f4dd7d1abd285fc58673fc093e38d'],
]
export async function fitTile(tile:Tile){
  for(const [key,owner,sourceFaces,sourceSha256] of shells)if(key===tile.key)
    tile=await cutStreetShell(tile,{tile:key,owner,sourceFaces,sourceSha256,prisms:strips})
  return tile
}
