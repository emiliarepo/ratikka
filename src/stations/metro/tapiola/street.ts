import {plazaTile} from './plaza.js'
import type {Tile} from '../../../town/ground/spatial.js'
import {plainCuts,type Cut} from '../../rail/ground-cuts.js'
import {cutStreetShell} from '../../parts/access/shell-opening.js'
import {escalatorHeight} from '../../parts/escalator/index.js'
import {footprint} from '../../parts/access/footprint.js'
import {add,dist,dot,inPassage,normal,passage,passageFloor,point,sample,section,sub,unit,type Plan} from '../../parts/access/passage.js'
import type {Point} from '../../parts/platforms/frame.js'
import {baySevenStairs,liftOutline,outside,publicDoors,publicLifts,publicPlan} from './public-plan.js'

const pavement:Record<string,[foot:Point,left:number,right:number]>={
  A:[[-7957.26,8.84,-606.54],9.12,8.75],B:[[-7965,7.72,-573.82],7.6,7.42],
  C:[[-7787,4.33,-647],4.3,4.5],D:[[-7861,12.12,-660],11.71,12.49],
  E:[[-7978,5.96,-549],5.92,5.94],F:[[-7969.3,6.18,-524.05],6.17,6],
  G:[[-7831.52,1.63,-546.073],1.71,1.85],I:[[-7972,5.1,-518],5.53,4.92],
}
export const approaches=publicDoors.filter(d=>d.label!=='H').map(({threshold,label})=>{
  const [x,y,z]=outside(threshold,label==='B'?8.95:2.4),[[a,h,b],left,right]=pavement[label],u:Plan=[x,z],v:Plan=[a,b]
  const axis=unit(u,v),outward:Plan=[Math.sin(threshold.outward),-Math.cos(threshold.outward)]
  const q:Plan=[threshold.point[0],threshold.point[2]]
  const deck=passage(section(q,outward,1.56),section(u,axis,1.56),y,y,{kind:'street'})
  const foot=section(v,axis,1.56),end=section(add(v,axis,1.2),axis,1.56)
  const steps=passage(section(u,axis,1.56),foot,y,h)
  const landing=passage(foot,end,h,h,{kind:'street'})
  const corners=[point(foot[0],h),point(foot[1],h),point(end[1],right),point(end[0],left)] as const
  const level=(p:Plan)=>{
    const delta=sub(p,v),t=dot(delta,axis)/landing.len
    const w=.5-dot(delta,normal(axis))/landing.laneWidth
    return h+(right-h)*Math.min(t,w)+(left-h)*Math.max(0,t-w)
  }
  const start=sample(landing,.38,.5)
  return {label,deck,steps,landing,corners,level,streetStart:point(start,level(start)),streetStartBearing:Math.atan2(-axis[0],axis[1])}
})
function nearRail(p:Plan,a:Plan,b:Plan){
  const axis=sub(b,a)
  const t=Math.max(0,Math.min(1,dot(sub(p,a),axis)/dot(axis,axis)))
  return dist(p,add(a,axis,t))<.29
}
export function streetSurface(x:number,z:number,y:number){
  for(const {deck,steps,landing,level} of approaches){
    const p:Plan=[x,z]
    const path=inPassage(deck,p)?deck:inPassage(steps,p)?steps:inPassage(landing,p)?landing:undefined
    if(!path)continue
    const [a,b,c,d]=path.poly
    const blocked=path!==landing&&(nearRail(p,a,d)||nearRail(p,b,c))
    const t=dot(sub(p,path.start),path.axis)/path.len
    const h=path===landing?level(p):passageFloor(path,sample(path,t,.5))
    if(h!==undefined&&(!Number.isFinite(y)||Math.abs(y-h)<.38))
      return {x,y:h,z,kind:'ainoa',blocked,object:path}
  }
}

