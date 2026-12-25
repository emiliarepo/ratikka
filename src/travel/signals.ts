import {finite,list,record} from '../core/rc.js'

type Head={id:string,x:number,y:number,z:number,yaw:number}
type Movement={key:string,head:string|null,entry:number,exit:number,axis:[number,number][]}
type Data={version:2,heads:Head[],movements:Movement[]}
type Car={s:number,speed?:number,direction?:number,parked?:boolean,doors?:number}
export type Snapshot={
  mode:string,key:string,train:Car|null,controlled?:string|null,displaced?:string|null,
  traffic:readonly (Car & {key:string,uid:string})[]
}
export type RoadUser={kind:string,x:number,z:number,yaw:number,speed:number}
export type Aspect='stop'|'caution'|'go'|'turn'

function validHead(h:unknown):h is Head{
  return record(h)&&typeof h.id==='string'&&finite(h.x)&&finite(h.y)&&finite(h.z)&&finite(h.yaw)
}
function validMovement(m:unknown):m is Movement{
  return record(m)&&typeof m.key==='string'&&(typeof m.head==='string'||m.head===null)&&
    finite(m.entry)&&finite(m.exit)&&m.entry<m.exit&&list(m.axis)&&m.axis.length>1&&
    m.axis.every(p=>list(p)&&p.length===2&&finite(p[0])&&finite(p[1]))
}
export function validData(d:unknown):d is Data{
  if(!record(d)||d.version!==2||!list(d.heads)||!list(d.movements))return false
  const heads=d.heads.filter(validHead),moves=d.movements.filter(validMovement)
  return heads.length===d.heads.length&&moves.length===d.movements.length&&
    new Set(heads.map(h=>h.id)).size===heads.length&&new Set(moves.map(m=>m.key)).size===moves.length&&
    moves.every(m=>m.head===null||heads.some(h=>h.id===m.head))
}

// Use the whole local road stream, including actors behind the camera.
// Project a short swept footprint onto metre-spaced samples of the called path.
function occupied(m:Movement,roads:readonly RoadUser[]){
  for(const a of roads){
    const dx=-Math.sin(a.yaw),dz=-Math.cos(a.yaw)
    const half=a.kind==='bus'?6:a.kind==='cycle'?1:2.4
    const width=a.kind==='bus'?1.28:a.kind==='cycle'?.38:.97
    for(const [x,z] of m.axis){
      const u=x-a.x,v=z-a.z,d=u*dx+v*dz
      if(d>=-half-1.6&&d<=half+1.6+a.speed*1.25&&Math.abs(u*dz-v*dx)<width+1.6)return true
    }
  }
  return false
}

type Call={move:Movement,gap:number,eta:number,committed:boolean,boarding:boolean}
/** From the middle of a tram to a little ahead of its nose. */
export const NOSE=17
/** How far before the head a tram asks for the signal, in metres. */
const REACH=140
// A tram waits a metre short of the point where it counts as past the signal.
const SHORT=1
/** Metres to a stop with the gentle braking of a timetable tram, 1 m/s². */
const braking=(v:number)=>v*v/2+v*.5+SHORT
export function request(moves:readonly Movement[],game:Snapshot):Call|undefined{
  let best:Call|undefined
  function detect(key:string,car:Car){
    if(car.parked||car.direction===-1)return
    const move=moves.find(m=>m.key===key)
    if(!move||car.s-NOSE>move.exit)return
    const gap=move.entry-car.s-NOSE,v=car.speed??0
    // Allow a platform call while boarding immediately before the points.
    if(gap>REACH||(gap>18&&v<.1))return
    const eta=gap<=0?gap:gap/Math.max(2,v),committed=gap<=0||v>.1&&gap<=braking(v)
    if(!best||committed&&!best.committed||committed===best.committed&&eta<best.eta)
      best={move,gap,eta,committed,boarding:v<.1&&(car.doors??0)>0}
  }
  if((game.mode==='ride'||game.mode==='drive')&&game.train)detect(game.key,game.train)
  for(const car of game.traffic){
    if((!game.controlled||car.uid!==game.controlled)&&(!game.displaced||car.uid!==game.displaced))detect(car.key,car)
  }
  return best
}

