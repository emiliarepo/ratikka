// Walk and drive a mapped way of a city: [id, kind, bridge, half width, [x, z, x, z, ...], open ends, mouth].
// `mouth` is for a short line into an underpass: the metres before it. What stops people earlier belongs to the way outside.
import {World,type Point} from './ground.mjs'

export type Way=[id:string,kind:string,bridge:0|1,half:number,line:number[],open?:number,mouth?:number]
/** Name of a joint, its line from a bridge to the way that goes on, and whether that is a bridge too. */
export type Joint=[name:string,line:number[],bridge:0|1]
export interface Stop {why:string;id?:string;size:number;at:Point}

const PACE=.35,LANE=.4,LOOK=3
// From this far before a stop somebody tries again on the ground, and steps up this much to a line beside.
const BACK=6,KNEE=.7
// A person passes this far beside a mapped line without noticing. A car keeps to its road.
const REACH=2.4
const CAR=.85
// Nobody steps further aside than this where a bridge begins.
const JOINT=1.2
// Paths end at doors, so a house that starts this close to the end of one is where the path leads.
const DOOR=2.6,SHORE=6
const MOUTH=new Set(['wall','step','railing','quay railing','road barrier','fence'])

/** One stride of a person: the new place, or what is in the way. */
export function stride(world:World,p:Point,x:number,z:number):Point|Stop{
  const {ground}=world,q={x:p[0],y:p[1],z:p[2]}
  const moved=ground.move(q,x-p[0],z-p[2])
  const to:Point=[x,q.y,z]
  if(moved){
    const fence=world.fences(p[0],p[2])?.crossed(p,to)
    return fence?{why:fence.kind,id:fence.id,size:Math.max(...fence.high)-Math.max(...fence.low),at:to}:to
  }
  const next=ground.surface(x,z,p[1]),at:Point=[x,next.y,z]
  if(next.missing!==undefined&&!world.tile(x,z))return {why:'edge',size:0,at}
  const rise=next.y-p[1]
  if(next.kind==='water')return {why:'water',size:Math.abs(rise),at}
  if(Math.abs(rise)>.41)return {why:'step',size:Math.abs(rise),at}
  const id=next.object?undefined:world.outline(x,z)
  if(id!==undefined)return {why:id.startsWith('rw')?'wall':id.startsWith('nw')?'road barrier':id.startsWith('fe')?'fence':id.startsWith('b')?'house':'outline',id,size:1,at}
  return {why:next.object?next.kind==='platform'?'platform fittings':'side of a deck':'barrier',id:'source' in next?String(next.source):undefined,size:1,at}
}

/** Half a metre of driving: both wheel tracks and the nose. Cars are drawn on their road, so only solids and steps count. */
function drive(world:World,p:Point,x:number,z:number):Point|Stop{
  const {ground}=world,to=ground.surface(x,z,p[1]),at:Point=[x,to.y,z]
  if(!to.object&&!world.tile(x,z))return {why:'edge',size:0,at}
  if(to.kind==='water')return {why:'water',size:Math.abs(to.y-p[1]),at}
  if(Math.abs(to.y-p[1])>.3)return {why:'step',size:Math.abs(to.y-p[1]),at}
  const d=Math.hypot(x-p[0],z-p[2])||1,u=(x-p[0])/d,v=(z-p[2])/d
  for(const side of [-CAR,0,CAR]){
    const a=x-v*side,b=z+u*side,solid=!to.object&&ground.surface(a,b,to.y).blocked,id=solid?world.outline(a,b):undefined
    if(id!==undefined)return {why:id.startsWith('rw')?'wall':id.startsWith('nw')?'road barrier':id.startsWith('fe')?'fence':id.startsWith('b')?'house':'outline',id,size:1,at}
    const fence=world.fences(a,b)?.crossed([p[0]-v*side,p[1],p[2]+u*side],[a,to.y,b],.3,1.4)
    if(fence)return {why:fence.kind,id:fence.id,size:Math.max(...fence.high)-Math.max(...fence.low),at}
  }
  return at
}

const stopped=(v:Point|Stop):v is Stop=>!Array.isArray(v)

class Line{
  readonly along:number[]=[0]
  constructor(readonly p:number[]){for(let i=2;i<p.length;i+=2)this.along.push(this.along[i/2-1]+Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1]))}
  get length(){return this.along[this.along.length-1]}
  private i=1
  /** Place at a distance along the way and to its side. */
  at(s:number,side:number):[number,number]{
    const {along,p}=this
    if(s<along[this.i-1])this.i=1
    while(this.i<along.length-1&&s>along[this.i])this.i++
    const i=this.i,d=along[i]-along[i-1]||1,t=Math.min(1,Math.max(0,(s-along[i-1])/d))
    const dx=(p[2*i]-p[2*i-2])/d,dz=(p[2*i+1]-p[2*i-1])/d
    return [p[2*i-2]+(p[2*i]-p[2*i-2])*t-dz*side,p[2*i-1]+(p[2*i+1]-p[2*i-1])*t+dx*side]
  }
}

