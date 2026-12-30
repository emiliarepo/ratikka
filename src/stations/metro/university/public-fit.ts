import {add,normal,unit} from '../../parts/access/passage.js'
import type {Point,Station} from '../../parts/platforms/frame.js'
import {D,point as vuorikatu} from '../../../town/buildings/vuorikatu.js'

export type PlanPoint=readonly [number,number]
export const universityStation='1000104'

// 7 November 2026 HSL station sheet. OSM points place the entrances; they
// do not guarantee that an exterior marker is itself a door leaf.
export const universityEntranceEvidence={
  A:{id:'n4435014124',place:'Vuorikatu / Kaisa House',mark:[87.158,-160.265],stepFree:true,approach:'kaisa'},
  B:{id:'n2246154380',place:'Vilhonkatu',mark:[72.995,-255.514],stepFree:true,approach:'vilhonkatu'},
  C:{id:'n176233847',place:'Kaisaniemenkatu / Fennia',mark:[76.380,-198.232],stepFree:false,approach:'fennia-east'},
  D:{id:'n189427137',place:'Yliopistonkatu / Opintoputki',mark:[97.960,-5.812],stepFree:true,approach:'opintoputki'},
  E:{id:'n1110723793',place:'Kaisaniemenkatu east side',mark:[117.730,-240.816],stepFree:false,approach:'kaisaniemenkatu-east'},
  F:{id:'n3083184147',place:'Vuorikatu south stairs',mark:[88.412,-131.418],stepFree:false,approach:'kaisa-south'},
  G:{id:'n317565814',place:'Mikonkatu / Fennia',mark:[-31.427,-178.488],stepFree:true,approach:'fennia-west'},
} as const

export const universityPublicLevels={hall:-.36,platform:-22} as const
// HSL's -1 isn't an elevation: this is a fitted game level. The island and
// both directions at -22 belong to the immutable compiled service pack.
const y=universityPublicLevels.hall
export const universityBank={
  from:[91.131,y,-207.813] as Point,
  to:[106.299,-22,-239.087] as Point,
  landing:[113.841,-22,-254.267] as Point,
  way:'35744433',half:3.61,flatAtEachEnd:.42,liftEdge:4.92,
  mouth:12.95,throat:4.78,wing:3.12,apronCentre:.65,apronHalf:4.33,redEnd:11.13,
  lifts:[1.89,3.91],up:[-2.93,-1.59],down:-.02,divider:.88,left:-.92,
}
const [x,,z]=universityBank.from,[u,,v]=universityBank.to
export const hallAxis=unit([x,z],[u,v])
export const hallPoint=(s:number,w:number)=>add(add([x,z],hallAxis,s),normal(hallAxis),w)
export const wcFront=9.05

// Main passage, its eastward retail return and bank throat. The crooked
// footprint is fitted to the mapped traverse, not a 1:1 surveyed boundary.
export const universityHallHeight=3.66
export const universityHallPlan:readonly PlanPoint[]=[
  [82.14,-160.20],[90.16,-160.20],[91.57,-185.78],hallPoint(-11.25,10.48),
  [99.54,-201.03],hallPoint(3,10.24),hallPoint(7.32,8.85),hallPoint(wcFront,8.56),hallPoint(wcFront,universityBank.liftEdge),
  // Notch the bank, or the ticket-hall slab clips through the upper flight.
  hallPoint(.42,universityBank.liftEdge),[88.0626,-209.768],[98.5581,-231.4082],
  [92.88,-235.22],[87.4,-236.05],[83.66,-234.75],[82.37,-221.10],hallPoint(-1.6,-7.85),
  [83.53,-197.42],[81.76,-186.57],
]
// Fit independently against the exact compiled shell. Do not equate its
// static OSM marker or accessibility icon with the separate lift at
// [72.925,-257.920].
export const universityB={
  marker:[72.995,-255.514] as PlanPoint,
  door:[71.16,6.035,-255.59] as Point,
  sidewalk:[71.16,6.014,-253.67] as Point,
  vuorikatu:{point:[74.04,6.13,-260.49] as Point,outward:Math.PI/2,halfWidth:1.105},
  lift:{x:72.925,z:-257.92,top:6.13},
  stairHead:[67.70,6.13,-264.90] as Point,
  stairFoot:[67.70,y,-251.50] as Point,
  toe:[86.525,y,-230.401] as Point,
  recessOwner:'b741008',shellTile:'0_-2',faces:104,
  sha256:'95d6452f3bb480af8e44838664f77c1d7f6558361b8935160c605591ad755758',
    upright:{faces:138,sha256:'1d4f38a86e81d4e601bd545ada3d7886fe45ed06daa96df0439c8747a9215725'},
} as const
export const universityBThreshold={
  point:universityB.door,halfWidth:1.105,outward:Math.PI,corner:universityB.vuorikatu,
}
export const universityA={
  // The HSL/OSM marker is on the forecourt. The built opening is between
  // the leaves on the authored Vuorikatu façade ~5 m beyond the marker.
  door:vuorikatu(0,D,5.205),
  sidewalk:vuorikatu(0,D,0),
  outward:Math.atan2(-.05,1),
  half:.786,
  intermediate:[87.795,D,-144.933] as Point,
  comb:[91.031,D,-145.131] as Point,
  foot:[90.713,y,-156.864] as Point,
  lowerHall:[85.684,y,-156.723] as Point,
  ways:{vestibule:'18378516',stairs:'18378384',lower:'33187347'},
} as const

export const universityF={
  // Glass pavilion footprint w531021133, independent of A's recessed
  // door. The matching 2025 city orthophoto places the street mouth on
  // the uphill end, next to the west-east public paved approach.
  door:[88.412,11.203,-131.418] as Point,
  sidewalk:[88.704,11.272,-129.256] as Point,
  intermediate:universityA.intermediate,
  comb:[81.428,D,-144.794] as Point,
  foot:[81.004,y,-156.682] as Point,
  half:1.319,stepCount:31,
  ways:{pavilion:'531021133',street:'1124962525',upper:'303856353',junction:'303856355',lower:'303856356'},
}
export const universityFBearing=Math.atan2(
  universityF.door[0]-universityF.intermediate[0],universityF.intermediate[2]-universityF.door[2],
)

// The packed landing is an independent authority. Fail shut if the
// compiler moves the platform rather than cutting the next archive there.
export function universityPublicPackMatches(station:Station){
  if(station.id!==universityStation)return false
  const door=station.entrances.find(door=>door.id===universityEntranceEvidence.B.id)
  return !!door&&door.landing.every((value,i)=>Math.abs(value-universityBank.landing[i])<.011)&&
    station.platform.length===4&&station.platform.every(p=>p[1]===universityPublicLevels.platform)
}