/** Two trams can pass each other where their tracks stay this far apart. */
const APART=2.8
// A tram that has no head to wait at goes when it gets there, and the others wait for it.
const unasked=(p:Phase)=>p.move.head===null&&!!p.call?.committed
const crossing=(a:Movement,b:Movement)=>a!==b&&a.axis.some(p=>b.axis.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<APART))
// A tram that has passed the head, or would have by now without the signal.
const inside=(p:Phase)=>!!p.call&&p.call.gap<=0
const overdue=(p:Phase,clock:number)=>!!p.call&&!p.call.boarding&&p.due!==undefined&&p.due<clock
interface Phase {move:Movement;against:Phase[];call?:Call;due?:number;open:boolean;since?:number;closing?:number}

/** The signals of a junction. A tram asks for its way and gets it once the way is clear. */
export class Priority {
  private readonly phases:readonly Phase[]
  private last?:number
  constructor(moves:readonly Movement[]){
    this.phases=moves.map(move=>({move,against:[],open:false}))
    for(const a of this.phases)a.against=this.phases.filter(b=>crossing(a.move,b.move))
  }
  reset(){
    this.last=undefined
    for(const p of this.phases){p.open=false;p.call=p.due=p.since=p.closing=undefined}
  }
  update(clock:number,game:Snapshot,roads:readonly RoadUser[]|(()=>readonly RoadUser[])){
    const fresh=this.last===undefined||clock<this.last||clock-this.last>2
    if(fresh)this.reset()
    this.last=clock
    const calls=this.phases.map(p=>p.call=request([p.move],game))
    if(!calls.some(Boolean)&&!this.phases.some(p=>p.open))return
    for(const p of this.phases)p.due=p.call&&!p.open?p.due??clock+p.call.eta:undefined
    const users=typeof roads==='function'?roads():roads
    for(const p of this.phases){
      if(!p.open)continue
      const {call}=p
      // A tram that can no longer stop keeps the signal until its rear is clear. Any other
      // loses it to a road user in the way, and at the platform to a tram that is ready to go.
      const keeps=call&&(call.committed||!occupied(p.move,users)&&
        !p.against.some(q=>unasked(q)||call.boarding&&q.call&&!q.call.boarding))
      // Behind this tram it is somebody else's turn, or a stream of trams would keep the others out.
      const turn=inside(p)&&p.against.some(q=>overdue(q,clock))
      if(keeps&&!turn&&p.closing===undefined)continue
      p.closing??=clock
      if(clock-p.closing<2||call?.committed)continue
      p.open=false
      p.since=p.closing=undefined
    }
    // First come, first served. A tram at the platform lets the others by.
    const order=(p:Phase)=>(inside(p)||fresh&&p.call?.committed?-1e9:p.call?.boarding?1e9:0)+(p.due??clock)
    for(const p of this.phases.filter(p=>!p.open).sort((a,b)=>order(a)-order(b))){
      if(!p.call||occupied(p.move,users)&&p.call.gap>0||p.against.some(q=>q.open||unasked(q))){
        p.since=undefined
        continue
      }
      p.since??=clock
      // Nobody sees a signal change for a tram that was there before the simulation.
      if(clock-p.since>=1||fresh&&p.call.committed)p.open=true
    }
  }
  aspect(id:string):Aspect{
    const phase=this.phases.find(p=>p.open&&p.move.head===id)
    if(!phase)return 'stop'
    if(phase.closing!==undefined)return 'caution'
    return phase.move.key==='11-1'?'turn':'go'
  }
  private phase(car:Car&{key:string}){
    return car.parked?undefined:this.phases.find(p=>p.move.key===car.key&&p.move.head!==null)
  }
  /** Metres from the nose to the head of a signal that a tram has not passed yet. */
  ahead(car:Car&{key:string}){
    const phase=this.phase(car),gap=phase?phase.move.entry-car.s-NOSE:-1
    return gap>0?gap:undefined
  }
  /** Whether a tram went past a signal at stop on its way between two places. */
  passed(before:Car&{key:string},after:Car&{key:string}){
    return this.ahead(before)!==undefined&&this.ahead(after)===undefined&&!this.phase(before)?.open
  }
  /** Free metres ahead of a tram, as far as the signals are concerned. */
  room(car:Car&{key:string},dir=1){
    const phase=this.phase(car),gap=this.ahead(car)
    return dir<0||!phase||gap===undefined||gap>REACH||phase.open&&phase.closing===undefined?Infinity:Math.max(0,gap-SHORT)
  }
}
