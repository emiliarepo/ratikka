import type {Node} from 'three/webgpu'
import {Break,If,Loop,cameraPosition,dot,float,int,length,max,min,mix,select,smoothstep,vec2} from 'three/tsl'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
/** Metres that a pavement stands above its street. The compiled ground runs level across a kerb, so this is a picture of a step only. */
export const KERB=.11
/** Metres of stone from the crown of a sett down to its joint. */
export const SETTS=.026

/** Metres that the sight runs on along the ground for every metre that it goes down. */
export function sightline(world:V3){
  const d=world.sub(cameraPosition).toVar(),run=d.xz.div(max(d.y.negate(),.2)).toVar()
  return run.mul(min(1,float(14).div(max(length(run),.001)))).toVar()
}

/** What the edge map knows of a place: the metres to the kerb line, more than 0 on the pavement, the way there, and whether a kerb is close enough to tell. */
export interface Edge {raised:Node<'bool'>;close:Node<'bool'>;off:F;towards:V2}

/** Follow the sight down to a street with raised pavements. `look` reads the edge map. It moves `p` to the place that the eye really sees. */
export function stepUp(p:Node<'vec2'>&{assign(v:V2):void},run:V2,reach:F,chip:F,snow:F,look:(p:V2)=>Edge){
  // Snow fills the channel, so less of the stone stands out.
  const high=smoothstep(20,34,reach).oneMinus().mul(snow.mul(.6).oneMinus()).mul(KERB).toVar(),face=float(0).toVar(),rise=float(0).toVar()
  If(high.greaterThan(.001),()=>{
    const over=p.sub(run.mul(high)).toVar(),top=look(over)
    If(select(top.close,top.off.add(chip).greaterThan(0),top.raised),()=>{p.assign(over)}).Else(()=>{
      const low=look(p)
      If(low.close.and(low.off.greaterThan(0)),()=>{
        // The sight ends on the front of the stone, this far above the street.
        rise.assign(low.off.div(max(dot(run,low.towards),.05)).div(high).clamp(0,1))
        face.assign(1)
        // Unfold the front, or its grain would run down in streaks.
        p.assign(p.sub(low.towards.mul(low.off.add(rise.oneMinus().mul(high)))))
      })
    })
  })
  return {face,rise,high}
}

/** Follow the sight into a relief `deep` metres deep. `height` is 1 on top. Returns how far the place moves. */
export function carve(run:V2,deep:F,height:(shift:V2)=>F,steps:number){
  const full=run.mul(deep).toVar(),was=float(1).sub(height(vec2(0))).toVar(),before=float(0).toVar(),hit=float(1).toVar()
  Loop({start:int(1),end:int(steps),condition:'<=',type:'int'},({i}:{i:Node<'int'>})=>{
    const at=float(i).div(steps).toVar(),gap=float(1).sub(height(full.mul(at))).sub(at).toVar()
    If(gap.lessThanEqual(0),()=>{
      hit.assign(mix(before,at,was.div(max(was.sub(gap),1e-4))))
      Break()
    })
    was.assign(gap)
    before.assign(at)
  })
  return full.mul(hit)
}
