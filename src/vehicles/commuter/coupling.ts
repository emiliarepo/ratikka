// Commuter trains: which type and how many units run when, and where each unit stands.
import {mod,smooth,type Route} from '../../core/route.js'
import {isTrain,lineStocks,trains,trainStock,type TrainStock} from '../train-type.js'

/** What a run or a moving train says about its units. A train without this is a single unit. */
export interface Coupled {
  units?:number
  /** Unit 0 is at the front. Otherwise it is at the rear. It is the end at the buffers in Helsinki. */
  mirrored?:boolean
  /** The type. A moving vehicle can also be a tram. */
  stock?:string
}
/** Any train of the timetable, or the player's own. */
type Train=Coupled & {s:number,flip?:boolean,run?:Coupled|null}
export type Day='week'|'sat'|'sun'

// Trains with more than one unit or of the newer type, by when they leave Helsinki or come in: two units, or
// as many as x says, or a single Sm7. Between the first and the last time of a row every train was like that,
// on most weekdays from Tuesday 15 to Friday 18 December 2026 and on that weekend. Everything else is a single
// unit of the usual type. From the open data on train compositions:
// Fintraffic / digitraffic.fi, CC BY 4.0. See docs/commuter-rail.md.
type Times=Partial<Record<`${Day} ${'out'|'in'}`,string>>
const formations:Readonly<Record<string,Times>>={
  A:{'week out':'07:53','week in':'08:33'},
  D:{
    'week out':'16:05x3',
    'week in':'07:30x3',
  },
  E:{'week out':'06:17-08:27 14:57-18:57','week in':'06:35 07:35-09:35 16:05-20:05'},
  H:{'week in':'07:55'},
  I:{'week out':'05:36 06:16-08:56 13:56-17:26','sat out':'09:36 10:06'},
  K:{'week out':'05:01 06:11-08:31 14:21-18:01','week in':'06:21 07:26-09:46 15:36-19:16',
    'sat out':'00:51 22:59-23:21','sat in':'00:18-00:39','sun out':'00:51','sun in':'00:39'},
  L:{'week out':'05:33-06:03','sat out':'00:03 23:33','sat in':'00:53-01:53','sun out':'00:03','sun in':'00:53-01:53'},
  P:{'week out':'06:28-07:58 13:38-18:38'},
  R:{
    'week out':'04:20 05:10=sm7 05:40x3 06:10 06:40x3 07:10x4 07:40-10:10 10:40=sm7 11:10x3 11:40 12:10=sm7 12:40 13:10=sm7 13:40-14:40 15:10x4 15:30x3=sm2 15:50x4 16:10-16:26x3=sm2 16:45x3 17:10x4 17:40-18:10 18:40-19:10=sm7 19:40-21:10 21:40=sm7 22:10-22:40 23:40x3',
    'week in':'00:49=sm7 05:49-06:19 06:49x3 07:19x3=sm2 07:49x4 08:04x3=sm2 08:19x3 08:29x3=sm2 08:49x4 09:19-10:19 10:49=sm7 11:19-12:49 13:19=sm7 13:49 14:19=sm7 14:49-16:19 16:49x3 17:19-18:19 18:49=sm7 19:19x3 19:49 20:19x4 20:49 21:19=sm7 21:49-22:49 23:49=sm7',
    'sat out':'00:40 07:10 09:10x3 09:40-12:10 12:40=sm7 13:10-14:40 15:10x3 15:40=sm7 16:10-17:40 18:10=sm7 18:40 19:10x3 19:40-20:10 20:40=sm7 21:10 22:10-23:40',
    'sat in':'00:49 08:49 09:49-11:19 11:49x3 12:19 12:49x4 13:19-14:19 14:49x3 15:19=sm7 15:49-17:19 17:49=sm7 18:19-19:49 20:19=sm7 20:49x3 21:19-22:49',
    'sun out':'00:40 07:10 09:10x3 09:40 11:10-12:10 12:40=sm7 13:10-14:40 15:10x3 15:40=sm7 16:10-16:40 17:10x3 17:40 18:10=sm7 18:40-19:40 22:10 23:40',
    'sun in':'11:19-11:49 12:19=sm7 12:49-14:19 14:49x3 15:19=sm7 15:49-17:19 17:49=sm7 18:19-18:49 19:49 20:19=sm7 20:49 21:19x3 21:49 22:49',
  },
  T:{
    'sat out':'01:51-02:51',
    'sat in':'02:09-05:09',
    'sun out':'01:51-02:51',
    'sun in':'02:09-06:09',
  },
  U:{'week out':'06:37x3 07:12-08:12 13:42-20:42','week in':'07:19-07:49 08:19x3 08:49-09:49 15:19-22:19',
    'sat out':'10:12-19:12 23:12','sat in':'11:49-20:49','sun out':'11:12-18:42','sun in':'12:49-20:19'},
  Y:{'week out':'06:52 15:23-16:23','week in':'08:40 17:10-18:10'},
  Z:{
    'week out':'00:10 06:30=sm7 07:30 09:45=sm7 12:45 13:45-14:45=sm7 15:35x3 16:35x3=sm2 17:45=sm7 18:45 20:45=sm7 21:45',
    'week in':'00:19 06:33 07:24x3 08:24x3=sm2 09:05=sm7 10:14 12:14=sm7 15:14 16:14-17:14=sm7 20:14=sm7 21:14 23:14=sm7',
    'sat out':'07:45-11:45=sm7 12:45 13:45-14:45=sm7 15:45 16:45-17:45=sm7 18:45 19:45-20:45=sm7 21:45',
    'sat in':'00:19-01:29 10:14-14:14=sm7 15:14 16:14-17:14=sm7 18:14 19:14-20:14=sm7 21:14 22:14-23:14=sm7',
    'sun out':'09:45 10:45-11:45=sm7 12:45 13:45-14:45=sm7 15:45 16:45-17:45=sm7 18:45 19:45-20:45=sm7',
    'sun in':'12:14 13:14-14:14=sm7 15:14 16:14-17:14=sm7 18:14 19:14-20:14=sm7 21:14 22:14-23:14=sm7',
  },
}
const DAY=86400,SLACK=180
const seconds=(text:string)=>{
  const [h,m]=text.split(':').map(Number)
  return h*3600+m*60
}
const table=new Map(Object.entries(formations).map(([line,times])=>[line,new Map(Object.entries(times).map(([when,rows])=>
  [when,rows.split(' ').map(row=>{
    const [when,stock]=row.split('='),[span,units=stock==='sm7'?'1':'2']=when.split('x'),[from,to=from]=span.split('-')
    return {from:seconds(from)-SLACK,to:seconds(to)+SLACK,units:Number(units),stock:isTrain(stock)?stock:undefined}
  })]))]))

