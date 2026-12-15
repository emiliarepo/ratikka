import {finite,list,numbers,record} from '../core/rc.js'
import {M300_DOORS,M300_DOOR_WIDTH,M300_FLOOR,M300_LENGTH,M300_WIDTH} from './m300/index.js'
import type {Station} from './stations/index.js'
import type {Direction} from './bore/alignment.js'
import type {Point} from './stations/frame.js'

export interface MetroTrip {
  id:string
  line:'M1'|'M2'
  date:string
  fi:string
  sv:string
  departures:number[]
  arrivals:number[]
}
export interface MetroStop {
  station:string
  code:string
  stopId:string
  s:number
  side:'left'
}
export interface MetroDirection extends Direction {
  limits:[number,number][]
  trips:MetroTrip[]
  stops:MetroStop[]
}
export interface MetroData {
  week:string
  stations:Station[]
  directions:MetroDirection[]
}

const text=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0
const point=(v:unknown):v is Point=>numbers(v)&&v.length===3
const timestamp=(v:string)=>Date.parse(v+'T00:00:00Z')
function valid(test:unknown,what:string):asserts test{
  if(!test)throw new Error('Invalid metro '+what)
}
function station(v:unknown):Station{
  valid(record(v)&&text(v.id)&&text(v.fi)&&text(v.sv)&&list(v.platform)&&
    v.platform.length===4&&v.platform.every(point)&&list(v.entrances)&&v.entrances.length,'station')
  const entrances=v.entrances.map(e=>{
    valid(record(e)&&text(e.id)&&text(e.label)&&finite(e.x)&&finite(e.y)&&finite(e.z)&&point(e.landing),'entrance')
    return {id:e.id,label:e.label,x:e.x,y:e.y,z:e.z,landing:e.landing}
  })
  return {id:v.id,fi:v.fi,sv:v.sv,platform:v.platform,entrances}
}

function direction(v:unknown,id:number,stations:Station[],epoch:number):MetroDirection{
  valid(record(v)&&(id===0||id===1)&&v.id===id&&list(v.points)&&v.points.length>=2&&
    list(v.stops)&&v.stops.length===stations.length&&list(v.limits)&&list(v.trips)&&v.trips.length,'direction')
  let previous=-Infinity
  const points=v.points.map((p):[number,number,number,number]=>{
    valid(numbers(p)&&p.length===4&&p[0]>previous,'rail sample')
    previous=p[0]
    return [p[0],p[1],p[2],p[3]]
  })
  valid(points[0][0]===0,'track start')
  const end=previous
  previous=0
  const stops=v.stops.map((s,i):MetroStop=>{
    const station=stations[id===0?i:stations.length-1-i]
    valid(record(s)&&s.station===station.id&&text(s.code)&&text(s.stopId)&&s.side==='left'&&
      finite(s.s)&&s.s>previous+M300_LENGTH&&s.s<end-M300_LENGTH,'platform order')
    previous=s.s
    return {station:station.id,code:s.code,stopId:s.stopId,side:s.side,s:s.s}
  })
  previous=-1
  const limits=v.limits.map((pair):[number,number]=>{
    valid(numbers(pair)&&pair.length===2&&pair[0]>previous&&pair[1]>0&&pair[1]<=100,'speed limit')
    previous=pair[0]
    return [pair[0],pair[1]]
  })
  valid(limits[0]?.[0]===0,'initial speed limit')
  const seen=new Set<string>()
  const last=stops.map(()=>-Infinity)
  const trips=v.trips.map((t):MetroTrip=>{
    valid(record(t)&&text(t.id)&&text(t.date)&&text(t.fi)&&text(t.sv)&&(t.line==='M1'||t.line==='M2')&&
      numbers(t.departures)&&numbers(t.arrivals)&&t.arrivals.length===stops.length&&t.departures.length===stops.length,'trip')
    const day=(timestamp(t.date)-epoch)/1000,key=t.date+'/'+t.id
    valid(day>=0&&day<604800&&!seen.has(key),'service date or duplicate trip')
    seen.add(key)
    let before=-Infinity
    for(let i=0;i<stops.length;i++){
      const departure=t.departures[i]
      valid(departure>before&&departure>=0&&departure===t.arrivals[i]&&day+departure>=last[i]+90,'timetable order')
      last[i]=day+departure
      before=departure
    }
    return {id:t.id,date:t.date,fi:t.fi,sv:t.sv,line:t.line,arrivals:t.arrivals,departures:t.departures}
  })
  return {id,points,limits,trips,stops}
}

export function readMetro(v:unknown):MetroData{
  valid(record(v)&&v.version===1&&text(v.week)&&list(v.directions)&&v.directions.length===2&&
    list(v.stations)&&v.stations.length>=2&&record(v.train),'coverage')
  const train=v.train
  valid(train.type==='M300'&&train.length===M300_LENGTH&&train.width===M300_WIDTH&&train.floor===M300_FLOOR&&
    train.doorWidth===M300_DOOR_WIDTH&&numbers(train.doors)&&train.doors.length===M300_DOORS.length&&
    train.doors.every((d,i)=>d===M300_DOORS[i]),'train geometry')
  const epoch=timestamp(v.week),stations=v.stations.map(station)
  valid(Number.isFinite(epoch)&&new Set(stations.map(s=>s.id)).size===stations.length,'station inventory')
  return {week:v.week,stations,directions:v.directions.map((d,i)=>direction(d,i,stations,epoch))}
}
