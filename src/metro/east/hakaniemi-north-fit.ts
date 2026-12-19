import {escalatorHeight} from '../escalator/index.js'
import {passage,section,type Lanes} from '../access/passage.js'
import type {Point} from '../stations/frame.js'
import type {Tile} from '../../core/spatial.js'
import {cutStreetShell} from '../access/shell-opening.js'

type PlanPoint=readonly [number,number]
type FlightKind='entry-stairs'|'entry-pair'|'escalator-bank'|'platform-pair'
export type HakaniemiNorthFlight=Readonly<{
  kind:FlightKind
  from:Point
  to:Point
  halfWidth:number
  flatAtEachEnd:number
  lanes?:Lanes
}>

// Horizontal anchors are OSM nodes/ways published for these approaches. The
// artist's cartographic symbols in the HSL map are not geodetic coordinates.
export const hakaniemiNorthAnchors={
  A:{id:'n189412266',street: [196.096,5.67908,-1273.820] as Point,
    pavement:[195.1,5.6315,-1272.65] as Point,
    mappedStairs:[[194.705,-1277.220],[194.388,-1282.980]] as readonly PlanPoint[],
    firstComb:[194.81,5.64,-1276.00] as Point,shortFoot:[194.19,.660,-1286.56] as Point},
  B:{id:'n10719145719',street:[216.817,5.93197,-1273.582] as Point,
    pavement:[218,5.88,-1271] as Point,
    mappedStairs:[[217.125,-1277.247],[216.742,-1283.966]] as readonly PlanPoint[],
    firstComb:[217.23,5.90,-1275.07] as Point,shortFoot:[216.513,.660,-1285.62] as Point},
}
// Building plan surveys the k1 hall. The lower landing has to reconnect to
// the game elevation, so its vertical fit is deliberately separate.
export const hakaniemiNorthHallLevel=.660
export const hakaniemiNorthLowerFit=-16.6
export const hakaniemiNorthPlatform=-21

export const hakaniemiNorthBank:readonly HakaniemiNorthFlight[]=[
  {kind:'entry-pair',from:hakaniemiNorthAnchors.A.firstComb,to:hakaniemiNorthAnchors.A.shortFoot,
    halfWidth:1.75,flatAtEachEnd:0,lanes:[-1,1]},
  {kind:'entry-stairs',from:hakaniemiNorthAnchors.B.firstComb,to:hakaniemiNorthAnchors.B.shortFoot,halfWidth:1.1,flatAtEachEnd:.14},
  {kind:'escalator-bank',from:[205.554,hakaniemiNorthHallLevel,-1283.462],
    to:[207.499,hakaniemiNorthLowerFit,-1236.955],halfWidth:3.63,flatAtEachEnd:7.225,lanes:[-1,1,-1]},
  {kind:'platform-pair',from:[226.287,hakaniemiNorthLowerFit,-1233.543],
    to:[226.092,hakaniemiNorthPlatform,-1217.945],halfWidth:1.79,flatAtEachEnd:2.90,lanes:[-1,1]},
]

// Calibration outlines rather than survey authority. The center crossbar is
// the shared aisle across two short approaches and three bank combs. The east
// return widens to the lift lobby; avoid a rectangular station-sized void.
const stairFoot=hakaniemiNorthAnchors.B.shortFoot[2]
export const hakaniemiNorthHall:readonly PlanPoint[]=[
  [191.94,-1286.69],[191.94,-1292.45],[198.42,-1292.45],[200.13,-1290.58],
  [210.62,-1290.58],[212.57,-1292.45],[226.43,-1292.45],
  [226.43,-1276.64],[219.53,-1276.64],[219.53,stairFoot],
  [213.42,stairFoot],[209.13,-1283.31],[201.93,-1283.31],[196.15,-1286.45],
]
export const hakaniemiCrossOverlap=4.35
const longBank=hakaniemiNorthFlightFit(hakaniemiNorthBank[2])
const landing=(side:number):PlanPoint=>{
  const [x,,z]=longBank.frame(longBank.run-hakaniemiCrossOverlap,side*hakaniemiNorthBank[2].halfWidth)
  return [x,z]
}
export const hakaniemiNorthCrossHall:readonly PlanPoint[]=[
  landing(1),landing(-1),[229.35,landing(-1)[1]],[229.35,-1233.54],[landing(1)[0],-1233.54],
]
export const hakaniemiNorthLifts=[
  {id:'n11230259883',x:220.134,z:-1278.938,from:5.93197,to:hakaniemiNorthHallLevel,travel:'street-hall'},
  {id:'n14384364966',x:222.543,z:-1279.037,from:hakaniemiNorthHallLevel,to:hakaniemiNorthPlatform,travel:'hall-platform'},
  {id:'n3044136850',x:224.368,z:-1279.102,from:hakaniemiNorthHallLevel,to:hakaniemiNorthPlatform,travel:'hall-platform'},
] as const

