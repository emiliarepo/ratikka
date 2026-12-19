import {Group,type Object3D,type PerspectiveCamera,type Scene,type WebGLRenderer} from 'three'
import type {MetroSurfaceLease,Pedestrian,Session} from '../../core/session.js'
import type {MetroData} from '../data.js'
import type {MetroJourney,MetroStart} from '../journey.js'
import {M300_DOOR_WIDTH,M300_LENGTH} from '../m300/index.js'
import {m300DoorFrame,type M300Side} from '../m300/geometry.js'
import type {MetroFrame,MetroService} from '../service.js'
import type {ManualSillScope} from './manual-final-sill-study.js'
import type {Point} from '../stations/frame.js'
import {findManualPassengerOwner,manualSpanInventory,type ManualRailSpan,type ManualSpanInventory} from './manual-span-inventory.js'
import {drawMetroInNativeStage} from './native-stage-frame.js'
import type {LocalCorridorSeal} from './signed-local-corridor.js'
import {publicManualRemediationPermit} from './public-manual-remediation-permit.js'

type Dir=0|1
const labels=[['2000103','E0005','left','1000111','H0035','right'],['1000111','H0034','left','2000103','E0006','left']] as const
export type ManualTerminalReceiver={owner:Object3D;floor:(at:Point)=>boolean;clearFromSill:(sill:Point,foot:Point)=>boolean;
  /** Adopt the unchanged clock in the original Stage walk; no fresh spawn. */
  handoff:(owner:MetroSurfaceLease,foot:Point,eye:PerspectiveCamera)=>boolean;
  live?:Pick<ManualSillScope,'floor'|'bodyClear'> & {room:Group;current():boolean}}
type Owner={parts:readonly Object3D[];borrow:readonly Object3D[];platform?:Object3D}
type Reviewer={
  /** Stable subject of this local profile. It is not a production grant. */
  readonly seal:LocalCorridorSeal
  readonly data:MetroData
  readonly service:MetroService
  readonly approaches:unknown
  readonly scene:Scene
  readonly outer:Scene
  readonly railClasses:ReadonlySet<ManualRailSpan['rail']>
  readonly owners:(span:ManualRailSpan,inventory:ManualSpanInventory)=>Owner|undefined
  readonly arrivals:ReadonlyMap<Dir,ManualTerminalReceiver>
}
const inside=(part:Object3D,root:Object3D)=>{
  for(let o:Object3D|null=part;o;o=o.parent)if(o===root)return true
  return false
}
const xyz=({x,y,z}:{x:number;y:number;z:number}):Point=>[x,y,z]
const valid=(at:Point)=>at.every(Number.isFinite)
const endpoints=(data:MetroData,service:MetroService,dir:Dir)=>{
  if(dir!==0&&dir!==1)return
  const d=data.directions[dir],r=service.routes[dir],a=r.stops[0],b=r.stops.at(-1)
  const [aId,aCode,aSide,bId,bCode,bSide]=labels[dir]
  if(!service.eastCabPractice||service.tapiola||!d||r.stops!==d.stops||r.stops.length!==16||
     a?.station!==aId||b?.station!==bId||a.code!==aCode||b.code!==bCode||a.side!==aSide||b.side!==bSide)return
  return {first:a,last:b,index:r.stops.length-1}
}

/** Check the four real menu start choices rather than trusting a cab mode or a
 * route label. A saved/mid-route/other-line trainer is not this terminal launch. */
export function exactOrdinaryManualLaunch(data:MetroData,j:MetroJourney,start:MetroStart){
  const p=endpoints(data,j.service,start.direction),f=j.train
  if(!p||j.mode!=='drive'||start.mode!=='drive'||start.index!==0||start.direction!==j.direction||
     !Number.isFinite(start.time)||start.entrance||!(start.line==='M1'||start.line==='M2')||
     !f||f.path||f.fitTail||f.stop!==0||f.s!==p.first.s||f.speed!==0||f.doors<.94||f.run.trip.line!==start.line||
     f.run.calls[0]?.depart+f.offset-8!==j.clock||
     j.route.runs[f.run.order]!==f.run)return
  return {line:start.line,direction:j.direction,run:f.run,offset:f.offset}
}

