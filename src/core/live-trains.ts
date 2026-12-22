import {list,record} from './rc.js'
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
const FRESH=3*60e3,EVERY=30e3,PATIENCE=6000,WEEK=7*86400
// A pause leaves the game's clock behind. Up to here the real trains still make sense beside it.
const DRIFT=300
const service='https://rata.digitraffic.fi/api/v1/live-trains/station/'
const wanted='?arrived_trains=0&arriving_trains=0&departed_trains=0&departing_trains=40&include_nonstopping=false'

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

/** The game clock of a moment, in the week that the clock is in. */
export function clockAt(time:number,near:number){
  const at=helsinkiTime(new Date(time))
  return at+Math.round((near-at)/WEEK)*WEEK
}

/** Real trains from Fintraffic's open data, for the stations somebody looks at. */
export class LiveTrains{
  private readonly stations=new Map<string,{asked:number,time:number,trains:readonly LiveTrain[]}>()
  /** Called when a station has news. */
  onNews=()=>{}
  constructor(private readonly get:typeof fetch=(url,init)=>fetch(url,init),private readonly now=()=>Date.now()){}
  /** The trains still to leave, or nothing when that is not known or the game is at another time.
   *  Looking is what asks for news, so an unseen station is never asked about. */
  at(station:string,clock:number):readonly LiveTrain[]|undefined{
    const now=this.now()
    if(Math.abs(clockAt(now,clock)-clock)>DRIFT)return
    const known=this.stations.get(station)
    if(now-(known?.asked??-Infinity)>=EVERY)void this.ask(station)
    if(!known||now-known.time>FRESH)return
    return known.trains.filter(t=>Math.max(t.scheduled,t.cancelled?0:t.expected)>now-30e3)
  }
  private async ask(station:string){
    const known=this.stations.get(station)??{asked:0,time:-Infinity,trains:[]}
    known.asked=this.now()
    this.stations.set(station,known)
    try{
      const response=await this.get(service+encodeURIComponent(station)+wanted,
        {credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(PATIENCE)})
      if(!response.ok)return
      const trains=readTrains(await response.json(),station)
      if(!trains)return
      known.trains=trains
      known.time=this.now()
      this.onNews()
    }catch{
      // The boards go on with the stored timetable.
    }
  }
}
