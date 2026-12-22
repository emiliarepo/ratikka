import {eastFixtures,isEastHall} from '../east/halls.js'
import type {Station} from '../stations/frame.js'
import {concourseFor,type ConcourseStyle,type FareZone} from '../stations/profiles.js'

export interface TicketHallObstacle {
  s:number
  offset:number
  halfS:number
  halfOffset:number
}

export interface TicketHallFixture {
  kind:'machine'|'reader'|'pillar'|'lift'|'alcove'
  s:number
  offset:number
  facing:1|-1
  label?:string
}

export interface TicketHall {
  stationId:string
  nameFi:string
  nameSv:string
  zone:FareZone
  style:ConcourseStyle
  start:number
  end:number
  halfWidth:number
  walkHalf:number
  ceiling:number
  exits:readonly string[]
  activeExit:string
  hasLift:boolean
  exitAlcoves:boolean
  hasShops:boolean
  hasCompass:boolean
  accent:number
  floorTint:number
  wallTint:number
  ceilingTint:number
  fixtures:readonly TicketHallFixture[]
  obstacles:readonly TicketHallObstacle[]
}

export interface FlightSpan {
  s:number
  run:number
  rise:number
}

export interface BendRadii {
  firstRadius?:number
  lastRadius?:number
}

const CORRIDOR_WALK_HALF=1.54
const WALL_WALK_INSET=.36
const TAPER_SPAN=1
const MIN_HALL_LENGTH=6.4
const MAX_HALL_LENGTH=16
const FLIGHT_BUFFER=1.2
const PORTAL_BUFFER=2.5

function subtractInterval(spans:[number,number][],cutStart:number,cutEnd:number):[number,number][]{
  const out:[number,number][]=[]
  for(const [a,b] of spans){
    if(cutEnd<=a||cutStart>=b){
      out.push([a,b])
      continue
    }
    if(cutStart>a)out.push([a,cutStart])
    if(cutEnd<b)out.push([cutEnd,b])
  }
  return out
}

export function planTicketHall(
  station:Station,
  activeExit:string,
  breaks:readonly number[],
  flights:readonly FlightSpan[],
  bends?:BendRadii,
):TicketHall|undefined{
  if(breaks.length<6)return undefined
  const length=breaks[breaks.length-1]
  // Straight segments in passage(): [0, a], [u, v], [w, length].
  // Keep clear of tight turns adjacent to [u, v] so a curved corridor wall never intrudes into the hall.
  const firstPad=bends?.firstRadius?Math.min(7.5,Math.abs(bends.firstRadius)+2.2):0
  const lastPad=bends?.lastRadius?Math.min(7.5,Math.abs(bends.lastRadius)+2.2):0
  const midStart=breaks[2],midEnd=breaks[3]
  const paddedMid:[number,number]=midEnd-midStart>=MIN_HALL_LENGTH+firstPad+lastPad+1.4
    ?[midStart+firstPad,midEnd-lastPad]
    :midEnd-midStart>=MIN_HALL_LENGTH+lastPad+1.4
      ?[midStart,midEnd-lastPad]
      :[midStart,midEnd]
  let candidates:[number,number][]=[
    [breaks[0],breaks[1]],
    paddedMid,
    [breaks[4],breaks[5]],
  ]
  candidates=subtractInterval(candidates,0,PORTAL_BUFFER)
  candidates=subtractInterval(candidates,length-PORTAL_BUFFER,length)
  for(const f of flights){
    candidates=subtractInterval(candidates,f.s-FLIGHT_BUFFER,f.s+f.run+FLIGHT_BUFFER)
  }
  const usable=candidates.filter(([a,b])=>b-a>=MIN_HALL_LENGTH+1.2)
  if(!usable.length)return undefined

  // Prefer the level straight immediately upstream of the longest descent flight.
  const mainFlight=flights.reduce<FlightSpan|undefined>((best,f)=>!best||f.run>best.run?f:best,undefined)
  const upstream=mainFlight?usable.filter(([,b])=>b<=mainFlight.s+FLIGHT_BUFFER+1e-6):[]
  const chosen=upstream.length
    ?upstream[upstream.length-1]
    :usable.reduce((best,span)=>(span[1]-span[0]>best[1]-best[0]?span:best))

  const available=chosen[1]-chosen[0]-1.2
  const hallLength=Math.min(MAX_HALL_LENGTH,Math.max(MIN_HALL_LENGTH,available))
  const end=chosen[1]-.6
  const start=end-hallLength
  return furnishTicketHall(station,activeExit,start,end)
}