export function hakaniemiNorthFlightFit(flight:HakaniemiNorthFlight){
  const [x,y,z]=flight.from,[b,v,d]=flight.to,run=Math.hypot(b-x,d-z)
  const dx=(b-x)/run,dz=(d-z)/run,flat=flight.flatAtEachEnd
  const cut=(s:number)=>section([x+dx*s,z+dz*s],[dx,dz],flight.halfWidth)
  const belt=flight.lanes?passage(cut(flat),cut(run-flat),y,v,{
    lanes:flight.lanes,skirt:flight.kind==='entry-pair'?'glass':'metal'}):undefined
  const rest=flight.kind==='entry-stairs'?1.38:0,climb=run-2*flat-rest
  const pause=(run-rest)/2
  const level=(s:number)=>{
    if(belt)return v+escalatorHeight(run-flat-s,belt.len,y-v)
    const active=s-flat-Math.max(0,Math.min(rest,s-pause))
    return y+(v-y)*Math.max(0,Math.min(1,active/climb))
  }
  const frame=(along:number,across=0):Point=>[x+dx*along-dz*across,level(along),z+dz*along+dx*across]
  const sample=(u:number,w:number)=>{
    const along=(u-x)*dx+(w-z)*dz, across=-(u-x)*dz+(w-z)*dx
    if(along>=-1e-6&&along<run+1e-6&&Math.abs(across)<flight.halfWidth)return level(along)
  }
  return {run,level,frame,sample,belt,landing:rest?[pause,pause+rest]:[],slope:belt?(level(run/2-.5)-level(run/2+.5)):Math.abs(v-y)/climb}
}


function stairSoffit(f:HakaniemiNorthFlight,y:number){
  const fit=hakaniemiNorthFlightFit(f)
  const end=Array.from({length:Math.ceil(fit.run*10)},(_,i)=>i/10).find(s=>fit.level(s)+3.27<y)??fit.run
  const corner=(s:number,side:number):PlanPoint=>{
    const [x,,z]=fit.frame(s,f.halfWidth*side)
    return [x,z]
  }
  return {vertices:[corner(0,-1),corner(end,-1),corner(end,1),corner(0,1)],y:[y-.012,y+.012] as const}
}
export function northWindow(label:'A'|'B',distance:number):PlanPoint{
  return label==='A'?[197.45-.05*distance,-1271.54-distance]:[215.225-.051*distance,-1270.16-distance]
}
const northShells=[
  {owner:'b878828',tile:'0_-7',sourceFaces:62,prisms:[stairSoffit(hakaniemiNorthBank[0],5.48)],
    sourceSha256:'8c8dff43890248d96cbf8c970f132e7071290d5d6e14684279086efa6f097729',
    boxes:[[[194.15,5.57,-1275.9],[198.15,8.48,-1270.4]]]},
  {owner:'b879253',tile:'1_-7',sourceFaces:93,prisms:[stairSoffit(hakaniemiNorthBank[1],5.50)],
    sourceSha256:'f0d96dad907f2d46aaeb543e52d3a565f05db06d43e2aeb573de131f24ab7044',
    boxes:[[[214.65,5.82,-1275.72],[219.08,8.73,-1270.2]]]},
] as const
export function fitHakaniemiNorthShell(tile:Tile,withStreetLift=false){
  const cut=northShells.find(e=>e.tile===tile.key)
  if(!cut)return Promise.resolve(tile)
  if(!withStreetLift||cut.owner!=='b879253')return cutStreetShell(tile,cut)
  // The existing Lyyra tile draws an uninterrupted underside at +5.50.
  // Cut the fitted shaft footprint only, not the retail or the facade.
  return cutStreetShell(tile,{...cut,boxes:[...cut.boxes,[[219.19,4.90,-1280.06],[221.08,5.84,-1277.82]]]})

}
