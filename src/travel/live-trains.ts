import {list,record} from '../core/rc.js'
import {helsinkiTime} from './session.js'

/** A real train that stops at a station. Times are milliseconds since 1970. */
export interface LiveTrain {
  line:string
  /** Station codes after this one, up to where the train ends. */
  calls:readonly string[]
  track:string
  scheduled:number,expected:number
  cancelled:boolean
}
/** A whole trip of a real train, with one entry for each stop. */
export interface LiveTrip {
  line:string
  number:number
  stations:readonly string[]
  scheduled:{arrivals:number[],departures:number[]}
  expected:{arrivals:number[],departures:number[]}
  cancelled:boolean
  /** The first and the last station that it still calls at, when only a part of the trip runs. */
  part?:readonly [from:number,to:number]
  /** The tracks where the trip begins and ends. */
  tracks:readonly [from:string,to:string]
}
const FRESH=3*60e3,EVERY=30e3,PATIENCE=6000,WEEK=7*86400
// A pause leaves the game's clock behind. Up to here the real trains still make sense beside it.
const DRIFT=300
const service='https://rata.digitraffic.fi/api/v1/live-trains/station/'
// Fintraffic counts the minutes before a departure, so these are the trains still to come.
const boards='?minutes_before_arrival=0&minutes_after_arrival=0&minutes_after_departure=0&minutes_before_departure=60&include_nonstopping=false'
/** Seconds from now in which every departure from a station is known, also from an answer that is a few minutes old. */
export const AHEAD=3600-FRESH/1e3
/** Seconds before and after now in which every train through a station is known. */
export const BEFORE=3600,AFTER=4800
const trips='?minutes_before_arrival=0&minutes_after_arrival=0&minutes_before_departure='+AFTER/60+
  '&minutes_after_departure='+BEFORE/60+'&include_nonstopping=false'

/** The departures from one station in an answer from Fintraffic, soonest first. */
export function readTrains(value:unknown,station:string):LiveTrain[]|null{
  if(!list(value))return null
  const trains:LiveTrain[]=[]
  for(const train of value){
    if(!record(train)||!list(train.timeTableRows)||train.deleted===true)continue
    const line=typeof train.commuterLineID==='string'&&train.commuterLineID||
      (typeof train.trainType==='string'?train.trainType+' '+String(train.trainNumber):'')
    const rows=train.timeTableRows.filter(record)
    rows.forEach((row,i)=>{
      if(row.stationShortCode!==station||row.type!=='DEPARTURE'||row.trainStopping===false||row.actualTime!==undefined)return
      const scheduled=Date.parse(String(row.scheduledTime)),estimate=Date.parse(String(row.liveEstimateTime))
      if(!Number.isFinite(scheduled))return
      const calls=rows.slice(i+1).filter(r=>r.type==='ARRIVAL'&&r.trainStopping!==false).map(r=>String(r.stationShortCode))
      trains.push({line,calls,track:typeof row.commercialTrack==='string'?row.commercialTrack:'',scheduled,
        expected:Number.isFinite(estimate)?estimate:scheduled,cancelled:row.cancelled===true||train.cancelled===true})
    })
  }
  return trains.sort((a,b)=>a.scheduled-b.scheduled)
}

/** The whole trips in an answer from Fintraffic. */
export function readTrips(value:unknown):LiveTrip[]|null{
  if(!list(value))return null
  const found:LiveTrip[]=[]
  for(const train of value){
    if(!record(train)||!list(train.timeTableRows)||train.deleted===true||typeof train.commuterLineID!=='string')continue
    const stations:string[]=[],arrived=[false],times=()=>({arrivals:[] as number[],departures:[] as number[]})
    const scheduled=times(),expected=times(),tracks=['','']
    let from=Infinity,to=-1
    for(const row of train.timeTableRows){
      if(!record(row)||row.trainStopping===false)continue
      const station=String(row.stationShortCode),plan=Date.parse(String(row.scheduledTime))
      const now=Date.parse(String(row.actualTime??row.liveEstimateTime??row.scheduledTime))
      let i=stations.length-1
      const departs=row.type==='DEPARTURE'
      if(!departs||i<0||stations[i]!==station||!arrived[i]){
        i=stations.push(station)-1
        scheduled.arrivals[i]=scheduled.departures[i]=plan
        expected.arrivals[i]=expected.departures[i]=now
      }
      arrived[i]=!departs
      if(departs){scheduled.departures[i]=plan;expected.departures[i]=now}
      const track=typeof row.commercialTrack==='string'?row.commercialTrack:''
      if(departs&&!i)tracks[0]=track
      tracks[1]=track
      if(row.cancelled===true)continue
      if(departs)from=Math.min(from,i)
      else to=i
    }
    if(stations.length<2||![scheduled,expected].every(t=>[...t.arrivals,...t.departures].every(Number.isFinite)))continue
    const whole=from===0&&to===stations.length-1
    found.push({line:train.commuterLineID,number:Number(train.trainNumber),stations,scheduled,expected,
      cancelled:train.cancelled===true||from>=to,...whole||from>=to?{}:{part:[from,to] as const},tracks:[tracks[0],tracks[1]]})
  }
  return found
}

/** The game clock of a moment, in the week that the clock is in. */
export function clockAt(time:number,near:number){
  const at=helsinkiTime(new Date(time))
  return at+Math.round((near-at)/WEEK)*WEEK
}

interface Answer<T> {asked:number,time:number,value?:T}

/** Real trains from Fintraffic's open data, for the stations somebody looks at. */
export class LiveTrains{
  private readonly answers=new Map<string,Answer<unknown>>()
  /** Called when a station has news. */
  onNews=()=>{}
  constructor(private readonly get:typeof fetch=(url,init)=>fetch(url,init),private readonly now=()=>Date.now()){}
  /** Whether the game's clock shows the real time. */
  present(clock:number){
    return Math.abs(clockAt(this.now(),clock)-clock)<=DRIFT
  }
  /** The trains still to leave, or nothing when that is not known or the game is at another time.
   *  Looking is what asks for news, so an unseen station is never asked about. */
  at(station:string,clock:number):readonly LiveTrain[]|undefined{
    const now=this.now(),trains=this.look(station+boards,clock,EVERY,value=>readTrains(value,station),()=>this.onNews())
    // Trains that call twice bring later departures with them, and those are not all.
    return trains?.filter(t=>t.scheduled<=now+AHEAD*1e3&&Math.max(t.scheduled,t.cancelled?0:t.expected)>now-30e3)
  }
  /** Whole trips of the trains that pass a station about now. The list changes only with news. */
  through(station:string,clock:number):readonly LiveTrip[]|undefined{
    return this.look(station+trips,clock,2*EVERY,readTrips)
  }
  private look<T>(address:string,clock:number,every:number,read:(value:unknown)=>T|null,news=()=>{}):T|undefined{
    if(!this.present(clock))return
    const now=this.now(),known=this.answers.get(address) as Answer<T>|undefined
    if(now-(known?.asked??-Infinity)>=every)void this.ask(address,known??{asked:now,time:-Infinity},read,news)
    return known&&now-known.time<=FRESH?known.value:undefined
  }
  private async ask<T>(address:string,known:Answer<T>,read:(value:unknown)=>T|null,news:()=>void){
    known.asked=this.now()
    this.answers.set(address,known)
    try{
      const response=await this.get(service+encodeURI(address),
        {credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(PATIENCE)})
      if(!response.ok)return
      const value=read(await response.json())
      if(!value)return
      known.value=value
      known.time=this.now()
      news()
    }catch{
      // The stored timetable goes on.
    }
  }
}
