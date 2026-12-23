import {isNonRevenueLine} from '../../travel/depot.js'

// Keys identify services, not array positions or assumptions about a terminus.
export interface Direction {
  key: string
  line: string
  destination: string
  ride: boolean
  vehicle?: 'sm5'
  alias?: string
  stops: readonly {code:string, name:string, name_sv?:string}[]
}

/** The stop that tells the two ways round the airport ring apart. */
function ringStop(d:Direction){
  if(d.vehicle!=='sm5'||d.stops[0]?.name!==d.destination)return
  const airport=d.stops.findIndex(s=>s.name==='Lentoasema')
  return d.stops.slice(0,Math.max(0,airport)).find(s=>s.name==='Tikkurila'||s.name==='Myyrmäki')?.name
}
export function wayLabel(d:Direction){
  const via=ringStop(d)
  return via?'Round trip by '+via+' and the airport':'→\u00a0'+d.destination
}

export function reverse<T extends Direction>(directions:readonly T[],current:T):T|undefined {
  if(current.vehicle==='sm5'){
    // The Ring Rail runs both ways round under two letters. Other lines come back as themselves.
    const other=current.line==='I'?'P':current.line==='P'?'I':current.line
    return directions.find(d=>d.vehicle==='sm5'&&d.line===other&&d.key!==current.key&&d.ride===current.ride&&
      d.stops[0].name===current.destination&&d.destination===current.stops[0].name)
  }
  return directions.find(d=>d.line===current.line&&d.key!==current.key&&d.ride===current.ride)
}

/** One row for each line on offer. An unplayable variant never hides a playable one. */
export function lineRows<T extends Direction>(directions:readonly T[]){
  const grouped=new Map<string,T>()
  for(const d of directions){
    if(isNonRevenueLine(d.line,d.vehicle))continue
    const key=d.vehicle==='sm5'?d.key:d.line,saved=grouped.get(key)
    if(!saved||d.ride&&!saved.ride)grouped.set(key,d)
  }
  return [...grouped.values()]
}

// Keep each variant listed until its own service and street checks pass.
const betaLines=new Set(['M1','M2'])
export function isBeta(d:Pick<Direction,'line'|'ride'>){
  return d.ride&&betaLines.has(d.line)
}

export function runningDays(line:string){
  if(line==='1T'||line==='5T')return 'Sat–Sun'
  if(line==='1'||line==='5')return 'Mon–Fri'
  return ''
}