/** Every way past a place, spreading over lanes side by side. Null when nobody gets through. */
function around(line:Line,from:number,to:number,start:Point,reach:number,go:(p:Point,x:number,z:number)=>Point|Stop,lane=0){
  const count=Math.floor(reach/LANE)
  let lanes=new Map<number,Point>([[lane,start]]),aside=0
  for(let s=from;;s+=PACE){
    const spread=[...lanes.keys()]
    for(let n=0;n<spread.length;n++){
      const k=spread[n],p=lanes.get(k)!
      for(const j of [k-1,k+1])if(Math.abs(j)<=count&&!lanes.has(j)){
        const q=go(p,...line.at(s,j*LANE))
        if(!stopped(q)){lanes.set(j,q);spread.push(j)}
      }
    }
    if(s>=to)break
    const next=new Map<number,Point>()
    for(const [k,p] of lanes){
      const q=go(p,...line.at(Math.min(to,s+PACE),k*LANE))
      if(!stopped(q))next.set(k,q)
    }
    if(!next.size)return null
    lanes=next
    aside=Math.max(aside,Math.min(...[...lanes.keys()].map(Math.abs))*LANE)
  }
  const k=[...lanes.keys()].reduce((a,b)=>Math.abs(a)<=Math.abs(b)?a:b)
  return {p:lanes.get(k)!,k,aside}
}

