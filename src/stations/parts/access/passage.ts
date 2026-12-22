import {complete} from '../../../core/works.js'
import {createEscalator,escalatorHeight,escalatorSpeed} from '../escalator/index.js'
import type {Group} from 'three'
import type {Point} from '../platforms/frame.js'

export type Plan=readonly [number,number]
export type Quad=readonly [Plan,Plan,Plan,Plan]
export type Section=readonly [Plan,Plan]
export const dist=(a:Plan,b:Plan)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export const dot=(a:Plan,b:Plan)=>a[0]*b[0]+a[1]*b[1]
export const add=(a:Plan,b:Plan,t:number):Plan=>[a[0]+t*b[0],a[1]+t*b[1]]
export const sub=(a:Plan,b:Plan):Plan=>[a[0]-b[0],a[1]-b[1]]
export const mix=(a:Plan,b:Plan,t:number):Plan=>add(a,sub(b,a),t)
export const normal=(a:Plan):Plan=>[-a[1],a[0]]
export const unit=(a:Plan,b:Plan):Plan=>{
  const d=dist(a,b)
  return [(b[0]-a[0])/d,(b[1]-a[1])/d]
}
export const section=(centre:Plan,axis:Plan,half:number):Section=>
  [add(centre,normal(axis),half),add(centre,normal(axis),-half)]
export const point=(p:Plan,y:number):Point=>[p[0],y,p[1]]
export const edge=(a:Plan,b:Plan,p:Plan)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])

export type Lanes=readonly (-1|0|1)[]
export interface Passage {
  poly:Quad
  axis:Plan
  start:Plan
  len:number
  y:number
  rise:number
  n:number
  step:boolean
  laneWidth:number
  lanes:Lanes
  skirt?:'metal'|'glass'
  open?:number
  kind:'street'|'hall'|'bank'|'shaft'|'landing'
  walls:readonly [boolean,boolean]
}

export function passage(a:Section,b:Section,y:number,end=y,options:Partial<Pick<Passage,'kind'|'lanes'|'open'|'walls'|'skirt'>>={}):Passage{
  const poly:Quad=[a[0],a[1],b[1],b[0]]
  const start=mix(...a,.5),last=mix(...b,.5),len=dist(start,last),axis=unit(start,last)
  const rise=end-y,step=Math.abs(rise)>.2
  const lanes=options.lanes??[0],laneWidth=dist(...a)/lanes.length
  const signs=poly.map((p,i)=>edge(p,poly[(i+1)%4],poly[(i+2)%4]))
  if(!signs.every(v=>v>1e-6)&&!signs.every(v=>v< -1e-6))throw Error('Folded passage at '+start)
  return {poly,axis,start,len,y,rise,step,n:step?Math.round(Math.abs(rise)/.168):1,lanes,laneWidth,
    walls:[true,true],kind:step?'bank':'hall',...options}
}

export function inPassage({poly:[a,b,c,d]}:Passage,p:Plan){
  const u=edge(a,b,p),v=edge(b,c,p),w=edge(c,d,p),t=edge(d,a,p)
  return Math.min(u,v,w,t)>=-1e-7||Math.max(u,v,w,t)<=1e-7
}
export function sample({poly:[a,b,c,d]}:Passage,t:number,w:number){
  return mix(mix(a,d,t),mix(b,c,t),w)
}

export function passageFloor(s:Passage,p:Plan){
  if(!s.rise)return s.y
  const t=Math.max(0,Math.min(1,dot(sub(p,s.start),s.axis)/s.len))
  if(!s.step)return s.y+s.rise*t
  const {lane,offset}=laneAt(s,p)
  if(Math.abs(offset)>s.laneWidth/2-.29&&t*s.len>.07&&(1-t)*s.len>.07)return
  if(lane)return s.y+s.rise+escalatorHeight((1-t)*s.len,s.len,-s.rise)
  return s.y+s.rise*Math.floor(t*s.n+1e-8)/s.n
}

function laneAt(s:Passage,p:Plan){
  const v=dot(sub(p,s.start),normal(s.axis))/s.laneWidth+s.lanes.length/2
  const i=Math.max(0,Math.min(s.lanes.length-1,Math.floor(v)))
  return {lane:s.lanes[i],offset:(v-i-.5)*s.laneWidth}
}

export function passageCarry(s:Passage,p:Plan){
  const u=dot(sub(p,s.start),s.axis)
  if(!s.step||u<.36||u>s.len-.36)return
  const direction=laneAt(s,p).lane
  if(!direction)return
  const v=direction*escalatorSpeed(s.len,Math.abs(s.rise))
  return {x:v*s.axis[0],z:v*s.axis[1]}
}

export function passageEscalators(group:Group,sections:readonly Passage[],quality:'light'|'high'){
  return complete(passageEscalatorSteps(group,sections,quality))
}
/** The same, one escalator at a time. */
export function* passageEscalatorSteps(group:Group,sections:readonly Passage[],quality:'light'|'high'){
  const ramps:ReturnType<typeof createEscalator>[]=[]
  for(const s of sections)for(const [i,direction] of s.lanes.entries()){
    if(!direction)continue
    const ramp=createEscalator({run:s.len,rise:-s.rise,width:s.laneWidth,quality,lanes:1,skirt:s.skirt,singleDirection:direction>0?-1:1})
    const bottom=add(add(s.start,s.axis,s.len),normal(s.axis),s.laneWidth*(i+.5-s.lanes.length/2))
    ramp.group.position.set(...point(bottom,s.y+s.rise))
    ramp.group.rotation.y=Math.atan2(s.axis[1],-s.axis[0])
    group.add(ramp.group)
    ramps.push(ramp)
    yield
  }
  return {update(clock:number){for(const r of ramps)r.update(clock)},dispose(){for(const r of ramps)r.dispose()}}
}
