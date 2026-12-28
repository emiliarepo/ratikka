import {mod} from './clock.js'
export {mod,pad,clock,helsinkiTime} from './clock.js'
import {finite, list, numbers, record} from './rc.js'
import {measureDecks,type Deck} from './decks.js'
import {Column,Points} from './survey.js'
export {Column,Points} from './survey.js'

export type Point = [x: number, y: number, z: number]
export interface Stop {
  s: number
  side: -1 | 1
  code?: string
  name?: string
  name_sv?: string
  id?: string
  platform?: string
  x?: number
  z?: number
  offset?: number
  /** The train comes from outside the map here, or leaves it. It doesn't stop. */
  edge?: boolean
  /** The train waits here with its doors shut. */
  closed?: boolean
  /** How much platform a commuter train has here. See measureDecks. */
  deck?: Deck
}
// Opposite faces at Käpylä and Ilmala share the public station code.
export function berth(route:Route,stop:Stop){
  return route.vehicle==='sm5'&&stop.code&&stop.platform?stop.code+'/'+stop.platform:stop.code??''
}

export interface RouteData {
  length: number
  first: number
  last: number
  points: Point[] | Points
  speed: number[] | Column
  stops: Stop[]
  vehicle?: 'sm5'
  line?: string
  longTram?: boolean
  destination?: string
  destinationSV?: string
  serviceCount?: number
  /** Trains that only pass and call. Nobody can board them, and no list or board shows them. */
  passing?: boolean
  /** Long-distance trains. Their length and destination differ from run to run. */
  far?: boolean
  /** The route that this one only leaves near Helsinki, to use other tracks. Lists and boards show that one. */
  of?: string
  /** What it has in common with that route: from and to on the other one, and how much further along this one it is. */
  common?: {from:number,to:number,shift:number}
}
/** The lines that something on the ground keeps clear of. */
export type Lines=Readonly<Record<string,{points:Points|readonly (readonly number[])[],vehicle?:string}>>
/** The key that lists, boards and choices know a route by. */
export const lineKey=(routes:Record<string,Pick<RouteData,'of'>>,key:string)=>routes[key]?.of??key

export interface Bridge {
  name?: string
  s0?: number
  s1?: number
  r0?: number
  r1?: number
  ranges?: Record<string, [number, number]>
}
export interface Paths {
  version: 1
  routes: Record<string, RouteData>
  bridges?: Bridge[]
  turns?: Record<string, {connector?: boolean}>
}
export type Routes = Record<string, Route>
export interface Pose {
  x: number
  y: number
  z: number
  tx: number
  tz: number
  bearing: number
  grade: number
  curvature: number
  limit: number
}
export interface Section {
  x: number
  y: number
  z: number
  yaw: number
  pitch: number
}

// Engine-free path math. Distances are horizontal metres from the start of the
// extended geometry. A tram's reference position is its longitudinal centre.
export const clamp=(n:number,lo:number,hi:number)=>Math.max(lo,Math.min(n,hi))
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t
export const smooth=(t:number)=>(t=clamp(t,0,1),t*t*(3-2*t))
export const approach=(v:number,t:number,step:number)=>v+clamp(t-v,-step,step)
export const TAU=Math.PI*2
export const angle=(a:number,b:number)=>mod(b-a+Math.PI,TAU)-Math.PI
export const kmh=(speed:number)=>Math.abs(speed)*3.6
// Loading walks along every route, but a journey needs few stretches. So only the last KEPT pieces stay, 6 MB of 43.
const PIECE=256,KEPT=1024
type Shape=(Float64Array|undefined)[]
const kept:{shape:Shape,piece:number}[]=[]
let oldest=0
const near=new Float64Array((PIECE+11)*3)

// Retain compiler metadata used by other clients. Only checked fields are typed.
export interface Route extends Omit<RouteData,'points'|'speed'> {}
export class Route {
  readonly points: Points
  readonly speed: Column
  key: string
  turnbackLength?: number
  step: number
  serviceCount: number
  bridgeRanges: (Bridge & {a: number, b: number})[]
  /** Bearing, grade and curve at the points, a PIECE at a time, measured when a pose needs them. */
  #shape: Shape=[]

  constructor(key: string, data: RouteData, bridges: Bridge[] = []){
    const {points,speed,...rest}=data
    Object.assign(this,rest)
    this.points=Points.of(points)
    this.speed=Column.of(speed)
    this.key=key
    this.step=this.length/(this.points.length-1)
    this.serviceCount=data.serviceCount??this.stops.length
    this.bridgeRanges=bridges.flatMap(bridge=>{
      const [a,b]=bridge.ranges?.[key]??(key==='12-0'?[bridge.s0,bridge.s1]:key==='12-1'?[bridge.r0,bridge.r1]:[])
      return finite(a)&&finite(b)?[{...bridge,a,b}]:[]
    }).sort((a,b)=>a.a-b.a)
  }

