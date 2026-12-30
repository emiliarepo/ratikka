import type {Approach,Head,Signals,TramHead} from '../../town/streets/signals/roadside.js'

// Nobody here obeys a lamp. Drivers, walkers and trams settle among themselves who goes first, and the lamps show what
// they settled: green for whoever has the right to go, red for whoever waits. A lamp only follows: each goes round in one
// order and keeps every colour for its time, however often somebody changes their mind.
export type Look='stop'|'ready'|'go'|'slow'
/** Trams have an S, a bar and an arrow. */
export type TramLook='stop'|'slow'|'go'
export type WalkLook='stop'|'go'|'blink'

interface Place {x:number;y:number;z:number}
export interface Driver extends Place {yaw:number;speed:number;kind?:string;type?:string
  /** At a junction close by: has to wait, meets nobody there, or may go. */
  right?:-1|0|1}
export interface Walker extends Place {crossing?:boolean;yaw:number;speed:number;aboard?:boolean;pose?:string}
/** A tram, with the way of its middle `along` metres on, and the metres that others leave it from its nose. */
export interface Tram {half:number;speed:number;doors:number;room:number;along(metres:number):Place}

interface Drive {at:Approach;row:Row;look:Look;since:number;foes:Drive[];main:boolean
  /** Over the line, able to go, and waiting before it. */
  passing:boolean;may:boolean;waits:boolean;idle:number
  /** Seconds until the first of those on the move is at the line. */
  eta:number
  /** A tram comes across. */
  barred:boolean
  /** For how many seconds the first in line has waited. */
  stuck:number
  /** Should have green. */
  wants:boolean}
interface Rail {at:TramHead;look:TramLook;since:number;next:TramLook}
export interface Row {signals:Signals;drives:Drive[];walk:WalkLook;since:number;trams:Rail[]
  /** Whose traffic drives over this crossing once it has left the junction. */
  fed:Drive[];walked:boolean;asked:boolean;swept:boolean}

/** Seconds that a walker looks ahead before they step out. */
const LOOK=3.7
/** A driver hears late who goes first, and a lamp needs some seconds for its colours. So it turns green for whoever will be at the
 * line in so many seconds, unless somebody else comes first. */
const AHEAD=7
/** Whoever has green and waits a little, for a gap or for the car in front, keeps it for so many seconds. */
const PATIENCE=4
const lengths:Readonly<Record<string,number>>={car:2.25,van:2.66,lorry:4.7,artic:8.2,bus:6}
/** The least seconds of each colour. The arrow and the bar of the trams have theirs, and so has the green of a walker. */
export const least={stop:2,ready:1,go:3,slow:2} as const,walkLeast={stop:1.5,go:3,blink:1.6} as const,tramLeast={stop:1.5,go:1.5,slow:1.5} as const
const order=(a:Approach,b:Approach)=>a.rank-b.rank||a.x-b.x||a.z-b.z

/** Whether the ways out of two stop lines cross within a junction. */
function meets(a:Approach,b:Approach){
  const det=a.dx*b.dz-a.dz*b.dx
  if(Math.abs(det)<.45||Math.abs(a.y-b.y)>4)return false
  const x=b.x-a.x,z=b.z-a.z,s=(x*b.dz-z*b.dx)/det,t=(x*a.dz-z*a.dx)/det
  return s>0&&t>0&&s<38&&t<38
}
const inside=({x,z,tx,tz,sx,sz,half,width}:Signals,p:{x:number;z:number},more:number)=>{
  // The line that people walk need not be square to the road.
  const u=p.x-x,v=p.z-z,det=sx*tz-sz*tx,across=(u*tz-v*tx)/det,along=(v*sx-u*sz)/det
  return Math.abs(along)<width+.4&&Math.abs(across)<half+more
}

