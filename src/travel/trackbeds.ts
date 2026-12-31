import {heavy,parting,Trackbed,type Meeting} from '../core/trackbed.js'
import type {Route,Routes} from '../core/route.js'
import type {RailSharing} from './sharing/index.js'

type Place=readonly [x:number,y:number,z:number,...rest:number[]]
/** The mapped railway: its tracks, and the places where one leaves another. */
export interface Railway {lines:readonly {points:readonly Place[]}[];points:readonly Place[]}
/** Metres from the place where two mapped tracks meet back to the blades, and on to where their rails cross, in a Finnish 1:9 turnout. */
const BLADES=16.7,FROG=12.8
/** Metres between two tracks where a rail of one crosses a rail of the other. */
const GAUGE=1.5
const CELL=4,cellOf=(x:number,z:number)=>Math.floor(x/CELL)*65536+Math.floor(z/CELL)
/** Where two mapped tracks cross, so that four lead away. The map lists only the places where one leaves the other. */
function crossed(lines:Railway['lines'],points:readonly Place[]){
  const X=(at:Place)=>Math.round(at[0]*20),Z=(at:Place)=>Math.round(at[2]*20),spot=(at:Place)=>X(at)*0x400000+Z(at)
  const known=new Set(points.map(spot)),legs=new Map<number,number>(),found=new Map<number,Place>()
  // Nearly every place belongs to one track. Rough counts leave few of them to look at closely.
  const met=new Uint8Array(1<<20),slot=(at:Place)=>(Math.imul(X(at),0x9e3779b1)^Math.imul(Z(at),0x85ebca6b))>>>12
  for(const {points:p} of lines)for(const at of p)met[slot(at)]++
  for(const {points:p} of lines)for(let i=0;i<p.length;i++)if(met[slot(p[i])]>1){
    const key=spot(p[i]),n=(legs.get(key)??0)+(i?1:0)+(i<p.length-1?1:0)
    legs.set(key,n)
    if(n>3&&!known.has(key))found.set(key,p[i])
  }
  return found.values()
}
/** The turnouts and level crossings of the railway that a route runs over, as its trains meet them. */
function turnoutsOf({lines,points}:Railway){
  const near=new Map<number,{at:Place;legs:Place[];cross:boolean}[]>()
  // Each lies in the cells around it too, so whoever asks looks into one.
  for(const [all,cross] of [[points,false],[crossed(lines,points),true]] as const)for(const at of all){
    const one={at,legs:[],cross}
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const cell=cellOf(at[0]+i*CELL,at[2]+j*CELL)
      near.set(cell,[...near.get(cell)??[],one])
    }
  }
  const found=(x:number,z:number,wide:number)=>(near.get(cellOf(x,z))??[]).filter(({at})=>Math.hypot(at[0]-x,at[2]-z)<wide)
  // A leg is a place some metres along a track from the turnout.
  for(const {points:p} of lines)for(let i=0;i<p.length;i++)for(const one of found(p[i][0],p[i][2],.3))for(const way of [-1,1]){
    let far=0,k=i
    while(far<18&&p[k+way]){
      far+=Math.hypot(p[k+way][0]-p[k][0],p[k+way][2]-p[k][2])
      k+=way
    }
    if(far>8)one.legs.push(p[k])
  }
  return (route:Route)=>{
    const met:Meeting[]=[],step=route.length/(route.points.length-1),seen=new Set<Place>()
    for(let i=0;i<route.points.length;i++)for(const {at,legs,cross} of found(route.points.x(i),route.points.z(i),Math.max(1.5,step))){
      if(seen.has(at)||Math.abs(at[1]-route.points.y(i))>2)continue
      const s=route.nearest(at[0],at[2],i*step-4,i*step+4)
      if(s.distance>.6)continue
      seen.add(at)
      // The other track is the one that has left ours by there.
      const left=legs.map(leg=>route.nearest(leg[0],leg[2],s.s-60,s.s+60)).filter(leg=>leg.distance>.5).sort((a,b)=>b.distance-a.distance),[aside]=left
      if(cross){
        // Its rails cut ours on both sides, the further away the flatter they cross.
        for(const leg of left)met.push({s:s.s+(leg.s-s.s)*GAUGE/leg.distance,kind:'crossing'})
        continue
      }
      const way=Math.sign((aside?.s??s.s)-s.s)||1
      for(const there of [s.s-way*BLADES,s.s+way*FROG])if(there>0&&there<route.length)met.push({s:there,kind:'points'})
    }
    return met
  }
}

/** The bed of every route, made when a car first runs on it. Points lie where another route leaves the track or joins it, and where the map of the
 * railway has them. */
export function trackbeds(routes:Routes,sharing?:RailSharing,railway?:Railway){
  let turnouts:ReturnType<typeof turnoutsOf>|undefined
  const beds=new Map<string,Trackbed>()
  return (key:string)=>{
    let bed=beds.get(key)
    if(bed)return bed
    const route=routes[key],meetings:Meeting[]=[]
    const mapped=railway&&route.vehicle?(turnouts??=turnoutsOf(railway))(route):[]
    for(const [other,line] of Object.entries(routes)){
      for(const knots of sharing?.ranges(key,other)??[])for(const [[s,at],way] of [[knots[0],-1],[knots[knots.length-1],1]] as const)
        meetings.push(...parting(route,s,way,line,at))
      // The rails of another track cross both of these, so every wheel meets two gaps.
      for(const [s] of sharing?.diamonds.get(key)?.get(other)??[])meetings.push({s:s-.7,kind:'crossing'},{s:s+.7,kind:'crossing'})
    }
    // The map knows a turnout better than the lines that share it.
    const all=[...mapped,...meetings.filter(({s})=>!mapped.some(m=>Math.abs(m.s-s)<30))]
    beds.set(key,bed=new Trackbed(key,all,route.vehicle?heavy:undefined))
    return bed
  }
}