  private bearing(i: number){
    const {points}=this,a=Math.max(0,i-2),b=Math.min(points.length-1,i+2)
    return Math.atan2(points.x(b)-points.x(a),-(points.z(b)-points.z(a)))
  }

  /** How much the track turns at a point, in radians for each metre. */
  curve(i: number){
    const lo=Math.max(0,i-3),hi=Math.min(this.points.length-1,i+3)
    return angle(this.bearing(lo),this.bearing(hi))/((hi-lo)*this.step)
  }

  /** One point more than a piece, so that a pose never needs two of them. */
  private measure(piece: number){
    // Only a pose reads a piece, and none of them keeps it. So the oldest one can hold the new numbers.
    const {points,step}=this,from=piece*PIECE,end=Math.min(PIECE,points.length-1-from),last=kept[oldest]
    const values=last?.shape[last.piece]??new Float64Array((PIECE+1)*3)
    if(last)last.shape[last.piece]=undefined
    // The bearing looks two points each way, and the curve three bearings each way. So read the points once, with five more at each end.
    const first=Math.max(0,from-5),final=points.length-1,xyz=near.subarray(0,(Math.min(final,from+end+5)-first+1)*3)
    points.read(first,xyz)
    const measured=(k:number)=>{
      const a=(Math.max(0,from+k-2)-first)*3,b=(Math.min(final,from+k+2)-first)*3
      return Math.atan2(xyz[b]-xyz[a],-(xyz[b+2]-xyz[a+2]))
    }
    const bearing=(k:number)=>k>=0&&k<=end?values[k*3]:measured(k)
    for(let k=0;k<=end;k++){
      const lo=Math.max(0,from+k-2),hi=Math.min(final,from+k+2)
      values[k*3]=measured(k)
      values[k*3+1]=(xyz[(hi-first)*3+1]-xyz[(lo-first)*3+1])/((hi-lo)*step)
    }
    for(let k=0;k<=end;k++){
      const lo=Math.max(-from,k-3),hi=Math.min(final-from,k+3)
      values[k*3+2]=angle(bearing(lo),bearing(hi))/((hi-lo)*step)
    }
    kept[oldest]={shape:this.#shape,piece}
    oldest=(oldest+1)%KEPT
    return this.#shape[piece]=values
  }

  /** Whoever walks along a whole route hands in one `out` for all of it. */
  pose(s: number,lateral=0,out={} as Pose): Pose {
    const {points}=this,t=clamp(s/this.step,0,points.length-1)
    const i=Math.min(Math.floor(t),points.length-2),j=i+1,u=t-i
    const piece=Math.floor(i/PIECE),k=(i-piece*PIECE)*3
    const shape=this.#shape[piece]??this.measure(piece)
    const bearing=shape[k]+angle(shape[k],shape[k+3])*u
    const tx=Math.sin(bearing),tz=-Math.cos(bearing)
    const over=s-t*this.step
    const grade=mix(shape[k+1],shape[k+4],u)
    out.x=mix(points.x(i),points.x(j),u)-tz*lateral+tx*over
    out.y=mix(points.y(i),points.y(j),u)+over*grade
    out.z=mix(points.z(i),points.z(j),u)+tx*lateral+tz*over
    out.tx=tx
    out.tz=tz
    out.bearing=bearing
    out.grade=grade
    out.curvature=mix(shape[k+2],shape[k+5],u)
    out.limit=this.speed.at(Math.round(t))
    return out
  }

  /** Only what a pose says about how the track runs: `bearing`, `grade`, `curvature` and `limit`. A running chart asks at every
   * metre and a half of every route, and has no use for the place. */
  run(s: number,out: Pose): Pose {
    const t=clamp(s/this.step,0,this.points.length-1)
    const i=Math.min(Math.floor(t),this.points.length-2),u=t-i
    const piece=Math.floor(i/PIECE),k=(i-piece*PIECE)*3
    const shape=this.#shape[piece]??this.measure(piece)
    out.bearing=shape[k]+angle(shape[k],shape[k+3])*u
    out.grade=mix(shape[k+1],shape[k+4],u)
    out.curvature=mix(shape[k+2],shape[k+5],u)
    out.limit=this.speed.at(Math.round(t))
    return out
  }

  /** Speed limit at `s`, without computing a full pose. */
  limitAt(s: number): number {
    const t=clamp(s/this.step,0,this.points.length-1)
    return this.speed.at(Math.round(t))
  }

  /** True when `pose(s)` is certainly farther than `reach` from a place, at a fraction of its price.
   * The metre to spare covers rounding. Beyond the ends it leaves the answer to `pose`. */
  beyond(s: number,x: number,z: number,reach: number){
    const {points}=this,t=s/this.step
    if(!(t>=0&&t<=points.length-1))return false
    const i=Math.min(Math.floor(t),points.length-2),u=t-i
    const dx=mix(points.x(i),points.x(i+1),u)-x,dz=mix(points.z(i),points.z(i+1),u)-z
    return dx*dx+dz*dz>(reach+1)**2
  }

  nearest(x: number,z: number,lo=0,hi=this.length){
    const {points}=this,first=Math.max(0,Math.floor(lo/this.step)),last=Math.min(points.length-1,Math.ceil(hi/this.step))
    let dst=Infinity,s=lo
    for(let i=first,bx=points.x(first),bz=points.z(first);i<last;i++){
      const ax=bx,az=bz
      bx=points.x(i+1);bz=points.z(i+1)
      const dx=bx-ax,dz=bz-az
      const u=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1)
      const d=(ax+dx*u-x)**2+(az+dz*u-z)**2
      if(d<dst){dst=d;s=(i+u)*this.step}
    }
    const p=this.pose(s)
    return {...p,s,distance:Math.sqrt(dst),lateral:(x-p.x)*(-p.tz)+(z-p.z)*p.tx}
  }

