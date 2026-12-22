import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {PassageLayout as Layout} from '../passage/layout.js'
import type {Entrance,Point,Station} from '../stations/frame.js'

export type WestExit='D'|'E'
export type LiftPair=readonly [0|1,0|1]

// Local u runs towards Finnoo and v towards the north side of the island.
// Origin is the mapped crossway 5396172665. See docs/metro-stations-west.md.
const c=Math.cos(Math.PI/8),s=Math.sin(Math.PI/8)
export function westWorld([u,y,v]:Point):Point{
  return [-11544.699-c*u-s*v,y,1131.155+s*u-c*v]
}
// Skewed edge of the packed island in the western hall frame.
export const westEdge=(v:number)=>1.69810+(v+7.85229)*(2.89446-1.69810)/(7.37311+7.85229)
export const westLevels=[-20,-10.48,.28,8.6] as const
const [platform,turn,hall,street]=westLevels
const landing=westWorld([0,platform,0])
const doors={
  D:{id:'n7896284964',door:[-11659.147,8.67147,1152.559],outside:[-11665.221,8.68358,1155.042]},
  E:{id:'n7883434396',door:[-11650.229,8.50687,1162.444],outside:[-11649.058,8.44538,1165.468]},
} satisfies Record<WestExit,{id:string;door:Point;outside:Point}>
const heading=(a:Point,b:Point)=>Math.atan2(b[0]-a[0],a[2]-b[2])
export const westDoors=(['D','E'] as const).map(label=>{
  const {id,door,outside}=doors[label], [x,y,z]=door
  const entrance:Entrance={id,label,x,y,z,landing}
  return {entrance,point:{station:'2000106',entrance:id,label,x:outside[0],y:outside[1],z:outside[2],
    bearing:heading(door,outside),key:'15-0'}}
})

// The mapped axis is the centre tread. The walk follows the divider
// between the opposing lanes, leaving the third ascending lane to its north.
export const westBanks=[
  {from:6.16,to:27.94,v:-3.04,low:platform,high:turn},
  {from:39.09,to:63.52,v:24.19,low:turn,high:hall},
  {from:85.39,to:104.63,v:23.94,low:hall,high:street},
]
export const westLifts=[
  [{u:28.34,v:3.97},{u:28.39,v:1.31}],
  [{u:103.96,v:19},{u:103.95,v:16.62}],
] as const

type Mode='walk'|'escalator'|'lift'
export function westRoute(label:WestExit,pair?:LiftPair){
  const {door,outside}=doors[label]
  const legs:{a:Point;b:Point;mode:Mode;s:number;run:number;bearing:number}[]=[]
  let length=0,last=outside
  function add(b:Point,mode:Mode='walk'){
    const a=last,run=mode==='lift'?Math.abs(b[1]-a[1]):Math.hypot(b[0]-a[0],b[2]-a[2])
    legs.push({a,b,mode,s:length,run,bearing:mode==='lift'?legs.at(-1)!.bearing:heading(a,b)})
    length+=run
    last=b
  }
  function walk(y:number,...nodes:[number,number][]){
    for(const [u,v] of nodes)add(westWorld([u,y,v]))
  }
  function descend(index:number){
    const {from,to,v,low,high}=westBanks[index]
    walk(high,[to,v-.9])
    add(westWorld([from,low,v-.9]),'escalator')
  }
  function lift(bank:0|1,high:number,low:number){
    const {u,v}=westLifts[bank][pair![bank]]
    walk(high,[u,v])
    add(westWorld([u,low,v]),'lift')
  }
  add(door)
  if(label==='D')walk(street,[111.85,24.02])
  else walk(street,[109.47,15.47])
  if(pair){
    const [lower,upper]=pair
    walk(street,[109.47,westLifts[1][upper].v])
    lift(1,street,hall)
    if(upper)walk(hall,[101.48,16.63])
    walk(hall,[101.46,19.02],[82.9,19.17],[82.91,23.94],[68.01,24.13],
      [67.91,18.81],[39.05,10.91],[33.82,9.44],[33.04,7.87],[33.04,3.98])
    if(lower)walk(hall,[33.01,1.32])
    lift(0,hall,platform)
    walk(platform,[26.8,westLifts[0][lower].v],[25.52,2.56],[.03,2.59])
  }else{
    walk(street,[109.42,23.04])
    descend(2)
    descend(1)
    walk(turn,[35,23.29],[35,-3.94])
    descend(0)
    walk(platform,[0,-3.94])
  }
  add(landing)
  const flights=legs.filter(l=>l.mode==='escalator').map(({a,b,s,run})=>({
    s,run,rise:b[1]-a[1],base:a[1],speed:escalatorSpeed(run,Math.abs(b[1]-a[1])),
  }))
  const breaks=[0,...legs.map(l=>l.s+l.run)]
  function sample(distance:number,offset=0){
    const d=Math.min(length,Math.max(0,distance))
    const leg=legs.find(l=>d<l.s+l.run)??legs.at(-1)!
    const {a,b,mode,run}=leg,t=d-leg.s,q=t/run,rise=b[1]-a[1]
    const belt=mode==='escalator'
    const height=(x:number)=>escalatorHeight(x,run,rise)
    const slope=belt?(height(t+.001)-height(t-.001))/.002:mode==='lift'?0:rise/run
    let bearing=leg.bearing
    // Blend the heading across each bend so an offset walker stays continuous.
    const i=legs.indexOf(leg)
    for(const [other,gap] of [[legs[i-1],t],[legs[i+1],run-t]] as const){
      if(!other)continue
      const span=Math.min(1.45,other.run/2,run/2)
      const delta=other.bearing-leg.bearing
      bearing+=Math.atan2(Math.sin(delta),Math.cos(delta))*.5*Math.max(0,1-gap/span)
    }
    return {x:a[0]+q*(b[0]-a[0])+offset*Math.cos(bearing),z:a[2]+q*(b[2]-a[2])+offset*Math.sin(bearing),
      y:a[1]+(belt?height(t):q*rise),bearing,slope,half:pair ? .46 : 1.25,carry:belt?escalatorSpeed(run,Math.abs(rise)):0}
  }
  return {length,legs,flights,breaks,sample}
}

export function westPassage(station:Station,label:WestExit):Layout{
  if(station.id!=='2000106')throw Error('Expected Matinkylä')
  return {...westRoute(label),station,label,entrance:doors[label].id,hall:undefined,keila:undefined,
    aalto:undefined,harbour:undefined,lift:undefined}
}

// Clear spans at the hotel wall, continued through the outer frontage.
export const westMouths={
  D:{left:21.14,right:26.74,lip:113.93,end:118.27,grade:8.68,y:doors.D.door[1]},
  E:{left:107.1,right:111.85,lip:11.48,end:9,grade:8.46,y:doors.E.door[1]},
}
export function westPlan(x:number,z:number):[number,number]{
  const [a,,b]=westWorld([0,0,0])
  return [-(x-a)*c+(z-b)*s,-(x-a)*s-(z-b)*c]
}
