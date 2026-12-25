import {resistance} from '../drive.js'
import type {Route} from '../../core/route.js'

export type Line=Pick<Route,'pose'|'stops'|'last'|'serviceCount'>
export const kinds=['wire','closed','friend','cake','signal'] as const
export type Kind=typeof kinds[number]
/** The one thing that goes wrong on a shift: at which trip and stop the driver hears of it, and where on the route it is. */
export interface Trouble {readonly kind:Kind;readonly leg:number;readonly stop:number;readonly from:number;readonly to:number}
type Place=Omit<Trouble,'kind'|'leg'>

/** The line that has shifts with trouble. */
export const TROUBLED='12'

/** The run-up from a stop, and the room to brake for the next one. The real signals of the line stand in that room. */
const RUN_UP=160,ROOM=120
const LONGEST=240,SHORTEST=120,EVERY=20
/** A careful driver comes in at this speed under a dead wire and must never fall below the other, in m/s. */
export const ENTRY=22/3.6
const SLOWEST=3
/** Metres on both sides of a stop that count as passing it. */
const BERTH=20

/** Whether a tram without current rolls all the way through. */
export function rolls(route:Pick<Route,'pose'>,from:number,to:number,speed=ENTRY){
  const dt=.2
  for(let s=from,v=speed;s<to;s+=v*dt){
    const {grade,curvature}=route.pose(s)
    v-=(resistance(v,curvature)+9.80665*grade)*dt
    if(v<SLOWEST)return false
  }
  return true
}
/** The driver sees a post beside the track in time, and the tram does not swing out over it. */
function straight(route:Line,s:number){
  for(let d=-70;d<=20;d+=5)if(Math.abs(route.pose(s+d).curvature)>.01)return false
  return true
}

function* range(from:number,to:number,step=1){for(let i=from;i<=to;i+=step)yield i}
/**
 * Every place where a kind of trouble fits, in groups that are equally likely. The first stop is too early,
 * since the driver has only just sat down, and all is over before the last stretch.
 */
export function placesFor(kind:Kind,route:Line):Place[][]{
  const {stops}=route,last=route.serviceCount-2
  if(kind==='closed')return [...range(2,last-1)].map(i=>[{stop:i-1,from:stops[i].s-BERTH,to:stops[i].s+BERTH}])
  if(kind==='friend')return [...range(1,last-1)].map(stop=>[{stop,from:stops[stop].s,to:stops[stop].s}])
  if(kind==='cake')return [...range(1,last-2)].map(stop=>[{stop,from:stops[stop].s,to:stops[stop+2].s}])
  return [...range(1,last-1)].map(stop=>{
    const end=stops[stop+1].s-ROOM
    return [...range(stops[stop].s+RUN_UP,end-(kind==='wire'?SHORTEST:0),EVERY)].flatMap(from=>{
      if(kind==='signal')return straight(route,from)?[{stop,from,to:from}]:[]
      const long=[...range(SHORTEST,Math.min(LONGEST,end-from),EVERY)].findLast(m=>rolls(route,from,from+m))
      return long?[{stop,from,to:from+long}]:[]
    })
  }).filter(group=>group.length)
}

const pick=<V,>(list:readonly V[],random:()=>number):V|undefined=>list[Math.floor(random()*list.length)]
/** Decide what goes wrong, and on which of these trips. */
export function planTrouble(routes:readonly (Line|undefined)[],random:()=>number=Math.random):Trouble|undefined{
  const leg=pick(routes.flatMap((route,i)=>route?[i]:[]),random),route=leg===undefined?undefined:routes[leg]
  if(leg===undefined||!route)return
  const choice=pick(kinds.map(kind=>({kind,groups:placesFor(kind,route)})).filter(o=>o.groups.length),random)
  const place=choice&&pick(pick(choice.groups,random)??[],random)
  return place&&{kind:choice.kind,leg,...place}
}
