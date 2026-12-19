import type {Group,Object3D,Scene,WebGLRenderer} from 'three'
import {manualPassengerProofSpan,resolveManualCommonRail,type ManualSpanInventory} from './manual-span-inventory.js'
import {drawMetroInNativeStage} from './native-stage-frame.js'

type Mode='keep-original'|'borrow-compiled'
type Art={key:string;object:Object3D;placement:Mode}
type DrawContext={
  inventory:ManualSpanInventory;dir:0|1;s:number
  stage:Scene;outerWorld:Scene;host:Group;cityLandmarks:Group;compiledBore:object
  rail:Art;platform?:Art;vehicles:readonly Object3D[];stageActors:readonly Object3D[]
}
function descendant(part:Object3D,ancestor:Object3D){
  for(let p:Object3D|null=part;p;p=p.parent)if(p===ancestor)return true
  return false
}
/** Inactive composition smoke for the exact *passenger-proven* Central/Kala
 * interval. This grants neither cab access nor wider clearance. The caller
 * must use actual compiled asset references and its independent Stage lease.
 * Do not borrow an existing Stage room/rail, hide original street actors
 * or render a fallback scene if material ownership is not verified. */
export function drawManualSpanInNativeStage(display:Pick<WebGLRenderer,'localClippingEnabled'>,q:DrawContext,
  frame:()=>boolean){
  const {inventory,dir,s,stage,outerWorld,host,rail,platform,vehicles,stageActors}=q
  const span=manualPassengerProofSpan(inventory,dir,s)
  if(!span||host.parent||host.children.length||outerWorld===stage||!vehicles.length||!stageActors.length||
     rail.key!==span.key||rail.placement!==(span.rail==='bore'?'borrow-compiled':'keep-original')||
     (!!platform)!==!!span.platform)return false
  if(span.rail==='bore'){
    const compiled=resolveManualCommonRail({...q,compiled:q.compiledBore})
    if(compiled?.kind!=='borrow-western-bore'||compiled.parts[0]!==rail.object)return false
  }
  if(platform&&(platform.key!==span.platform||platform.placement!==(span.platform==='1000107'?'keep-original':'borrow-compiled')))return false
  const fixed=platform?[rail,platform]:[rail]
  const correct=fixed.every(o=>o.placement==='keep-original'?descendant(o.object,stage):
    descendant(o.object,outerWorld)&&!descendant(o.object,stage))
  if(!correct||stageActors.some(a=>!a.visible||!descendant(a,stage))||
     vehicles.some(v=>!descendant(v,outerWorld)||descendant(v,stage)))return false
  const parts=[...fixed.map(f=>f.object),...vehicles,...stageActors]
  if(parts.some((obj,i)=>parts.some((other,k)=>i!==k&&descendant(obj,other))))return false
  const borrowed=[...fixed.filter(a=>a.placement==='borrow-compiled').map(a=>a.object),...vehicles]
  return drawMetroInNativeStage(display,stage,host,borrowed,frame)
}