/** The type and the units of the real train that leaves Helsinki, or comes in there, at this time. day 0 is Monday. */
export function realTrain(line:string|undefined,way:'out'|'in',day:number,time:number){
  const date=((day+Math.floor(time/DAY))%7+7)%7,at=(time%DAY+DAY)%DAY
  const rows=table.get(line??'')?.get((date===5?'sat':date===6?'sun':'week')+' '+way)
  const {units=1,stock=trainStock(line)}=rows?.find(({from,to})=>at>=from&&at<=to)??{}
  return {units,stock}
}

/** The most units of this type that a train of this line ever has. */
export const mostUnits=(line:string|undefined,stock=trainStock(line))=>
  Math.max(1,...[...table.get(line??'')?.values()??[]].flat().map(row=>(row.stock??trainStock(line))===stock?row.units:1))

type Typed=Pick<Coupled,'stock'> & {run?:Coupled|null}
/** What type this train is. */
export function stockOf(route:Pick<Route,'line'>,t?:Typed|null):TrainStock{
  const stock=t?.stock??t?.run?.stock
  return isTrain(stock)?stock:trainStock(route.line)
}
/** Metres over the couplers of one unit. */
export const unitLength=(stock:TrainStock)=>trains[stock].half*2
/** Half the length of the whole train. */
export const halfTrain=(route:Pick<Route,'line'>,t?:Typed & Coupled|null)=>trains[stockOf(route,t)].half*(t?unitsOf(t):1)
/** The longest that any train is. */
export const MOST=4
const MARGIN=1.15 // Half a door, and a little more platform.
type Shifts=readonly number[]
const known=new WeakMap<Pick<Route,'line'|'stops'>,(Shifts|null|undefined)[]>()
const stockSlot=(stock:TrainStock)=>stock==='sm5'?0:stock==='sm7'?1:stock==='sm4'?2:3
/**
 * How far the middle of a longer train stands ahead of each stopping place, so that every door has a platform and
 * the train stays off the buffers. Null when it does not fit somewhere on the way.
 */
export function docking(route:Pick<Route,'line'|'stops'>,units:number,stock:TrainStock):Shifts|null{
  const slot=(stockSlot(stock)<<3)|units
  let all=known.get(route)
  if(!all)known.set(route,all=[])
  let shifts=all[slot]
  if(shifts!==undefined)return shifts
  const {half,doorCentres}=trains[stock],extra=(units-1)*half,last=route.stops.length-1
  const reach=extra+Math.max(...doorCentres)+MARGIN,found:number[]=[]
  shifts=found
  for(const [i,{deck,edge,closed,name}] of route.stops.entries()){
    if(edge||closed){found.push(0);continue}
    if(!deck){shifts=null;break}
    // A single unit stops as close to the buffers as it can, and the others stand behind it.
    const buffers=name==='Helsinki'?i===0?1:i===last?-1:0:0
    const lo=Math.max(reach-deck[0],buffers>0?extra:-Infinity),hi=Math.min(deck[1]-reach,buffers<0?-extra:Infinity)
    if(lo>hi+1e-9){shifts=null;break}
    found.push(Math.min(Math.max(0,lo),hi))
  }
  all[slot]=shifts
  return shifts
}
/** As many of the units as fit every platform on the way. */
export function unitsThatFit(route:Pick<Route,'line'|'stops'>,units:number,stock:TrainStock){
  let n=Math.min(units,MOST)
  while(n>1&&!docking(route,n,stock))n--
  return n
}
/** The most that any train of this line reaches from its stopping place, in metres. */
export const longestReach=(route:Pick<Route,'line'|'stops'>)=>
  Math.max(...lineStocks(route.line).map(stock=>trains[stock].half*unitsThatFit(route,MOST,stock)))

