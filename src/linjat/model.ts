import {interchange} from '../lahijuna/transfers.js'
import {isNonRevenueLine} from '../core/depot.js'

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

export function directionLabel(d:Direction){
  if(d.vehicle!=='sm5'||d.stops[0]?.name!==d.destination)return d.destination
  const airport=d.stops.findIndex(s=>s.name==='Lentoasema')
  const via=d.stops.slice(0,Math.max(0,airport)).find(s=>s.name==='Tikkurila'||s.name==='Myyrmäki')
  return via?via.name+' → Lentoasema → '+d.destination:d.destination
}

export function playableLines(directions:readonly Direction[]):string[]{
  return [...new Set(directions.filter(d=>d.ride&&!isNonRevenueLine(d.line)).map(d=>d.line))]
}

/** Depot runs keep their names in traffic and on displays, but nobody picks one. */
const offered=(d:Direction,current:Direction|null=null)=>!isNonRevenueLine(d.line)||d.key===current?.key

export function reverse<T extends Direction>(directions:readonly T[],current:T):T|undefined {
  if(current.vehicle==='sm5'){
    const other=current.line==='I'?'P':'I'
    return directions.find(d=>d.vehicle==='sm5'&&d.line===other&&d.ride===current.ride&&
      d.stops[0].name===current.destination&&d.destination===current.stops[0].name)
  }
  return directions.find(d=>d.line===current.line&&d.key!==current.key&&d.ride===current.ride)
}

export function atPlatform<T extends Direction>(directions:readonly T[],code:string|null):T[]{
  return code?directions.filter(d=>offered(d)&&d.stops.some(s=>s.code===code)):[]
}

// Keep physical boarding codes separate. A station transfer moves the
// map selection to the actual stop on the chosen route.
export function stationConnections<T extends Direction>(directions:readonly T[],code:string){
  const stops=interchange(code)
  if(!stops)return atPlatform(directions,code)
  const rows=directions.filter(d=>d.ride&&(d.line==='15'||d.vehicle==='sm5')&&
    d.stops.some(s=>stops.includes(s.code)))
  if(!rows.some(d=>d.vehicle==='sm5'))return atPlatform(directions,code)
  return [...new Set([...atPlatform(directions,code),...rows])]
}

export function connectingStop<T extends {code:string}>(stops:readonly T[],code:string){
  const same=stops.find(s=>s.code===code)
  if(same)return same
  const hub=interchange(code)
  return hub&&stops.find(s=>hub.includes(s.code))
}

const fold=(text:string)=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()

// Exact line and stop numbers, substring search for names in either language.
export function matches(d:Direction,query:string):boolean{
  const terms=fold(query).replace(/^#/,'').split(/\s+/).filter(Boolean)
  const names=fold([d.destination,d.alias,...d.stops.flatMap(s=>[s.code,s.name,s.name_sv])].join(' '))
  return terms.every(t=>/^\d+[a-z]?$/.test(t)
    ?t===fold(d.line)||d.stops.some(s=>s.code.slice(1)===t)
    :names.includes(t)||fold(d.line).startsWith(t))
}

// A search may match just one direction (a boarding code, for example).
// Preserve the current direction when possible; prefer a playable service
// when the atlas also contains an unplayable variant with the same number.
export function lineRows<T extends Direction>(directions:readonly T[],current:T|null,query=''){
  const grouped=new Map<string,T>()
  for(const d of directions){
    if(!offered(d,current)||query&&!matches(d,query))continue
    const key=d.vehicle==='sm5'?d.key:d.line
    const saved=grouped.get(key)
    if(!saved||d.ride&&!saved.ride||d.key===current?.key&&saved.ride===d.ride)grouped.set(key,d)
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

// Keep the clock time when choosing a variant that needs a different day.
export function serviceTime(line:string,time:number){
  const day=Math.floor(time/86400),weekday=((day%7)+7)%7
  const days=runningDays(line)
  if(days==='Sat–Sun'&&weekday<5)return time+(5-weekday)*86400
  if(days==='Mon–Fri'&&weekday>4)return time+(7-weekday)*86400
  return time
}