  bridgeAt(s: number){
    return this.bridgeRanges.find(b=>s>=b.a && s<=b.b)
  }

  atStop(s: number,radius=5.5){
    return this.stops.findIndex(stop=>Math.abs(stop.s-s)<radius)
  }

  next(s: number,direction=1){
    if(direction<0){
      for(let i=this.stops.length-1;i>=0;i--)if(this.stops[i].s<s-3)return i
      return 0
    }
    const n=this.stops.findIndex(p=>p.s>s+3)
    return n<0?this.stops.length-1:n
  }

  sections(this: Pick<Route, 'pose'>, s: number, lengths: readonly number[]): Section[]{
    // Use end-to-end chords, keeping every articulation coincident on bends.
    let at=s+lengths.reduce((sum,n)=>sum+n,0)*.5
    let nose=this.pose(at)
    const result: Section[]=[]
    for(const len of lengths){
      let step=len,tail=nose
      for(let j=0;j<3;j++){
        tail=this.pose(at-step)
        step+=len-Math.hypot(nose.x-tail.x,nose.y-tail.y,nose.z-tail.z)
      }
      const dx=nose.x-tail.x,dz=nose.z-tail.z
      result.push({x:(nose.x+tail.x)*.5,y:(nose.y+tail.y)*.5,z:(nose.z+tail.z)*.5,
        yaw:Math.atan2(-dx,-dz),pitch:Math.atan2(nose.y-tail.y,Math.hypot(dx,dz))})
      at-=step
      nose=tail
    }
    return result
  }
}

const textField = (v: unknown) => v === undefined || typeof v === 'string'
const optionalNumber = (v: unknown) => v === undefined || finite(v)

function checkRoute(key: string, r: unknown): asserts r is RouteData {
  const label = 'paths.rc '+key+' needs '
  if (!key || key in Object.prototype || !record(r) || Object.keys(r).some(field => field in Route.prototype))
    throw Error(label+'a route record without reserved names')
  if (!finite(r.first) || !finite(r.last) || !finite(r.length) ||
      r.first < 0 || r.last <= r.first || r.last > r.length)
    throw Error(label+'ordered finite route distances')
  const {points,speed}=r
  if (!(points instanceof Points) && !list(points) || points.length < 2) throw Error(label+'at least two XYZ points')
  // Packed whole numbers are finite, and come in threes.
  if (!(points instanceof Points)) for (const p of points)
    if (!numbers(p) || p.length !== 3) throw Error(label+'finite XYZ points')
  const speeds = speed instanceof Column || numbers(speed) ? speed : undefined
  let positive = speeds?.length === points.length
  for (let i=0;speeds && positive && i<speeds.length;i++) positive = speeds.at(i)! > 0
  if (!speeds || !positive) throw Error(label+'one positive speed per point')
  if (!list(r.stops) || r.stops.length < 2) throw Error(label+'at least two stops')
  let previous = -Infinity
  for (const p of r.stops) {
    if (!record(p) || !finite(p.s) || p.s <= previous || p.s < 0 || p.s > r.length ||
        (p.side !== 1 && p.side !== -1) ||
        ![p.code,p.name,p.name_sv,p.id,p.platform].every(textField) ||
        ![p.x,p.z,p.offset].every(optionalNumber) || [p.edge,p.closed].some(v=>v!==undefined&&typeof v!=='boolean'))
      throw Error(label+'ordered stops with distance, side and valid metadata')
    previous = p.s
  }
  if (r.serviceCount !== undefined && r.serviceCount !== r.stops.length && r.serviceCount !== r.stops.length-1)
    throw Error(label+'a valid serviceCount')
  if (r.vehicle!==undefined && r.vehicle!=='sm5')throw Error(label+'known vehicle')
  if (r.passing!==undefined&&typeof r.passing!=='boolean')throw Error(label+'a passing flag')
  if (r.far!==undefined&&typeof r.far!=='boolean')throw Error(label+'a long-distance flag')
  if (r.longTram!==undefined&&typeof r.longTram!=='boolean')throw Error(label+'longTram eligibility')
  if (![r.line,r.destination,r.destinationSV].every(textField))
    throw Error(label+'text line and destination')
}