/** From where to where a train of this line, however long, can stand at a stop. */
export function standsAt(route:Pick<Route,'line'|'stops'>,index:number):[from:number,to:number]{
  let from=0,to=0
  for(const stock of lineStocks(route.line))for(let units=unitsThatFit(route,MOST,stock);units;units--){
    const half=trains[stock].half*units,shift=docking(route,units,stock)?.[index]??0
    from=Math.min(from,shift-half)
    to=Math.max(to,shift+half)
  }
  const {s}=route.stops[index]
  return [s+from,s+to]
}

/** How far the middle of the train is ahead of its place in the timetable. It changes slowly between two stops. */
export function shiftAt(route:Pick<Route,'line'|'stops'>,units:number,stock:TrainStock,s:number){
  if(units<2)return 0
  const shifts=docking(route,units,stock),{stops}=route
  if(!shifts)return 0
  let i=-1
  for(let k=0;k<stops.length;k++)if(stops[k].s>s){i=k;break}
  if(i<0)return shifts[shifts.length-1]
  if(!i||shifts[i-1]===shifts[i])return shifts[i]
  const from=stops[i-1].s,t=(s-from)/(stops[i].s-from)
  return shifts[i-1]+(shifts[i]-shifts[i-1])*smooth(t)
}

export const unitsOf=(t:Coupled & {run?:Coupled|null})=>t.units??t.run?.units??1
const isMirrored=(t:Coupled & {run?:Coupled|null})=>(t.units===undefined?t.run?.mirrored:t.mirrored)??false
/** Which unit is at the front of the train, or at its rear. */
export const endUnit=(t:Coupled & {run?:Coupled|null},end:1|-1)=>isMirrored(t)===(end>0)?0:unitsOf(t)-1
/** Where the middle of one unit is along the route. */
export function unitPlace(route:Pick<Route,'line'|'stops'>,t:Train,unit:number,s=t.s){
  const units=unitsOf(t)
  if(units<2)return s
  const place=Math.min(unit,units-1),fromFront=isMirrored(t)?place:units-1-place
  const stock=stockOf(route,t)
  return s+shiftAt(route,units,stock,s)+((units-1)/2-fromFront)*unitLength(stock)
}
/** Coupled units have numbers of their own. `unit` counts from the one that has this number. */
export const unitNumber=(stock:TrainStock,number:number,unit:number)=>{
  const {unit:first,units}=trains[stock]
  return mod(first(number)-1+unit*29,units)+1
}
/** Lamps burn only at the two ends of the whole train: at both ends of this unit, one of them, or none. */
export type Lamps='both'|'front'|'rear'|'none'
export function lampsOf(t:Coupled & {run?:Coupled|null},unit:number):Lamps{
  if(unitsOf(t)<2)return 'both'
  const front=unit===endUnit(t,1),rear=unit===endUnit(t,-1)
  return front?rear?'both':'front':rear?'rear':'none'
}
/** One unit of a coupled train, as a vehicle of its own. */
export interface Unit {
  unit?:number
  lamps?:Lamps
  /** The place of the whole train in the timetable. */
  at?:number
}
/** Tells the units of a train apart where each has something of its own. */
export const unitId=(uid:string,unit=0)=>unit?uid+'/'+unit:uid
/** One unit as if it was a train of its own. */
export function unitAt<T extends Train & {number?:number}>(route:Pick<Route,'line'|'stops'>,t:T,unit:number):T & Unit{
  const {number}=t
  return {...t,s:unitPlace(route,t,unit),unit,lamps:lampsOf(t,unit),at:t.s,
    ...(number===undefined?{}:{number:unitNumber(stockOf(route,t),number,unit)})}
}
/** Every unit of a train. A single unit is the train itself. */
export function unitsAt<T extends Train & {number?:number}>(route:Pick<Route,'line'|'stops'>,t:T):readonly (T & Unit)[]{
  const units=unitsOf(t)
  return units<2?[t]:Array.from({length:units},(_,i)=>unitAt(route,t,i))
}
/** The place of a door along the platform, for every unit that can stand here. */
export function doorsAlong(route:Pick<Route,'line'|'stops'>,index:number,units:number,stock:TrainStock){
  const {doorCentres}=trains[stock],length=unitLength(stock),shift=docking(route,units,stock)?.[index]??0
  return Array.from({length:units},(_,i)=>shift+((units-1)/2-i)*length).flatMap(at=>doorCentres.map(d=>at+d))
}
