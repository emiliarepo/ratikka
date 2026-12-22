import {keilaniemiFit,type KeilaFit} from '../../metro/keilaniemi/plan.js'
import {KEILANIEMI} from '../../metro/keilaniemi/geometry.js'
import {aaltoApproach,type AaltoLevels} from '../../metro/aalto/layout.js'
import {accessPoints} from '../entrances/index.js'
import {harbourFit,type HarbourJoint} from '../../metro/ruoholahti/junction.js'
import {RUOHOLAHTI} from '../../metro/west/layout.js'
import { centralApproach } from '../../metro/central/layout.js'
import {KOIVUSAARI, LAUTTASAARI, sotkatieAzimuth, sotkatieLanding, westernPlans, westernHall, westernEntryStart} from '../../metro/west/layout.js'
import { escalatorHeight, escalatorSpeed } from '../escalator/index.js'
import { platformFor, stationFrame, type Station } from '../platforms/frame.js'
import { hakaniemiApronHalf, isHakaniemiNorth } from '../../metro/hakaniemi/bank.js'
import { eastSpine } from '../../metro/east/paths.js'
import { hallWalkHalf, planTicketHall, furnishTicketHall, type TicketHall, type FlightSpan } from './hall.js'

import {isTapiolaH,tapiolaHRoute,tapiolaH} from '../../metro/tapiola/h-route.js'

interface Door { entrance:string; x:number; y:number; z:number; bearing:number }

// Straight leads, signed turn radii (right positive), then belt runs on the three straights.
type Plan = [street:number, deck:number, first:number, last:number, entryRun:number, middleRun:number, finalRun:number]
const plans: Record<string, Plan> = {
  ...westernPlans,
}

function turn(from:number, to:number, radius:number) {
  const full = 2 * Math.PI * Math.sign(radius)
  return ((to - from) % full + full) % full
}

export interface PassageLayout {
  length:number
  sample(s:number,offset?:number):{x:number;y:number;z:number;bearing:number;half:number;carry:number;slope:number}
  flights:(FlightSpan&{base:number;speed:number})[]
  breaks:number[]
  station:Station
  entrance:string
  label:string
  hall?:TicketHall
  harbour?:HarbourJoint
  keila?:KeilaFit
  aalto?:AaltoLevels
  lift?:ReturnType<typeof tapiolaHRoute>['lift']
}

export function passage(station:Station, point:Door, deck:0|1, fitKeilaA=false,fitKeilaG=false,fitKeilaF=false):PassageLayout {
  if(point.entrance===tapiolaH&&isTapiolaH(station))return tapiolaHRoute(station)
  const platform = platformFor(station,deck)
  const door = platform.entrances.find(e => e.id === point.entrance)!
  const keila=station.id===KEILANIEMI?keilaniemiFit(station,door,accessPoints([station],fitKeilaA,false,fitKeilaG,fitKeilaF)):undefined
  if(keila)return {length:keila.length,sample:keila.sample,flights:keila.flights,breaks:keila.breaks,
    station,entrance:door.id,label:door.label,hall:keila.hall,harbour:undefined,keila}
  const harbour=station.id===RUOHOLAHTI?harbourFit(station,door,accessPoints([station])):undefined
  const aalto=aaltoApproach(station,point,door)
  const fitted=harbour??aalto??centralApproach(station,point,door)
  const east=eastSpine(point,door.landing)
  const {length,pose,flights,breaks,hall}=fitted??(east
    ? {...east,pose:east.anchor,hall:furnishTicketHall(station,door.label,east.hallSpan.start,east.hallSpan.end)}
    : tangentApproach(station,point,deck))
  const y=door.landing[1]
  function sample(s:number, offset=0) {
    s=Math.max(0,Math.min(length,s))
    const {px,pz,bearing}=pose(s)
    const grade=fitted?.grade(s)
    let height = grade?.height??point.y, slope = grade?.slope??0, carry = 0, half = hallWalkHalf(hall,s)
    if(isHakaniemiNorth(hall)&&s>hall.end-1&&s<=flights[1].s){
      const blend=Math.max(0,hall.end-s)
      const open=hakaniemiApronHalf(s,flights[1])-.36
      half=open+(hall.walkHalf-open)*blend
    }
    for (const f of flights) {
      const d = s-f.s
      const gap = Math.max(-d,d-f.run,0)
      if (gap < 1) half = Math.min(half,1.38 + gap*.16)
      if (d < 0) break
      if (d > f.run) {
        height = f.base + f.rise
        continue
      }
      height = f.base + escalatorHeight(d,f.run,f.rise)
      slope = (escalatorHeight(d+.001,f.run,f.rise)-escalatorHeight(d-.001,f.run,f.rise))/.002
      carry = f.speed
      break
    }
    return {x:px+offset*Math.cos(bearing), y:s===length ? y : height,
      z:pz+offset*Math.sin(bearing), bearing, half, carry, slope}
  }
  return {length,sample,flights,breaks,station,entrance:door.id,label:door.label,hall,harbour:harbour?.harbour,keila:undefined,aalto:aalto?.details,lift:undefined}
}