interface Lead {at:number,points:Point[]|Points,speed:number[]|Column}
function lead(value:unknown):value is Lead {
  return record(value)&&Number.isInteger(value.at)&&(value.points instanceof Points||list(value.points))&&
    (value.speed instanceof Column||numbers(value.speed))&&value.points.length===value.speed.length
}

/** Fill in the routes that only store where they differ from another one. Does nothing the second time. */
export function wholeRoutes(data:unknown):unknown {
  if(!record(data)||!record(data.routes))return data
  const {routes}=data
  if(!Object.values(routes).some(r=>record(r)&&r.of!==undefined&&!r.points))return data
  const packed=new Map<string,RouteData&{points:Points,speed:Column}>()
  const line=(key:string)=>{
    let own=packed.get(key)
    if(!own){
      const base=routes[key]
      checkRoute(key,base)
      packed.set(key,own={...base,points:Points.of(base.points),speed:Column.of(base.speed)})
    }
    return own
  }
  return {...data,routes:Object.fromEntries(Object.entries(routes).map(([key,r])=>{
    if(!record(r)||r.of===undefined||r.points)return [key,r]
    const base=line(String(r.of)),{start,end,...rest}=r
    if(start!==undefined&&!lead(start)||end!==undefined&&!lead(end))throw Error('paths.rc '+key+' needs whole track ends')
    const first=start?.at??0,last=end?.at??base.points.length-1,step=base.length/(base.points.length-1)
    const parts=[...start?[start]:[],{points:base.points.slice(first,last+1),speed:base.speed.slice(first,last+1)},...end?[end]:[]]
    return [key,{...base,...rest,points:Points.join(parts.map(p=>Points.of(p.points))),speed:Column.join(parts.map(p=>Column.of(p.speed))),
      common:{from:first*step,to:last*step,shift:((start?.points.length??0)-first)*step}}]
  }))}
}

function range(a: unknown, b: unknown) {
  return (a === undefined && b === undefined) || (finite(a) && finite(b) && a <= b)
}

export function assertPaths(data: unknown): asserts data is Paths {
  if (!record(data) || data.version !== 1 || !record(data.routes) || !Object.keys(data.routes).length)
    throw Error('paths.rc needs version 1 and a route map')
  for (const [key,r] of Object.entries(data.routes)) checkRoute(key,r)
  if (data.bridges !== undefined) {
    if (!list(data.bridges)) throw Error('paths.rc needs a bridge array')
    for (const b of data.bridges) {
      if (!record(b) || !textField(b.name) || !range(b.s0,b.s1) || !range(b.r0,b.r1) ||
          (b.ranges !== undefined && (!record(b.ranges) ||
            !Object.values(b.ranges).every(v => numbers(v) && v.length === 2 && range(v[0],v[1])))))
        throw Error('paths.rc needs valid bridge ranges')
    }
  }
  if (data.turns !== undefined && (!record(data.turns) || !Object.values(data.turns).every(t =>
    record(t) && (t.connector === undefined || typeof t.connector === 'boolean'))))
    throw Error('paths.rc needs a turn map')
}

export function routesFrom(source: unknown): Routes {
  const data=wholeRoutes(source)
  assertPaths(data)
  const routes: Routes = {}
  for (const [key,r] of Object.entries(data.routes)) {
    const path = data.turns?.[key]?.connector ? {...r,serviceCount:r.stops.length-1} : r
    routes[key] = new Route(key,path,data.bridges)
  }
  // The pinned city predates the compiler correction at Hietalahdentori.
  const six=routes['6-0'],weekend=routes['1T-0']
  const old=six?.stops[3],shared=weekend?.stops[4]
  if(old?.code==='H0807'&&old.s===1311.667&&shared?.code===old.code&&shared.s===1986.22){
    const s=old.s-7,a=six.pose(s),b=weekend.pose(shared.s)
    if(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.001)
      six.stops=six.stops.with(3,{...old,s})
  }
  measureDecks(data,routes)
  return routes
}

// Solve the chords from the same physical end on both services. Simply
// reversing an already solved array loses the chord corrections on curves.
export function bodySections(route: Route,s: number,lengths: readonly number[],flip?: boolean){
  if(!flip)return route.sections(s,lengths)
  return Route.prototype.sections.call({pose:d=>route.pose(s-d)},0,lengths)
}