export function walk(world:World,[id,kind,bridge,half,points,open=0,mouth]:Way,report:(row:object)=>void){
  const line=new Line(points),road=kind==='road'||kind==='service road'
  const go=(p:Point,x:number,z:number)=>road?drive(world,p,x,z):stride(world,p,x,z)
  const reach=road?Math.max(0,half-CAR-.2):REACH
  // A way starts on the ground, and a bridge on its deck. Below or above another level the start is unclear, so begin further on.
  const deckAt=(s:number)=>{const [x,z]=line.at(s,0);return !!world.tile(x,z)&&!!world.ground.surface(x,z).object}
  let decked=false
  if(bridge)for(let s=0;s<=line.length&&!decked;s+=2)decked=deckAt(s)
  const land=(s:number):Point|null=>{
    const [x,z]=line.at(s,0)
    if(!world.tile(x,z))return null
    const top=world.ground.surface(x,z),bare=world.bare(x,z)
    // The game lowers the ground below a platform.
    if(decked||top.object&&top.kind==='platform')return top.object?[x,top.y,z]:null
    return top.object&&Math.abs(top.y-bare)>1?null:[x,world.ground.surface(x,z,bare).y,z]
  }
  // A way under a deck may really lie on it. That is so when the ground behind the step has the height of the deck.
  const belongs=(p:Point,q:Stop,s:number)=>{
    if(q.why!=='step'&&q.why!=='barrier')return false
    // The floor of a station over uneven ground. People walk on the floor, and the ground below it is no path.
    if([p,q.at].every(([x,,z])=>[1.5,3].some(up=>{const f=world.ground.surface(x,z,p[1]+up);return f.kind==='platform'&&!f.blocked&&f.y>p[1]+.5})))return true
    const top=[p,q.at].map(([x,,z])=>world.ground.surface(x,z)).find(t=>t.object&&t.y>p[1]+1.5)
    if(!top)return false
    return q.why==='barrier'||[1,2,3,5].some(d=>{const [x,z]=line.at(Math.min(line.length,s+d),0);return Math.abs(world.bare(x,z)-top.y)<1})
  }
  let s=0,p:Point|null=null,lane=0,metres=0
  while(s<line.length){
    if(!p){
      p=land(s)
      lane=0
      if(!p){s+=1;continue}
      // Start beside a post or a wall that covers the very first point.
      if(world.ground.surface(p[0],p[2],p[1]).blocked){p=null;s+=.5;continue}
    }
    const next=Math.min(line.length,s+PACE)
    let q=go(p,...line.at(next,lane*LANE))
    if(!stopped(q)&&lane){
      // Back towards the middle after a detour.
      const home=go(q,...line.at(next,(lane-Math.sign(lane))*LANE))
      if(!stopped(home)){q=home;lane-=Math.sign(lane)}
    }
    if(!stopped(q)){metres+=next-s;p=q;s=next;continue}
    if(q.why==='edge'){p=null;s+=3;continue}
    const end=Math.min(line.length,s+LOOK)
    if(!decked&&mouth===undefined&&belongs(p,q,s)){s+=LOOK;p=null;continue}
    const inside=q.why==='house'||q.why==='step'&&world.outline(q.at[0],q.at[2])?.startsWith('b')
    // A link of a stride or two that ends in a wall leads to a door in it.
    const near=(inside||q.why==='wall'&&line.length<DOOR)&&(s<DOOR||line.length-s<DOOR)
    let past:ReturnType<typeof around>=near?null:around(line,s,end,p,reach,go)
    // The ragged edge of a shore or a bank can hold somebody who walks right on it. Others pass a step aside.
    if(!past&&!road&&!near&&(q.why==='water'||q.why==='step'))for(let k=1;k*LANE<=reach&&!past;k++)for(const j of [k,-k]){
      const [x,z]=line.at(s,j*LANE),beside=world.ground.surface(x,z,p[1])
      if(!beside.blocked&&beside.kind!=='water'&&Math.abs(beside.y-p[1])<KNEE)past??=around(line,s,end,[x,beside.y,z],reach,go,j)
    }
    if(past&&!lane){p=past.p;lane=past.k;s=end;metres+=LOOK;continue}
    if(past){p=past.p;lane=past.k;s=end;continue}
    // Try again from the middle of the way before calling it closed.
    if(lane){const fresh=land(s);lane=0;if(fresh&&!world.ground.surface(fresh[0],fresh[2],fresh[1]).blocked){p=fresh;continue}}
    // The walk may have followed a deck above the way, or a heap beside it, and now stands at its end. Others keep to the ground.
    if(!decked&&!near&&q.why==='step'&&q.at[1]<p[1]){
      const from=Math.max(0,s-BACK),[x,z]=line.at(from,0),low=world.tile(x,z)?world.ground.surface(x,z,world.bare(x,z)):undefined
      const under=low&&!low.blocked&&low.kind!=='water'?around(line,from,end,[x,low.y,z],reach,go):null
      if(under){p=under.p;lane=under.k;s=end;continue}
    }
    // A path that ends at the shore leads to a boat, a swim or the winter ice. Bit 1 and bit 2 of `open` mark ends without another way.
    const shore=q.why==='water'&&((open&1)&&s<SHORE||(open&2)&&line.length-s<SHORE)
    if(mouth!==undefined){
      // Outlines of houses have no height, so only the ground and what stands on it can close a mouth.
      if(s<mouth-1||!MOUTH.has(q.why))return metres
      report({t:'stop',way:id,kind,why:q.why,by:q.id,size:+q.size.toFixed(2),at:q.at.map(v=>+v.toFixed(2)),s:+s.toFixed(1),of:+line.length.toFixed(1),bridge,mouth:true})
      return metres
    }
    if(!near&&!shore)report({t:'stop',way:id,kind,why:q.why,by:q.id,size:+q.size.toFixed(2),at:q.at.map(v=>+v.toFixed(2)),s:+s.toFixed(1),of:+line.length.toFixed(1),bridge})
    s+=LOOK
    p=null
  }
  return metres
}

/** Walk from a bridge to the way that goes on and back. Reports each direction in which nobody gets through. */
export function joint(world:World,[name,points,bridge]:Joint,report:(row:object)=>void){
  const back:number[]=[]
  for(let i=points.length-2;i>=0;i-=2)back.push(points[i],points[i+1])
  const go=(p:Point,x:number,z:number)=>stride(world,p,x,z)
  for(const [turn,top] of [[false,true],[true,!!bridge]] as const){
    const line=new Line(turn?back:points),starts=[0,1,-1,2,-2,3,-3].flatMap(k=>{
      const [x,z]=line.at(0,k*LANE)
      if(!world.tile(x,z))return []
      const f=top?world.ground.surface(x,z):world.ground.surface(x,z,world.bare(x,z))
      return f.blocked?[]:[{k,p:[x,f.y,z] as Point}]
    })
    // A start inside something says nothing about the joint.
    if(!starts.length)continue
    const {k,p}=starts[0]
    if(around(line,0,line.length,p,JOINT,go,k))continue
    // The last place that somebody reaches, and what is in the way there.
    let s=0,last={p,k}
    for(let next:ReturnType<typeof around>;s<line.length&&(next=around(line,0,s+PACE,p,JOINT,go,k));s+=PACE)last=next
    const q=go(last.p,...line.at(Math.min(line.length,s+PACE),last.k*LANE))
    if(stopped(q)&&q.why!=='edge')report({t:'joint',way:name,back:turn,why:q.why,by:q.id,size:+q.size.toFixed(2),at:q.at.map(v=>+v.toFixed(2)),joint:line.at(turn?line.length:0,0)})
  }
}