export function furnishTicketHall(station:Station,activeExit:string,start:number,end:number,width?:number):TicketHall {
  const mid=(start+end)/2,hallLength=end-start
  const {accent,concourse}=concourseFor(station.id)
  const halfWidth=width??(station.id==='1000108'?3.57:concourse.halfWidth)
  const walkHalf=halfWidth-WALL_WALK_INSET
  const exits=[...new Set(station.entrances.map(e=>e.label))]

  const fixtures:TicketHallFixture[]=[]
  const obstacles:TicketHallObstacle[]=[]

  const hall:TicketHall={
    stationId:station.id,
    nameFi:station.fi,
    nameSv:station.sv,
    zone:concourse.zone,
    style:concourse.style,
    start,
    end,
    halfWidth,
    walkHalf,
    ceiling:concourse.ceiling,
    exits,
    activeExit,
    hasLift:concourse.hasLift,
    exitAlcoves:concourse.exitAlcoves,
    hasShops:concourse.hasShops,
    hasCompass:concourse.hasCompass,
    accent,
    floorTint:concourse.floorTint,
    wallTint:concourse.wallTint,
    ceilingTint:concourse.ceilingTint,
    fixtures,
    obstacles,
  }
  if(isEastHall(hall))return {...hall,...eastFixtures(hall)}

  // Open-plan HSL card reader pillars (lukijapilarit) across the concourse flanks near the escalator throat.
  // Central lane |offset| <= 1.65 stays clear for unobstructed straight-through walking and QA raycasts.
  const readerS=end-Math.min(2.1,hallLength*.22)
  const readerOffsets=halfWidth>=4.8?[-3.35,-2.12,2.12,3.35]:[-2.12,2.12]
  for(const offset of readerOffsets){
    fixtures.push({kind:'reader',s:readerS,offset,facing:offset<0?1:-1})
    obstacles.push({s:readerS,offset,halfS:.24,halfOffset:.24})
  }

  // HSL ticket machines (lippuautomaatit) lined along the left concourse wall.
  const machineOffset=-(halfWidth-.44)
  const machineCount=hallLength>=11?3:2
  for(let i=0;i<machineCount;i++){
    const ms=mid+1.2+(i-(machineCount-1)/2)*1.45
    fixtures.push({kind:'machine',s:ms,offset:machineOffset,facing:1})
    obstacles.push({s:ms,offset:machineOffset,halfS:.48,halfOffset:.4})
  }

  // Cylindrical concourse columns framing the central walkway on wide halls.
  if(halfWidth>=4.4){
    const pillarOffset=halfWidth-1.55
    const pillarRows=hallLength>=11.5?[start+3.4,end-3.6]:[mid]
    for(const ps of pillarRows){
      for(const side of [-1,1] as const){
        const offset=side*pillarOffset
        fixtures.push({kind:'pillar',s:ps,offset,facing:side===1?-1:1})
        obstacles.push({s:ps,offset,halfS:.32,halfOffset:.32})
      }
    }
  }

  // Lift lobby (Hissi / Hiss) recessed into the right concourse wall.
  if(concourse.hasLift){
    fixtures.push({kind:'lift',s:mid+1.0,offset:halfWidth-.06,facing:-1})
  }

  // Shared-hub exit alcoves (e.g. Sörnäinen A–E) on the streetward flanks.
  if(concourse.exitAlcoves&&exits.length>1){
    const others=exits.filter(l=>l!==activeExit)
    others.slice(0,2).forEach((label,idx)=>{
      const side:1|-1=idx===0?1:-1
      fixtures.push({kind:'alcove',s:start+2.1,offset:side*(halfWidth-.08),facing:side===1?-1:1,label})
    })
  }

  return hall
}

export function hallWalkHalf(hall:TicketHall|undefined,s:number):number{
  if(!hall||s<=hall.start||s>=hall.end)return CORRIDOR_WALK_HALF
  const t=Math.min(1,(s-hall.start)/TAPER_SPAN,(hall.end-s)/TAPER_SPAN)
  return CORRIDOR_WALK_HALF+(hall.walkHalf-CORRIDOR_WALK_HALF)*t
}

export function resolveHallCollision(
  hall:TicketHall|undefined,
  s:number,
  offset:number,
  radius=.3,
):{s:number;offset:number}{
  if(!hall||s<hall.start-1||s>hall.end+1)return {s,offset}
  let curS=s,curO=offset
  for(const obs of hall.obstacles){
    const ds=curS-obs.s
    const dO=curO-obs.offset
    const limS=obs.halfS+radius
    const limO=obs.halfOffset+radius
    if(Math.abs(ds)<limS&&Math.abs(dO)<limO){
      const penS=limS-Math.abs(ds)
      const penO=limO-Math.abs(dO)
      if(penO<=penS){
        curO=obs.offset+(dO>=0?limO:-limO)
      }else{
        curS=obs.s+(ds>=0?limS:-limS)
      }
    }
  }
  return {s:curS,offset:curO}
}
