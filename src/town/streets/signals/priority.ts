import {finite,list,record} from '../../../core/rc.js'

type Head={id:string,x:number,y:number,z:number,yaw:number}
type Movement={key:string,head:string|null,entry:number,exit:number,axis:[number,number][]}
type Data={version:2,heads:Head[],movements:Movement[]}
type Car={s:number,speed:number,direction?:number,parked?:boolean}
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

type Call={move:Movement,gap:number,eta:number}
export function request(moves:readonly Movement[],game:Snapshot):Call|undefined{
  let best:Call|undefined
  function detect(key:string,car:Car){
    if(car.parked||car.direction===-1)return
    const move=moves.find(m=>m.key===key)
    if(!move||car.s-17>move.exit)return
    const gap=move.entry-car.s-17
    // Allow a platform call while boarding immediately before the points.
    if(gap>105||(gap>18&&car.speed<.1))return
    const eta=gap<=0?gap:gap/Math.max(2,car.speed)
    if(!best||eta<best.eta)best={move,gap,eta}
  }
  if((game.mode==='ride'||game.mode==='drive')&&game.train)detect(game.key,game.train)
  for(const car of game.traffic){
    if((!game.controlled||car.uid!==game.controlled)&&(!game.displaced||car.uid!==game.displaced))detect(car.key,car)
  }
  return best
}

// Advisory simulation only. The session owns all movement and schedule decisions.
export class Priority {
  private active?:Movement
  private pending?:Movement
  private clearSince=0
  private closing?:number
  private last?:number
  constructor(private readonly moves:readonly Movement[]){}
  reset(){
    this.last=this.closing=this.active=this.pending=undefined
  }
  update(clock:number,game:Snapshot,roads:readonly RoadUser[]){
    if(this.last!==undefined&&(clock<this.last||clock-this.last>2))this.reset()
    this.last=clock
    const call=request(this.moves,game)
    const next=call?.move
    // Once the nose is at the points, finish the indication through rear
    // clearance. Before commitment, a newly conflicting vehicle cancels it.
    const blocked=call&&occupied(call.move,roads)
    if(this.active){
      if(this.active===next&&(!blocked||call.gap<=0)&&this.closing===undefined)return
      this.closing??=clock
      if(clock-this.closing<2)return
      this.active=this.closing=undefined
    }
    // A tram arriving from the south occupies the conflict area but has
    // no mapped entrance head. Never turn its downstream exit into a call.
    if(!next?.head||blocked){
      this.pending=undefined
      return
    }
    if(this.pending!==next){
      this.pending=next
      this.clearSince=clock
    }
    if(clock-this.clearSince>=1){
      this.active=next
      this.pending=undefined
    }
  }
  aspect(id:string):Aspect{
    if(this.active?.head!==id)return 'stop'
    if(this.closing!==undefined)return 'caution'
    return this.active.key==='11-1'?'turn':'go'
  }
}
