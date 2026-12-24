import {escalatorHeight,escalatorSpeed} from '../../web/stations/parts/escalator/index.js'
import type {PassageLayout as Layout} from '../../web/stations/parts/passage/layout.js'
import type {Point,Station} from '../../web/stations/parts/platforms/frame.js'
import {westBanks,westDoors,westLevels,westLifts,westWorld,type WestExit} from '../../web/stations/metro/matinkyla/west.js'

const [platform,turn,hall,street]=westLevels
const doorOf=(label:WestExit)=>westDoors.find(d=>d.entrance.label===label)!
const heading=(a:Point,b:Point)=>Math.atan2(b[0]-a[0],a[2]-b[2])

export type LiftPair=readonly [0|1,0|1]
type Mode='walk'|'escalator'|'lift'
export function westRoute(label:WestExit,pair?:LiftPair){
  const {entrance,point}=doorOf(label)
  const door:Point=[entrance.x,entrance.y,entrance.z],outside:Point=[point.x,point.y,point.z]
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
    const {u,v,low,run,rise}=westBanks[index]
    walk(low+rise,[u+run,v-.9])
    add(westWorld([u,low,v-.9]),'escalator')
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
  add(entrance.landing)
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
  return {...westRoute(label),station,label,entrance:doorOf(label).entrance.id,hall:undefined,keila:undefined,
    aalto:undefined,harbour:undefined,lift:undefined}
}
