import {Parking} from './parking.js'
import {aside,AXLE,PULL} from './kerb.js'
import type {Look} from './fleet.js'
import {cellKey} from '../../../town/ground/spatial.js'
import {lookahead,stranded} from '../order.js'
import type {Box} from '../index.js'
import {playerId} from '../../../town/ground/solids.js'
import {awake,peak,share} from './day.js'
import {drive,pose,reaction,standing,term,type Cars,type Links} from './kernel.js'
import {course,laneLine,offset,speeds,turnLine,type Course,type Line,type Site,type Survey} from './lanes.js'
import {estimatedDaily} from './map.js'
import {heading,joins,pass,prune,turn,RING,TUNNEL,type Net} from './net.js'
import {canStart,clears,holdBehind,reaches,rears,type Tracks,type TrackTram,type Zone} from './tracks.js'
import {complete,type Work} from '../../../core/works.js'
import {FRONT,hitch,PIN,REAR,type Hitched} from '../hitch.js'

// Traffic for every road. Cars follow lanes at even spacing in
// flat arrays, near the player only. The clock decides who drives where, so a
// journey continued at the same time meets the same traffic at any frame rate.
export interface Body extends Box {
  id?:number;uid?:string;speed:number;tram?:boolean;crossing?:boolean;cycle?:boolean;waitingFor?:number
  ahead?:(seconds:number,accelerate?:boolean)=>{x:number;z:number;tx:number;tz:number}
}
export type Make='car'|'van'|'lorry'|'artic'|'bus'
export interface FlowCar {
  id:number;kind:'car'|'bus';type:Make;x:number;y:number;z:number;yaw:number;pitch:number
  speed:number;braking:boolean;d:number;turn?:number
  bend:number       // how far a tractor turns from its trailer
  signal:-1|0|1     // the indicator: left, none or right
  look?:Look        // the looks of a car that was parked before
  right?:-1|0|1     // at a junction close by: has to wait, meets nobody there, or may go
}
export interface Reach {fast:number;street:number}     // furthest a car is drawn
export const makes:readonly Make[]=['car','van','lorry','artic','bus']
const halves=[2.25,2.66,4.7,8.2,6],flanks=[.95,1.02,1.25,1.27,1.28],pulls=[1.7,1.5,.9,.65,1.05]
const tick=.1
const green=80        // ticks a movement keeps a contested junction
const settling=.87              // what is left after a tick of the way to a lane that moved
function hash(a:number,b:number,c=0){
  let h=Math.imul(a^0x9e3779b9,0x85ebca6b)^Math.imul(b^(b>>>15),0xc2b2ae35)^Math.imul(c+0x27d4eb2f,0x165667b1)
  h=Math.imul(h^(h>>>15),0x2c1b3c6d);h=Math.imul(h^(h>>>12),0x297a2d39)
  return (h^(h>>>15))>>>0
}
const unit=(h:number)=>h/4294967296
/** Writes these values into the row from here on. Says whether that changed any of them. */
function lay(row:Float32Array,at:number,values:readonly number[]){
  let changed=false
  for(let i=0;i<values.length;i++){
    const was=row[at+i]
    row[at+i]=values[i]
    if(!Object.is(was,row[at+i]))changed=true
  }
  return changed
}

type Spot=[x:number,y:number,z:number]
export interface Beside {link:number;s:number;across:number}
function shift(p:Float32Array|Float64Array,by:Spot,share:number){for(let j=0;j<3;j++)p[j]+=by[j]*share}

const LANE=0,TURN=1
const patient=40   // seconds a driver waits at a junction before the queue counts as a jam
const short=48        // metres of road too short to hold a queue
const margin=2         // seconds between the rear of a car and a tram
const notice=20       // seconds before a tram comes, in which the queue on its track gets to go first
export const beyond=80         // metres past the last car in sight that trams are known
const canStopBeforeTurn=(rest:number,speed:number)=>rest>speed*speed/3.4
const setback=.6      // distance from the junction to the stop line
const walkingPace=2 // m/s
// Metres from car to car on a lane that a tram drives along by day, on High.
const apartOnMainStreet=40,apartOnSideStreet=45
const corner=110    // metres to the nearest houses behind which a car can set out
const fromCorners=450/3600   // cars a second that such a street gives at most
const longWait=60   // seconds at a junction, more than a red light takes, after which side streets nearby give no more cars
const onRails=2.6   // metres from the middle of a lane to a track that it shares
const behindTram=35   // metres from the tram to the eye of a player who looks at it from outside
const spare=standing+setback      // the driver leaves the standing gap before that line
const wide=2.7        // two paths closer than this cannot be driven side by side
/** Where the front of a car enters a bend and has its rear round it, and how fast it goes there. */
interface Bend {from:number;to:number;top:number}
interface Exit {f:number;back:boolean;angle:number;weight:number}

export class Flow{
  readonly parking:Parking
  readonly links:Links
  readonly cars:Cars
  high=0            // one past the last car slot in use
  population=0
  now=0             // the last whole tick
  care=1            // share of their usual speed that drivers keep in deep snow
  private started=false
  private settle=0
  /** Somebody already looks at the empty roads, so the first cars may not appear in view either. */
  seen=false
  private focus={x:0,z:0}
  private last={clock:0,x:0,z:0}
  private startClock=0
  private startUntil?:number
  private returning?:Work      // a fresh start that is being made in steps
  // Links. A lane belongs to a road section and a turn to a junction.
  private kind=new Uint8Array(0)
  private owner=new Int32Array(0)    // global lane number, or junction
  private source=new Int32Array(0)   // lane before a turn
  private goal=new Int32Array(0)     // lane after a turn
  private tail=new Int32Array(0)
  private head=new Int32Array(0)
  private left=new Int32Array(0)     // car that last turned off a lane
  private users=new Int32Array(0)
  private merge=new Uint8Array(0)
  private level=new Uint8Array(0)
  private smooth=new Uint8Array(0)
  private veer=new Uint8Array(0)     // turns that drivers signal: 1 to the right, 2 to the left
  private clash:number[][]=[]        // turns that cannot be driven at the same time
  private past:number[][]=[]         // and where each of those has cleared this one
  private first:number[][]=[]        // and where this one first comes near them
  private mates:number[][]=[]        // turns into the next lane that run too close to pass
  private fork=new Float32Array(0)   // where a turn is clear of the others from its lane
  private lap=new Float32Array(0)    // end of a lane that another lane into the junction already touches
  private zone=new Float32Array(0)   // end of a merging path, turn and lane, shared with another one
  private early=new Float32Array(0)  // the part of that zone on the lane itself
  private until=new Int32Array(0)    // the tick a turn that has won its junction gives it back
  private stood=new Int32Array(0)    // tick of the last look at the waits before a join
  private stand=new Float64Array(0)  // and what it found
  private halt=new Int32Array(0)     // last tick somebody had waited long enough to stop this turn
  private asked=new Int32Array(0)    // and the last tick anyone looked
  private turns:number[][]=[]        // turns leaving a lane
  private entries:number[][]=[]      // turns arriving in a lane
  private unused:number[]=[]
  private blocks=new Map<number,number[]>()
  private used=0
  // Cars.
  private id=new Int32Array(0)
  private make=new Uint8Array(0)
  private behind=new Int32Array(0)
  private before=new Int32Array(0)   // link just left, for drawing between ticks
  private earlier=new Int32Array(0)  // turn into the lane before the last turn
  private pick=new Int32Array(0)     // lane chosen beyond the next junction
  private held=new Int32Array(0)     // turn reserved
  private won=new Int32Array(0)      // tick it was granted
  private beside=new Int32Array(0)   // car that left the last lane before this one
  private wait=new Float32Array(0)
  // Cars that were parked: how far they have driven since, and the way from their lane to both axles at the start.
  private parked=new Map<number,{way:number;front:Spot;rear:Spot;look:Look}>()
  private drift=new Map<number,[x:number,y:number,z:number]>()  // from a car's lane to where it is drawn, while it eases onto a lane that moved
  private arcs=new Uint8Array(0)     // arcs of a roundabout driven so far
  private barred=new Uint8Array(0)   // the way on is full, whoever has priority
  private refusedBy=new Int32Array(0)   // car that last kept this one from going on
  private refusedAt=new Int32Array(0)   // and the tick when it did
  private free:number[]=[]
  // Road sections near the player.
  private lanes=new Map<number,number>()          // global lane number to link
  private active=new Map<number,{course:Course;links:number[];open:number}>()
  private routes=new Map<number,Exit[]>()
  private readonly balanced=new Set<number>()   // junctions whose turns add up to the counts
  private origins=new Map<number,number[]>()
  private cells=new Map<number,number[]>()
  private readonly demand:Float32Array
  private fresh=new Map<number,number>()   // roads laid before all of their ground had loaded, and how much had
  private refit=new Set<number>()   // lanes that must empty before moving across tracks
  private laid:{e:number;d:number}[]=[]     // those with more of it now, nearest last
  private survey:Survey=new Map()
  private readonly stuck=new Set<string>()   // blocks of 250 m where a queue stands on the tracks
  private readonly slow=new Set<string>()   // and where somebody has long waited, on tracks or not
  private waiting=new Map<number,number[]>()   // numbers of the cars that should have driven in by now, by lane
  private jam=new Map<number,number>()   // how much each direction of a road leads into a queue, 0 to 1
  private ways:{link:number;rate:number;share:number}[]=[]   // lanes that cars from beyond come in by
  private mains:{link:number;room:number;block:string}[]=[]   // every loaded main street, how many cars it should hold and the block it is in
  private readonly pull=new Map<number,number>()   // how much more often than usual drivers turn into a main street, by road and direction
  private tramside=new Uint8Array(0)   // roads that a tram drives along
  private rails?:Tracks
  get tracks(){return this.rails}
  set tracks(tracks:Tracks|undefined){
    this.rails=tracks
    this.followTracks()
  }
  private trams:readonly TrackTram[]=[]
  private rights:Uint8Array            // who may drive on a road, before any of it closed
  private zones:Zone[][]=[]          // where a lane or a turn lies on tracks
  // Who may drive over tracks now: the zones, the turns kept free as far as the first place to stop beyond them,
  // who has to stay in front of a tram until then, and where the tram behind the car itself has to wait.
  private plans=new Map<number,{start:number;zones:Set<number>;turns:number[];behind:Set<number>;holds:readonly [key:string,at:number][];round:number;firm:Set<number>}>()   // firm: the zones that are no longer asked about
  private swings:Zone[][]=[]         // the same for the ends of a long vehicle, which cut across a bend
  private readonly next=new Map<number,number>()   // who waits in front of one tram only until another has driven past
  private wanted=new Map<number,{i:number;at:number;by:number[]}>()   // who has long waited for a turn on such a way
  private pressed=new Set<number>()   // first at a junction with a tram close behind
  private heads=new Set<number>()   // first in a queue that a tram stands behind, wherever that is
  private claims=new Map<number,number>()   // the car that keeps a turn free on its way off tracks
  private exitsNeeded=new Set<number>()  // roads just outside the loaded area that a driver waits for
  private edge=new Set<number>()   // drivers who wait there out of sight
  private shut=new Set<number>()   // roads with no way out of the active area
  private bodies:readonly Body[]=[]
  // A tram stopped by a driver must leave that driver's cyclist an exit.
  /** Optional per-step record of reservation decisions for ride checks. */
  delays?:Map<number,{why:string;by?:number|string}>
  private waitingForTurn=new Map<number,number>()
  private waitingForCycle=new Map<number,number>()
  private blockedByOwnQueue=new Set<number>()
  private waitingForSpace=new Map<number,number>()  // the last car in a queue beyond the rails
  private room=Infinity;private pace=0   // to the first body on a car's way
  private spot=new Float64Array(6)
  private rear=new Float64Array(6)
  private shown:FlowCar[]=[]
  private spareRows:FlowCar[]=[]