function terminalFoot(route:MetroJourney['route'],frame:Pick<MetroFrame,'s'|'doors'|'stop'|'speed'>,side:M300Side,terminal:ManualTerminalReceiver,footing?:(foot:Point)=>boolean,eye?:PerspectiveCamera){
  if(frame.stop===undefined||frame.speed!==0||frame.doors<.94)return
  const target=route.stops[frame.stop]
  if(!target||target.side!==side||target.s!==frame.s)return
  // Model sill, opening and grade come from the actual two-bogie car frame;
  // the inner edge of a generic platform rectangle is not a door proof.
  const floorY=route.stations[frame.stop].platform[0][1]
  for(const index of [6,5,7,4,8,3,9,2,10,1,11,0]){
    const door=m300DoorFrame(route,frame.s,index,side,frame.doors)
    if(!door||door.clearHalf<Math.min(.38,M300_DOOR_WIDTH/2)||
       Math.abs(door.sill.y-floorY)>.18)continue
    const {sill,out,forward}=door,from=xyz(sill)
    if(eye){
      if(!valid(xyz(eye.position)))return
      const move=eye.position.clone().sub(sill)
      const longitudinal=Math.abs(move.dot(forward)),cross=move.dot(out)
      if(longitudinal>door.clearHalf-.10||cross<-.9||cross>.14||move.y<1.30||move.y>1.96)continue
    }
    const at:Point=[sill.x+.83*out.x,floorY,sill.z+.83*out.z]
    if(valid(from)&&valid(at)&&terminal.floor(at)&&terminal.clearFromSill(from,at)&&
       (!footing||footing(at)))return {at,index}
  }
}

const admitted=new WeakMap<object,Reviewer&{claims:ReadonlyMap<ManualRailSpan,Owner>}>()
export function qualifyOrdinaryManual(reviewer:Reviewer,seal:LocalCorridorSeal){
  const {data,service,approaches,scene,outer}=reviewer
  if(reviewer.seal!==seal||!publicManualRemediationPermit(seal)||scene===outer||
     ![0,1].every(i=>endpoints(data,service,i as Dir)))return {reason:'terminal-source'} as const
  let inv:ManualSpanInventory
  try{inv=manualSpanInventory(data,approaches)}catch{return {reason:'rail-inventory'} as const}
  const groups=inv.spans.flatMap(rows=>[...new Set(rows.map(s=>s.rail))].map(rail=>({
    direction:rows[0].dir,rail,rows:rows.filter(s=>s.rail===rail),
  })))
  const unmapped=groups.filter(g=>!reviewer.railClasses.has(g.rail))
  if(unmapped.length)return {reason:'rail-class',gaps:unmapped.map(({rail,direction,rows})=>({rail,direction,first:rows[0].a,rows:rows.length}))} as const
  for(const dir of [0,1] as const){
    const t=reviewer.arrivals.get(dir),p=endpoints(data,service,dir)!
    if(!t||!inside(t.owner,scene)||inside(t.owner,outer)||
       !terminalFoot(service.routes[dir],{s:p.last.s,stop:p.index,speed:0,doors:1},p.last.side,t))
      return {reason:'terminal-walker',direction:dir} as const
  }
  const claims=new Map<ManualRailSpan,Owner>()
  for(const span of inv.spans.flat()){
    const owner=reviewer.owners(span,inv)
    if(!container(reviewer,owner,span))return {reason:'rail-owner',firstGap:span} as const
    claims.set(span,{parts:Object.freeze([...owner.parts]),borrow:Object.freeze([...owner.borrow]),platform:owner.platform})
  }
  const grant=Object.freeze({seal,inventory:inv,publicationApproved:false as const})
  admitted.set(grant,Object.freeze({...reviewer,claims,arrivals:new Map(reviewer.arrivals)}))
  return {grant} as const
}
type Grant=Extract<ReturnType<typeof qualifyOrdinaryManual>,{grant:object}>['grant']

