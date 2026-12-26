import {driverReadout} from '../travel/driver-controls.js'
import type {Session} from '../travel/session.js'
import type {ShiftSummary} from '../travel/shift.js'
import {displayService} from '../travel/depot.js'
import {clamp} from '../core/route.js'
import type {MetroJourney} from '../travel/metro/journey.js'

const metres=(d:number)=>d<999.5?Math.round(d)+' m':(d/1000).toFixed(1)+' km'

/** The trip as the outside cameras show it. Cabs and saloons have their own displays. */
export interface Trip {
  line:string|undefined
  name:string|undefined
  status:string
  warning:string
  progress:number
  here:boolean
  /** The rider's trip ends here. */
  last:boolean
  speed:number
  limit:number
  over:boolean
  gear:'D'|'P'|'R'
  locking:boolean
  doorLabel:string
  doorOpen:boolean
  card:ShiftSummary|null
}

const departure=(seconds:number)=>seconds>0?'Departs in '+Math.ceil(seconds)+' s':''

function instruments({speed,limit,locking,label}:ReturnType<typeof driverReadout>,doorOpen:boolean,parked:boolean,reverse=false){
  const gear:Trip['gear']=reverse?'R':doorOpen||parked?'P':'D'
  return {speed,limit,locking,doorLabel:label,doorOpen,gear}
}

function approach(from:number|undefined,to:number|undefined,distance:number){
  return from===undefined||to===undefined?0:clamp(1-distance/Math.max(1,Math.abs(to-from)),0,1)
}

/** Nobody asks the driver to brake for the stop `closed`. */
export function surfaceTrip(g:Session,closed?:number):Trip{
  const t=g.train,drive=g.mode==='drive',speed=Math.abs(t.speed),rest=speed<.1
  const at=g.stop,here=at>=0&&rest,next=here?at:g.next
  const route=g.route,shown=displayService(route,g.mode==='ride'?g.ride?.run:undefined,t)
  const stop=route.stops[next],distance=stop?Math.abs(stop.s-t.s):0
  const until='until' in t?t.until??0:0
  const last=here&&g.lastStop,leaves=!drive&&t.doors>.78?departure(until):''
  let status='',warning=''
  if(last)status='Last stop'
  else if(shown.phase==='depot-leg')status='Depot run · '+shown.destination
  else if(g.atEnd)status='Terminus'
  else if(!here)status=metres(distance)
  else status=leaves
  const readout=driverReadout(speed,drive?route.pose(t.s).limit:0,t.open,drive?t.doors:0,drive?t.interlock??0:0)
  const over=drive&&readout.over
  if(drive){
    if('emergency' in t&&t.emergency)warning='Emergency brake'
    else if('slip' in t&&t.slip>.35)warning='Wheel slip'
    else if('sand' in t&&t.sand>0)warning='Sanding'
    else if(over)warning='Slow to '+readout.limit+' km/h'
    else if(next===closed)warning=''
    else if(!rest&&at>=0&&speed<2.1)warning='Stop here'
    else if(!rest&&speed>1&&distance<speed*speed/2.34+speed*1.35+6)warning='Brake for stop'
  }
  const summary=drive&&g.atEnd&&!readout.locking&&!t.open?g.shiftSummary():null
  return {line:shown.line,name:stop?.name??stop?.code,status,warning,here,last,
    progress:here?1:approach(route.stops[next-(t.direction??1)]?.s,stop?.s,distance),
    ...instruments(readout,!!t.open,t.doors>.01,t.direction===-1),over,card:summary&&summary.stopsServed>0?summary:null}
}

export function metroTrip(j:MetroJourney):Trip{
  const t=j.train,stop=t?.stop,index=stop??t?.next??j.index(),here=stop!==undefined
  const target=j.route.stops[index],readout=j.manualReadout
  const distance=t&&target&&!j.turning?Math.max(0,target.s-t.s):0
  const left=here&&t?j.seconds(t,stop):0,last=stop===j.route.stops.length-1,ride=j.mode==='ride'
  const status=j.turning?departure(j.shuntWait)||'Turning back':
    !here?metres(distance):last?ride?'Last stop':'Terminus':departure(left)
  const speed=t?.speed??0
  return {line:t?.run.trip.line,name:(j.route.stations[index]??j.station).fi,status,here,last:ride&&last&&!j.turning,
    warning:j.mode==='drive'&&!here&&!j.turning&&speed>1&&distance<speed*speed/2.5+speed*.8?'Brake for stop':'',
    progress:here?1:approach(j.route.stops[index-1]?.s,target?.s,distance),
    ...instruments(readout,j.doorOpen,!!t?.doors),over:readout.over,card:null}
}