  constructor(readonly net:Net,readonly site:Site,public reach:Reach={fast:900,street:330},public strength=1.25){
    this.links={first:new Int32Array(0),count:new Int32Array(0),length:new Float32Array(0),
      x:new Float32Array(0),y:new Float32Array(0),z:new Float32Array(0),v:new Float32Array(0)}
    this.parking=new Parking(this.links)
    this.cars={link:new Int32Array(0),s:new Float64Array(0),v:new Float64Array(0),next:new Float64Array(0),
      half:new Float32Array(0),top:new Float32Array(0),pull:new Float32Array(0),ahead:new Int32Array(0),
      cap:new Float32Array(0),brake:new Float32Array(0)}
    this.rights=net.open.slice()
    this.growCars(1024);this.growLinks(4096);this.growSamples(65536)
    const {points:p,first}=net
    for(let e=0;e<net.from.length;e++){
      if(!net.open[e])continue
      const seen=new Set<number>()
      for(let i=first[e]+1;i<first[e+1];i++){
        const n=Math.ceil(Math.hypot(p[2*i]-p[2*i-2],p[2*i+1]-p[2*i-1])/100)+1
        for(let j=0;j<=n;j++)seen.add(this.cell(p[2*i-2]+(p[2*i]-p[2*i-2])*j/n,p[2*i-1]+(p[2*i+1]-p[2*i-1])*j/n))
      }
      for(const k of seen){
        const row=this.cells.get(k)
        if(row)row.push(e)
        else this.cells.set(k,[e])
      }
    }
    // A class estimate covers one lane each way. If both lanes go
    // the same way, only a divided road has another half to supply.
    this.demand=net.daily.map(n=>n/2)
    const twoLanes=(e:number)=>net.rank[e]===4&&net.daily[e]===estimatedDaily[3]&&net.forward[e]>=2&&!net.back[e]&&
      (net.open[e]&pass(false))&&!(net.flags[e]&RING)
    const full:number[]=[]
    for(let e=0;e<net.from.length;e++)if(twoLanes(e)&&!this.hasReturn(e))full.push(e)
    // Keep the same flow back to the last choice of streets. A bus-only
    // side road cannot supply the missing cars.
    for(const e of full){
      if(this.demand[e]===net.daily[e])continue
      this.demand[e]=net.daily[e]
      const node=net.from[e]
      let only=-1
      for(let j=net.at[node];j<net.at[node+1];j++){
        const f=net.meet[j]
        if(f===e||!(net.open[f]&pass(net.from[f]===node)))continue
        if(only>=0){only=-1;break}
        only=f
      }
      if(only>=0&&twoLanes(only))full.push(only)
    }
  }
  // A tram street is never bare by day, whatever its class or count says. The turns into it
  // ask for the same number of cars, or those that drive in would leave at the first corners.
  private followTracks(){
    const {net,rails}=this,{points:p,first}=net
    this.tramside=new Uint8Array(net.from.length)
    if(!rails)return
    for(let e=0;e<net.from.length;e++){
      if(!(net.open[e]&3)||net.rank[e]===5||net.flags[e]&(RING|TUNNEL))continue
      const x:number[]=[],z:number[]=[],right:[number,number][]=[]
      for(let i=2*first[e];i<2*first[e+1]-2;i+=2){
        const dx=p[i+2]-p[i],dz=p[i+3]-p[i+1],d=Math.hypot(dx,dz)||1,n=Math.max(1,Math.ceil(d/8))
        for(let j=0;j<n;j++){x.push(p[i]+dx*j/n);z.push(p[i+1]+dz*j/n);right.push([-dz/d,dx/d])}
      }
      if(!rails.beside({x,z},0,x.length-1))continue
      this.tramside[e]=1
      // Only lanes clear of the rails can take more cars. Those for the others would queue on the track.
      const clear=(back:boolean)=>Array.from({length:this.count(e,back)},(_,lane)=>offset(net,e,back,lane,3.3*(net.forward[e]+net.back[e])))
        .filter(d=>!rails.beside({x:x.map((v,i)=>v+d*right[i][0]),z:z.map((v,i)=>v+d*right[i][1])},0,x.length-1,onRails)).length
      this.demand[e]=Math.max(this.demand[e],this.least(e)*Math.max(clear(false),clear(true))*3600/peak)
    }
    this.routes.clear();this.balanced.clear();this.origins.clear()
  }
  /** Cars a second on each lane of a tram street by day, for one every so many metres. */
  private least(e:number){return this.net.speed[e]*.9/(this.net.rank[e]===1?apartOnSideStreet:apartOnMainStreet)}
  private hasReturn(e:number){
    const {points:p,first,rank,back,flags,open,length}=this.net
    let left=length[e]/2
    for(let i=2*first[e];i<2*first[e+1]-2;i+=2){
      const dx=p[i+2]-p[i],dz=p[i+3]-p[i+1],d=Math.hypot(dx,dz)
      if(!d||left>d){left-=d;continue}
      const x=p[i]+dx*left/d,z=p[i+1]+dz*left/d
      // Two carriageways can have tracks and a platform between them.
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const f of this.cells.get(this.cell(x+200*a,z+200*b))??[]){
        if(f===e||rank[f]!==rank[e]||back[f]||flags[f]!==flags[e]||!(open[f]&pass(false)))continue
        for(let j=2*first[f];j<2*first[f+1]-2;j+=2){
          const u=p[j+2]-p[j],v=p[j+3]-p[j+1],size=u*u+v*v
          if(u*dx+v*dz>=-.8*d*Math.sqrt(size))continue
          const t=Math.max(0,Math.min(1,((x-p[j])*u+(z-p[j+1])*v)/size))
          if(Math.hypot(x-p[j]-u*t,z-p[j+1]-v*t)<35)return true
        }
      }
      break
    }
    return false
  }
  private cell(x:number,z:number){return Math.floor(x/200)+4096+16384*(Math.floor(z/200)+4096)}
  private growCars(n:number){
    const wider=<A extends Float32Array|Float64Array|Int32Array|Uint8Array>(a:A):A=>{
      const b=new (a.constructor as new(n:number)=>A)(n)
      b.set(a);return b
    }
    const c=this.cars,old=c.link.length
    Object.assign(c,Object.fromEntries(Object.entries(c).map(([k,v])=>[k,wider(v as Float32Array)])))
    c.link.fill(-1,old)
    this.id=wider(this.id);this.make=wider(this.make);this.behind=wider(this.behind);this.before=wider(this.before);this.earlier=wider(this.earlier)
    this.pick=wider(this.pick);this.held=wider(this.held);this.won=wider(this.won);this.beside=wider(this.beside);this.wait=wider(this.wait);this.barred=wider(this.barred);this.arcs=wider(this.arcs)
    this.refusedBy=wider(this.refusedBy);this.refusedAt=wider(this.refusedAt)
    for(let i=n-1;i>=old;i--)this.free.push(i)
  }
  private growLinks(n:number){
    const l=this.links,old=l.first.length
    const grow=(a:Int32Array)=>{const b=new Int32Array(n);b.set(a);return b}
    const bytes=(a:Uint8Array)=>{const b=new Uint8Array(n);b.set(a);return b}
    l.first=grow(l.first);l.count=grow(l.count)
    const length=new Float32Array(n);length.set(l.length);l.length=length
    const fork=new Float32Array(n);fork.set(this.fork);this.fork=fork
    const lap=new Float32Array(n);lap.set(this.lap);this.lap=lap
    const zone=new Float32Array(n);zone.set(this.zone);this.zone=zone
    const early=new Float32Array(n);early.set(this.early);this.early=early
    this.halt=grow(this.halt);this.asked=grow(this.asked);this.stood=grow(this.stood);this.until=grow(this.until)
    const stand=new Float64Array(n);stand.set(this.stand);this.stand=stand
    this.kind=bytes(this.kind);this.merge=bytes(this.merge);this.level=bytes(this.level);this.smooth=bytes(this.smooth);this.veer=bytes(this.veer)
    this.owner=grow(this.owner);this.source=grow(this.source);this.goal=grow(this.goal);this.tail=grow(this.tail)
    this.head=grow(this.head);this.left=grow(this.left);this.users=grow(this.users)
    for(let i=n-1;i>=old;i--)this.unused.push(i)
  }
  private growSamples(n:number){
    for(const k of ['x','y','z','v'] as const){const b=new Float32Array(n);b.set(this.links[k]);this.links[k]=b}
  }
  revision=0
  private addLink(kind:number,line:Line){
    this.revision++
    if(!this.unused.length)this.growLinks(this.kind.length*2)
    const k=this.unused.pop()!,l=this.links,n=line.x.length
    const size=2**Math.ceil(Math.log2(Math.max(4,n))),row=this.blocks.get(size)
    let at=row?.pop()
    if(at===undefined){
      at=this.used;this.used+=size
      if(this.used>l.x.length)this.growSamples(Math.max(this.used,l.x.length*2))
    }
    l.first[k]=at;l.count[k]=n-1;l.length[k]=line.length
    l.x.set(line.x,at);l.y.set(line.y,at);l.z.set(line.z,at);l.v.set(line.v,at)
    this.kind[k]=kind;this.tail[k]=this.head[k]=this.left[k]=-1
    this.users[k]=this.merge[k]=this.level[k]=0;this.source[k]=this.goal[k]=-1
    this.clash[k]=[];this.past[k]=[];this.first[k]=[];this.mates[k]=[];this.fork[k]=this.lap[k]=this.zone[k]=this.early[k]=0;this.halt[k]=this.asked[k]=this.stood[k]=-1;this.until[k]=0;this.turns[k]=[];this.entries[k]=[]
    this.zones[k]=[];this.swings[k]=[]
    return k
  }
  private path(e:number,c:Course,back:boolean,lane:number,head:number,tail:number){
    const line=laneLine(this.net,e,c,back,lane,head,tail)
    if(!(this.net.flags[e]&TUNNEL)&&this.tracks?.settle(line))speeds(line,this.net.speed[e])
    return line
  }
  private inTunnel(k:number){
    const {flags}=this.net
    return this.kind[k]===LANE?flags[this.owner[k]>>3]&TUNNEL:
      flags[this.owner[this.source[k]]>>3]&flags[this.owner[this.goal[k]]>>3]&TUNNEL
  }
  // Finds where a lane or turn lies on tracks, again whenever it moves. A permit then goes for what is there now.
  private crossings(k:number){
    if(!this.tracks||this.inTunnel(k))return
    const line=this.line(k),was=[...this.zones[k],...this.swings[k]],turn=this.kind[k]===TURN
    this.zones[k]=this.tracks.zones(line)
    this.swings[k]=this.tracks.swings(turn?this.line(this.source[k]):undefined,line,turn?this.line(this.goal[k]):undefined)
    if(was.length)for(const {zones,firm} of this.plans.values())if(was.some(z=>zones.has(z.id)))for(const z of [...this.zones[k],...this.swings[k]]){zones.add(z.id);firm.add(z.id)}
  }
  private dropLink(k:number){
    // A turn number can be reused for an unrelated junction after unloading.
    // Cancel its reservation while it still belongs to the old junction.
    const driver=this.claims.get(k)
    if(driver!==undefined){
      // A driver already in the junction keeps it until the rear clears.
      const t=this.held[driver]
      if(t>=0&&this.source[t]===this.cars.link[driver])this.release(driver)
      this.drop(driver)
    }
    for(let i=this.head[k];i>=0;){const b=this.behind[i];this.remove(i);i=b}
    // An approach may stay loaded after its turn has gone. Release its
    // grant before the same number is given to another junction.
    if(this.users[k])for(let i=0;i<this.high;i++)if(this.held[i]===k){
      if(this.cars.link[i]===this.source[k])this.drop(i)
      this.release(i)
    }
    const size=2**Math.ceil(Math.log2(Math.max(4,this.links.count[k]+1))),row=this.blocks.get(size)
    if(row)row.push(this.links.first[k])
    else this.blocks.set(size,[this.links.first[k]])
    if(this.kind[k]===TURN){
      for(const c of this.clash[k]){const i=this.clash[c].indexOf(k);this.clash[c].splice(i,1);this.past[c].splice(i,1);this.first[c].splice(i,1)}
      for(const c of this.mates[k])this.mates[c].splice(this.mates[c].indexOf(k),1)
      const a=this.turns[this.source[k]],b=this.entries[this.goal[k]]
      a.splice(a.indexOf(k),1);b.splice(b.indexOf(k),1)
    }
    this.unused.push(k)
  }

  // Global lane numbers survive streaming: section, direction and lane.
  private lane=(e:number,back:boolean,k:number)=>e*8+(back?4:0)+k
  private count(e:number,back:boolean){return back?this.net.back[e]:this.net.forward[e]}
  // Streets that should hold a number of cars: main streets, and those that trams drive along.
  private kept(e:number){return this.main(e)||!!this.tramside[e]}
  private main(e:number){return this.net.rank[e]>2&&this.net.rank[e]<5}
  // How fast traffic gets along, with its waits at junctions. On signalised arterials
  // use about 27 km/h between junctions on a posted 40 km/h road.
  private flowing(e:number){return this.net.speed[e]*(this.main(e)?.68:.9)}
  private arterial(e:number){
    const {net}=this
    return net.rank[e]===4&&!(net.flags[e]&RING)&&net.daily[e]>estimatedDaily[3]
  }
  // Where a car or a bus can go from the end of a road, by who may drive there.
  private exits(e:number,back:boolean,bus=false){
    const key=e*4+(back?2:0)+(bus?1:0),known=this.routes.get(key)
    if(known)return known
    const {net}=this,node=back?net.from[e]:net.to[e],[x,z]=heading(net,e,!back),s=back?-1:1,result:Exit[]=[]
    for(let i=net.at[node];i<net.at[node+1];i++){
      const f=net.meet[i]
      if(f!==e)for(const b of [false,true]){
        if((b?net.to[f]:net.from[f])!==node||!(net.open[f]&pass(b,bus)))continue
        const [u,v]=heading(net,f,b),k=b?-1:1,angle=turn(x*s,z*s,u*k,v*k)
        if(!joins(net,angle,e,f))continue
        // Preserve through trips across a series of short blocks. At a
        // crossroads with two equal alternatives, six to one gives three
        // quarters of the flow to the continuation of the same road.
        const through=net.rank[e]===net.rank[f]&&net.daily[e]===net.daily[f]&&
          (this.arterial(e)||net.rank[e]===2&&net.daily[e]===estimatedDaily[1])
        const straight=Math.abs(angle)<.5?through?6:2.4:1
        // A street for buses alone is there for their routes.
        const own=bus&&!(this.rights[f]&pass(b))?20:1
        const split=net.back[f]||net.daily[f]===estimatedDaily[net.rank[f]-1]
        result.push({f,back:b,angle,weight:(split?this.demand[f]:net.daily[f])*straight*own})
      }
    }
    result.sort((a,b)=>b.angle-a.angle)     // rightmost first
    this.routes.set(key,result)
    if(!bus)this.balance(node)
    return result
  }
  private rounds(node:number){
    const {net}=this
    for(let i=net.at[node];i<net.at[node+1];i++)if(net.flags[net.meet[i]]&RING)return true
    return false
  }
  // The habits of drivers alone would leave a street that turns off a busier one almost empty. Scale
  // the turns of a junction by turns until every street gives and gets the share its count asks for.
  private balance(node:number){
    const {net}=this,rows:{give:number;exits:Exit[]}[]=[]
    if(this.balanced.has(node))return
    this.balanced.add(node)
    // On a roundabout the counts of the ring say nothing about who leaves where.
    if(this.rounds(node))return
    for(let i=net.at[node];i<net.at[node+1];i++){
      const e=net.meet[i]
      for(const back of [false,true]){
        if((back?net.from[e]:net.to[e])!==node||!(net.open[e]&pass(back,false)))continue
        const exits=this.exits(e,back)
        if(exits.length)rows.push({give:this.demand[e],exits})
      }
    }
    const get=new Map<number,{want:number;sum:number}>()
    for(const {exits} of rows)for(const x of exits)get.set(x.f*2+(x.back?1:0),{want:this.demand[x.f],sum:0})
    for(let n=0;n<12;n++){
      for(const g of get.values())g.sum=0
      for(const {give,exits} of rows){
        const sum=exits.reduce((a,x)=>a+x.weight,0)
        for(const x of exits){x.weight*=give/sum;get.get(x.f*2+(x.back?1:0))!.sum+=x.weight}
      }
      for(const {exits} of rows)for(const x of exits){
        const {want,sum}=get.get(x.f*2+(x.back?1:0))!
        x.weight*=want/sum
      }
    }
  }
  private every(e:number,back:boolean){
    const cars=this.exits(e,back)
    return [...cars,...this.exits(e,back,true).filter(x=>!cars.some(y=>y.f===x.f&&y.back===x.back))]
  }
  // The same for one turn. A road that closed while somebody was on their way there still lets them in.
  private allows(t:number,make:number){
    const lane=this.owner[this.goal[t]]
    return !!(this.rights[lane>>3]&pass(!!(lane&4),make===4))
  }
  // The other way round: the roads that lead into the start of this one, by direction.
  private sources(key:number){
    const known=this.origins.get(key)
    if(known)return known
    const {net}=this,e=key>>1,back=!!(key&1),node=back?net.to[e]:net.from[e],result:number[]=[]
    for(let i=net.at[node];i<net.at[node+1];i++){
      const f=net.meet[i]
      if(f!==e)for(const b of [false,true])
        if(net.open[f]&(b?10:5)&&(b?net.from[f]:net.to[f])===node&&this.every(f,b).some(x=>x.f===e&&x.back===back))result.push(f*2+(b?1:0))
    }
    this.origins.set(key,result)
    return result
  }
  // The lane a driver takes beyond this one, or -1 where the road ends.
  private choose(lane:number,id:number,make:number,arcs=0,past=-1){
    const e=lane>>3,back=!!(lane&4),k=lane&3,n=this.count(e,back),every=this.exits(e,back,make===4)
    if(!every.length)return -1
    const known=this.shut.size&&every.some(x=>this.shut.has(x.f*2+(x.back?1:0)))?every.filter(x=>!this.shut.has(x.f*2+(x.back?1:0))):every,on=known.length?known:every
    // Nobody goes straight back to the road they came from while there is another way.
    const others=on.some(x=>x.f===past)?on.filter(x=>x.f!==past):on,all=others.length?others:on
    let main=0
    for(let i=1;i<all.length;i++){
      const a=all[i],b=all[main]
      if(this.net.rank[a.f]>this.net.rank[b.f]||this.net.rank[a.f]===this.net.rank[b.f]&&Math.abs(a.angle)<Math.abs(b.angle))main=i
    }
    // Only the outer lanes turn off a wider road.
    const from=n===1||k===0?0:main,to=n===1||k===n-1?all.length-1:main
    // Nobody drives round a roundabout more than about once.
    const round=(x:Exit)=>!!(this.net.flags[x.f]&RING),ring=all.some(round)||!!(this.net.flags[e]&RING),circling=arcs>0&&all.some(round),leaving=circling&&arcs>5&&!all.every(round)
    // Few turn into a street that is jammed.
    const lure=(key:number)=>(this.pull.get(key)??1)*Math.max(.2,1-(this.jam.get(key)??0))
    const weigh=(x:Exit)=>circling&&round(x)?leaving?0:this.net.daily[x.f]/2:x.weight*(ring?1:lure(x.f*2+(x.back?1:0)))*(make>1&&this.net.rank[x.f]===1?.06:1)
    // One lane of a wider road takes all who turn off to its side, and fewer of those who go on.
    const sum=all.reduce((a,x)=>a+weigh(x),0),odds=all.map(x=>weigh(x)/(sum||1)*n)
    if(n>1)odds[main]=Math.max(.1,1-odds.reduce((a,v,i)=>i===main||i<from||i>to?a:a+v,0))
    let total=0
    for(let i=from;i<=to;i++)total+=odds[i]
    let r=unit(hash(id,lane,3+arcs*8))*total,i=from
    while(i<to&&(r-=odds[i])>=0)i++
    const {f,back:b,angle}=all[i],m=this.count(f,b)
    let target=n===m?k:Math.min(k,m-1)
    // A bend can still be the continuation of the same road. Keep each
    // through lane and let the inside lane fan out into the new lanes.
    if(i===main&&m>n&&n>1){
      if(k===n-1&&make<2)target=k+hash(id,lane,4)%(m-k)
    }else if(i!==main||n<m)target=n===1&&i===main&&m>1&&make<2&&hash(id,lane,4)&1?1:angle>-.25||i<main?0:m-1
    return this.lane(f,b,Math.min(m-1,Math.max(0,target)))
  }

  private trim(e:number,last:boolean){
    const {net}=this,node=last?net.to[e]:net.from[e],length=net.length[e]
    let legs=0,wide=0,fast=net.rank[e]===5
    for(let i=net.at[node];i<net.at[node+1];i++){
      const f=net.meet[i]
      if(!net.open[f])continue
      legs++
      if(f!==e){wide=Math.max(wide,(net.forward[f]+net.back[f])*1.7);fast||=net.rank[f]===5}
    }
    if(legs===2&&net.flags[e]&TUNNEL)return 0
    const room=net.flags[e]&RING||length<45?.22:.32
    return Math.min(length*room,legs<3?net.rank[e]===5?22:net.rank[e]>2?8:2:fast?22:Math.max(5,wide+3.4))
  }
  private build(e:number,c:Course){
    const {net}=this,links:number[]=[],a=this.trim(e,false),b=this.trim(e,true)
    for(const back of [false,true]){
      if(!(net.open[e]&(back?10:5)))continue
      for(let k=0;k<this.count(e,back);k++){
        const link=this.addLink(LANE,this.path(e,c,back,k,a,b)),lane=this.lane(e,back,k)
        this.owner[link]=lane;this.crossings(link);this.lanes.set(lane,link);links.push(link)
        this.parking.set(link,this.widest(lane))
      }
    }
    return links
  }
  private line(k:number):Line{
    const l=this.links,a=l.first[k],b=a+l.count[k]+1
    return {x:[...l.x.subarray(a,b)],y:[...l.y.subarray(a,b)],z:[...l.z.subarray(a,b)],v:[],length:l.length[k]}
  }
  private turn(a:number,b:number,top:number){
    const flags=this.net.flags
    const tunnel=(flags[this.owner[a]>>3]|flags[this.owner[b]>>3])&TUNNEL
    return turnLine(this.line(a),this.line(b),top,tunnel?undefined:this.site)
  }
  private connect(a:number,b:number,angle:number){
    const {net}=this,e=this.owner[a]>>3,f=this.owner[b]>>3
    if(this.turns[a].some(t=>this.goal[t]===b))return
    const gentle=Math.abs(angle)<.7,top=Math.min(net.speed[e],net.speed[f],gentle?99:7)
    const line=this.turn(a,b,Math.max(3.2,Math.min(net.rank[e]===5||net.rank[f]===5?Math.max(net.speed[e],net.speed[f]):top,99)))
    if(!line)return
    const t=this.addLink(TURN,line)
    this.source[t]=a;this.goal[t]=b
    this.crossings(t)
    this.owner[t]=this.owner[a]&4?net.from[e]:net.to[e]
    this.turns[a].push(t);this.entries[b].push(t)
    // Straight on beats a turn, and a main road beats a side street.
    this.smooth[t]=gentle?1:0
    // Nobody signals where the road only bends, or on the way into a roundabout.
    const n0=this.owner[t]
    this.veer[t]=Math.abs(angle)<.5||net.flags[f]&RING||net.at[n0+1]-net.at[n0]<3?0:angle>0?1:2
    this.level[t]=net.rank[e]*4+(net.flags[e]&RING?30:0)+(gentle?2:0)+(this.zones[a].some(z=>z.along&&z.to>this.links.length[a]-3)?40:0)
    const others:number[]=[]
    for(let i=net.at[this.owner[t]];i<net.at[this.owner[t]+1];i++)for(const link of this.active.get(net.meet[i])?.links??[])
      for(const u of this.turns[link])if(u!==t&&this.owner[u]===this.owner[t]&&this.source[u]!==a)others.push(u)
    const l=this.links,p=l.first[t],n=l.count[t]
    for(const u of this.turns[a])if(u!==t){
      this.fork[t]=Math.max(this.fork[t],this.apart(t,u))
      this.fork[u]=Math.max(this.fork[u],this.apart(u,t))
    }
    for(const u of new Set(others)){
      const same=this.goal[u]===b,q=l.first[u],m=l.count[u],side=this.source[u]
      const lap=this.alongside(a,side,u),back=this.alongside(side,a,t)
      this.lap[a]=Math.max(this.lap[a],lap);this.lap[side]=Math.max(this.lap[side],back)
      // Two lanes of the same arterial narrowing into one share a queue.
      // Crossing turns from other roads still need the junction grant.
      if(same&&gentle&&this.smooth[u]&&this.owner[side]>>3===e&&this.arterial(e)&&this.arterial(f)){
        this.join(t,u)
        continue
      }
      // Motorway lanes and their ramps join by taking turns, without stopping.
      if(gentle&&this.smooth[u]&&(net.rank[f]===5||net.rank[e]===5||this.confluence(this.owner[t]))){
        if(same){this.join(t,u);continue}
        if(this.owner[this.goal[u]]>>3===f){
          if(this.owner[this.source[u]]>>3!==e&&this.touching(t,u)){
            this.mates[t].push(u);this.mates[u].push(t)
            this.join(t,u)
          }
          continue
        }
      }
      let near=same||lap+back>0
      for(let i=0;i<=n&&!near;i++)for(let j=0;j<=m&&!near;j++)
        near=(l.x[p+i]-l.x[q+j])**2+(l.z[p+i]-l.z[q+j])**2<2.5**2
      if(near){
        // A tight turn can sweep over the end of the lane that the other path comes from.
        const over=this.across(u,a,lap),under=this.across(t,side,back)
        this.clash[t].push(u);this.past[t].push(same?l.length[u]:Math.max(over,this.apart(u,t)));this.first[t].push(over?0:this.apart(t,u,true))
        this.clash[u].push(t);this.past[u].push(same?l.length[t]:Math.max(under,this.apart(t,u)));this.first[u].push(under?0:this.apart(u,t,true))
      }
    }
  }
  // How far before the end of a lane a vehicle stops. Nobody waits at a junction with their rear on tracks:
  // whoever does not fit in between stops before them.
  private ends(k:number,half:number){
    const zones=this.zones[k],length=this.links.length[k]
    let lap=this.lap[k]
    if(!zones.length)return lap
    for(let n=zones.length-1;n>=0;n--){
      const {from,to,along}=zones[n]
      if(!along&&from<length-lap&&length-lap-to<2*half+.5)lap=length-from+.3
    }
    return Math.min(lap,length*.9)
  }
  // Whether one-way roads only come together at a node, with one way on.
  private confluence(node:number){
    const {net}=this
    let out=0
    for(let i=net.at[node];i<net.at[node+1];i++){
      const f=net.meet[i]
      if(!net.open[f])continue
      if(net.open[f]&10&&net.open[f]&5||net.flags[f]&RING)return false
      if((net.open[f]&5?net.from[f]:net.to[f])===node)out++
    }
    return out===1
  }
  // The distance along a turn until it is a car's width from another, or until it comes that near.
  private apart(t:number,u:number,near=false){
    const l=this.links,p=l.first[t],n=l.count[t],q=l.first[u],m=l.count[u]
    let clear=0
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++)if((l.x[p+i]-l.x[q+j])**2+(l.z[p+i]-l.z[q+j])**2<2.4**2){
      if(near)return i*l.length[t]/n
      clear=(i+1)*l.length[t]/n
      break
    }
    return near?l.length[t]:clear
  }
  // The distance along a turn until it is clear of the last metres of a lane, or 0 where they never meet.
  private across(t:number,a:number,lap:number){
    const l=this.links,p=l.first[t],n=l.count[t],q=l.first[a]+l.count[a],m=Math.ceil(lap*l.count[a]/l.length[a])
    let clear=0
    for(let i=0;i<=n;i++)for(let j=Math.max(l.first[a],q-m);j<q;j++)
      if((l.x[p+i]-l.x[j])**2+(l.z[p+i]-l.z[j])**2<2.4**2){clear=(i+1)*l.length[t]/n;break}
    return clear
  }
  private join(t:number,u:number){
    this.merge[t]=this.merge[u]=1
    this.zone[t]=Math.max(this.zone[t],this.shared(t,u));this.zone[u]=Math.max(this.zone[u],this.shared(u,t))
    for(const k of [t,u])this.early[this.source[k]]=Math.max(this.early[this.source[k]],this.zone[k]-this.links.length[k])
  }
  // How far before the end of a turn its path first touches the path through another.
  private shared(t:number,u:number){
    const l=this.links,a=this.source[t],b=this.source[u]
    let zone=0
    for(let d=0;d<=l.length[t]+Math.min(60,l.length[a]);d+=2){
      const on=d<=l.length[t]
      pose(l,on?t:a,on?l.length[t]-d:l.length[a]-d+l.length[t],this.spot,0)
      if(this.near(this.spot[0],this.spot[2],u)||this.near(this.spot[0],this.spot[2],b))zone=d+2
      else if(zone&&!on)break
    }
    return zone
  }
  // Whether a point is too close to a link to be driven side by side with it. Skips
  // the samples that lie too far along it to come that near.
  // Select nearby lanes and turns once for a platform, before trying places
  // by each door. Allow for a bus flank, the passenger and 15 cm of clearance.
  waitingRoom(center:{x:number;z:number},radius:number){
    const paths:number[]=[],space=1.28+.4+.15
    for(const k of this.lanes.values()){
      if(this.near(center.x,center.z,k,radius+space))paths.push(k)
      for(const t of this.turns[k])if(this.near(center.x,center.z,t,radius+space))paths.push(t)
    }
    return (p:{x:number;y:number;z:number})=>!paths.some(k=>this.near(p.x,p.z,k,space,p.y))
  }
  private near(x:number,z:number,k:number,width=wide,y?:number){
    const l=this.links,n=l.count[k],h=1.2*l.length[k]/n
    for(let i=l.first[k],end=i+n;i<end;){
      const u=l.x[i],v=l.z[i],dx=l.x[i+1]-u,dz=l.z[i+1]-v,t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1)))
      const off=Math.sqrt((x-u-t*dx)**2+(z-v-t*dz)**2)
      if(off<width&&(y===undefined||Math.abs(y-l.y[i]-t*(l.y[i+1]-l.y[i]))<2.6))return true
      i+=1+Math.max(0,Math.floor((off-width)/h))
    }
    return false
  }
  // How much of the end of a lane another path into the same junction overlaps.
  private alongside(a:number,b:number,u:number){
    const l=this.links
    let lap=0
    for(let d=0;d<Math.min(100,l.length[a]*.7)&&d<lap+30;d+=2){
      pose(l,a,l.length[a]-d,this.spot,0)
      if(this.near(this.spot[0],this.spot[2],b)||this.near(this.spot[0],this.spot[2],u))lap=d+2
    }
    return lap
  }
  // Whether two joining paths touch, over the turns and the lanes before them.
  private touching(t:number,u:number){
    const l=this.links,rows=[t,u].map(k=>{
      const a=this.source[k],points:[number,number][]=[],from=l.first[a]+l.count[a]
      for(let i=Math.max(l.first[a],from-7);i<from;i++)points.push([l.x[i],l.z[i]])
      for(let i=0;i<=l.count[k];i++)points.push([l.x[l.first[k]+i],l.z[l.first[k]+i]])
      return points
    })
    return rows[0].some(([x,z])=>rows[1].some(([u,v])=>(x-u)**2+(z-v)**2<2.5**2))
  }
  private wire(e:number){
    const near=new Set<number>()
    for(const node of [this.net.from[e],this.net.to[e]])for(let i=this.net.at[node];i<this.net.at[node+1];i++)near.add(this.net.meet[i])
    for(const f of [...near].sort((a,b)=>a-b)){
      const row=this.active.get(f)
      if(!row)continue
      for(const a of row.links){
        const lane=this.owner[a],back=!!(lane&4),k=lane&3,n=this.count(f,back),all=this.every(f,back)
        all.forEach((x)=>{
          if(f!==e&&x.f!==e||!this.active.has(x.f))return
          const m=this.count(x.f,x.back)
          for(let j=0;j<m;j++){
            const b=this.lanes.get(this.lane(x.f,x.back,j))
            // Straight on keeps the lane; turns use the lane on their own side.
            if(b!==undefined&&(n===1||m===1||j===k||Math.abs(x.angle)>.4&&(x.angle>0?k===0&&j===0:k===n-1&&j===m-1)||k>=m&&j===m-1||j>=n&&k===n-1))this.connect(a,b,x.angle)
          }
        })
      }
    }
  }

  // Every lane has a fixed row of departures, close enough for its busiest hour.
  // Quieter hours leave some of them out, so a departure keeps its driver.
  private slots(link:number){
    const lane=this.owner[link],e=lane>>3,{net}=this,lanes=net.forward[e]+net.back[e]
    // An undivided arterial can feed the wider junction beyond it in
    // single file. Allow a 2.5 s headway there. Actual entry still needs
    // a gap in the stream and a clear approach from the preceding road.
    const single=this.arterial(e)&&net.forward[e]===1&&net.back[e]===1&&
      this.exits(e,!!(lane&4)).some(x=>Math.abs(x.angle)<.5&&this.arterial(x.f))
    const most=net.rank[e]===5?1650:this.arterial(e)?single?1440:lanes>1?1000:700:net.rank[e]>2?560:300
    const busy=(net.back[e]?net.daily[e]:this.demand[e])*this.strength/lanes
    // Only replace the map's default estimates on car lanes beside the tracks.
    // Measured roads, bus lanes and shared rails keep their own demand.
    const l=this.links,i=l.first[link],clock=this.now*tick,rank=net.rank[e]
    const local=rank<5&&net.daily[e]===estimatedDaily[rank-1]&&(this.rights[e]&pass(!!(lane&4)))&&
      !this.zones[link].length&&this.tracks?.nearby(l.x[i],l.z[i])
    let hourly=busy*peak
    if(local){
      const slow=net.speed[e]<10,metres=net.speed[e]*this.strength*3600
      if(rank===1)hourly=metres/(!net.back[e]?100:slow?150:120)
      else if(rank===4&&slow)hourly*=.4
      else hourly=Math.max(hourly,metres/100)
    }
    // Even in the quietest hour there are local trips, about one in six.
    const part=local?Math.max(1/6,awake(clock)):Math.min(1,share(clock)/peak)
    // Add half as many local trips again on main streets, a quarter on
    // residential ones. Measured counts and the lane capacity still apply.
    const rate=Math.min(most,local?hourly*(rank===1?1.25:1.5):hourly)/3600
    // Cars that share the rails with trams keep to their count, and so do streets by a long queue.
    if(!this.tramside[e]||!(this.rights[e]&pass(!!(lane&4)))||this.zones[link].some(z=>z.along)||this.nearStuck(link,this.slow))return {rate,part}
    const least=this.least(e)*this.strength/1.25,all=Math.max(rate,least)
    return {rate:all,part:all&&Math.max(rate*part,least*awake(clock))/all}
  }
  // Otherwise all streets with the same daily count go quiet together between departures.
  private departure(lane:number,m:number){
    const phase=this.net.rank[lane>>3]>2?0:.58*unit(hash(lane,0,9))
    return m+phase+.42*unit(hash(lane,m,2))
  }
  /** The widest body draw can put on this lane, without mirrors. */
  private widest(lane:number){
    const e=lane>>3,rank=this.net.rank[e],who=this.rights[e]>>(lane&4?1:0)&5
    if(who===4)return flanks[4]
    if(rank===5&&(lane&3)!==0)return flanks[1]
    return flanks[who===5&&rank>1?4:rank===5?3:2]
  }
  private draw(lane:number,m:number){
    const e=lane>>3,rank=this.net.rank[e],h=hash(lane,m,1),r=unit(hash(h,7)),outer=(lane&3)===0||rank<5
    const who=this.rights[e]>>(lane&4?1:0)&5
    let make=!outer?r<.06?1:0:rank===5?r<.09?3:r<.17?2:r<.29?1:r<.31?4:0:rank>1?r<.03?2:r<.13?1:r<.16?4:0:r<.012?2:r<.09?1:0
    // On a street for buses alone everybody is one. Where buses may not go a lorry comes instead.
    if(who===4)make=4
    else if(who===1&&make===4)make=2
    return {id:(h&0x3fffffff)+0x40000000,make,top:rank===5?(outer?.92:1.04)+.09*unit(hash(h,8)):.86+.16*unit(hash(h,8))}
  }
  private put(link:number,s:number,v:number,lane:number,m:number){
    const {id,make,top}=this.draw(lane,m),half=halves[make]
    let ahead=this.tail[link],behind=-1
    while(ahead>=0&&this.cars.s[ahead]<s){behind=ahead;ahead=this.cars.ahead[ahead]}
    const c=this.cars
    // A bus can straddle the rails at the end of a stub even when its
    // centre line misses them. Check the same sweep it uses while driving.
    if(!canStart(this.zones[link],s,half,v)||half>3&&!canStart(this.swings[link],s,half,v))return false
    // Room to follow, and to stop behind whoever stands there already.
    const room=(v:number,lead:number)=>half+3+v*.7+Math.max(0,v*v-lead*lead)/5
    if(ahead>=0&&c.s[ahead]-s<c.half[ahead]+room(v,c.v[ahead]))return false
    if(behind>=0&&s-c.s[behind]<c.half[behind]+room(c.v[behind],v))return false
    if(this.bodies.length){
      const p=this.rear
      pose(this.links,link,s,p,0)
      if(this.bodies.some(o=>{
        const x=o.x-p[0],z=o.z-p[2]
        return Math.abs(o.y-p[1])<2.6&&Math.abs(x*p[3]+z*p[5])<half+o.h+3+v*.7&&Math.abs(x*p[5]-z*p[3])<o.w+1.6
      }))return false
    }
    this.place(link,s,v,id,make,make>1?Math.min(top,.98):top,ahead,behind)
    return true
  }
  /** The lane that a car at the kerb stands beside, looking the same way, and how far to the left it is. */
  laneBeside(x:number,y:number,z:number,tx:number,tz:number):Beside|undefined{
    const l=this.links,p=this.spot
    let best:Beside|undefined
    for(const link of this.parking.lanes(cellKey(x,z))){
      if(this.kind[link]!==LANE||this.dead(this.owner[link])||this.net.rank[this.owner[link]>>3]>4)continue
      for(let i=l.first[link];i<l.first[link]+l.count[link];i++){
        const dx=l.x[i+1]-l.x[i],dz=l.z[i+1]-l.z[i],d=Math.hypot(dx,dz)||1,t=((x-l.x[i])*dx+(z-l.z[i])*dz)/d/d
        if(t<0||t>1||(dx*tx+dz*tz)/d<.97)continue
        const s=(i-l.first[link]+t)*l.length[link]/l.count[link]
        pose(l,link,s,p,0)
        const across=(p[0]-x)*tz-(p[2]-z)*tx
        if(across>1.5&&across<4.5&&Math.abs(p[1]-y)<.6&&s>6&&l.length[link]-s>PULL+9&&(!best||across<best.across))best={link,s,across}
      }
    }
    return best
  }
  /** A parked car drives off into the lane beside it, if nobody is near there. Tells whether it went. */
  leave({link,s}:Beside,id:number,car:{x:number;y:number;z:number;tx:number;tz:number}&Look){
    const c=this.cars,l=this.links,half=halves[0]
    if(this.settle||!canStart(this.zones[link],s,half,0)||this.needsEmpty(link))return false
    let ahead=this.tail[link],behind=-1
    while(ahead>=0&&c.s[ahead]<s){behind=ahead;ahead=c.ahead[ahead]}
    if(ahead>=0&&c.s[ahead]-c.half[ahead]-s-half<PULL+2)return false
    // Whoever comes must not even have to brake.
    if(behind>=0?s-half-c.s[behind]-c.half[behind]<4+c.v[behind]*5:s<45&&this.entries[link].some(t=>{
      const a=this.source[t],j=this.head[a]
      return this.users[t]>0||this.head[t]>=0||j>=0&&l.length[a]-c.s[j]+l.length[t]+s<8+c.v[j]*5
    }))return false
    for(const o of this.bodies){
      const x=o.x-car.x,z=o.z-car.z,along=x*car.tx+z*car.tz,left=x*car.tz-z*car.tx
      if(Math.abs(o.y-car.y)<2.6&&left>-1-o.w&&left<4.5+o.w&&along-o.h<PULL+6&&along+o.h>(o.tram?-90:-4-half-o.speed*5))return false
    }
    this.place(link,s,0,id,0,.9,ahead,behind)
    const i=behind>=0?c.ahead[behind]:this.tail[link]
    if(this.shares(i)&&!this.runs(i,link,0)){this.remove(i);return false}
    const from=(o:number):Spot=>{
      pose(l,link,s+o,this.spot,0)
      return [car.x+car.tx*o-this.spot[0],car.y-this.spot[1],car.z+car.tz*o-this.spot[2]]
    }
    this.parked.set(i,{way:0,front:from(AXLE),rear:from(-AXLE),look:{shape:car.shape,paint:car.paint,h:car.h}})
    return true
  }
  private place(link:number,s:number,v:number,id:number,make:number,top:number,ahead:number,behind:number){
    if(!this.free.length)this.growCars(this.id.length*2)
    const i=this.free.pop()!,d=this.cars,half=halves[make]
    this.high=Math.max(this.high,i+1);this.population++
    d.link[i]=link;d.s[i]=s;d.v[i]=v;d.half[i]=half;d.top[i]=top;d.pull[i]=pulls[make]
    d.cap[i]=Infinity;d.brake[i]=0;d.ahead[i]=ahead
    this.id[i]=id;this.make[i]=make;this.behind[i]=behind;this.before[i]=this.earlier[i]=this.beside[i]=this.held[i]=-1;this.wait[i]=this.barred[i]=0;this.refusedBy[i]=-1
    this.arcs[i]=this.circle(link)?1:0
    this.pick[i]=this.choose(this.owner[link],id,make,this.arcs[i])
    if(ahead>=0)this.behind[ahead]=i
    else this.head[link]=i
    if(behind>=0)d.ahead[behind]=i
    else this.tail[link]=i
  }
  private unlink(i:number){
    const c=this.cars,k=c.link[i],a=c.ahead[i],b=this.behind[i]
    if(a>=0)this.behind[a]=b
    else this.head[k]=b
    if(b>=0)c.ahead[b]=a
    else this.tail[k]=a
  }
  private release(i:number){
    if(this.held[i]>=0){this.users[this.held[i]]--;this.held[i]=-1}
  }
  private giveBackTurns(i:number){
    const plan=this.plans.get(i)
    if(!plan)return
    for(const t of plan.turns){this.users[t]--;this.claims.delete(t)}
    plan.turns.length=0
  }
  private drop(i:number){
    this.giveBackTurns(i)
    this.plans.delete(i)
  }
  private remove(i:number){
    this.waitingForSpace.delete(i)
    if(this.waitingForTurn.size)this.waitingForTurn.delete(this.id[i])
    if(this.waitingForCycle.size)this.waitingForCycle.delete(this.id[i])
    this.unlink(i);this.release(i);this.drop(i)
    const k=this.cars.link[i],lane=this.kind[k]===TURN?this.source[k]:this.before[i]
    if(lane>=0&&this.left[lane]===i)this.left[lane]=-1
    this.cars.link[i]=-1;this.free.push(i);this.population--;this.drift.delete(i);this.parked.delete(i)
  }
  private view(e:number){return this.net.rank[e]>2?this.reach.fast:this.reach.street}
  private beyond(x:number,z:number,far:number){
    return this.settle>0||(x-this.focus.x)**2+(z-this.focus.z)**2>(far+15)**2
  }
  private unseen(x:number,z:number,e:number){return this.beyond(x,z,this.view(e))}
  // Where a lane ends for now. A side street hides a car sooner than open road.
  private leaves(i:number,k:number){
    const l=this.links,end=l.first[k]+l.count[k],next=this.pick[i],e=this.owner[k]>>3
    return this.beyond(l.x[end],l.z[end],next>=0?this.view(next>>3):this.net.rank[e]===5?this.reach.fast*.6:this.reach.street)
  }

  // Cars at the places the clock gives them, as if they had driven here all along.
  private populate(link:number){
    const lane=this.owner[link],e=lane>>3,l=this.links,length=l.length[link],{rate,part}=this.slots(link)
    if(rate<=0||this.dead(lane))return
    const lap=this.ends(link,6),end=length-Math.max(3,lap&&lap+8)
    const crossed=this.turns[link].some(t=>this.clash[t].length)
    // Density is flow divided by travel speed. Short blocks between the junctions of a main street
    // still hold the cars that their count asks for, further from the ends and evenly spread.
    const main=this.main(e)&&!this.rounds(this.net.from[e])&&!this.rounds(this.net.to[e])
    const v=main?this.flowing(e):this.net.speed[e]*(this.arterial(e)&&(this.rights[e]&pass(!!(lane&4)))?.68:.9),t=this.now*tick,share=main?1:part
    const q=main?Math.min(v/14,rate*part*length/Math.max(end-3,length*.3)):rate,last=Math.floor((t+1/q)*q)
    // Each lane has its own rhythm, or all short blocks would be full or empty together.
    const shift=main?unit(hash(lane,0,9)):0
    for(let m=last;m>=0;m--){
      const s=v*(t-(this.departure(lane,m)+shift)/q)
      if(s>length)break
      if(s<3||s>end||unit(hash(lane,m,6))>share)continue
      pose(l,link,s,this.spot,0)
      if(!this.unseen(this.spot[0],this.spot[2],e))continue
      const at=l.first[link]+Math.floor(s*l.count[link]/length)
      // Slow enough to stop where a junction may turn them down.
      const top=crossed?Math.sqrt(5*(length-lap-s)):Infinity
      // These cars are counted from another start than those that drive in later. No two may be the same.
      this.put(link,s,Math.min(v,l.v[at]*.9,top),lane,main?(1<<25)+m:m)
    }
  }
  // The share of drivers who come from roads beyond the active circle. The roads
  // change once a second, so one look a second is enough.
  private wayIn(link:number){
    if(this.dead(this.owner[link]))return
    const lane=this.owner[link],e=lane>>3,key=e*2+(lane&4?1:0),{daily}=this.net
    let missing=0,total=0
    for(const from of this.sources(key)){
      total+=daily[from>>1]
      if(!this.active.has(from>>1))missing+=daily[from>>1]
    }
    const l=this.links,p=l.first[link],end=p+l.count[link]
    // An unmeasured side street can also have only local trips, with
    // all its approaches inside the active circle. Start them out of view.
    const inbound=!this.zones[link].length&&this.unseen(l.x[p],l.z[p],e)&&!this.unseen(l.x[end],l.z[end],e)&&
      (this.arterial(e)||this.net.rank[e]<=2&&daily[e]===estimatedDaily[this.net.rank[e]-1]&&
        this.rights[e]&pass(!!(lane&4))&&this.tracks?.nearby(l.x[end],l.z[end]))
    const gives=this.corners(link)
    const {rate:own,part}=this.slots(link),rate=gives?Math.max(own,fromCorners):own,share=(total&&!inbound&&!gives?missing/total:1)*part*(1-(this.jam.get(key)??0))
    if(share)this.ways.push({link,rate,share})
  }
  // Whether a tram street that is short of cars begins at most so many junctions on.
  private leads(e:number,back:boolean,deep:number):boolean{
    return this.exits(e,back).some(x=>this.tramside[x.f]?(this.pull.get(x.f*2+(x.back?1:0))??0)>1:deep>1&&!this.kept(x.f)&&this.leads(x.f,x.back,deep-1))
  }
  // A side street whose far end houses hide gives cars to a tram street that is short of them.
  private corners(link:number){
    const lane=this.owner[link],e=lane>>3,l=this.links,p=l.first[link]
    return !this.kept(e)&&!this.zones[link].length&&this.load(link)<4&&!!(this.rights[e]&pass(!!(lane&4)))&&
      !this.nearStuck(link,this.slow)&&this.leads(e,!!(lane&4),2)&&this.covered(l.x[p],l.y[p],l.z[p])
  }
  private block(link:number,i=0,j=0){
    const l=this.links,p=l.first[link]
    return `${Math.floor(l.x[p]/250)+i},${Math.floor(l.z[p]/250)+j}`
  }
  private countMissing(){
    const held=new Map<number,{room:number;load:number;block:string}>()
    this.stuck.clear();this.slow.clear()
    for(const {link,room,block} of this.mains){
      const load=this.load(link),lane=this.owner[link],key=(lane>>3)*2+(lane&4?1:0),all=held.get(key)
      if(all){all.room+=room;all.load+=load}
      else held.set(key,{room,load,block})
    }
    // No more cars towards a queue that stands on the tracks, where a tram may come up behind it.
    for(let i=0;i<this.high;i++){
      const k=this.cars.link[i]
      if(k>=0&&this.wait[i]>8&&(this.urgent(i)||this.shares(i)))this.stuck.add(this.block(k))
      if(k>=0&&this.wait[i]>longWait)this.slow.add(this.block(k))
    }
    // More drivers turn into a main street that is short of cars, and fewer into one that has too many.
    this.pull.clear()
    for(const [key,{room,load,block}] of held)
      this.pull.set(key,this.stuck.has(block)?.3:Math.max(.3,Math.min(3,(room+.5)/(load+.5))))
  }
  // A street with a queue is as full as it should get. Whoever waits in it counts twice.
  private load(link:number){
    let n=0
    for(let i=this.tail[link];i>=0;i=this.cars.ahead[i])n+=this.wait[i]>2?2:1
    return n
  }
  // Whether a driver at a junction waits until this street is empty, as there is no place to stand on it.
  private needsEmpty(link:number){
    for(const w of this.wanted.values())if(this.asks(w)&&w.by.some(t=>t>=0&&(this.source[t]===link||this.goal[t]===link)))return true
    return false
  }
  // A visible gap can already belong to a driver on the approach.
  // Leave the length of a bus and three seconds to react.
  private busyEntry(link:number){
    const l=this.links
    return this.entries[link].some(t=>{
      const a=this.source[t],j=this.head[a]
      return this.users[t]>0||this.head[t]>=0||j>=0&&l.length[a]-this.cars.s[j]+l.length[t]<15+this.cars.v[j]*3
    })
  }
  private feed({link,rate:q,share:part}:{link:number;rate:number;share:number}){
    const lane=this.owner[link],e=lane>>3,l=this.links,{net}=this
    const t=this.now*tick,m=Math.floor(t*q),due=this.waiting.get(link)??[]
    for(const k of [m-1,m]){
      const start=this.departure(lane,k)/q
      if(k<0||start>t||start<=t-tick||unit(hash(lane,k,6))>part)continue
      due.push(k)
      this.waiting.set(link,due)
    }
    // Whoever finds the place taken waits for the next gap. After a while they have gone another way.
    if(!due.length||(this.now+link)%5)return
    while(due.length&&this.departure(lane,due[0])/q<t-patient/2)due.shift()
    if(!due.length)return
    const at=l.first[link],s=Math.min(9,l.length[link]*.3),v=Math.min(net.speed[e]*.85,l.v[at])
    // A street that holds what its count asks for has a queue, and no more join it.
    if(this.kept(e)&&this.load(link)>=Math.max(1,q*this.slots(link).part*l.length[link]/this.flowing(e)))return
    if(this.nearStuck(link)||!this.clear(link,s,v)||this.busyEntry(link)||!this.entersUnseen(link))return
    const i=this.put(link,s,v,lane,due[0])?this.tail[link]:-1
    if(i<0)return
    due.shift()
    // Nobody sets out along a track whose end is full.
    if(this.shares(i)&&!this.runs(i,link,0))this.remove(i)
  }
  // Nobody sets out close to a queue that stands on the tracks, where a tram may come up behind it.
  private nearStuck(link:number,where:ReadonlySet<string>=this.stuck){
    if(where.size)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(where.has(this.block(link,i,j)))return true
    return false
  }
  // The side streets of a far main street are not loaded, and houses hide their corners from the player.
  private entersUnseen(link:number){
    const l=this.links,at=l.first[link],e=this.owner[link]>>3
    if(this.unseen(l.x[at],l.z[at],e))return true
    return this.net.rank[e]<5&&this.covered(l.x[at],l.y[at],l.z[at])
  }

  // Houses hide the place from the tram, and from a player who looks at the tram from outside.
  private covered(x:number,y:number,z:number){
    const {focus,site}=this
    if(!site.hidden||!this.beyond(x,z,corner))return false
    for(const [u,v] of [[0,0],[behindTram,0],[-behindTram,0],[0,behindTram],[0,-behindTram]])
      if(!site.hidden(x,y,z,{x:focus.x+u,z:focus.z+v}))return false
    return true
  }

  // Fewer drivers set out for a queue the longer it makes them wait, as in any
  // town. The share that stays away spreads back along the busiest ways in. An ordinary
  // wait for a gap or a green light is no jam, or the whole centre would stay half empty.
  private findJams(){
    const jam=new Map<number,number>(),c=this.cars
    for(let i=0;i<this.high;i++){
      const k=c.link[i]
      if(k<0||this.wait[i]<=patient)continue
      const lane=this.owner[this.kind[k]===TURN?this.source[k]:k],key=(lane>>3)*2+(lane&4?1:0)
      jam.set(key,Math.max(jam.get(key)??0,Math.min(1,(this.wait[i]-patient)/40)))
    }
    if(jam.size){
      const rows:{key:number;all:Exit[];total:number}[]=[]
      for(const [e,row] of this.active)for(const back of [false,true])if(row.open&(back?10:5)){
        const all=this.every(e,back),total=all.reduce((sum,x)=>sum+x.weight,0)
        if(total)rows.push({key:e*2+(back?1:0),all,total})
      }
      for(let n=0;n<6;n++)for(const {key,all,total} of rows){
        let sum=0
        for(const x of all)sum+=x.weight*(jam.get(x.f*2+(x.back?1:0))??0)
        if(sum)jam.set(key,Math.max(jam.get(key)??0,sum/total))
      }
    }
    this.jam=jam
  }
  private late(clock=this.last.clock){return tick*(1-Math.min(1,Math.max(0,clock/tick-this.now)))}
  /** Whether a car is on these roads now. */
  holds(id:number){return this.id.some((other,i)=>other===id&&this.cars.link[i]>=0)}
  /** Places a test vehicle on an active lane if its initial position is free. */
  accept(key:number,id:number,type:Make,shown:number,v:number){
    const k=this.lanes.get(key>>1),make=makes.indexOf(type)
    if(k===undefined||make<0)return false
    const c=this.cars,half=halves[make],s=shown+v*this.late()
    if(s>this.links.length[k])return false
    let ahead=this.tail[k],behind=-1
    while(ahead>=0&&c.s[ahead]<s){behind=ahead;ahead=c.ahead[ahead]}
    if(ahead>=0&&c.s[ahead]-s<c.half[ahead]+half+.5||behind>=0&&s-c.s[behind]<c.half[behind]+half+.5)return false
    this.place(k,s,v,id,make,1,ahead,behind)
    return true
  }
  private dead(lane:number){return this.shut.has((lane>>3)*2+(lane&4?1:0))}
  // Keep cars out of loops with no exit from the active area.
  private closeGates(){
    const {net,shut}=this,queue:number[]=[],open=new Set<number>()
    const reach=(key:number)=>{if(!open.has(key)){open.add(key);queue.push(key)}}
    for(const e of this.active.keys())for(const back of [false,true]){
      if(!(net.open[e]&(back?10:5)))continue
      const all=this.every(e,back)
      if(!all.length||all.some(x=>!this.active.has(x.f)))reach(e*2+(back?1:0))
    }
    // Work back from the ways out. A loop that has none would only lead to itself.
    while(queue.length)for(const from of this.sources(queue.pop()!))if(this.active.has(from>>1))reach(from)
    shut.clear()
    for(const e of this.active.keys())for(const back of [false,true])if(net.open[e]&(back?10:5)&&!open.has(e*2+(back?1:0)))shut.add(e*2+(back?1:0))
  }
  // Whether a car can join the start of a lane and still stop behind any queue ahead.
  private clear(k:number,s:number,v:number){
    const c=this.cars,l=this.links
    const free=(j:number,on:number)=>j<0||on+c.s[j]-c.half[j]-s>12+v*.7+Math.max(0,v*v-c.v[j]**2)/5
    return this.tail[k]>=0?free(this.tail[k],0):this.turns[k].every(t=>
      free(this.tail[t],l.length[k])&&(this.tail[t]>=0||free(this.tail[this.goal[t]],l.length[k]+l.length[t])))
  }
  private distance(e:number){
    const {focus}=this,{points:p,first}=this.net
    let best=Infinity
    for(let i=first[e]+1;i<first[e+1];i++){
      const x=p[2*i-2],z=p[2*i-1],dx=p[2*i]-x,dz=p[2*i+1]-z,d=dx*dx+dz*dz
      const t=d?Math.max(0,Math.min(1,((focus.x-x)*dx+(focus.z-z)*dz)/d)):0
      best=Math.min(best,(x+t*dx-focus.x)**2+(z+t*dz-focus.z)**2)
    }
    return Math.sqrt(best)
  }
  private refresh(){complete(this.refreshing())}
  private* refreshing():Work{
    const {net,focus}=this,far=Math.max(this.reach.fast+260,this.reach.street+140),found=new Set<number>()
    const distance=(e:number)=>this.distance(e)
    const n=Math.ceil(far/200)
    for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(const e of this.cells.get(this.cell(focus.x+200*i,focus.z+200*j))??[])if(net.open[e]&&!this.active.has(e))found.add(e)
    const margin=(e:number)=>net.rank[e]>2?200:90
    for(const [e,row] of [...this.active]){
      if(distance(e)>this.view(e)+margin(e)+70)this.unload(e,row.links)
    }
    const added:number[]=[]
    // A requested exit may load in the same 70 m strip where a road
    // stays active on the way out. It still needs its paving and a free lane.
    const loading=[...found].filter(e=>distance(e)<=this.view(e)+margin(e)+(this.exitsNeeded.has(e)?70:0))
    this.exitsNeeded.clear()
    for(const e of loading.sort((a,b)=>a-b)){
      if(!net.open[e])continue
      // City streets wait for their tile, which shows the real carriageway.
      if(net.rank[e]<3&&!(net.flags[e]&TUNNEL)&&!this.paved(e))continue
      yield
      const c=course(net,e,this.site,this.survey)
      if(!c.open){
        net.open[e]=0
        const near:number[]=[]
        for(const v of [net.from[e],net.to[e]])for(let i=net.at[v];i<net.at[v+1];i++)near.push(net.meet[i])
        prune(net,near);this.routes.clear();this.balanced.clear();this.origins.clear()
        continue
      }
      this.active.set(e,{course:c,links:this.build(e,c),open:net.open[e]})
      if(c.rough)this.fresh.set(e,this.paved(e))
      added.push(e)
    }
    // A street that turned out to be blocked can leave others without a way on.
    for(const [e,row] of [...this.active])if(row.open!==net.open[e]&&(this.settle||distance(e)>this.view(e)))this.unload(e,row.links)
    for(const e of added)if(this.active.has(e)){this.wire(e);yield}
    this.closeGates()
    this.findJams()
    for(const e of added)for(const k of this.active.get(e)?.links??[])this.populate(k)
    this.ways=[];this.mains=[]
    for(const [e,row] of this.active)for(const k of row.links){
      this.wayIn(k)
      if(!this.kept(e)||this.dead(this.owner[k]))continue
      const {rate,part}=this.slots(k)
      this.mains.push({link:k,room:rate*part*this.links.length[k]/this.flowing(e),block:this.block(k)})
    }
    for(const k of this.refit)if(this.head[k]<0){
      this.refit.delete(k)
      this.fit(this.owner[k]>>3)
    }
    this.laid=[...this.fresh].filter(([e,known])=>this.paved(e)>known).map(([e])=>({e,d:distance(e)})).sort((a,b)=>b.d-a.d)
  }
  // Fit a lane to the real ground once its tiles have arrived.
  private ground(e:number){
    const {net}=this,known=this.paved(e)
    if(!this.active.has(e))return
    if(known===3)this.fresh.delete(e)
    else this.fresh.set(e,known)
    this.fit(e)
    // The roads it carries on into meet it where it lies now.
    for(const v of [net.from[e],net.to[e]])for(let i=net.at[v];i<net.at[v+1];i++)if(net.meet[i]!==e&&!this.fresh.has(net.meet[i]))this.fit(net.meet[i])
  }
  private unload(e:number,links:number[]){
    for(const k of links){
      for(const t of [...this.turns[k],...this.entries[k]])this.dropLink(t)
      this.refit.delete(k)
      this.parking.remove(k);this.waiting.delete(k)
      this.lanes.delete(this.owner[k])
      this.dropLink(k)
    }
    this.active.delete(e);this.fresh.delete(e)
  }
  // How many of three points along a road have their ground loaded.
  private paved(e:number){
    const {points:p,first}=this.net,a=first[e],b=first[e+1]-1,m=(a+b)>>1
    let known=0
    for(const i of [a,m,b])if(this.site.paving(p[2*i],p[2*i+1])!==undefined)known++
    return known
  }
  private fit(e:number){
    const row=this.active.get(e)
    if(!row)return
    const c=course(this.net,e,this.site,this.survey),l=this.links,a=this.trim(e,false),b=this.trim(e,true)
    if(!c.open)return
    this.revision++
    row.course=c
    const touched=new Set<number>(),moved=new Set<number>(),was:{i:number;at:[number,number,number]}[]=[]
    for(const k of row.links)for(const on of [k,...this.turns[k],...this.entries[k]])if(this.head[on]>=0)
      for(let i=this.head[on];i>=0;i=this.behind[i])if(!was.some(w=>w.i===i))was.push({i,at:this.placed(i)})
    for(const k of row.links){
      const lane=this.owner[k],line=this.path(e,c,!!(lane&4),lane&3,a,b)
      if(line.x.length!==l.count[k]+1)continue
      const at=l.first[k]
      // Loading a tile can move a queue sideways onto a track. Keep the old
      // alignment under those drivers until they leave, but take the new heights.
      let changed=lay(l.y,at,line.y)
      if(this.tracks&&this.head[k]>=0){
        const zones=this.tracks.zones(line)
        for(let i=this.head[k];i>=0;i=this.behind[i]){
          const s=this.cars.s[i],h=this.cars.half[i]
          if(zones.some(z=>z.from<s+h&&z.to>s-h)&&!this.zones[k].some(z=>z.from<s+h&&z.to>s-h)){
            this.refit.add(k)
            break
          }
        }
      }
      if(!this.refit.has(k)){
        if(lay(l.x,at,line.x))changed=true
        if(lay(l.z,at,line.z))changed=true
      }
      // Most roads beside new ground lie where they lay. Their turns and crossings stay as they are.
      if(!changed)continue
      this.parking.set(k,this.widest(lane))
      moved.add(k)
      for(const t of [...this.turns[k],...this.entries[k]])touched.add(t)
    }
    for(const t of touched){
      const line=this.turn(this.source[t],this.goal[t],30)
      if(!line)continue
      // Paving can move the two ends of a bend apart. A car would
      // cover the longer curve in the old time and jump across it.
      // Keep its fraction of the turn, including the conflict distances.
      const scale=line.length/l.length[t]
      if(scale>1.3){  // same speed tolerance as turnLine
        l.length[t]=line.length
        for(let i=this.head[t];i>=0;i=this.behind[i])this.cars.s[i]*=scale
        for(let j=0;j<this.clash[t].length;j++){
          const u=this.clash[t][j]
          this.first[t][j]*=scale
          this.past[u][this.clash[u].indexOf(t)]*=scale
        }
      }
      // The sample slots stay with the same turn.
      const n=l.count[t],m=line.x.length-1,at=l.first[t]
      for(let i=0;i<=n;i++){
        const f=i*m/n,j=Math.min(m-1,Math.floor(f)),u=f-j
        l.x[at+i]=line.x[j]+(line.x[j+1]-line.x[j])*u
        l.y[at+i]=line.y[j]+(line.y[j+1]-line.y[j])*u
        l.z[at+i]=line.z[j]+(line.z[j+1]-line.z[j])*u
      }
    }
    for(const k of [...moved,...touched])this.crossings(k)
    // The lane may lie elsewhere now. Cars on it are not to jump there.
    if(!this.settle)for(const {i,at} of was){
      const p=this.placed(i),d=this.drift.get(i)??[0,0,0]
      // A missing bridge deck has no height to ease from. Carrying NaN
      // forward would leave this car on every level for the rest of its trip.
      const dy=Number.isFinite(at[1]+p[1])?d[1]+at[1]-p[1]:0
      this.drift.set(i,[d[0]+at[0]-p[0],dy,d[2]+at[2]-p[2]])
    }
  }
  private placed(i:number):[number,number,number]{
    pose(this.links,this.cars.link[i],this.cars.s[i],this.spot,0)
    return [this.spot[0],this.spot[1],this.spot[2]]
  }

  private road(k:number){return this.owner[this.kind[k]===TURN?this.source[k]:k]>>3}
  private following(i:number,k:number){
    // A permit over tracks leads one way only.
    const on=this.plans.get(i)?.turns.find(t=>this.source[t]===k)
    if(on!==undefined)return on
    const want=this.choose(this.owner[k],this.id[i],this.make[i],this.circle(k)?this.arcs[i]+1:0,this.road(this.cars.link[i]))
    return this.toward(k,want,this.make[i])
  }
  // Someone who has won a busy junction brings along those behind, like a green
  // light would. One car at a time would leave it empty for most of the time.
  private grant(i:number,t:number,rest:number){
    if(this.pressed.has(i))this.want(i,[t])
    if(!this.may(i,t,rest)||this.plans.size&&this.keeps(i)||this.yields(i,t))return false
    const at=this.links.length[this.source[t]]-this.ends(this.source[t],this.cars.half[i])
    // Whoever finds no gap between the trams that is long enough for their way round takes the next exit instead.
    if(!this.crosses(i,rest,at,t)&&!(this.wait[i]>30&&this.circle(this.goal[t])&&this.crosses(i,rest,at,t,6)))return false
    if(this.until[t]<=this.now){
      const busy=this.wait[i]>6||this.clash[t].some(u=>this.level[u]>=this.level[t]&&this.comes(u,6))
      for(const u of this.clash[t])this.until[u]=0
      if(busy){
        // A through group can also cross rails between two clear lanes.
        // Each driver still needs a fresh tram gap and a free exit above.
        const a=this.source[t],b=this.goal[t]
        const through=this.smooth[t]&&this.arterial(this.owner[a]>>3)&&
          (!this.onTracks(a,t)||this.arterial(this.owner[b]>>3)&&!this.zones[a].length&&!this.zones[b].length&&
            this.zones[t].every(z=>!z.along))
        this.until[t]=this.now+(through?green*2:green)
      }
    }
    return true
  }
  // Seconds until a car has driven this far, at no more than this speed.
  // The seconds until a driver has gone so far. A bend holds them back from its start until their rear is round it,
  // but not on the street before or after, which can be long.
  private takes(i:number,d:number,cruise:number,bends:readonly Bend[]=[]){
    // When renewing a crossing, the rear can already be past the first rail.
    if(d<=0)return 0
    const gain=.8*this.cars.pull[i],brake=2
    let x=0,v=Math.min(this.cars.v[i],cruise),time=0
    // As fast as allowed over a stretch, and slow enough at its end.
    const drive=(to:number,top:number,end=top)=>{
      const length=to-x
      if(length<=0)return
      v=Math.min(v,top)
      end=Math.min(top,Math.max(end,Math.sqrt(Math.max(0,v*v-2*brake*length))))
      const peak=Math.min(top,Math.sqrt((2*gain*brake*length+brake*v*v+gain*end*end)/(gain+brake)))
      const last=Math.min(peak,end),up=Math.max(0,peak*peak-v*v)/2/gain,down=(peak*peak-last*last)/2/brake
      time+=Math.max(0,peak-v)/gain+(peak-last)/brake+Math.max(0,length-up-down)/peak
      x=to;v=last
    }
    for(const {from,to,top} of bends){
      const at=Math.min(d,from)
      drive(at,cruise,Math.sqrt(top*top+2*brake*Math.max(0,from-at)))
      drive(Math.min(d,to),Math.min(top,cruise))
    }
    drive(d,cruise)
    return time
  }
  private bendSpeed(turn:number){
    const l=this.links
    let top=7
    for(let q=l.first[turn];q<=l.first[turn]+l.count[turn];q++)top=Math.min(top,Math.max(2,l.v[q]))
    return top
  }
  // A driver who waits for a road that is not loaded would hold up everyone behind them for good.
  // After 20 seconds, or at once for a tram, the road loads if it is near enough.
  // Otherwise they leave as at the end of any other road there.
  private reachesEdge(i:number,b:number){
    if(this.wait[i]<20&&!this.trams.some(q=>q.queuedBehind===this.id[i]))return
    const lane=this.owner[b],k=this.cars.link[i]
    for(const {f} of this.exits(lane>>3,!!(lane&4),this.make[i]===4))this.exitsNeeded.add(f)
    if(this.kind[k]===LANE&&this.cars.v[i]<.05&&this.wait[i]>=20&&this.leaves(i,k))this.edge.add(i)
  }
  private queueBehind(i:number,id:number){
    if(this.id[i]===id)return true
    const c=this.cars
    for(let j=this.behind[i];j>=0;j=this.behind[j]){
      if(c.v[j]>=.05||c.s[i]-c.half[i]-c.s[j]-c.half[j]>=4)return false
      if(this.id[j]===id)return true
      i=j
    }
    return false
  }
  // Ask whether the receiving queue can empty while this driver waits.
  // Follow stopped cars through turns and reservations to a clear exit.
  private trapped(i:number,last:number){
    const c=this.cars
    return stranded(i,j=>{
      // A moving queue can still make room. Only look for another
      // way off the tracks when nobody in the chain can advance.
      if(c.v[j]>=.05)return []
      if(j===i)return [last]
      if(c.ahead[j]>=0)return [c.ahead[j]]
      // The next lane can be empty, yet too short to stop on.
      // Follow the queue at the end of the actual crossing request.
      const id=this.waitingForSpace.get(j)
      if(id!==undefined){
        const blocked=this.id.indexOf(id)
        if(blocked>=0&&c.link[blocked]>=0)return [blocked]
      }
      const k=c.link[j],turn=this.kind[k]===TURN?k:this.toward(k,this.pick[j],this.make[j])
      if(turn<0)return []
      if(turn!==k){
        if(this.tail[turn]>=0)return [this.tail[turn]]
        const owner=this.claims.get(turn)
        if(owner!==undefined&&owner!==j)return [owner]
        const other=this.crossingDriver(turn)
        if(other>=0&&other!==j)return [other]
      }
      const b=this.goal[turn]
      return this.tail[b]>=0&&this.full(j,b)?[this.tail[b]]:[]
    })
  }
  // Tracks are for trams. A car takes them only if it is off them again before a tram can be there,
  // and never to wait on them: the way is free as far as the first place where all of it can stand.
  // Looks along a lane from a distance on, or from its end into a turn.
  private crosses(i:number,rest:number,at:number,t:number,round=this.arcs[i],leaveRing=false,via=-1):boolean{
    const had=this.plans.get(i)
    let arcs=had?.start===t?had.round:round
    const went=arcs
    const c=this.cars,l=this.links,a=this.kind[c.link[i]]===LANE?c.link[i]:this.goal[c.link[i]],h=c.half[i]
    const row:{zone:Zone;to:number}[]=[],joins:typeof row=[],turns:number[]=[],bends:Bend[]=[]
    let blockedLane=-1,begin=-at,end=-Infinity,along=-Infinity,cruise=7,b=a      // where the shared stretch ends
    // Whoever drives on the track already needs no more than the way to the next junction at once.
    const lane=t<0,mine=this.shares(i),over=(k:number)=>this.under(i,k),seen=new Set<Zone>()
    // On the approach take the first crossing once, then only those so close
    // that the whole vehicle cannot stand between them.
    const pass=(k:number,all:boolean)=>{
      for(const zone of over(k))if(!seen.has(zone)&&begin+zone.from>-1&&
        (all||lane&&!seen.size||begin+zone.from<Math.max(begin,end,along)+2*h+spare)){
        seen.add(zone)
        if(zone.along){along=Math.max(along,begin+zone.to);joins.push({zone,to:begin+zone.from})}
        else{row.push({zone,to:begin+zone.to});end=Math.max(end,begin+zone.to)}
      }
    }
    pass(a,!lane)
    for(let n=0;n<6;n++){
      // Whoever finds no place on a lane drives over all the tracks on it.
      if(n)pass(b,true)
      if(n||!lane){
        // The driver may already have chosen a detour while waiting at the
        // crossing. Only draw a route for lanes they haven't reached yet.
        let u=!n?t:lane&&n===1?(b===c.link[i]?this.goalOf(i):this.following(i,b)):
          this.toward(b,this.choose(this.owner[b],this.id[i],this.make[i],arcs,this.road(n>1?turns[turns.length-1]:a)),this.make[i])
        // Rechecking a grant must follow the exit it reserved. Otherwise
        // the first step forward chooses the blocked route all over again.
        if(n&&via>=0&&this.source[via]===b)u=via
        else if(n&&had?.start===t&&this.source[had.turns[n-1]]===b)u=had.turns[n-1]
        // A long vehicle may need several short arcs before it can
        // stand clear of the tracks. A second lap creates no new room.
        // Plan again via the first legal exit, checking its queue too.
        if(n&&u>=0&&this.circle(b)&&this.circle(this.goal[u])){
          if(!leaveRing&&(this.goal[u]===a||turns.some(v=>this.goal[v]===this.goal[u])))return this.crosses(i,rest,at,t,round,true,via)
          if(leaveRing)u=this.turns[b].find(v=>!this.circle(this.goal[v])&&this.allows(v,this.make[i])&&!this.dead(this.owner[this.goal[v]]))??u
        }
        // A crossing can leave less than a vehicle length before the
        // next junction. Find a loaded exit before committing the rear.
        if(u<0&&n&&!mine&&!this.circle(b)&&over(b).some(z=>z.from<2*h+spare&&z.to+2*h+spare>l.length[b])){
          u=this.turns[b].find(v=>this.allows(v,this.make[i])&&!this.dead(this.owner[this.goal[v]]))??-1
          if(u<0){
            this.reachesEdge(i,b)
            return this.deny(i,'unloaded crossing exit',b)
          }
        }
        // A short arc cannot hold the whole vehicle while its exit loads.
        // Wait before entering, but let drivers already on shared track leave.
        if(u<0&&!mine&&this.circle(b)&&l.length[b]<2*h+spare){this.reachesEdge(i,b);return this.deny(i,'unloaded roundabout exit',b)}
        if(u<0)break
        begin+=l.length[b]
        // Whoever left the lane by another turn may still be in the way where the two part.
        const other=this.left[b]
        if(other>=0&&other!==i&&this.parting(other,b,u)>=0)blockedLane=b
        if(n){
          const queue=b!==a?this.tail[b]:!lane?-1:this.kind[c.link[i]]===LANE?c.ahead[i]:this.tail[a]
          // A vehicle already turning into this lane will be ahead of
          // us. Reserving its only exit would trap both drivers.
          if(b!==a)for(const entry of this.entries[b]){
            const ahead=this.tail[entry]
            if(ahead>=0&&ahead!==i)return this.deny(i,'entering ahead',entry,ahead)
          }
          // Whoever queues behind us in this lane cannot use the turn before we do.
          const held=this.claims.get(u),claim=held!==undefined&&this.follows(held,i)?undefined:held
          const other=queue>=0?queue:this.tail[u]>=0?this.tail[u]:claim!==undefined&&claim!==i?claim:-1
          const driver=other<0?this.crossingDriver(u):-1
          if(other>=0||driver>=0){
            if(via<0)this.want(i,[t,...turns,u])
            if(driver>=0)return this.deny(i,'conflicting crossing before turn',u,driver)
            return this.deny(i,queue>=0?'queue before turn':'reserved turn',u,other)
          }
          // A rider waiting beyond this lane can block the whole crossing.
          if(this.blocked(i,u,'grant',begin+rest+h+(lane?0:setback)))return false
          turns.push(u)
        }
        pass(u,true)
        if(h>3)for(const zone of this.swings[u]){
          row.push({zone,to:begin+zone.to});end=Math.max(end,begin+zone.to)
        }
        bends.push({from:rest+begin,to:rest+begin+l.length[u]+2*h,top:this.bendSpeed(u)})
        begin+=l.length[u];b=this.goal[u]
        cruise=Math.min(cruise,l.v[l.first[b]]*c.top[i])
        arcs=this.circle(b)?arcs+1:0
        pass(b,false)
      }
      if(!row.length&&!joins.length)return true
      if(blockedLane>=0){
        if(n&&via<0)this.want(i,[t,...turns])
        return this.deny(i,'departing driver',blockedLane,this.left[blockedLane])
      }
      const stop=begin+l.length[b]-this.ends(b,h)
      // A place to stand is off the tracks, and on the lane rather than in the junction before it.
      // Whoever holds up a tram already may drive on along the tracks as far as the next junction,
      // if the roads beyond it are loaded.
      if(!mine&&!(this.heads.has(i)&&this.turns[b].some(v=>!this.dead(this.owner[this.goal[v]]))))end=Math.max(end,along)
      if(stop-end>=2*h+spare&&(b===a||stop-begin>=2*h-.8)){
        if(b===a){
          // On the turn, the nearest driver ahead may already be on the
          // receiving lane. Measure their rear from the same lane as the rails.
          const u=c.link[i]===a||c.ahead[i]>=0?c.ahead[i]:this.tail[a]
          const rear=u<0?Infinity:c.link[u]===a?c.s[u]-c.half[u]:0
          if(Math.min(rear,rears(this.zones[a],this.trams,at))-at-end<2*h+1.5)return this.deny(i,'queue or tram past crossing',a,u)
        }
        const blocked=b===a?this.riderInQueue(i,a,at,at+end+2*h+1.5):this.full(i,b,Math.max(0,end-begin),true)
        if(blocked){
          if(blocked!==true){
            if(via<0&&blocked.id!==undefined&&c.v[i]<.05)this.waitingForCycle.set(this.id[i],blocked.id)
            return this.deny(i,'rider in receiving lane',b)
          }
          // A queue whose first driver needs this lane cannot drain
          // while we wait here. Test the full crossing via another exit.
          const last=this.tail[b]
          if(via<0&&last>=0&&turns.length&&(this.inTheWay(i)||this.trapped(i,last))){
            for(const turn of turns)for(const exit of this.turns[this.source[turn]]){
              const next=this.goal[exit]
              if(next===a||turns.some(w=>this.goal[w]===next)||!this.allows(exit,this.make[i])||this.dead(this.owner[next]))continue
              const barred=this.barred[i]
              const taken=this.crosses(i,rest,at,t,round,leaveRing,exit)
              this.barred[i]=barred
              if(taken)return true
            }
          }
          if(via<0)this.want(i,[t,...turns])
          if(via<0&&last>=0&&c.v[i]<.05)this.waitingForSpace.set(i,this.id[last])
          return this.deny(i,'no room beyond crossing',b,last)
        }
        break
      }
      if(n===5)return this.deny(i,'no stopping place within six links',b)
    }
    const behind=new Set<number>(),holds:[string,number][]=[],firm=new Set<number>()
    // One after the other could keep somebody there for good. Whoever could go by now is next, unless this one has waited longer.
    const stays=(by:number)=>{
      if(by===i||this.held[by]>=0)return false
      // Honour an existing crossing, but don't grant a new one by keeping
      // a driver in front of a tram that has already caught up.
      // A full exit is different. Whoever occupies it must leave first.
      if(!had?.behind.has(by)&&this.barred[by]!==1){
        if(this.pressed.has(by)||this.wait[by]>=6&&!this.barred[by]&&this.wait[i]<=this.wait[by])return false
      }
      behind.add(by)
      return true
    }
    // Whoever stays on a track that they share with the trams stays in front of the next one.
    const on=c.link[i],begins=(on===a?0:-l.length[on])-at
    const covered=new Map([...mine??[]].map(key=>[key,begins+Math.max(...this.under(i,on).flatMap(z=>z.hits).filter(h=>h.key===key&&h.same).map(h=>h.out))] as const))
    const all=[...row,...joins].flatMap(({zone,to})=>zone.hits.map(hit=>{const from=to-(zone.along?zone.from:zone.to);return {zone,hit,in:from+hit.in,out:from+hit.out}})).sort((a,b)=>a.in-b.in)
    // A stopped tram caught by this very queue cannot go first.
    const caught=(t:TrackTram)=>t.speed===0&&t.queuedBehind!==undefined&&this.queueBehind(i,t.queuedBehind)
    // A tram in front of somebody on the track they share cannot wait for them.
    const lead=this.trams.filter(t=>!caught(t)&&(all.some(({zone,hit:h})=>zone.along&&h.same&&h.key===t.key&&t.s>h.from&&t.s-t.half<h.to)||
      mine?.has(t.key)&&this.under(i,on).some(z=>z.hits.some(h=>h.same&&h.key===t.key&&t.s-h.from>c.s[i]-h.in&&t.s-t.half<h.to))))
    if(lead.length&&all.some(({zone,hit})=>!(zone.along&&hit.same)&&lead.some(t=>t.key===hit.key&&t.s-t.half<=hit.to+1.5))){this.barred[i]=2;return false}
    const free=({zone,hit,in:enter,out}:typeof all[number])=>{
      const until=covered.get(hit.key)
      if(until!==undefined&&hit.same&&enter<until+2.5){covered.set(hit.key,Math.max(until,out));return true}
      const seconds=zone.along&&hit.same?this.takes(i,rest+enter+2*h,cruise,bends)+2*margin:this.takes(i,rest+out+2*h,cruise,bends)+margin
      const follow=zone.along&&hit.same
      if(clears(hit,this.trams,seconds,follow,stays))return true
      const others=this.trams.filter(t=>t.key!==hit.key||!caught(t))
      const first=c.v[i]<.05&&others.length<this.trams.length&&clears(hit,others,seconds,follow,stays)
      // The tail of a bus may have swung across a merging track even
      // though the whole bus is now ahead of the tram on that track.
      if(until===undefined){
        const merged=h>3&&hit.same&&on===a&&this.zones[on].some(z=>z.along&&z.hits.some(r=>
          r.same&&r.key===hit.key&&r.in<=c.s[i]-h&&r.out>=c.s[i]+h))
        if(!merged){
          // Keep the crossing reserved until the head has cleared it.
          if(!first)return false
          firm.add(zone.id)
        }
      }else if(first){
        // They leave the track that they share with the tram, which stands beside them.
        firm.add(zone.id)
        return true
      }
      // The tram behind waits only if it can do so without braking hard.
      const at=holdBehind(hit,this.trams)
      if(at===undefined)return false
      holds.push([hit.key,at])
      return true
    }
    const conflict=all.find(h=>!free(h))
    if(conflict){
      this.delays?.set(this.id[i],{why:'tram '+conflict.hit.key+' crossing at '+conflict.hit.from.toFixed(1)+' m'})
      const held=this.trams.find(t=>t.key===conflict.hit.key&&!t.speed&&t.queuedBehind!==undefined)?.queuedBehind
      this.refuse(i,held===undefined?-1:this.id.indexOf(held))
      this.barred[i]=2
      // Whoever holds up a tram goes next once the one in their way has driven past. Otherwise others take every gap between two trams.
      // A tram that stands could be waiting for those others, so they may go first then.
      const near=this.trams.filter(q=>q.key===conflict.hit.key&&q.s-q.half<conflict.hit.to).reduce((a:TrackTram|undefined,q)=>!a||q.s>a.s?q:a,undefined)
      if(near&&near.speed>1&&via<0&&t>=0&&this.urgent(i)){this.next.set(i,this.now);this.want(i,[t,...turns])}
      return false
    }
    const zones=new Set([...row,...joins].map(r=>r.zone.id))
    if(t>=0)for(const id of zones)firm.add(id)
    // A turn granted inside braking distance of the previous crossing must
    // remember that permission too. Slowing down can make it revocable again.
    if(t>=0&&had)for(const z of over(a))if(z.from<at-1&&z.from>c.s[i]+h-.5&&had.zones.has(z.id))zones.add(z.id)
    // What is left of the way they are on already stays theirs.
    if(had?.firm.size&&(t<0||had.start!==t)&&!this.over(i,had)){
      for(const z of had.firm){zones.add(z);firm.add(z)}
      for(const j of had.behind)behind.add(j)
      holds.push(...had.holds.filter(([key,at])=>!holds.some(h=>h[0]===key&&h[1]===at)))
      turns.unshift(...had.turns.filter(u=>!turns.includes(u)))
    }
    this.drop(i)
    if(turns.length&&this.source[turns[0]]===c.link[i])this.pick[i]=this.owner[this.goal[turns[0]]]
    this.plans.set(i,{start:t,zones,turns,behind,holds,round:went,firm})
    for(const u of turns){
      const last=this.claims.get(u)
      if(last!==undefined){
        const plan=this.plans.get(last)
        if(plan)plan.turns=plan.turns.filter(v=>v!==u)
        this.users[u]--
      }
      this.claims.set(u,i);this.users[u]++
    }
    return true
  }
  private follows(j:number,i:number){return this.cars.link[j]===this.cars.link[i]&&this.cars.s[j]<this.cars.s[i]}
  // Whether somebody still needs a car to stay in front of a tram.
  private keeps(i:number){
    for(const [j,plan] of this.plans)if(plan.behind.has(i)){
      if(!this.over(j,plan)&&!this.ahead(j,plan))return true
      plan.behind.clear()
    }
    return false
  }
  // Whether a car will be off its tracks before any tram can come, even if nobody holds the trams back any more.
  private ahead(j:number,plan:{zones:Set<number>;turns:readonly number[]}){
    const c=this.cars,l=this.links,trams=this.trams.map(t=>t.stop?{...t,stop:undefined}:t),half=c.half[j]
    if(c.v[j]<1)return false
    const bends:Bend[]=[]
    let k=c.link[j],at=-c.s[j],cruise=7
    for(let n=0;n<8&&k>=0;n++){
      const turn=this.kind[k]===TURN
      if(turn)bends.push({from:at-half,to:at+l.length[k]+half,top:this.bendSpeed(k)})
      else cruise=Math.min(cruise,l.v[l.first[k]]*c.top[j])
      for(const z of this.under(j,k))if(plan.zones.has(z.id))for(const h of z.hits){
        const rear=at+h.out+half
        if(rear>0&&!clears(h,trams,this.takes(j,rear,cruise,bends)+margin,z.along&&h.same))return false
      }
      at+=l.length[k]
      const from=k
      k=turn?this.goal[k]:plan.turns.find(t=>this.source[t]===from)??(this.held[j]>=0&&this.source[this.held[j]]===from?this.held[j]:-1)
    }
    return true
  }
  /** How far the trams on a track may drive while somebody in front of them drives round a junction. */
  limit(key:string,from:number){
    let least=Infinity,some=false
    // Every tram asks, and mostly nobody drives round anything.
    for(const {holds} of this.plans.values())if(holds.length){some=true;break}
    if(some)for(const [i,plan] of this.plans)if(plan.holds.length&&!this.over(i,plan))for(const [k,at] of plan.holds)if(k===key&&at>from-1)least=Math.min(least,at)
    return least
  }
  // Whether a car has done what its permit was for: it is off the tracks, or in front of the trams on them.
  private over(i:number,{start,zones,turns}:{start:number;zones:Set<number>;turns:number[]}){
    const c=this.cars,k=c.link[i],rear=c.s[i]-c.half[i]
    if(turns.length||start>=0&&this.source[start]===k)return false
    let at=0
    for(const link of [k,this.before[i],this.kind[k]===TURN?this.earlier[i]:-1]){
      if(link<0)return false
      if(link!==k)at-=this.links.length[link]
      if([...this.zones[link],...this.swings[link]].some(z=>zones.has(z.id)&&at+(z.along?z.from:z.to)>rear))return false
      if(at<=rear+1)return true
    }
    return false
  }
  // Where a lane or turn lies on tracks for one vehicle. The ends of a long one reach further.
  private under(i:number,k:number){return this.cars.half[i]>3&&this.kind[k]===LANE?this.swings[k]:this.zones[k]}
  // The tracks that a car shares with the trams where it is now.
  private shares(i:number){
    const c=this.cars,k=c.link[i],front=c.s[i]+c.half[i]
    const zone=this.under(i,k).find(z=>z.along&&z.from<front-1&&z.to>front-2*c.half[i]+1.5)??(this.kind[k]===TURN?this.zones[k].find(z=>z.hits.some(h=>h.same)):undefined)
    if(zone)return new Set(zone.hits.filter(h=>h.same).map(h=>h.key))
    // A short merge stays a crossing for entrants. Once the whole car is on
    // the same track it must be able to leave before the tram behind it.
    const rear=c.s[i]-c.half[i]
    for(const z of this.under(i,k))if(z.from<=rear&&z.to>=front){
      const shared=z.hits.filter(h=>h.same&&h.in<=rear&&h.out>=front)
      if(shared.length)return new Set(shared.map(h=>h.key))
    }
  }
  // A tram behind somebody who waits at a junction cannot come before they have gone.
  private stops(){
    this.pressed.clear();this.heads.clear()
    if(!this.trams.length)return
    // A tram can catch a car halfway through a turn, before it joins
    // the shared lane. Let that car request a gap on its way out too.
    for(const t of this.trams)if(!t.speed&&t.queuedBehind!==undefined){
      let i=this.id.indexOf(t.queuedBehind)
      while(i>=0&&this.cars.ahead[i]>=0)i=this.cars.ahead[i]
      // The first of them can also stand well before the junction, where tracks cross the lane in between.
      if(i<0)continue
      this.heads.add(i)
      if(this.kind[this.cars.link[i]]===TURN)this.pressed.add(i)
    }
    const c=this.cars,l=this.links,at:[string,number,number][]=[]
    for(const [,k] of this.lanes){
      const i=this.head[k],left=i<0?Infinity:l.length[k]-this.ends(k,c.half[i])-c.s[i]-c.half[i]
      if(left>20||this.held[i]>=0)continue
      for(const zone of this.under(i,k))if(zone.along)for(const h of zone.hits)if(h.same&&c.s[i]+c.half[i]>h.in+2.25&&c.s[i]-c.half[i]<h.out+.75){
        const rear=h.from+c.s[i]-c.half[i]-h.in
        if(this.trams.some(t=>t.key===h.key&&t.s<rear&&reaches(t,rear)<notice))this.pressed.add(i)
        if(this.wait[i]>=1&&left<3)at.push([h.key,rear,i])
      }
    }
    // The queue in front of a tram can only leave once the cars that fill its way out have left. They go first too.
    for(const i of this.pressed){
      const t=c.v[i]<.05&&this.kind[c.link[i]]===LANE?this.goalOf(i):-1,b=t<0?-1:this.goal[t],first=b<0?-1:this.head[b]
      if(first>=0&&c.v[first]<.05&&this.full(i,b))this.pressed.add(first)
    }
    this.trams=this.trams.map(t=>{
      let stop:readonly [number,number]|undefined
      for(const [key,s,i] of at)if(key===t.key&&s>t.s+t.half-1&&(!stop||s<stop[0]))stop=[s,i]
      return stop?{...t,stop}:t
    })
  }
  // Cars may drive along a track, but no queue stands on it. So there is room for everyone on it at the first place beyond.
  private runs(i:number,b:number,arcs:number){
    const c=this.cars,l=this.links
    let need=2*c.half[i]+3.5
    for(let n=0;n<30;n++){
      const end=Math.max(0,...this.zones[b].map(z=>z.to)),cars=c.link[i]===b?c.ahead[i]:this.tail[b]
      if(l.length[b]-this.ends(b,c.half[i])-end>=2*c.half[i]+spare){
        let free=l.length[b]-this.ends(b,c.half[i])-end-1.1
        for(let j=cars;j>=0;j=c.ahead[j])if(c.s[j]>end+c.half[j]){free=c.s[j]-c.half[j]-end-2.5;break}else need+=2*c.half[j]+2.5
        return free>=need-3.5
      }
      for(let j=cars;j>=0;j=c.ahead[j])need+=2*c.half[j]+2.5
      const u=this.toward(b,this.choose(this.owner[b],this.id[i],this.make[i],arcs,this.road(b)),this.make[i])
      if(u<0)return true
      for(let j=this.tail[u];j>=0;j=c.ahead[j])need+=2*c.half[j]+2.5
      b=this.goal[u];arcs=this.circle(b)?arcs+1:0
    }
    return true
  }
  // Whoever needs a long way free at once would never get it from a steady stream. After a while the others let them go,
  // for some seconds at a time, so that nobody waits for good for somebody who cannot go either.
  private want(i:number,turns:number[]){
    if(this.urgent(i)||this.wait[i]>(this.shares(i)?1:20)&&(this.now+7*this.id[i])%400<150)for(const t of turns)if(t>=0){
      const w=this.wanted.get(t)
      if(!w||!this.asks(w)||this.sooner(i,w.i))this.wanted.set(t,{i,at:this.now,by:turns})
    }
  }
  // Somebody in front of a tram may need several short roads free at once. They are refused for one of them at a time,
  // so the others must not fill up again meanwhile.
  private asks({i,at}:{i:number;at:number}){
    return this.cars.link[i]>=0&&(at>=this.now-1||at>=this.now-60&&this.urgent(i)&&this.cars.v[i]<.05)
  }
  // Whoever has kept a tram waiting for a moment, or stands where the next one will come, takes whichever exit is free.
  private inTheWay(i:number){return this.wait[i]>6&&(this.urgent(i)||!!this.shares(i))}
  private urgent(i:number){return this.pressed.has(i)||this.heads.has(i)}
  // Whoever has a tram close behind goes first, then whoever has waited longest.
  private sooner(i:number,j:number){
    const a=this.urgent(i),b=this.urgent(j)
    return a===b?this.wait[i]>=this.wait[j]:a
  }
  // Nobody makes room for somebody who can only wait for a tram, or that tram could wait for them.
  private yields(i:number,t:number){
    if(!this.wanted.size)return false
    const a=this.source[t],live=[...new Map([...this.wanted.values()].filter(w=>w.i!==i&&this.asks(w)&&(this.barred[w.i]!==2||(this.next.get(w.i)??-Infinity)>=this.now-1)).map(w=>[w.i,w])).values()]
    // Whoever is in the way of one of them makes room, and waits only for those who come before that one.
    const first=live.filter(w=>w.by.some(q=>q>=0&&this.goal[q]===a)).reduce((best:number,w)=>best<0||this.sooner(w.i,best)?w.i:best,-1)
    return live.some(w=>w.i!==first&&!this.sooner(i,w.i)&&(first<0||!this.sooner(first,w.i))&&w.by.some(q=>q===t||this.clash[t].includes(q)))
  }
  private deny(i:number,why:string,link:number,by=-1){
    this.delays?.set(this.id[i],{why:why+' at link '+link,by:by<0?undefined:this.id[by]})
    this.barred[i]=3;this.refuse(i,by)
    return false
  }
  private refuse(i:number,by:number){this.refusedBy[i]=by;this.refusedAt[i]=this.now}
  // Check a crossing on the approach before asking for the junction. Until the
  // driver commits to it, only the crossing itself can reserve a turn beyond it.
  private tracksAhead(i:number){
    const c=this.cars,l=this.links,k=c.link[i],on=this.kind[k]===TURN?this.goal[k]:k,h=c.half[i],v=c.v[i]
    const zones=this.under(i,on)
    if(!zones.length)return false
    const front=c.s[i]+h-(on===k?0:l.length[k]),plan=this.plans.get(i),brakes=v*v/3.4+.6
    const zone=zones.find(z=>z.from>front-.5&&!(plan?.zones.has(z.id)&&(plan.firm.has(z.id)||z.from-front<brakes)))
    if(!zone)return false
    const stop=l.length[on]-this.ends(on,h),d=Math.min(zone.from,stop)-front
    if(zone.from>=stop-1&&on===k||d>brakes+v*.6+7)return false
    // Braking can bring an earlier crossing back into the decision. Give up
    // the downstream grant together with its plan before replacing either.
    if(on===k&&this.held[i]>=0&&this.source[this.held[i]]===k){
      this.release(i)
      this.drop(i)
    }
    if(this.crosses(i,d-.6,Math.min(zone.from,stop)-.6,-1))return d>=brakes
    if(plan?.zones.has(zone.id))this.drop(i)
    c.brake[i]=term(v,d-.6,0)
    return true
  }
  // How long the first car on the way to a turn puts up with a better one going first.
  private patience(j:number,t:number,main:number){return 12+(this.id[j]&7)+Math.min(12,this.level[main]-this.level[t])}
  // A road whose queue reaches back to the junction before it comes before its equals.
  private rank(t:number){
    const c=this.cars,a=this.source[t],j=this.tail[a]
    return this.level[t]+(j>=0&&c.v[j]<2&&c.s[j]-c.half[j]<8?6:0)
  }
  // Whether the first car on the way to a turn is close to it and could take it.
  private comes(t:number,near:number){
    const a=this.source[t],j=this.head[a]
    return j>=0&&!this.barred[j]&&this.goalOf(j)===t&&this.links.length[a]-this.ends(a,this.cars.half[j])-this.cars.s[j]-this.cars.half[j]<near
  }
  // A driver who stands there until a cyclist has passed could not take the offer to go first.
  // If the cyclist waits for another driver in turn, that one needs the room.
  private letsRiderPass(j:number){
    const rider=this.waitingForCycle.get(j)
    return rider!==undefined&&this.bodies.some(b=>b.cycle&&b.id===rider&&b.waitingFor===undefined)
  }
  // A stopped approach cannot ask someone it needs to move to yield.
  // Follow the last decisions until each neighbour is checked again.
  private waitsForRoadUser(j:number,id:number){
    if(!this.waitingForCycle.size)return false
    for(let n=0;n<=this.waitingForTurn.size;n++){
      const by=this.waitingForTurn.get(j)
      if(by===undefined)break
      j=by
    }
    let rider=this.waitingForCycle.get(j)
    if(rider===id)return true
    for(let n=0;rider!==undefined&&n<this.bodies.length;n++){
      const next=this.bodies.find(b=>b.cycle&&b.id===rider)?.waitingFor
      if(next===id)return true
      rider=next
    }
    return false
  }
  // Whether a driver can only go once this other one has gone. The two can stand at different junctions,
  // with whole queues or a stopped tram between them. The last refusal counts for two seconds, as not every reason is checked each time.
  private goesAfter(j:number,i:number){
    const c=this.cars
    for(let n=0;n<16&&j>=0&&c.link[j]>=0&&c.v[j]<.05;n++){
      const k=c.link[j]
      let next=c.ahead[j]
      if(next<0&&this.kind[k]===TURN)next=this.tail[this.goal[k]]
      if(next<0&&this.now-this.refusedAt[j]<=20)next=this.refusedBy[j]
      if(next===i)return true
      j=next
    }
    return false
  }
  private may(i:number,t:number,rest:number){
    const c=this.cars,l=this.links,v=c.v[i],clash=this.clash[t]
    const time=(rest+l.length[t]+2*c.half[i])/Math.max(3.4,Math.min(v+1.5,12))
    // Never stop across a junction: the far side needs room for the whole car.
    const b=this.goal[t],last=this.tail[b],into=this.circle(b),from=this.circle(this.source[t])
    // Cars in a roundabout follow each other round. Only those already across go first.
    if(into&&from){
      this.barred[i]=0
      if(rest>v*v/4.5&&this.wait[i]<12&&this.red(t))return false
      for(let n=0;n<clash.length;n++)if(this.users[clash[n]]>0&&this.crossing(clash[n],this.past[t][n])>=0)return false
      return true
    }
    this.barred[i]=1
    if(this.full(i,b)){
      this.delays?.set(this.id[i],{why:'full exit '+this.owner[b],by:last<0?undefined:this.id[last]})
      this.refuse(i,last)
      return false
    }
    if(clash.length&&this.users[t]>0&&last<0&&l.length[b]<2*c.half[i]+9)return false
    if(into&&!this.gap(b,2*c.half[i]+2.5))return false
    // On a stub shorter than itself, a bus gives a junction back with its rear still in it.
    for(let n=0;n<clash.length;n++){
      const u=clash[n],j=this.tail[this.goal[u]]
      if(j>=0&&this.held[j]!==u&&this.before[j]===u&&l.length[u]+c.s[j]-c.half[j]<this.past[t][n]+.4)return false
    }
    // A short link between two junctions is no place to wait. Enter it only
    // with room beyond it too, or its queue would close the junction behind.
    // For those in front of a tram, crosses() looks for any way past the tracks there.
    if(l.length[b]<short&&this.wait[i]<(this.zones[b].length&&this.inTheWay(i)?0:40)){
      const u=this.following(i,b),far=u<0?-1:this.goal[u]
      let end=far<0||far===c.link[i]?-1:this.tail[far],need=2*c.half[i]+3.5
      // Whoever still rolls towards a queue there will stand behind it in a moment.
      for(;end>=0&&c.v[end]>=2;end=c.ahead[end])need+=2*c.half[end]+2.5
      if(end>=0){
        for(let j=last;j>=0;j=c.ahead[j])need+=2*c.half[j]+2.5
        for(const g of this.entries[b])for(let j=this.tail[g];j>=0;j=c.ahead[j])need+=2*c.half[j]+2.5
        if(c.s[end]-c.half[end]<need)return false
      }
    }
    this.barred[i]=0
    for(let n=0;n<clash.length;n++)if(this.users[clash[n]]>0){
      // A crossing driver can still brake before clearing the junction.
      // Never rely on their predicted departure to enter a turn over rails.
      const d=Math.max(0,rest+this.first[t][n])
      const by=this.under(i,t).length?0:(Math.sqrt(v*v+4*d)-v)/2-1.5
      const driver=this.crossing(clash[n],this.past[t][n],by)
      if(driver>=0){
        this.delays?.set(this.id[i],{why:'conflicting crossing before turn '+t,by:this.id[driver]})
        this.refuse(i,driver)
        // Somebody stands there. The others need not wait for this one.
        if(this.wait[i]>20&&this.stands(clash[n]))this.barred[i]=3
        return false
      }
    }
    if(this.until[t]<=this.now){
      if(clash.some(u=>this.until[u]>this.now&&this.comes(u,20)))return false
    }else return !this.blocked(i,t)
    const own=this.rank(t)
    for(const u of clash){
      const a=this.source[u],j=this.head[a]
      if(j<0||this.barred[j]&&(this.goal[u]!==b||this.barred[j]>1)||this.goalOf(j)!==u)continue
      if(this.urgent(i)&&!this.urgent(j))continue
      // The driver on the main road has already agreed to let this
      // queue drain. Its first car must be able to take that offer.
      if(c.v[j]<.05&&(this.wanted.get(t)?.at??-Infinity)>=this.now-1&&this.yields(j,u))continue
      const nose=l.length[a]-c.s[j]-c.half[j],lap=this.ends(a,c.half[j])
      const left=nose-lap,eta=left/Math.max(c.v[j],.8)
      const other=this.rank(u)
      let yieldTo=false
      if(other>own){
        // After a while a side road takes its chance, unless the main road has waited longer.
        yieldTo=eta<time+1.2&&(this.wait[i]<this.patience(i,t,u)||this.wait[j]>this.wait[i])
      }else if(other===own){
        // Once both drivers have stopped, measure each nose from its
        // own stop line. A moving car still needs its braking margin.
        // Compare at the same centimetre precision as the moving
        // approach. Smaller differences are rounding in the stop position.
        const first=v<.05&&c.v[j]<.05?
          (Math.round(100*(nose-setback-lap))-Math.round(100*rest)||j-i)<0:
          left<rest-.01||j<i
        yieldTo=left<6&&(this.wait[j]>this.wait[i]+.05||Math.abs(this.wait[j]-this.wait[i])<=.05&&first)
      }else yieldTo=this.wait[j]>this.patience(j,u,t)&&this.wait[j]>this.wait[i]&&left<4&&rest>v*v/4.5
      if(yieldTo){
        // The driver holding the crossing may need us to clear the merge.
        // A stopped car waiting for that crossing cannot go before us.
        if(this.merge[t]&&c.v[j]<.05){
          const driver=this.crossingDriver(u)
          if(driver>=0&&c.v[driver]<.05&&this.entries[b].some(entry=>this.owns(driver,entry)))continue
        }
        if(v<.05&&c.v[j]<.05){
          if(this.letsRiderPass(this.id[j])||this.waitsForRoadUser(this.id[j],this.id[i])||this.goesAfter(j,i))continue
          this.waitingForTurn.set(this.id[i],this.id[j])
        }
        this.refuse(i,j)
        this.delays?.set(this.id[i],{why:'yielding to turn '+u,by:this.id[j]})
        return false
      }
    }
    return !this.blocked(i,t)
  }
  // If we keep this turn, can the rider still get away? Follow the
  // whole queue, including other riders and their stopped drivers.
  private closesExit(i:number,t:number,rider:Body){
    const c=this.cars
    return stranded<Body|number>(i,b=>{
      if(b===i)return [rider]
      if(typeof b!=='number'){
        if(b.waitingFor===undefined)return []
        if(b.waitingFor===this.id[i]){
          this.blockedByOwnQueue.add(i)
          return [i]
        }
        const next=this.bodies.find(o=>o.cycle&&o.id===b.waitingFor)
        if(next)return [next]
        const j=this.id.indexOf(b.waitingFor)
        return j>=0&&c.link[j]>=0?[j]:[b]
      }
      const k=c.link[b],j=c.ahead[b]
      if(j>=0)return [j]
      const u=this.kind[k]===TURN?this.goal[k]:this.toward(k,this.pick[b],this.make[b])
      if(u<0)return [b]
      if(this.tail[u]>=0)return [this.tail[u]]
      if(this.clash[t].includes(u))return [i]
      const driver=this.kind[k]===TURN?-1:this.crossingDriver(u)
      return driver<0?[]:[driver]
    })?.has(i)
  }
  // Whether a pedestrian or cyclist is in the way of a turn. The permit over the tracks looks after trams.
  private blocked(i:number,t:number,mode:'grant'|'recheck'|'probe'='grant',approach=this.links.length[this.source[t]]-this.cars.s[i]){
    if(this.inTunnel(t))return false
    const l=this.links,p=l.first[t],n=l.count[t]
    if(mode==='recheck'){
      // A through lane can shift sideways across the junction. Recheck
      // when the exit lies outside the strip swept by the entering car.
      const dx=l.x[p+1]-l.x[p],dz=l.z[p+1]-l.z[p]
      const shift=Math.abs(dx*(l.z[p+n]-l.z[p])-dz*(l.x[p+n]-l.x[p]))
      // Even with a straight exit, a long connection can cross a
      // cycle path and return before the driver reaches the far lane.
      if(l.length[t]<8&&shift<=2*flanks[this.make[i]]*Math.hypot(dx,dz))return false
    }
    // A rider can approach from beyond the far end of the junction.
    // Ten seconds at 4.5 m/s covers 45 m beyond that end.
    const reach=45+l.length[t]
    for(const o of this.bodies){
      if((o.x-l.x[p])**2+(o.z-l.z[p])**2>reach**2||Math.abs(o.y-l.y[p])>3||o.tram)continue
      // A bicycle beside the car can turn into its lane. Include riders
      // travelling in either direction, even if they have stopped to yield.
      if(mode==='recheck'&&!o.cycle)continue
      const distance=approach+l.length[t]+this.cars.half[i]
      const horizon=o.cycle?Math.max(3,Math.min(10,Math.ceil(this.takes(i,distance,7)+2*reaction))):3
      // A nominally straight connection can bend across an oncoming
      // cycle path. Check the planned curve as well as the tangent.
      const across=(x:number,z:number,tx:number,tz:number)=>{
        const meets=(j:number)=>{
          const dx=x-l.x[j],dz=z-l.z[j]
          return Math.abs(dx*tx+dz*tz)<o.h+1.6&&Math.abs(dx*tz-dz*tx)<o.w+1.4
        }
        // The middle of a bend can pass through the rider even when
        // both neighbouring samples miss the bicycle.
        for(let q=0;q<=n;q+=o.cycle?1:2)if(meets(p+q))return true
        // The bike path can cross just beyond the curve. Allow the
        // driver to straighten up and clear the bend with the rear too.
        const exit=l.first[this.goal[t]]
        return !!o.cycle&&(meets(exit)||meets(exit+1)||meets(exit+2))
      }
      // An oncoming rider can start again before the driver clears
      // the bend. Do not predict a start through a car in their way.
      const approaching=o.cycle&&o.waitingFor===undefined&&
        (l.x[p+n]-l.x[p])*o.tx+(l.z[p+n]-l.z[p])*o.tz<0
      for(let s=0;s<=horizon+(mode==='recheck'?1:0);s++){
        const bike=o.cycle&&s?o.ahead?.(s,approaching):undefined
        if(s<=horizon&&across(o.x+o.tx*o.speed*s,o.z+o.tz*o.speed*s,o.tx,o.tz)||bike&&across(bike.x,bike.z,bike.tx,bike.tz)){
          if(mode==='probe')return true
          // A rider holding the turn can be beyond the stopped driver's braking range.
          this.delays?.set(this.id[i],{why:(o.cycle?'cyclist':'person')+' across turn at '+o.x.toFixed(1)+','+o.z.toFixed(1),by:o.id})
          if(o.cycle&&o.id!==undefined&&this.cars.v[i]<.05){
            this.waitingForCycle.set(this.id[i],o.id)
            if(o.waitingFor!==undefined&&this.closesExit(i,t,o)){
              // The driver can still stop before the line. An occupied
              // turn or a track under the vehicle stays protected.
              if(this.held[i]===t&&!this.cars.v[i]&&this.cars.link[i]===this.source[t]){
                this.release(i)
                if(this.plans.get(i)?.start===t)this.drop(i)
                this.until[t]=0
              }
              if(!this.owns(i,t))this.barred[i]=3
            }
          }
          return true
        }
      }
    }
    return false
  }
  // A stopped rider can shorten a receiving lane just as a car can.
  // Reserve only up to the rear wheel, including the cars on their way in.
  private riderInQueue(i:number,k:number,from:number,need:number){
    const l=this.links,p=l.first[k],width=flanks[this.make[i]]
    for(const o of this.bodies){
      if(!o.cycle||o.speed>=.05||(o.x-l.x[p])**2+(o.z-l.z[p])**2>(need+o.h+2)**2)continue
      for(let d=Math.max(0,from);d<need&&d<=l.length[k];d++){
        pose(l,k,d,this.rear,0)
        const dx=o.x-this.rear[0],dz=o.z-this.rear[2]
        if(Math.abs(this.rear[1]-o.y)<2.6&&Math.abs(dx*o.tx+dz*o.tz)<o.h+.7&&
          Math.abs(dx*o.tz-dz*o.tx)<o.w+width+.5)return o
      }
    }
  }
  // Whether the queue on a lane, with everyone who is on the way there, leaves too little room for one more.
  private full(i:number,b:number,beyond=0,strict=false){
    const c=this.cars
    if(rears(this.zones[b],this.trams)-beyond<2*c.half[i]+1.5)return true
    const alone=2*c.half[i]+3.5+beyond
    let need=alone,j=this.tail[b]
    const behind=(j:number)=>{need+=2*c.half[j]+2.5}
    if(j<0&&!strict)return false
    for(const g of this.entries[b])for(let k=this.tail[g];k>=0;k=c.ahead[k])if(k!==i)behind(k)
    for(let k=c.ahead[i];k>=0&&this.held[k]>=0&&this.goal[this.held[k]]===b;k=c.ahead[k])behind(k)
    if(strict){
      const rider=this.riderInQueue(i,b,0,need)
      if(rider)return rider
      // Those still turning in may have to stop before the next tracks on that lane, and we behind them.
      const next=need===alone?undefined:this.under(i,b).find(z=>z.from>beyond)
      if(next&&next.from<need-3.5+spare)return true
    }
    for(;j>=0&&(strict||need<60);j=c.ahead[j]){
      if(strict||c.v[j]<3)return c.s[j]-c.half[j]<need
      behind(j)
    }
    if(!strict)return false
    // Whoever has just left it can still have their rear on it.
    const l=this.links,length=l.length[b],out=this.left[b],k=out<0?-1:c.link[out],past=k<0?-1:this.source[k]===b?c.s[out]:this.source[this.before[out]]===b?c.s[out]+l.length[this.before[out]]:-1
    // The first car can overhang the turn. Behind another vehicle still turning in,
    // the whole queue must fit, including the gap at the stop line.
    const room=need===alone?need-4.3:need-3.5+spare
    return Math.min(length-this.ends(b,c.half[i]),past<0?Infinity:length+past-c.half[out]-2.5)<room
  }
  private circle(k:number){return !!(this.net.flags[this.owner[k]>>3]&RING)}
  // A full roundabout locks up, since everyone in it waits for the car ahead.
  // Leave room for one more car after this one.
  private gap(b:number,need:number){
    const c=this.cars,l=this.links
    let room=0,load=0,k=b
    const count=(k:number)=>{for(let j=this.tail[k];j>=0;j=c.ahead[j])load+=2*c.half[j]+2.5}
    for(let n=0;n<24;n++){
      room+=l.length[k];count(k)
      let on=-1
      for(const u of this.turns[k])if(this.circle(this.goal[u]))on=u
      for(const u of this.entries[k])if(this.users[u]>0&&!this.circle(this.source[u]))load+=7*this.users[u]
      if(on<0)return true
      room+=l.length[on];count(on)
      k=this.goal[on]
      if(k===b)return !load||load+need+7<room
    }
    return true
  }
  // Whether somebody has been standing on a turn, or just beyond it, for a while.
  private stands(u:number){
    const c=this.cars
    for(let j=this.tail[u];j>=0;j=c.ahead[j])if(this.wait[j]>5)return true
    for(let j=this.tail[this.goal[u]];j>=0&&this.held[j]===u;j=c.ahead[j])if(this.wait[j]>5)return true
    return false
  }
  // The driver with the right to a turn who will still be crossing at that point.
  private crossing(u:number,past:number,by=0,won=Infinity){
    const c=this.cars,l=this.links,a=this.source[u],q=this.claims.get(u)
    if(q!==undefined&&this.won[q]<won)return q
    const late=(j:number,at:number)=>{
      if(this.won[j]>=won)return false
      const left=past+.4+c.half[j]-at
      return left>0&&(c.v[j]<3||left>c.v[j]*by)
    }
    for(let j=this.head[a];j>=0&&(this.held[j]>=0||this.goalOf(j)!==u);j=this.behind[j])if(this.held[j]===u&&late(j,c.s[j]-l.length[a]))return j
    for(let j=this.tail[u];j>=0;j=c.ahead[j])if(late(j,c.s[j]))return j
    for(let j=this.tail[this.goal[u]];j>=0&&this.held[j]===u;j=c.ahead[j])if(late(j,l.length[u]+c.s[j]))return j
    return -1
  }
  // The turn from a lane into the wanted one. If that cannot be reached from
  // here, any lane of the same road will do.
  private toward(k:number,want:number,make:number){
    for(const t of this.turns[k])if(this.owner[this.goal[t]]===want&&this.allows(t,make))return t
    if(want<0||!this.active.has(want>>3))return -1
    const turns=this.turns[k].filter(t=>this.allows(t,make))
    return turns.find(t=>this.owner[this.goal[t]]>>3===want>>3)??turns.find(t=>!this.dead(this.owner[this.goal[t]]))??turns[0]??-1
  }
  // Give up a turn and its onward reservations together. If the driver
  // already occupies a crossing, protect it until the rear is clear.
  private target(i:number,t:number){
    const lane=this.owner[this.goal[t]]
    if(this.pick[i]===lane)return
    const c=this.cars,k=c.link[i],plan=this.plans.get(i)
    if(this.held[i]>=0&&this.source[this.held[i]]===k)this.release(i)
    if(plan){
      this.giveBackTurns(i)
      plan.start=-1
      for(const z of this.under(i,k))if(z.from>c.s[i]+c.half[i]){
        plan.zones.delete(z.id)
        plan.firm.delete(z.id)
      }
      if(this.over(i,plan))this.plans.delete(i)
    }
    this.pick[i]=lane
  }
  private goalOf(i:number){
    const t=this.toward(this.cars.link[i],this.pick[i],this.make[i])
    if(t>=0)this.target(i,t)
    return t
  }
  // A turn nobody else crosses needs no grant.
  private open(i:number,k:number){
    const t=this.goalOf(i)
    return this.cars.link[i]===k&&t>=0&&!this.clash[t].length&&!this.bodies.length&&!this.onTracks(k,t)
  }
  // The head of the queue may have lost its exit since we were admitted.
  // Nobody behind can keep a turn that the first driver now needs.
  private ready(i:number,k:number){
    const front=this.cars.ahead[i]
    return front<0||this.held[front]>=0&&this.source[this.held[front]]===k||this.open(front,k)
  }
  // Drivers stuck behind a full street take another way.
  private detour(i:number,k:number,t:number){
    const c=this.cars
    for(const u of this.turns[k]){
      const b=this.goal[u],last=this.tail[b]
      if(u===t||!this.allows(u,this.make[i])||last>=0&&c.s[last]-c.half[last]<2*c.half[i]+3.5||this.links.length[b]<2*c.half[i]+9)continue
      // Trying a turn must not replace the current refusal or release a grant.
      if(this.blockedByOwnQueue.has(i)&&this.blocked(i,u,'probe'))continue
      this.target(i,u);this.barred[i]=0
      return u
    }
    return t
  }
  private onTracks(k:number,t:number){return !!(this.zones[t].length||this.swings[t].length||this.zones[this.goal[t]].length||this.zones[k].length)}
  // A turn granted at the stop line and one reserved before crossing
  // the tracks give the same right of way, including at the next merge.
  private owns(i:number,t:number){return this.held[i]===t||this.claims.get(t)===i}
  // Everything beyond the current link, and the right to enter a junction.
  private look(i:number){
    // A stopped neighbour may be checked first. Keep the last refusal
    // until we check this driver's way out again.
    if(this.waitingForSpace.size)this.waitingForSpace.delete(i)
    if(this.waitingForTurn.size)this.waitingForTurn.delete(this.id[i])
    if(this.waitingForCycle.size)this.waitingForCycle.delete(this.id[i])
    const c=this.cars,l=this.links,k=c.link[i],v=c.v[i],half=c.half[i]
    c.cap[i]=Infinity;c.brake[i]=0
    // Give the junction back once the rear is clear of it.
    const own=this.held[i]
    if(own>=0&&own!==k&&this.source[own]!==k&&(this.goal[own]!==k||c.s[i]>half+1.2))this.release(i)
    const rem=l.length[k]-c.s[i],lap=this.kind[k]===LANE?this.ends(k,half):0
    let first=c.ahead[i]<0
    const earlier=this.tracksAhead(i)
    if(rem-Math.max(this.early[k],lap,this.zone[k])>v*4.5+45)return
    let press=0,dist=rem,cur:number
    if(this.kind[k]===TURN){
      cur=this.goal[k]
      const j=this.beside[i],at=j<0?-1:this.parting(j,this.source[k],k)
      if(at>c.s[i])press=term(v,at-c.s[i]-c.half[j]-half,c.v[j])
      if(this.merge[k])press=Math.max(press,this.zip(i,k,-c.s[i]))
      if(this.clash[k].length)press=Math.max(press,this.trailing(i,k),this.giving(i,k))
    }else{
      cur=this.goalOf(i)
      if(cur<0){
        // The next road is missing or still loading. Out of sight
        // the car simply leaves. In sight it waits there like any other queue.
        // A crossing can start well before the end of a shared lane.
        // If the far road loads as we approach, we still need room to stop.
        // A driver already on a long crossing has to finish it.
        if(!this.leaves(i,k)||lap>0&&this.zones[k].some(z=>!z.along&&z.from>c.s[i]+half&&z.to>l.length[k]-lap))
          press=term(v,rem-half-.8-lap,0)
        c.brake[i]=Math.max(press,c.brake[i])
        return
      }
      if(this.merge[cur])press=this.zip(i,cur,rem)
      const rest=rem-half-setback-lap
      // A cyclist can reach the crossing after a driver reserved a sequence
      // of turns. Check again before turning across the rider or the rails.
      const through=!!this.smooth[cur]&&!this.zones[cur].length
      // Whoever has all but stopped with the nose over the line looks once more before driving on.
      if((rest>0||v<1)&&this.owns(i,cur)&&(!through||!this.onTracks(k,cur))&&this.blocked(i,cur,through?'recheck':'grant')){
        press=Math.max(press,term(v,rest,0))
        // A queue of bikes can fill a turn reserved several streets ago.
        // Keep the crossing under the car and seek a new grant for the exit.
        if(this.claims.get(cur)===i&&this.pressed.has(i)&&this.wait[i]>3&&!this.blockedByOwnQueue.has(i))cur=this.detour(i,k,cur)
      }
      // A driver cannot keep a turn after the leader loses the way out.
      // Only give up a track permit if it starts at this turn. An earlier
      // crossing still protects the rear until it leaves the tracks.
      if(this.held[i]===cur&&canStopBeforeTurn(rest,v)){
        const crossing=this.plans.get(i)?.start===cur
        if(!this.ready(i,k)||crossing&&!this.crosses(i,rest,l.length[k]-lap,cur)){
          this.release(i)
          if(crossing)this.drop(i)
        }
      }
      if((this.clash[cur].length||this.bodies.length||this.onTracks(k,cur))&&!this.owns(i,cur)){
        if(rest<v*v/3.4+v*.6+7){
          // On a stub shorter than the car the last junction has to be given up first.
          if(this.held[i]>=0&&this.held[i]!==k&&l.length[k]-lap<2*half+5)this.release(i)
          // Nobody overtakes the queue: the car in front gets its turn first.
          const ready=this.ready(i,k)
          // Give the normal turn three seconds. If a tram is catching up, try
          // another legal exit now. It still needs the same grant below.
          if(first){
            const blocked=this.barred[i],wait=this.wait[i]
            const urgent=blocked&&wait>3&&this.pressed.has(i)
            const stuck=wait>11+(this.id[i]&7)&&(blocked&&(blocked!==2||wait>45)||this.circle(k)&&this.full(i,this.goal[cur]))
            if(urgent||stuck)cur=this.detour(i,k,cur)
          }
          if(!earlier&&this.held[i]<0&&ready&&this.grant(i,cur,rest)){this.held[i]=cur;this.won[i]=this.now;this.users[cur]++}
          else press=Math.max(press,term(v,rest,0))
        }
      }
      // A bicycle queue can block the track permit, the reserved exit
      // or the turn at the stop line. Give up the unused route in each case.
      if(first&&this.blockedByOwnQueue.has(i))cur=this.detour(i,k,cur)
      const other=first?this.left[k]:-1,at=other<0?-1:this.parting(other,k,cur)
      if(at>=0)press=Math.max(press,term(v,rem+at-half-c.half[other],c.v[other]))
    }
    const horizon=v*4+25
    let cap=Infinity
    while(cur>=0&&dist<horizon){
      if(dist>rem&&this.kind[cur]===TURN&&dist>v*v/4.5+half&&this.wait[i]<12&&this.clash[cur].length&&!this.owns(i,cur)&&this.red(cur))
        press=Math.max(press,term(v,dist-half-setback-this.ends(this.source[cur],half),0))
      if(dist>rem&&this.merge[cur]&&this.wait[i]<12)press=Math.max(press,this.zip(i,cur,dist))
      const at=l.v[l.first[cur]]*c.top[i],allowed=Math.sqrt(at*at+3.2*dist)
      if(allowed<cap)cap=allowed
      if(first){
        const t=this.tail[cur]
        if(t>=0&&t!==i){press=Math.max(press,term(v,dist+c.s[t]-c.half[t]-half,c.v[t]));first=false}
      }
      dist+=l.length[cur]
      if(this.kind[cur]===LANE&&dist>horizon)break
      cur=this.kind[cur]===TURN?this.goal[cur]:this.following(i,cur)
    }
    c.cap[i]=cap;c.brake[i]=Math.max(press,c.brake[i])
  }
  // How far a car that left a lane by another turn is past its end, while its
  // rear is still in the way of whoever takes this one.
  private parting(j:number,from:number,turn:number){
    const c=this.cars,k=c.link[j]
    if(k<0)return -1
    const u=this.kind[k]===TURN?k:this.before[j]
    if(u===turn||u<0||this.kind[u]!==TURN||this.source[u]!==from||u!==k&&this.goal[u]!==k)return -1
    const at=c.s[j]+(u===k?0:this.links.length[u])
    return at-c.half[j]<Math.max(3,this.fork[u])?at:-1
  }
  // Falls in behind whoever crosses into the same road from another side.
  private trailing(i:number,k:number){
    const c=this.cars,l=this.links,own=l.length[k]-c.s[i]
    let press=0
    for(const u of this.entries[this.goal[k]])if(this.clash[k].includes(u))for(let j=this.tail[u];j>=0;j=c.ahead[j]){
      const d=l.length[u]-c.s[j]
      // Whoever got the junction later and can still stop before this way gives it up, see below.
      if(this.won[j]>this.won[i]&&this.first[u][this.clash[u].indexOf(k)]-c.s[j]-c.half[j]>c.v[j]*c.v[j]/6)continue
      if(d<own||d===own&&this.id[j]<this.id[i]){press=Math.max(press,term(c.v[i],own-d-c.half[j]-c.half[i],c.v[j]));break}
    }
    return press
  }
  // Stops short of whoever was to have crossed by now but had to brake.
  private giving(i:number,t:number){
    const c=this.cars,clash=this.clash[t]
    let press=0
    for(let n=0;n<clash.length;n++)if(this.users[clash[n]]>0){
      const free=this.first[t][n]-c.s[i]-c.half[i]
      if(free>0&&this.crossing(clash[n],this.past[t][n],0,this.won[i])>=0)press=Math.max(press,term(c.v[i],free,0))
    }
    return press
  }
  // Two paths becoming one take turns by their distance to the join. Whoever stands
  // moves up the row, or a steady stream on the other path would hold them for good.
  // A car that can no longer stop before the shared part, nor behind the other, goes first.
  private zip(i:number,t:number,rem:number){
    const c=this.cars,l=this.links,own=rem+l.length[t],v=c.v[i],zone=this.zone[t],free=own-zone-c.half[i]
    if(free>160)return 0
    const bound=(j:number,u:number,d:number)=>d-this.zone[u]-c.half[j]<c.v[j]*c.v[j]/6+.5
    // Whoever stands right in front of a car that already blocks the join cannot let others go first.
    const pushed=(j:number,d:number)=>{
      const b=this.behind[j]
      if(c.v[j]>.05||this.wait[j]<8||b<0||c.v[b]>.05||c.link[b]!==c.link[j])return false
      const u=this.goalOf(b)
      return u>=0&&bound(b,u,d+c.s[j]-c.s[b])
    }
    // Whoever queues behind a car that stands cannot use their place in the row.
    const queued=(j:number)=>{
      const a=c.ahead[j]
      return c.v[j]<=.05&&this.wait[j]>=8&&a>=0&&a!==i&&c.link[a]===c.link[j]&&c.v[a]<=.05&&c.s[a]-c.half[a]-c.s[j]-c.half[j]<4
    }
    const sure=bound(i,t,own)||pushed(i,own),place=own-this.standing(t),granted=this.owns(i,t)
    // Whether the second car can still stop behind the first.
    const behind=(a:number,near:number,b:number,far:number)=>far-near-c.half[a]-c.half[b]>c.v[b]*c.v[b]/5+2
    let press=0
    const see=(j:number,u:number,d:number,credit:number)=>{
      const first=bound(j,u,d)||pushed(j,d),mine=d-credit===place?this.id[i]<this.id[j]:place<d-credit
      if(first&&sure?d===own?this.id[j]>this.id[i]:d>own:
        first?mine&&behind(i,own,j,d):sure?mine||!behind(j,d,i,own):mine||queued(j))return
      const brake=term(v,own-d-c.half[j]-c.half[i],c.v[j])
      if(brake>press){
        this.delays?.set(this.id[i],{why:'merge at turn '+t,by:this.id[j]})
        press=brake
      }
    }
    const joining=this.entries[this.goal[t]],mates=this.mates[t],all=joining.length+mates.length
    for(let n=0;n<all;n++){
      const u=n<joining.length?joining[n]:mates[n-joining.length]
      if(u===t||this.source[u]===this.source[t])continue
      const credit=this.standing(u),a=this.source[u]
      for(let j=this.head[u];j>=0;j=this.behind[j])see(j,u,l.length[u]-c.s[j],credit)
      for(let j=this.head[a];j>=0;j=this.behind[j]){
        const d=l.length[u]+l.length[a]-c.s[j]
        if(d>own+160)break
        // Whoever holds a grant does not wait for someone still asking for one.
        if(this.goalOf(j)!==u)continue
        if(granted&&!this.owns(j,u)){
          if(this.clash[u].includes(t))continue
          // A stopped queue outside the merge may itself be waiting
          // for this grant. Even at the line a driver denied the exit
          // cannot enter while we hold the turn out of the shared lane.
          if(c.v[j]<.05&&(!bound(j,u,d)||this.barred[j]===3&&
            this.plans.get(i)?.turns.some(q=>this.source[q]===this.goal[u])))break
        }
        see(j,u,d,credit)
      }
    }
    // Falling in behind is enough, and so is stopping before the shared part.
    return sure?press:Math.min(press,term(v,free,0))
  }
  // The longest wait on a path into a join, in metres of precedence.
  private standing(t:number){
    if(this.stood[t]===this.now)return this.stand[t]
    let most=0
    for(let j=this.head[t];j>=0;j=this.behind[j])most=Math.max(most,this.wait[j])
    for(let j=this.head[this.source[t]],n=0;j>=0&&n<6;j=this.behind[j],n++)most=Math.max(most,this.wait[j])
    this.stood[t]=this.now
    return this.stand[t]=5*most
  }
  // Whether somebody has waited so long for a turn that crosses this one that
  // traffic still far enough away stops for them, as it would at a red light.
  private red(t:number){
    if(this.until[t]>this.now)return false
    if(this.asked[t]!==this.now){
      this.asked[t]=this.now
      const c=this.cars,l=this.links
      for(const u of this.clash[t]){
        const a=this.source[u],j=this.head[a]
        if(this.until[u]>this.now&&this.comes(u,20)){this.halt[t]=this.now;break}
        if(j>=0&&this.level[u]<this.level[t]&&this.wait[j]>this.patience(j,u,t)&&(!this.barred[j]||this.circle(this.goal[u]))&&this.goalOf(j)===u&&
          l.length[a]-this.ends(a,c.half[j])-c.s[j]-c.half[j]<4){this.halt[t]=this.now;break}
      }
    }
    return this.halt[t]===this.now
  }
  // The driver can still be on the approach, or have the rear on the
  // crossing after entering the exit. Use the same test as admission.
  private crossingDriver(t:number){
    const clash=this.clash[t]
    for(let n=0;n<clash.length;n++)if(this.users[clash[n]]>0){
      const driver=this.crossing(clash[n],this.past[t][n])
      if(driver>=0)return driver
    }
    return -1
  }
  // The head of a queue can already be in the turn while the last
  // car still blocks the tram on the approach.
  cyclistAhead(id:number){
    const c=this.cars
    let i=this.id.indexOf(id)
    for(let n=0;i>=0&&n<this.high&&c.link[i]>=0&&c.v[i]<.05;n++){
      const rider=this.waitingForCycle.get(this.id[i])
      if(rider!==undefined)return rider
      const k=c.link[i]
      if(c.ahead[i]>=0)i=c.ahead[i]
      else{
        const next=this.kind[k]===TURN?this.goal[k]:this.goalOf(i)
        if(next<0)return
        // An empty turn can still be reserved across another approach.
        // A rider holding its owner must clear before this queue can move.
        if(this.tail[next]>=0)i=this.tail[next]
        else if(this.kind[k]===LANE){
          // Or its first driver lets somebody else cross, who waits for the rider.
          const driver=this.crossingDriver(next),by=this.waitingForTurn.get(this.id[i])
          const other=driver>=0||by===undefined?driver:this.id.indexOf(by)
          if(other<0||other===i)return
          i=other
        }
        else return
      }
    }
  }
  private footprint(i:number,[x,y,z,tx,,tz]:Float64Array):Box{
    return {x,y,z,tx,tz,h:this.cars.half[i],w:flanks[this.make[i]]}
  }
  // Sample the same approach, turn and exit as the driver. Choosing a
  // new route is the driver's job, so this query cannot change a target.
  through(driver:number,rider?:number){
    // A grant protects the turn from other traffic. It cannot give
    // priority over the bicycle queue that has to leave first.
    if(rider!==undefined&&this.waitsForRoadUser(driver,rider))return []
    const c=this.cars,l=this.links,j=this.id.indexOf(driver),out=[]
    if(j<0||c.link[j]<0)return []
    const k=c.link[j]
    const turns=this.plans.get(j)?.turns
    let link=k,s=c.s[j],next=0
    const end=this.kind[k]===TURN?Math.max(lookahead,l.length[k]-s):lookahead
    for(let d=0;d<=end;d++,s++){
      // A single grant can cross several short blocks. A rider must
      // see the exit turn even before the car reaches the joining lane.
      while(s>l.length[link]){
        s-=l.length[link]
        if(this.kind[link]===TURN)link=this.goal[link]
        else if(turns&&next<turns.length&&this.source[turns[next]]===link)link=turns[next++]
        else if(link===k)link=this.toward(k,this.pick[j],this.make[j])
        else return out
        if(link<0||this.inTunnel(link))return out
      }
      pose(l,link,Math.min(s,l.length[link]),this.spot,0)
      out.push(this.footprint(j,this.spot))
    }
    return out
  }
  riderAhead(driver:number){return this.waitingForCycle.get(driver)}
  // A creeping queue also needs the player to pull over. Keep moving drivers
  // out of the stopped-driver map used to release cross traffic.
  private followingPlayer=false
  waitingFor(id:number){
    if(id===playerId&&this.followingPlayer)return true
    for(const rider of this.waitingForCycle.values())if(rider===id)return true
    return false
  }
  get waitingForRider(){return !!this.waitingForCycle.size}
  private obstacles(){
    const c=this.cars
    if(!this.bodies.length)return
    for(let i=0;i<this.high;i++){
      const first=c.link[i]<0?undefined:this.meets(i,true)
      if(!first)continue
      // Trams are known no further out than this, so one can come upon a car that never saw it.
      if(first.tram&&this.room<1.5&&Math.hypot(this.spot[0]-this.focus.x,this.spot[2]-this.focus.z)>this.reach.street+15){this.remove(i);continue}
      if(first.cycle&&first.id===playerId&&c.v[i]<walkingPace&&this.room<=standing+walkingPace*reaction)this.followingPlayer=true
      if(first.cycle&&first.id!==undefined&&c.v[i]<.05&&this.room<=standing+.1)this.waitingForCycle.set(this.id[i],first.id)
      c.brake[i]=Math.max(c.brake[i],term(c.v[i],this.room,this.pace))
    }
  }
  /** The first pedestrian, tram or cyclist in a driver’s way. Leaves how far it is and how fast it goes. */
  private meets(i:number,driving=false){
    if(this.inTunnel(this.cars.link[i]))return
    const c=this.cars,l=this.links,k=c.link[i]
    pose(l,k,c.s[i],this.spot,0)
    const [x,y,z,tx,,tz]=this.spot,range=c.v[i]*c.v[i]/4+c.v[i]+c.half[i]+7
    if((x-this.focus.x)**2+(z-this.focus.z)**2>(this.reach.street+beyond)**2)return
    let gap=Infinity,lead=0,first:Body|undefined
    for(const o of this.bodies){
      const dx=o.x-x,dz=o.z-z
      // An oncoming rider can reach a bend during both the driver's
      // reaction and braking. Include the approach in the distance check.
      // When both approach a bend, a rider pulling away from a stop
      // can gain 1.1 m/s each second over the two reaction intervals.
      const person=!o.cycle&&!o.tram&&o.h<=.5
      const waiting=person&&!o.crossing&&o.speed===0
      const along=o.tx*tx+o.tz*tz
      // A rider waiting for this driver cannot set off through the car.
      const yielding=!o.speed&&o.waitingFor===this.id[i]
      const gain=along<=-.7&&(o.speed>0||!yielding&&this.kind[k]===LANE)?Math.min(1.1*reaction,Math.max(0,4-o.speed)):0
      const travel=o.cycle?reaction*(o.speed+gain):o.crossing?reaction*Math.max(o.speed,1):0
      // Inside a wide junction the cyclist can reach a second bend while
      // the driver brakes at 2 m/s². On a long vehicle allow the rider at
      // 4 m/s time to pass the front half of the vehicle too.
      const bend=this.kind[k]===TURN&&l.length[k]>30&&o.cycle&&along<0
      const longTurn=bend&&c.half[i]>3
      const horizon=bend?Math.max(2*reaction,reaction+c.v[i]/2+(longTurn?c.half[i]/4:0)):2*reaction
      const approach=longTurn?Math.max(2*travel,horizon*o.speed):2*travel
      if(dx*dx+dz*dz>(range+o.h+approach)**2||Math.abs(o.y-y)>2.6||dx*tx+dz*tz<-1)continue
      // A cyclist following the car through a merge waits for its rear to leave.
      // Braking for that cyclist as well would hold both of them here.
      if(o.cycle&&along>.7){
        const ahead=dx*tx+dz*tz
        if(ahead<0&&dx*o.tx+dz*o.tz<0)continue
        // At an angle the bike can still be alongside. Allow for both wheels.
        const width=o.w*along+o.h*Math.abs(o.tx*tz-o.tz*tx)
        if(ahead<c.half[i]&&o.speed===0&&Math.abs(dx*tz-dz*tx)>flanks[this.make[i]]+width+.15)continue
      }
      // An oncoming tram can swing into this lane on a bend.
      if(along<-.75&&o.h>1&&!o.tram)continue
      // A bike alongside the car can turn across its lane. Project the approach
      // onto the final heading to cover the crossing back to the bike's current side.
      // If the rider turns again after crossing, the final heading alone
      // misses the strip they cover while the driver reacts.
      // A bend can also bring a parallel rider into the lane mid-overtake.
      const sweep=along>-.7?travel/2:travel
      // A street can bend across the cycle path between junctions too.
      const oncoming=o.cycle&&(along<=-.7||along<0&&this.kind[k]===TURN)
      const q=o.speed?o.ahead?.(horizon):undefined
      const turn=q&&(oncoming||this.kind[k]===TURN||Math.abs(q.tx*tx+q.tz*tz)<.7)?q:undefined
      const back=turn?Math.max(0,(turn.x-o.x)*turn.tx+(turn.z-o.z)*turn.tz)/2:0
      // Passing clearance is measured from the side of the vehicle. A
      // rider already alongside can finish going past a stopped driver.
      const passing=o.cycle&&along>.7&&dx*tx+dz*tz>=c.half[i]
      // A stopped tram waiting for this car cannot swing any further
      // into the lane. Use the same clearance as the tram driver.
      const margin=passing?(o.speed?1:.5):o.tram?(yielding?.13:.35):.15
      const interval=1.4
      let link=k,s=c.s[i],d=0
      while(d<range){
        pose(l,link,Math.min(s,l.length[link]),this.rear,0)
        const u=o.x-this.rear[0],w=o.z-this.rear[2]
        // The end of an angled tram section can be outside the lane even
        // when an extension of its side would cut across the car's path.
        const clear=o.tram&&yielding&&Math.abs(u*this.rear[5]-w*this.rear[3])>=flanks[this.make[i]]+margin+
          o.w*Math.abs(o.tx*this.rear[3]+o.tz*this.rear[5])+o.h*Math.abs(o.tx*this.rear[5]-o.tz*this.rear[3])
        const crossing=turn&&Math.abs((turn.x-this.rear[0])*turn.tx+(turn.z-this.rear[2])*turn.tz-back)<o.h+.7+back
          &&Math.abs((turn.x-this.rear[0])*turn.tz-(turn.z-this.rear[2])*turn.tx)<o.w+flanks[this.make[i]]+.15
        // A person standing off the crossing has no intention to enter
        // the lane. Check the actual side clearance in the driver's frame.
        if(waiting){
          const side=Math.abs(u*this.rear[5]-w*this.rear[3])
          if(Math.abs(u*this.rear[3]+w*this.rear[5])<o.h+.7){
            const room=side-o.w-flanks[this.make[i]]
            if(room<.15){
              if(d-c.half[i]<gap){gap=d-c.half[i];lead=0;first=o}
              break
            }
            if(driving&&room<.4)c.cap[i]=Math.min(c.cap[i],1.4)
          }
        }else if(o.crossing&&Math.abs(u*this.rear[3]+w*this.rear[5])<o.h+.7&&Math.abs(u*this.rear[5]-w*this.rear[3])<o.w+flanks[this.make[i]]+.4||
          crossing||!clear&&Math.abs(u*o.tx+w*o.tz+sweep)<o.h+.7+sweep&&Math.abs(u*o.tz-w*o.tx)<o.w+flanks[this.make[i]]+margin){
          // When the paths merge, follow the rear wheel at its current position.
          const behind=sweep&&along>.7?Math.min(d,dx*tx+dz*tz-o.h):d
          // On a bend the rider's front wheel can still point into the
          // driver's lane after both have stopped. Leave one bicycle length
          // for the rider to finish crossing in front of the bonnet.
          // Between junctions only the sampled path protects the rider.
          // Stop before the interval containing the first conflict on
          // both paths. Riders test their way ahead in metre steps.
          // A lorry cannot swing across the path once the cyclist has
          // stopped at its nose. Keep a vehicle length clear before it.
          // A rider ahead may need another bicycle to cross behind
          // them. Leave its length and both sampling intervals clear
          // before the bonnet blocks the only way out of the queue.
          // The first rider may have started while the last still waits.
          const queue=o.cycle&&o.waitingFor!==undefined&&
            this.bodies.some(b=>b.cycle&&b.id===o.waitingFor)
          const space=longTurn?2*o.h+2*c.half[i]:queue?2*o.h+interval+1:
            oncoming&&!yielding?2*o.h+(this.kind[k]===LANE?interval+1:0):0
          const free=behind-c.half[i]-space
          if(free<gap){gap=free;lead=crossing?0:Math.max(0,o.speed*along);first=o}
          break
        }
        s+=interval;d+=interval
        if(s>l.length[link]){
          s-=l.length[link]
          const n=this.kind[link]===TURN?this.goal[link]:link===k?this.goalOf(i):-1
          if(n<0||this.inTunnel(n))break
          link=n
        }
      }
    }
    this.room=gap;this.pace=lead
    return first
  }
  /** Whoever is on a road that they may not use, for the checks. */
  *astray(){
    const c=this.cars
    for(let i=0;i<this.high;i++){
      const k=c.link[i],lane=k<0?-1:this.owner[this.kind[k]===TURN?this.goal[k]:k]
      if(lane>=0&&!(this.rights[lane>>3]&pass(!!(lane&4),this.make[i]===4)))yield this.id[i]
    }
  }
  /** Trace a stopped driver on demand. A turn and the lane beyond it can
   * both contain the back of a queue, even when this lane is empty. */
  delay(id:number):{why:string;by?:number|string}|undefined{
    const c=this.cars,i=this.id.indexOf(id)
    if(i<0||c.link[i]<0)return
    const k=c.link[i],l=this.links
    if(c.v[i]>.05)return {why:'moving at '+c.v[i].toFixed(2)+' m/s'}
    const j=c.ahead[i]
    if(j>=0&&c.s[j]-c.s[i]-c.half[j]-c.half[i]<4)return {why:'queue',by:this.id[j]}
    const o=this.meets(i)
    if(o&&this.room<=standing+.5){
      const why=o.tram?'tram':o.cycle?'cyclist':o.crossing?'person crossing':'person standing'
      return {why:why+' at '+o.x.toFixed(1)+','+o.z.toFixed(1),by:o.uid??o.id}
    }
    const rider=this.waitingForCycle.get(id)
    if(rider!==undefined)return {why:'cyclist in turn',by:rider}
    const decision=this.delays?.get(id)
    if(decision)return decision
    const t=this.kind[k]===TURN?k:this.toward(k,this.pick[i],this.make[i])
    if(t<0)return {why:'no loaded exit from lane '+this.owner[k]+' towards '+this.pick[i]}
    const b=this.goal[t]
    for(const next of [t,b]){
      const last=this.tail[next]
      if(last>=0&&last!==i&&c.v[last]<.05)return {why:'queue on '+(next===t?'turn ':'exit ')+next,by:this.id[last]}
    }
    const driver=this.crossingDriver(t)
    if(driver>=0&&driver!==i)return {why:'conflicting crossing before turn '+t,by:this.id[driver]}
    if(this.following(i,b)<0)return {why:'no loaded way beyond exit '+this.owner[b]}
    return {why:['junction priority','receiving lane','tram reservation','blocked exit'][this.barred[i]]+
      ' at link '+k+' turn '+t+' exit '+this.owner[b]+' after '+this.wait[i].toFixed(1)+' s'}
  }
  /** Who stands, and who holds them, for the checks. */
  *waits(){
    const c=this.cars
    for(let i=0;i<this.high;i++){
      if(c.link[i]<0||c.v[i]>.05)continue
      const u=c.ahead[i],queued=u>=0&&c.s[u]-c.s[i]-c.half[u]-c.half[i]<4
      const other=queued?undefined:this.meets(i)
      // A refused turn can stop a driver before any body is in the way.
      // Count the decision on this tick, never a guess about a distant queue.
      const id=this.id[i],body=other&&this.room<=standing+.5?other.uid??other.id:undefined
      const decision=this.delays?.get(id)
      const by=queued?this.id[u]:body??this.waitingForCycle.get(id)??decision?.by
      if(by===undefined||by===id)continue
      pose(this.links,c.link[i],c.s[i],this.spot,0)
      yield {id,by,wait:this.wait[i],x:this.spot[0],z:this.spot[2],reason:by===decision?.by?decision.why:undefined}
    }
  }
  private move(){
    const c=this.cars,l=this.links
    for(let i=0;i<this.high;i++){
      let k=c.link[i]
      if(k<0)continue
      this.wait[i]=c.v[i]<.6?this.wait[i]+tick:0
      while(c.s[i]>=l.length[k]){
        const next=this.kind[k]===TURN?this.goal[k]:this.goalOf(i)
        // The next road can load inside braking distance. Reaching the
        // end of the lane still gives no right to enter a rail crossing.
        if(next>=0&&this.kind[k]===LANE&&!this.owns(i,next)&&this.onTracks(k,next)){
          c.s[i]=l.length[k];c.v[i]=0
          break
        }
        if(next<0){
          if(this.leaves(i,k))this.remove(i)
          else{
            c.s[i]=l.length[k];c.v[i]=0
            const lane=this.owner[k]
            if(this.kind[k]===LANE)for(const {f} of this.exits(lane>>3,!!(lane&4),this.make[i]===4))this.exitsNeeded.add(f)
          }
          break
        }
        this.unlink(i)
        c.s[i]-=l.length[k]
        if(this.kind[k]===LANE){this.beside[i]=this.left[k];this.left[k]=i}
        if(this.kind[k]===LANE)this.earlier[i]=this.before[i]
        this.before[i]=k
        c.link[i]=k=next
        // Too late to stop for a refusal. Let the others know about it.
        if(this.claims.get(k)===i){this.claims.delete(k);this.users[k]--;const plan=this.plans.get(i);if(plan){plan.turns.shift();plan.firm=new Set(plan.zones)}}
        if(this.kind[k]===TURN&&this.clash[k].length&&this.held[i]!==k){this.release(i);this.held[i]=k;this.won[i]=this.now;this.users[k]++}
        c.ahead[i]=this.tail[k]
        if(this.tail[k]>=0)this.behind[this.tail[k]]=i
        else this.head[k]=i
        this.tail[k]=i;this.behind[i]=-1
        if(this.kind[k]===LANE){
          this.arcs[i]=this.circle(k)?Math.min(200,this.arcs[i]+1):0
          const on=this.plans.get(i)?.turns[0]
          this.pick[i]=on!==undefined?this.owner[this.goal[on]]:this.choose(this.owner[k],this.id[i],this.make[i],this.arcs[i],this.road(this.before[i]))
        }
      }
    }
    for(const i of this.edge)if(c.link[i]>=0)this.remove(i)
    this.edge.clear()
    while(this.high&&c.link[this.high-1]<0)this.high--
  }
  private step(){
    this.now++
    if(this.now%10===0||this.settle===1)this.refresh()
    const next=this.laid.pop()
    if(next)this.ground(next.e)
    for(const [i,d] of this.drift){
      for(let j=0;j<3;j++)d[j]*=settling
      if(Math.hypot(...d)<.02)this.drift.delete(i)
    }
    for(const way of this.ways)this.feed(way)
    if(this.now%10===0)this.countMissing()
    const c=this.cars
    this.stops()
    this.followingPlayer=false
    this.blockedByOwnQueue.clear()
    this.delays?.clear()
    for(let i=0;i<this.high;i++)if(c.link[i]>=0)this.look(i)
    this.obstacles()
    drive(c,this.links,this.high,tick,this.care)
    for(const [i,a] of this.parked)a.way+=c.v[i]*tick
    this.move()
  }
  begin(){
    this.returning=undefined
    this.empty()
  }
  private empty(){
    for(const [e,row] of [...this.active])this.unload(e,row.links)
    // Hand out places from the start again, so any two fresh starts agree.
    const all=this.cars.link.length,links=this.kind.length
    this.cars.link.fill(-1)
    this.free=Array.from({length:all},(_,i)=>all-1-i)
    this.unused=Array.from({length:links},(_,i)=>links-1-i)
    this.blocks.clear();this.drift.clear();this.parked.clear();this.waiting.clear();this.exitsNeeded.clear()
    this.waitingForTurn.clear();this.waitingForCycle.clear();this.pull.clear();this.slow.clear()
    this.used=this.high=this.population=0
    this.started=false
  }
  private jumped(clock:number,x:number,z:number){
    const goal=Math.floor(clock/tick+1e-6)
    return !this.started||goal<this.now||goal-this.now>60||(x-this.last.x)**2+(z-this.last.z)**2>120**2
  }
  // Setup can finish one tick short of the requested clock. Only the
  // completed tick tells Streets when it can omit the next obstacles.
  idleAt(clock:number,x:number,z:number){
    return !this.returning&&this.now===Math.floor(clock/tick+1e-6)&&!this.jumped(clock,x,z)
  }
  /** Begins anew at this time and place. */
  private* restarting(clock:number,x:number,z:number):Work{
    this.empty()
    this.started=true
    // Only the cars move during these five seconds. A tram's reported speed
    // must not let a following car drive through its stationary tail.
    const live=this.bodies
    this.bodies=live.map(body=>({...body,speed:0,ahead:undefined}))
    this.now=Math.floor(clock/tick+1e-6)-50;this.settle=1;this.focus={x,z}
    yield* this.refreshing()
    for(let i=0;i<50;i++){yield;this.step()}
    this.settle=0
    this.bodies=live
    this.last={clock,x,z}
  }
  /** For a player underground who will soon see the street: gets the traffic going in some milliseconds of each
   * picture, so that the first look at the street does not wait for all of it. */
  approach(clock:number,x:number,z:number,pace:number){
    if(!this.returning&&!this.jumped(clock,x,z)){this.advance(clock,x,z);return}
    this.prepareStart(clock,x,z,[],performance.now()+pace)
  }
  // Finishing the initial five seconds can take more than six seconds of a walk.
  // Keep the ticks since then in the same budget, or the next call sees a clock
  // jump and starts every car again in one frame.
  private* catchUp(clock:number,x:number,z:number,goal:number):Work{
    while(this.now<goal){
      this.follow(clock,x,z)
      yield
    }
    this.last={clock,x,z}
  }
  private prepareStart(clock:number,x:number,z:number,bodies:readonly Body[],until:number){
    // A real timetable jump still begins anew, even halfway through setup.
    if(!this.returning||clock<this.startClock||clock-this.startClock>60*tick){
      this.bodies=bodies
      this.returning=this.restarting(clock,x,z)
    }
    this.startClock=clock
    do{
      if(this.returning.next().done){
        this.returning=undefined
        const goal=Math.floor(clock/tick+1e-6)
        if(this.startUntil===undefined||goal<=this.now+1||(x-this.last.x)**2+(z-this.last.z)**2>120**2)return
        this.bodies=bodies
        this.returning=this.catchUp(clock,x,z,goal)
      }
    }while(performance.now()<until)
  }
  get starting(){return !!this.returning}
  /** Share one first-start budget across all the simulation ticks of a sealed Metro frame. */
  underground<T>(step:()=>T){
    if(this.started&&!this.returning)return step()
    this.startUntil=0
    try{return step()}finally{this.startUntil=undefined}
  }
  advance(clock:number,x:number,z:number,bodies:readonly Body[]=[],trams:readonly TrackTram[]=[]){
    this.trams=trams
    if(this.startUntil!==undefined&&!this.seen&&(this.returning||!this.started)){
      // The first road tick can come late in the frame. Start its budget here.
      if(!this.startUntil)this.startUntil=performance.now()+16
      else if(performance.now()>=this.startUntil)return
      this.prepareStart(clock,x,z,bodies,this.startUntil)
      return
    }
    if(this.returning){complete(this.returning);this.returning=undefined}
    const goal=Math.floor(clock/tick+1e-6),jump=this.jumped(clock,x,z)
    this.bodies=bodies
    if(jump&&this.seen){
      this.begin()
      this.started=true;this.seen=false
      this.now=goal;this.focus={x,z}
      this.refresh()
    }else if(jump){
      complete(this.restarting(clock,x,z))
    }else while(this.now<goal)this.follow(clock,x,z)
    this.last={clock,x,z}
  }
  private follow(clock:number,x:number,z:number){
    // Sample the path of the player at the tick itself, not at the frame.
    const t=clock>this.last.clock?((this.now+1)*tick-this.last.clock)/(clock-this.last.clock):1
    this.focus.x=this.last.x+(x-this.last.x)*Math.min(1,Math.max(0,t))
    this.focus.z=this.last.z+(z-this.last.z)*Math.min(1,Math.max(0,t))
    this.step()
  }
  // Drawn one tick behind, straight between the two last positions. The next call fills the same rows again, so copy what has to last.
  visible(clock:number,x:number,z:number,past=0,radius=Infinity,underground?:Set<number>):readonly FlowCar[]{
    if(this.returning)return []
    const c=this.cars,l=this.links,lag=tick*(1-Math.min(1,Math.max(0,clock/tick-this.now))),out=this.shown
    let n=0
    const locate=(i:number,s:number,to:Float64Array)=>{
      let k=c.link[i]
      // Turns and the arcs of a roundabout can be shorter than a lorry, so its ends may be some links away.
      if(s<0&&this.kind[k]===LANE){
        const b=this.before[i]
        if(b>=0&&this.kind[b]===TURN&&this.goal[b]===k){s+=l.length[b];k=b}
      }
      if(s<0&&this.kind[k]===TURN){k=this.source[k];s+=l.length[k]}
      const old=this.earlier[i]
      if(s<0&&old>=0&&this.kind[old]===TURN&&this.goal[old]===k){
        s+=l.length[old];k=old
        if(s<0){k=this.source[k];s+=l.length[k]}
      }
      for(let n=0;n<2&&s>l.length[k];n++){
        const f=this.kind[k]===TURN?this.goal[k]:k===c.link[i]?this.goalOf(i):-1
        if(f<0)break
        s-=l.length[k];k=f
      }
      // Straight on past a lane that ends here, or a car would seem to stop short of its place.
      pose(l,k,Math.max(0,Math.min(s,l.length[k]+8)),to,0)
    }
    for(let i=0;i<this.high;i++){
      const k=c.link[i]
      if(k<0)continue
      // A continuity check follows the same vehicle under the roof too.
      // The renderer and surface traffic only receive the uncovered cars.
      if(this.inTunnel(k)){
        if(!underground)continue
        underground.add(this.id[i])
      }
      const s=c.s[i]-c.v[i]*lag,p=this.spot,q=this.rear,base=c.half[i]*.62
      pose(l,k,Math.max(0,s),p,0)
      const e=this.kind[k]===LANE?this.owner[k]>>3:this.owner[this.source[k]]>>3
      const far=Math.min(radius,this.view(e)+past)
      let d=(p[0]-x)**2+(p[2]-z)**2
      if(d>(far+20)**2)continue
      const type=makes[this.make[i]]
      // Place both axles on the lane, so the body follows every bend. A lorry with a trailer has three.
      let joined:Hitched|undefined
      if(type==='artic'){
        const at=(o:number)=>{locate(i,s+o,q);return {x:q[0],y:q[1],z:q[2]}}
        joined=hitch(at(FRONT),at(PIN),at(REAR))
      }
      const bay=this.parked.get(i),way=bay?bay.way-c.v[i]*lag:0
      locate(i,s+base,p)
      if(bay&&way<PULL)shift(p,bay.front,aside(way))
      const fx=p[0],fy=p[1],fz=p[2]
      locate(i,s-base,q)
      if(bay&&way<PULL+2*AXLE)shift(q,bay.rear,aside(way-2*AXLE))
      if(!Number.isFinite(fy+q[1]))continue
      const dx=fx-q[0],dy=fy-q[1],dz=fz-q[2],flat=Math.hypot(dx,dz)||1
      const off=this.drift.get(i),late=off?settling**(-lag/tick):0
      const px=(joined?.x??(fx+q[0])/2)+(off?off[0]*late:0),pz=(joined?.z??(fz+q[2])/2)+(off?off[2]*late:0)
      d=(px-x)**2+(pz-z)**2
      if(d>far*far)continue
      const row=this.spareRows[n]??={} as FlowCar
      row.id=this.id[i];row.kind=type==='bus'?'bus':'car';row.type=type
      row.x=px;row.y=(joined?.y??(fy+q[1])/2)+(off?off[1]*late:0);row.z=pz;row.yaw=joined?.yaw??Math.atan2(-dx,-dz);row.pitch=joined?.pitch??Math.atan2(dy,flat)
      row.bend=joined?.bend??0
      const t=this.kind[k]===TURN?k:l.length[k]-s<30?this.goalOf(i):-1
      row.signal=bay&&way<PULL?-1:t<0||!this.veer[t]?0:this.veer[t]===1?1:-1
      if(bay)row.look=bay.look
      else delete row.look
      const turn=this.kind[k]===TURN?k:l.length[k]-s<45?this.toward(k,this.pick[i],this.make[i]):-1
      row.right=turn<0?undefined:turn===k||this.owns(i,turn)?1:this.clash[turn].length?-1:0
      // Riders must see a single turn as soon as the driver cannot
      // return it. Use the simulated position, before interpolation.
      const committed=row.right===1&&turn!==k&&!canStopBeforeTurn(
        l.length[k]-c.s[i]-c.half[i]-setback-this.ends(k,c.half[i]),c.v[i])
      row.turn=this.kind[k]===TURN?l.length[k]-s:
        committed||this.plans.get(i)?.turns.length?Math.min(lookahead,l.length[k]-s):0
      row.speed=c.v[i];row.braking=c.brake[i]>1.25&&c.v[i]>.3||c.v[i]<.3;row.d=d
      out[n++]=row
    }
    out.length=n
    return out
  }
}