function tangentApproach(station:Station, point:Door, deck:0|1) {
  const platform=platformFor(station,deck)
  const door=platform.entrances.find(e=>e.id===point.entrance)!
  const [x,y,z] = door.landing
  const [cx,,cz] = stationFrame(platform).centre
  const start = point.bearing + Math.PI
  const sea = station.id===KOIVUSAARI
  const end = sea?sotkatieAzimuth:Math.atan2(cx-x,z-cz)
  const [a,b,r,t,entry,middle,final] = plans[station.platforms ? door.id+':'+deck : door.id]

  // Join the two turning circles by their common forward tangent.
  const ax = point.x + a*Math.sin(start) + r*Math.cos(start)
  const az = point.z - a*Math.cos(start) + r*Math.sin(start)
  const bx = x - b*Math.sin(end) + t*Math.cos(end)
  const bz = z + b*Math.cos(end) + t*Math.sin(end)
  const dx = bx-ax, dz = bz-az
  const straight = Math.sqrt(dx*dx + dz*dz - (t-r)**2)
  const tangent = Math.atan2(dx,-dz) - Math.atan2(t-r,straight)
  const h = start + turn(start,tangent,r)
  const k = h + turn(h,end,t)
  const u = a + (h-start)*r, v = u + straight, w = v + (k-h)*t
  const length = w+b
  const runs = [
    {s:westernEntryStart(door.id,u), run:entry},
    {s:station.id===LAUTTASAARI ? v-middle-2.5 : u+(straight-middle)/2, run:middle},
    {s:length-(sea?sotkatieLanding:2.5)-final, run:final},
  ].filter(f => f.run > 0)
  const total = runs.reduce((n,f) => n + f.run,0)
  let level = point.y
  const flights = runs.map(({s,run}) => {
    const rise = (y-point.y)*run/total
    const base = level
    level += rise
    return {s,run,rise,base,speed:escalatorSpeed(run,Math.abs(rise))}
  })
  const breaks = [0,a,u,v,w,length]
  const hall = westernHall(station,door.label,breaks,flights) ?? planTicketHall(station,door.label,breaks,flights,{firstRadius:r,lastRadius:t})

  function pose(s:number) {
    let bearing:number, px:number, pz:number
    if (s < a) {
      bearing = start
      px = point.x + s*Math.sin(start)
      pz = point.z - s*Math.cos(start)
    } else if (s < v) {
      bearing = start + (Math.min(s,u)-a)/r
      px = ax - r*Math.cos(bearing) + Math.max(0,s-u)*Math.sin(h)
      pz = az - r*Math.sin(bearing) - Math.max(0,s-u)*Math.cos(h)
    } else if (s < w) {
      bearing = h + (s-v)/t
      px = bx - t*Math.cos(bearing)
      pz = bz - t*Math.sin(bearing)
    } else {
      bearing = k
      px = x + (s-length)*Math.sin(k)
      pz = z - (s-length)*Math.cos(k)
    }
    return {bearing,px,pz}
  }
  return {length,pose,flights,breaks,hall}
}