export class Lights {
  rows:Row[]=[]
  private near=new Map<string,Row>()
  private last=NaN
  /** The signals round the player. Those that stay keep what they show. */
  place(all:Iterable<Signals>){
    const next=new Map<string,Row>()
    let changed=false
    for(const signals of all){
      const old=this.near.get(signals.id)
      if(old?.signals===signals){next.set(signals.id,old);continue}
      changed=true
      const row:Row={signals,drives:[],walk:'stop',since:-Infinity,trams:signals.trams.map(at=>({at,look:'stop',since:-Infinity,next:'stop'})),
        fed:[],walked:false,asked:false,swept:false}
      row.drives=signals.approaches.map(at=>({at,row,look:'stop',since:-Infinity,foes:[],main:false,passing:false,may:false,waits:false,idle:Infinity,eta:Infinity,barred:false,stuck:0,wants:false}))
      next.set(signals.id,row)
    }
    if(!changed&&next.size===this.near.size)return
    this.near=next
    this.rows=[...next.values()]
    const drives=this.rows.flatMap(r=>r.drives)
    for(const d of drives){
      d.foes=drives.filter(o=>o.row!==d.row&&meets(d.at,o.at))
      d.main=d.foes.every(o=>order(d.at,o.at)>0)
    }
    for(const r of this.rows)r.fed=drives.filter(({at,row})=>{
      const {x,z,y,tx,tz,half}=r.signals,on=(x-at.x)*at.dx+(z-at.z)*at.dz
      return row!==r&&on>4&&on<48&&Math.abs(y-at.y)<3&&Math.abs(at.dx*tx+at.dz*tz)>.8&&Math.abs((z-at.z)*at.dx-(x-at.x)*at.dz)<half+1
    })
  }
  /** Ten times a second is enough for a lamp. */
  due(clock:number){return !(clock>=this.last&&clock<this.last+.1)}
  /** A jump of the clock starts over. */
  update(clock:number,drivers:readonly Driver[],walkers:readonly Walker[],trams:readonly Tram[]){
    const dt=clock-this.last
    this.last=clock
    const fresh=!(dt>=0&&dt<3)
    this.look(drivers,walkers,trams,fresh?0:dt)
    for(const row of this.rows)for(const d of row.drives)this.drive(d,clock,fresh)
    for(const row of this.rows){
      this.walk(row,clock,fresh)
      for(const t of row.trams){
        if(clock-t.since<tramLeast[t.look])continue
        const next=t.look==='stop'?t.next==='go'?'go':'stop':t.look==='slow'?'stop':t.next==='go'?'go':'slow'
        if(next!==t.look){t.look=next;t.since=clock}
      }
    }
  }
  private look(drivers:readonly Driver[],walkers:readonly Walker[],trams:readonly Tram[],dt:number){
    for(const row of this.rows){
      row.walked=row.asked=row.swept=false
      for(const t of row.trams)t.next='stop'
      for(const d of row.drives){d.stuck=d.waits&&!d.may?d.stuck+dt:0;d.passing=d.may=d.waits=d.barred=false;d.eta=Infinity;d.idle+=dt}
      const {x,z,y}=row.signals
      for(const p of walkers){
        if(p.aboard||p.pose==='cycle'||Math.abs(p.x-x)>24||Math.abs(p.z-z)>24||Math.abs(p.y-y)>2.5)continue
        if((p.crossing||p.speed>.2)&&inside(row.signals,p,.3))row.walked=true
        else if(inside(row.signals,p,4)&&(p.x-x)*-Math.sin(p.yaw)+(p.z-z)*-Math.cos(p.yaw)<0)row.asked=true
      }
    }
    for(const car of drivers){
      if(car.kind==='cycle')continue
      const dx=-Math.sin(car.yaw),dz=-Math.cos(car.yaw),half=lengths[car.type??'car']??2.25
      for(const row of this.rows){
        const {signals}=row
        if(Math.abs(car.x-signals.x)>75||Math.abs(car.z-signals.z)>75||Math.abs(car.y-signals.y)>3)continue
        // Whoever comes over the crossing keeps people off it.
        const on=(signals.x-car.x)*dx+(signals.z-car.z)*dz
        if(car.speed>1&&on> -half&&on-half<signals.width+car.speed*LOOK&&
          Math.abs((signals.z-car.z)*dx-(signals.x-car.x)*dz)<signals.half)row.swept||=on-half<signals.width+car.speed*1.5
        for(const d of row.drives){
          const {at}=d
          if(dx*at.dx+dz*at.dz<.75)continue
          const left=(at.x-car.x)*at.dx+(at.z-car.z)*at.dz-half
          if(left>70||left< -2*half-2*signals.width-2||Math.abs((at.z-car.z)*at.dx-(at.x-car.x)*at.dz)>at.half+.7)continue
          d.idle=0
          if(left<0){
            // Somebody who stopped over the line for people on the crossing still waits.
            if(car.speed>.5||left< -2*signals.width-1.4)d.passing=true
            else d.waits=true
          }else if(car.right===1?car.speed>.3||left<4:car.speed>2.5&&(car.right===0||!d.foes.length)&&left<car.speed*4)d.may=true
          else if(car.speed<2.5&&left<14)d.waits=true
          if(left>=0&&car.speed>2.5&&left<car.speed*AHEAD)d.eta=Math.min(d.eta,left/car.speed)
        }
      }
    }
    for(const tram of trams)this.follow(tram)
  }
  /** Goes ahead of a tram along its track, to what it drives over within the next seconds. */
  private follow(tram:Tram){
    const far=tram.doors>.01?0:Math.min(75,14+tram.speed*7),nose=tram.along(tram.half),step=2.5
    const rows=this.rows.filter(({signals:{x,y,z}})=>Math.hypot(x-nose.x,z-nose.z)<far+2*tram.half+15&&Math.abs(y-nose.y)<3)
    if(!rows.length)return
    const way:Place[]=[],soon=Math.max(6,tram.speed*4.5)
    for(let s=-2*tram.half;s<=far+step;s+=step){const {x,y,z}=tram.along(tram.half+s);way.push({x,y,z})}
    for(const row of rows){
      const {signals}=row
      for(let i=1;i<way.length;i++){
        const p=way[i-1],q=way[i],s=(i-1)*step-2*tram.half
        if(Math.abs(p.x-signals.x)>45||Math.abs(p.z-signals.z)>45)continue
        if(s<=soon&&inside(signals,p,14))row.swept=true
        for(const t of row.trams){
          const {railX,railZ,dx,dz}=t.at,on=(p.x-railX)*dx+(p.z-railZ)*dz
          if(on<0||on>=step||Math.abs((p.z-railZ)*dx-(p.x-railX)*dz)>1.2)continue
          if(s>=0&&tram.room>s+2*signals.width+4&&(s<4||!row.walked))t.next='go'
        }
        // A driver whose way the track crosses has to wait for the tram.
        if(s<=soon)for(const d of row.drives){
          const {x,z,dx,dz}=d.at,a=(p.z-z)*dx-(p.x-x)*dz,b=(q.z-z)*dx-(q.x-x)*dz,on=(p.x-x)*dx+(p.z-z)*dz
          if(a*b<0&&on>0&&on<34)d.waits=d.barred=d.barred||!d.passing&&!d.may
        }
      }
    }
  }
  private drive(d:Drive,clock:number,fresh:boolean){
    const {row}=d,{walked,asked}=row,busy=(o:Drive)=>o.passing||o.may,open=(o:Drive)=>o.look==='go'||o.look==='ready'
    // Of two that come, the one with green keeps it. Otherwise the first is served first.
    const first=(o:Drive)=>o.eta<Infinity&&(open(o)===open(d)?o.eta<d.eta:open(o))
    // Green stays until somebody across may go. It does not come before the last of them is through.
    const theirs=d.foes.some(o=>o.may||o.passing&&!open(d)||first(o)),comes=d.waits?d.look==='go'&&d.stuck<PATIENCE:d.eta<Infinity
    // With nobody about, the main road rests on green.
    const rests=d.main?d.foes.every(o=>o.idle>3)||d.look==='go'&&!d.foes.some(o=>o.waits):d.look==='go'&&d.idle<3
    const go=!walked&&(busy(d)||!d.barred&&!theirs&&(comes||!d.waits&&!asked&&rests&&!d.foes.some(o=>o.passing||o.eta<Infinity)))
    const {look}=d
    let next=look
    d.wants=go
    if(fresh)next=go?'go':'stop'
    else if(clock-d.since>=least[look]){
      // Red with amber promises green, so it waits until those who cross the way have red by then. Two who may both go do not meet.
      const over=(o:Drive)=>o.look==='stop'||o.look==='slow'&&clock-o.since>=least.slow-least.ready
      if(look==='stop'){if(go&&row.walk==='stop'&&d.foes.every(o=>over(o)||busy(d)&&busy(o)))next='ready'}
      else if(look==='ready')next='go'
      else if(look==='slow')next='stop'
      else if(!go)next='slow'
    }
    if(next!==look){d.look=next;d.since=clock}
  }
  private walk(row:Row,clock:number,fresh:boolean){
    const held=(d:Drive)=>d.look==='stop'&&clock-d.since>.6
    const go=row.drives.every(held)&&row.fed.every(held)&&(row.walked||!row.swept&&row.asked&&!row.drives.some(d=>d.wants)),{walk}=row
    let next=walk
    if(fresh)next=go?'go':'stop'
    else if(clock-row.since>=walkLeast[walk])next=walk==='blink'?'stop':go?'go':walk==='go'?'blink':'stop'
    if(next!==walk){row.walk=next;row.since=clock}
  }
}
/** What hangs on a post, and what it shows. */
export type Shown=readonly [head:Head,look:Look|WalkLook|TramLook,kind:'drive'|'walk'|'tram']
export function* shown(rows:readonly Row[]):Iterable<Shown>{
  for(const {drives,walk,trams,signals} of rows){
    for(const {at,look} of drives)for(const head of at.heads)yield [head,look,'drive']
    for(const head of signals.walks)yield [head,walk,'walk']
    for(const {at,look} of trams)yield [at,look,'tram']
  }
}