function volumes(target:'ground'|'shell'){
  const {rooms,banks}=publicPlan()
  const strips:{vertices:Plan[];y:readonly[number,number];lined?:boolean}[]=rooms.filter(r=>r.waypoints[0][1]>=1).flatMap(({waypoints,half})=>
    waypoints.slice(1).map(([x,y,z],i)=>{
      const [a,,b]=waypoints[i],p:Plan=[a,b],q:Plan=[x,z],dir=unit(p,q)
      const [l,r]=section(p,dir,half),[u,v]=section(q,dir,half)
      return {vertices:[l,r,v,u],y:[y-.06,y+3.46] as const}
    }))
  for(const {deck,steps} of approaches)for(const {poly,y,rise} of [deck,steps])
    strips.push({vertices:[...poly],y:[Math.min(y,y+rise)-.08,Math.max(y,y+rise)+2.96]})
  for(const {landing,corners} of approaches){
    const levels=corners.map(p=>p[1])
    strips.push({vertices:[...landing.poly],y:[Math.min(...levels)-.2,Math.max(...levels)+.2]})
  }
  for(const car of publicLifts)if(car.levels[0]>=1&&car!==publicLifts[0])
    strips.push({vertices:liftOutline(car,.02),y:[car.levels[1],car.levels[0]+2.5]})
  strips.push({vertices:[...baySevenStairs.poly],y:[baySevenStairs.y+baySevenStairs.rise-.1,baySevenStairs.y+3.12]})
  for(const {low:[a,y,b],high:[x,h,z]} of banks)if(h>=1){
    const p:Plan=[a,b],q:Plan=[x,z],axis=unit(p,q)
    // A buried flight cannot cut the street above its ceiling. Follow
    // the profile one ground cell at a time where it rises above sea level.
    const run=dist(p,q),count=target==='ground'&&y<0?Math.ceil(run):1
    let [l,r]=section(p,axis,1.82)
    for(let i=1;i<=count;i++){
      const d=run*i/count,[u,v]=section(add(p,axis,d),axis,1.82)
      const roof=y+escalatorHeight(d,run,h-y)+3.44
      if(target==='shell'||roof>0)strips.push({vertices:[l,r,v,u],y:[y,roof],lined:y<0})
      l=u
      r=v
    }
  }
  return strips
}
const strips=volumes('shell')
/** The openings in the ground, as rectangles around the strips. */
export const groundCuts:readonly Cut[]=volumes('ground').map(({vertices,y:[above,below],lined})=>{
  const [[x,z],[u,v]]=vertices,length=Math.hypot(u-x,v-z),tx=(u-x)/length,tz=(v-z)/length
  const along=vertices.map(p=>(p[0]-x)*tx+(p[1]-z)*tz),across=vertices.map(p=>(p[1]-z)*tx-(p[0]-x)*tz)
  return {p:{x,y:0,z,tx,tz},s:[Math.min(...along),Math.max(...along)],r:[Math.min(...across),Math.max(...across)],above,below,lined}
})
export const seaCut=footprint(strips.filter(s=>s.y[0]<0).map(s=>s.vertices),-.1,.5).water
// Distant ground has no openings.
export const terrainCut=(x?:number,z?:number,size=0)=>x===undefined?'':plainCuts(groundCuts,x,z,size)

const shells:readonly [string,string,number,string,string?][]=[
  ['-41_-3','bw1012764543',10,'1404bca95764a9ecc443ecb86eddcb720e0c83c3ab840796e593c7fd3405beec'],
  ['-42_-3','bw1012764546',13,'2756f1aed624ff4b8f4e41689ec8c8d040d0126c53f8b008d6e1e828860ce203'],
  ['-42_-3','bw1234020175',10,'f13d0a54dab7faed3ac9c0aa4ffb13f3d18784a409650287a7f34876c8348a28','6217ca8fe505f1c146bbfac25d6124df57f0fd03b7439f59499d2332faa2bcdf'],
  ['-42_-3','bw713901958',23,'0d629ab12744cff5411fbf31b64b701c9c08c0bbff8f2192692f325c89a921de','124b1eb5e6c012f7a4f8b767d3e9ab378d7049ad0b82ab7f79f68b6762a77f7d'],
  ['-42_-3','bw713901961',22,'9cf6c50e22b9f40a456526a792d1a4a2e15138a8ec3affeee25061ab49b6587e'],
  ['-42_-3','bw713931445',10,'babde42b5e94241f85652d4d6a681c30de6796b79b8e44a857d5518602623271'],
  ['-42_-3','bw716013374',22,'6d92a071765f9fc917be2701edf88034616c51b6986fc8f29a5129b84ffd33db','600b7311e80228cce3e7fb52432d38f8cdf8418229cfeef66dbc0c02a0044880'],
  ['-41_-4','bw496361774',22,'5199ec405494d953e937b8567b0b44afb6f687762f285238df178ac5d8d696e7'],
  ['-41_-4','bw496361775',22,'bb77a6d47b6f4dcb939f95fc744280860f46e295d568307666b4d4d52329de0d'],
  ['-41_-4','bw496361776',10,'894dcf078155c9c7a5bcf8c69647c83988978ee90d9f4ce79b58d2f3ade18285'],
  ['-41_-4','bw537343831',10,'c93e4f7c2c15fed21137b0f82bbb75448be02fc83da71bc2cef473f3410cfcfb'],
  ['-41_-4','bw542372266',28,'aff33a5d72ac04ec9e48f7964cae363d1a9bf2ae7fa45c8d9db44d4c2b74dcf9'],
  ['-42_-4','br384628',63,'872dea257473f714452b3dfb0d009724c5de27d00bef08ee64ea7e46d608da8d'],
  ['-42_-4','bw408585872',34,'31a9b5179489cf23bdc6760d2f99a35d21a66665337ea8fcd6f3aa5c7dc86716'],
  ['-42_-4','bw45768278',46,'b36b8ca6d623e39671cb86d8fcf33048ab2f56982351ea822c2e06b83c43493c'],
  ['-42_-4','bw713901959',22,'46ff0d09636d21f61d62fc0a8c0d9a20513f4dd7d1abd285fc58673fc093e38d'],
]
export async function fitTile(tile:Tile){
  for(const [key,owner,sourceFaces,sourceSha256,regionalSha256] of shells)if(key===tile.key)
    tile=await cutStreetShell(tile,{tile:key,owner,sourceFaces,sourceSha256,regionalSha256,prisms:strips})
  return plazaTile(tile)
}