function container({scene,outer}:Pick<Reviewer,'scene'|'outer'>,own:Owner|undefined,span:ManualRailSpan):own is Owner {
  if(!own||!!own.platform!==!!span.platform||own.platform&&!own.parts.includes(own.platform)||!own.parts.length||new Set(own.parts).size!==own.parts.length||
     new Set(own.borrow).size!==own.borrow.length||own.borrow.some(p=>!own.parts.includes(p)))return false
  return own.parts.every((p,i)=>!own.parts.some((other,k)=>i!==k&&inside(p,other))&&
    (own.borrow.includes(p)?inside(p,outer)&&!inside(p,scene):inside(p,scene)&&!inside(p,outer)))
}
type RenderStage={
  readonly scene:Scene;readonly camera:PerspectiveCamera
  readonly game:Pick<Session,'clock'|'walker'|'walking'|'metroSurfaceActive'>
  beginSharedMetroCab(clock:number,eye:PerspectiveCamera):MetroSurfaceLease|undefined
  frameSharedMetroCab(owner:MetroSurfaceLease,dt:number,clock:number,eye:PerspectiveCamera,
    present?:(camera:PerspectiveCamera)=>boolean):boolean
  endSharedMetroCab(owner:MetroSurfaceLease):boolean
  frameSharedWalk?(dt:number,clock:number,point:Pedestrian,velocity:Session['velocity'],eye:PerspectiveCamera):boolean
}

/** Invoked only on the ordinary menu path. First and later frames have one
 * camera/clock/depth owner. Once requested, failure never tries the old draw. */
