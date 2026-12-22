import {escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {PassageLayout as Layout} from '../passage/layout.js'
import type {Entrance,Point,Station} from '../stations/frame.js'

export type Exit='A'|'C'
export type LiftPair=readonly [0|1,0|1]
export type Plan=[number,number]

// Origin at node 4818325878. Local x follows the upper escalator towards Niitty.
export const angle=.268
const c=Math.cos(angle),s=Math.sin(angle)
export function world([u,v]:Plan,y:number):Point{
  return [-10147.647+c*u-s*v,y,-106.774+s*u+c*v]
}
export const roof=3.8
export const platform=-25,turn=-19.75,hall=-2.45,street=4.25
const landing=world([-15.76,53.66],platform)
const doors={
  A:{id:'n4104677175',door:[-10124.306,4.19306,-112.35],outside:[-10115.323,3.88108,-124.964]},
  C:{id:'n5922413734',door:[-10139.04,4.31,-59.425],outside:[-10144.238,4.22853,-43.377]},
} satisfies Record<Exit,{id:string;door:Point;outside:Point}>
export const portals=[
  {letter:'A',side:-1,z:-8,end:-11.56,y:doors.A.door[1]},
  {letter:'C',side:1,z:40,end:43.38,y:doors.C.door[1]},
] as const
const heading=(a:Point,b:Point)=>Math.atan2(b[0]-a[0],a[2]-b[2])
export const niittykumpuDoors=portals.map(({letter:label})=>{
  const {id,door,outside}=doors[label], [x,y,z]=door
  const entrance:Entrance={id,label,x,y,z,landing}
  return {entrance,point:{station:'2000105',entrance:id,label,x:outside[0],y:outside[1],z:outside[2],
    bearing:heading(door,outside),key:'15-0'}}
})

function bank([x,z]:Plan,[u,v]:Plan,low:number,high:number){
  const run=Math.hypot(u-x,v-z),dx=(u-x)/run,dz=(v-z)/run
  function at(d:number,side=0):Plan{return [x+d*dx-side*dz,z+d*dz+side*dx]}
  return {run,low,high,at,yaw:-Math.atan2(dz,dx)}
}
export const banks=[
  bank([-17.33,55.96],[-24.21,65.98],platform,turn),
  bank([-35.96,52.25],[-13.72,23.15],turn,hall),
  // Allow for the adjacent lift pair. The mapped line lies on the outer belt.
  bank([0,-1.6],[15.54,-1.6],hall,street),
]
export const lifts:readonly [Plan,Plan][]=[
  [[19.09,7.64],[16.32,5.7]],
  [[8.44,5],[8.31,2.56]],
]

// Shared footprints for the B door returns and the cycle stands along the west wall.
export const passageFixtures=[
  ...[15.12,18.99].map(z=>({kind:'jamb' as const,x:-60.56,z:z+.565,width:.16,depth:1.13})),
  ...Array.from({length:8},(_,i)=>({kind:'rack' as const,x:-71.5-i*.45,z:6-i*1.3,width:1.04,depth:.065})),
]

type Mode='walk'|'escalator'|'lift'
export function niittykumpuRoute(label:Exit,pair?:LiftPair){
  const {door,outside}=doors[label]
  const legs:{a:Point;b:Point;mode:Mode;s:number;run:number;bearing:number}[]=[]
  let length=0,last=outside
  function add(b:Point,mode:Mode='walk'){
    const a=last,run=mode==='lift'?Math.abs(b[1]-a[1]):Math.hypot(b[0]-a[0],b[2]-a[2])
    legs.push({a,b,mode,s:length,run,bearing:mode==='lift'?legs.at(-1)!.bearing:heading(a,b)})
    length+=run
    last=b
  }
  function walk(y:number,...nodes:Plan[]){
    for(const node of nodes)add(world(node,y))
  }
  function descend(index:number){
    const {at,run,low,high}=banks[index]
    walk(high,at(run,-.9))
    add(world(at(0,-.9),low),'escalator')
  }
  add(door)
  walk(street,[21,label==='A'?-8:40])
  if(pair){
    const [lower,upper]=pair
    const car=lifts[1][upper],base=lifts[0][lower]
    walk(street,[21,car[1]],[10.5,car[1]],car)
    add(world(car,hall),'lift')
    walk(hall,[4.9,car[1]],[3.6,8.7],[10,10],
      [base[0]-1.85,base[1]+2.65],base)
    add(world(base,platform),'lift')
    walk(platform,[base[0]-2,base[1]+2.85],[14,11.8])
  }else{
    walk(street,[21,-2.5])
    descend(2)
    walk(hall,[-4,-2.5],[-4,8],banks[1].at(banks[1].run+4,-.9))
    descend(1)
    walk(turn,banks[1].at(-4,-.9),[-34.71,59.95],banks[0].at(banks[0].run+3,-.9))
    descend(0)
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

export function niittykumpuPassage(station:Station,label:Exit):Layout{
  if(station.id!=='2000105')throw Error('Expected Niittykumpu')
  return {...niittykumpuRoute(label),station,label,entrance:doors[label].id,hall:undefined,keila:undefined,
    aalto:undefined,harbour:undefined,lift:undefined}
}