export function ordinaryManualStage(grant:Grant,j:MetroJourney,start:MetroStart,stage:RenderStage){
  const profile=admitted.get(grant)
  if(!profile||profile.scene!==stage.scene||profile.service!==j.service)return
  const initial=exactOrdinaryManualLaunch(profile.data,j,start),p=endpoints(profile.data,j.service,j.direction)
  if(!initial||!p)return
  const host=new Group()
  host.name='Original Stage owner for the exact Metro manual corridor'
  let lease:MetroSurfaceLease|undefined,closed=false
  let presenting:undefined|{owner:MetroSurfaceLease;receiver:ManualTerminalReceiver;borrow:readonly Object3D[]}
  let platform:typeof presenting
  const close=()=>{closed=true;platform=undefined;if(lease){stage.endSharedMetroCab(lease);lease=undefined}}
  const validFrame=(f:MetroFrame|undefined)=>!closed&&j.mode==='drive'&&j.direction===initial.direction&&!!f&&
    f===j.train&&f.run===initial.run&&f.offset===initial.offset&&!f.path&&!f.fitTail&&Number.isFinite(f.s)
  function frame(display:Pick<WebGLRenderer,'localClippingEnabled'>,dt:number,eye:PerspectiveCamera,dynamic:readonly Object3D[],
    present?:(lease:MetroSurfaceLease,camera:PerspectiveCamera)=>boolean){
    try{
      const f=j.train
      if(!validFrame(f)||!f||dt<0||dt>.5||!Number.isFinite(dt)||host.parent||host.children.length||
         ![...eye.position,...eye.quaternion].every(Number.isFinite)||dynamic.length===0||
         new Set(dynamic).size!==dynamic.length||dynamic.some(x=>x.parent!==profile!.outer)){
        close();return false
      }
      const centre=findManualPassengerOwner(grant.inventory,j.direction,f.s)
      if(!centre){close();return false}
      // At a chunk seam the M300's eight bogies straddle more than the
      // centre span. Keep nearby owners together; never extend authority
      // into a fitted terminal tail just because the chassis reaches it.
      const half=M300_LENGTH/2
      const spans=grant.inventory.spans[j.direction].filter(span=>span.a<f.s+half&&span.b>f.s-half)
      const borrow=new Set<Object3D>(),all=new Set<Object3D>()
      const same=(a:readonly Object3D[],b:readonly Object3D[])=>a.length===b.length&&a.every((o,i)=>o===b[i])
      for(const span of spans){
        const own=profile!.owners(span,grant.inventory),pinned=profile!.claims.get(span)
        if(!container(profile!,own,span)||!pinned||own.platform!==pinned.platform||
           !same(own.parts,pinned.parts)||!same(own.borrow,pinned.borrow)){
          close();return false
        }
        for(const p of own.parts)all.add(p)
        for(const p of own.borrow)borrow.add(p)
      }
      const full=[...all,...dynamic]
      if(full.some((p,i)=>full.some((other,k)=>i!==k&&inside(p,other)))){close();return false}
      if(!lease){
        if(!exactOrdinaryManualLaunch(profile!.data,j,start)||(lease=stage.beginSharedMetroCab(j.clock,eye))===undefined){
          close();return false
        }
      }
      const current=lease
      if(!drawMetroInNativeStage(display,stage.scene,host,[...borrow,...dynamic],
        ()=>stage.frameSharedMetroCab(current,dt,j.clock,eye,present?camera=>{
          if(camera!==stage.camera)return false
          const receiver=profile!.arrivals.get(initial!.direction)
          if(receiver?.live?.current()&&inside(receiver.owner,stage.scene)&&!inside(receiver.owner,profile!.outer))
            presenting={owner:current,receiver,borrow:[...borrow]}
          try{return present(current,camera)}finally{presenting=undefined}
        }:undefined))){close();return false}
      return true
    }catch(error){close();throw error}
  }
  function terminalFrame(owner:MetroSurfaceLease,camera:PerspectiveCamera){
    if(!presenting||owner!==lease||owner!==presenting.owner||camera!==stage.camera||!validFrame(j.train)||
      j.train?.stop!==p!.index||!presenting.receiver.live?.current())return
    return {launch:initial!,receiver:presenting.receiver.live,seal:profile!.seal}
  }
  function promotePlatform(owner:MetroSurfaceLease,camera:PerspectiveCamera,adopt:()=>boolean){
    if(!terminalFrame(owner,camera)||!presenting||!stage.frameSharedWalk||!adopt())return false
    if(stage.game.metroSurfaceActive||stage.game.walker!==j.person||!stage.game.walking||
      stage.game.clock!==j.clock||!j.walking)return false
    platform=presenting
    lease=undefined // Completed, do not restore the old title clock.
    return true
  }
  function framePlatform(display:Pick<WebGLRenderer,'localClippingEnabled'>,dt:number,eye:PerspectiveCamera,dynamic:readonly Object3D[]){
    const state=platform,frame=stage.frameSharedWalk
    if(!state||!frame||closed||!state.receiver.live?.current()||!j.walking||stage.game.walker!==j.person||
      !inside(state.receiver.owner,stage.scene)||inside(state.receiver.owner,profile!.outer)||
      host.parent||host.children.length||dynamic.some(x=>x.parent!==profile!.outer)||
      state.borrow.some(part=>!inside(part,profile!.outer)||inside(part,stage.scene))||
      !Number.isFinite(dt)||dt<0||dt>.5){close();return false}
    const draw=[...state.borrow,...dynamic]
    if(new Set(draw).size!==draw.length||draw.some((p,i)=>draw.some((q,k)=>i!==k&&inside(p,q)))){close();return false}
    if(!drawMetroInNativeStage(display,stage.scene,host,draw,()=>frame(dt,j.clock,j.person,j.walkVelocity,eye))){
      close()
      return false
    }
    return true
  }
  function alight(eye:PerspectiveCamera){
    const f=j.train,arrival=profile!.arrivals.get(initial!.direction)
    if(!lease||eye!==stage.camera||!validFrame(f)||!f||f.stop!==p!.index||
       !arrival||!inside(arrival.owner,stage.scene)||inside(arrival.owner,profile!.outer))return false
    const contact=terminalFoot(j.route,f,p!.last.side,arrival,foot=>j.nativePlatformFoot(j.direction,p!.index,foot),eye)
    if(!contact||!arrival.handoff(lease,contact.at,eye))return false
    const {walker,clock,metroSurfaceActive,walking}=stage.game,[x,y,z]=contact.at
    if(metroSurfaceActive||!walking||!walker||clock!==j.clock||stage.camera!==eye||
       ![walker.x,walker.y,walker.z].every(Number.isFinite)||Math.hypot(walker.x-x,walker.y-y,walker.z-z)>.025){close();return false}
    closed=true;lease=undefined
    return true
  }
  return Object.freeze({frame,alight,close,terminalFrame,promotePlatform,framePlatform,
    get platform(){return !!platform},get closed(){return closed},get active(){return !!lease}})
}
