import {Vector3,type PerspectiveCamera} from 'three'
import type {Node,TextureNode,VarNode} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,bool,cameraPosition,distance,dot,float,int,ivec2,length,log2,max,min,mix,select,smoothstep,step,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {matrix,number,pair,triple} from '../gpu/nodes.js'
import {mirrored,rebuilt} from '../gpu/beyond.js'
import {Pass,look,place} from '../gpu/passes.js'
import {initialLevel} from '../levels.js'
import type {Space} from '../optics/space.js'
import {streakAt} from './streaks.js'
import {LAST,around,lightAround,lookAround,sheet,showing,smooth} from './around.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** Metres after which a ray can only meet the sky. */
const SKY=180

/** The picture before this one, in the sheet below the views. Only the eye it was made for, `viewer`, may look into it. */
export const last={clip:matrix(),viewer:triple(),size:pair(1,1),
  /** How wide a texel is one metre away. */
  texel:number(1),live:number()}
/** Where a place in that picture, counted from its lower left corner, lies in the sheet. */
const inSheet=(uv:V2)=>vec2(uv.x,uv.y.oneMinus()).mul(last.size).clamp(vec2(.5),last.size.sub(.5)).add(vec2(0,LAST))

/** Keeps each picture for the mirrors of the next: its light, and one over the metres along the view. */
export function createLast(space:Space,camera:PerspectiveCamera){
  const keep=new Pass('Picture for mirrors',vec4(look(space.image,place).rgb.max(0),space.rangeAt(place).reciprocal())),from=new Vector3()
  last.viewer.value=camera.position
  return {
    /** After a jump the picture shows another place. */
    check(){if(from.distanceToSquared(camera.position)>9)last.live.value=0},
    draw(display:Display){
      if(!showing.value)return
      const {x,y}=last.size.value,{autoClear}=display
      sheet.viewport.set(0,LAST,x,y)
      display.autoClear=false
      try{keep.draw(display,sheet)}
      finally{display.autoClear=autoClear}
      last.clip.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      last.texel.value=2*space.frustum.value.y/y
      from.copy(camera.position)
      last.live.value=1
    },
    reset(){last.live.value=0},
    dispose(){last.live.value=0;keep.dispose()}
  }
}

/** What a ray meets on its way back to the eye turns its far side to the mirror. No picture of the eye holds that. `along` is the part of the
 * ray that leads away from the eye. */
const trusted=(along:F)=>smoothstep(-.3,.02,along).mul(last.live).mul(step(distance(last.viewer,cameraPosition),.01))
/** The same place in the last picture, where that holds it: where it lies there, the metres to it, and how far it is to be believed. */
const inLast=(map:TextureNode)=>Fn(([p,r,far]:[V3,V3,F])=>{
  const t=far.toVar(),a=last.clip.mul(vec4(p,1)).toVar(),way=last.clip.mul(vec4(r,0)).toVar()
  const at=()=>{const c=a.add(way.mul(t)).toVar();return {uv:c.xy.div(max(c.w,.05)).mul(.5).add(.5).toVar(),away:c.w}}
  // The views show the way, and this picture has the finer grain.
  Loop(2,()=>{
    const {uv,away}=at(),seen=smooth(map,inSheet(uv)).a
    If(away.greaterThan(.2),()=>{t.assign(mix(t,dot(p.add(r.mul(t)).sub(last.viewer).div(away.mul(seen).max(1e-4)).add(last.viewer).sub(p),r),.85).clamp(t.mul(.7),t.mul(1.4)))})
  })
  const {uv,away}=at(),edge=min(uv,uv.oneMinus()).toVar(),off=abs(min(away,SKY).sub(smooth(map,inSheet(uv)).a.max(1/SKY).reciprocal())).toVar(),loose=away.mul(.02).add(.06)
  return vec4(uv,t,smoothstep(0,.05,min(edge.x,edge.y)).mul(trusted(way.w)).mul(step(.25,away)).mul(smoothstep(loose,loose.mul(2),off).oneMinus()))
})

const nearest=(map:TextureNode,at:V2)=>map.load(ivec2(at)) as unknown as Node<'vec4'>
/** Between two texels of one surface the distance runs evenly. Across an edge the nearer texel counts, as nothing hangs in between. */
const nearness=(map:TextureNode,at:V2)=>{
  const own=nearest(map,at).a.toVar(),blended=smooth(map,at).a
  return select(abs(blended.sub(own)).lessThan(own.mul(.1)),blended,own)
}
/** Whether the four texels here belong to one surface. A ray that passes behind an outline would hit its last texel here and there. */
const whole=(map:TextureNode,at:V2,away:F)=>{
  const own=nearest(map,at).a.toVar()
  return abs(smooth(map,at,1).a.sub(own)).lessThan(own.mul(away.mul(.002).add(.12)))
}
/** Metres to the eye within which a pane also shows people, signs and posts that stand before it. The walk to them is `WALK` metres long,
 * with a step for every `STRIDE` texels, as a leg is not much wider. */
const NEAR=26,WALK=10,STRIDE=20,STEPS=64
/** Walk along `r` through the last picture to what stands close before the mirror. Gives the same as `inLast`. */
const walkLast=(map:TextureNode)=>Fn(([p,r]:[V3,V3])=>{
  const out=vec4(0).toVar(),a=last.clip.mul(vec4(p,1)).toVar(),way=last.clip.mul(vec4(r,0)).toVar(),trust=trusted(way.w).toVar()
  If(trust.greaterThan(0).and(a.w.greaterThan(.25)),()=>{
    const reach=select(way.w.lessThan(0),a.w.sub(.2).div(way.w.negate().max(1e-4)),WALK).min(WALK).toVar(),b=a.add(way.mul(reach)).toVar()
    const from=a.xy.div(a.w).toVar(),run=b.xy.div(b.w).sub(from).toVar(),side=step(vec2(0),run).mul(2).sub(1).toVar()
    // Straight lines stay straight in a picture, and one over the distance grows evenly along them.
    const room=side.sub(from).div(abs(run).max(1e-5).mul(side)).toVar(),end=min(1,min(room.x,room.y)).toVar()
    const near=a.w.reciprocal().toVar(),far=b.w.reciprocal().toVar()
    const at=(s:F)=>inSheet(from.add(run.mul(s)).mul(.5).add(.5)),away=(s:F)=>mix(near,far,s).reciprocal()
    const before=float(0).toVar(),was=float(-1).toVar(),here=float(0).toVar(),texels=length(run.mul(last.size)).mul(.5).max(3).toVar()
    const least=float(3).div(texels),steps=texels.mul(end).div(STRIDE).ceil().clamp(4,STEPS).toVar()
    Loop(STEPS,({i}:{i:Node<'int'>})=>{
      If(float(i).greaterThanEqual(steps),()=>{Break()})
      here.assign(float(i.add(int(1))).div(steps).mul(end))
      // -1 in front of all that is seen there, and 1 behind something.
      const now=select(away(here).mul(smooth(map,at(here)).a).lessThan(1),-1,1).toVar()
      If(now.mul(was).lessThan(0),()=>{
        const lo=before.toVar(),hi=here.toVar()
        Loop(6,()=>{
          const mid=lo.add(hi).mul(.5).toVar()
          If(away(mid).mul(nearness(map,at(mid).toVar())).sub(1).mul(now).greaterThan(0),()=>{hi.assign(mid)}).Else(()=>{lo.assign(mid)})
        })
        // Behind an edge the ray goes on until it meets something else, or comes out through the back of the same thing.
        const back=select(now.lessThan(0),lo,hi).toVar(),spot=at(back).toVar(),off=abs(away(back).sub(nearness(map,spot).reciprocal()))
        If(back.greaterThan(least).and(off.lessThan(away(hi).sub(away(lo)).abs().mul(2).add(away(back).mul(.012)).add(now.mul(.02)).add(.05))).and(whole(map,spot,away(back))),()=>{
          const uv=from.add(run.mul(back)).mul(.5).add(.5).toVar(),edge=min(uv,uv.oneMinus()).toVar()
          out.assign(vec4(uv,away(back).sub(a.w).div(select(abs(way.w).lessThan(1e-3),1e-3,way.w)).abs().min(WALK),smoothstep(0,.05,min(edge.x,edge.y)).mul(trust)))
          Break()
        })
      })
      was.assign(now)
      before.assign(here)
    })
  })
  return out
})

/** What a mirror at `p` shows along `r`. `light` gives its light, spread over `wide` metres for each metre on the way: from the last picture of
 * the eye, where that holds the place, and else from the views around it. `streak` is what rough wet stone makes of it.
 * Only `glass` close by takes the walk that finds thin things. */
export function streetMirrors(map:TextureNode,glass=true){
  const looked=lookAround(map),kept=inLast(map),walked=walkLast(map)
  return (p:V3,r:V3,smeared:Node<'bool'>=bool(false))=>{
    const found=looked(p,r,smeared).toVar(),t=found.x,q=p.add(r.mul(t)).toVar()
    return {light(wide?:F):V3{
      const hit=vec4(0).toVar(),close=smoothstep(NEAR*.8,NEAR,distance(cameraPosition,p)).oneMinus()
      if(glass)If(close.greaterThan(0),()=>{hit.assign(walked(p,r).mul(vec4(1,1,1,close)))})
      If(hit.w.lessThan(.5),()=>{hit.assign(kept(p,r,t))})
      if(rebuilt)mirrored.assign(select(hit.w.lessThan(.5),t,hit.z))
      const at=inSheet(hit.xy).toVar(),blur=wide&&log2(max(1,wide.mul(hit.z).mul(smooth(map,at).a).div(last.texel)))
      return mix(lightAround(map,q,p,found.y,wide),smooth(map,at,blur).rgb,hit.w)
    },
    streak:(tall:F):V3=>streakAt(map,q,p,tall)}
  }
}
/** Only while `showing` is above 0. */
export const streetMirror=streetMirrors(around)
/** What truly stands along `r`, on Ultra and where `near` holds, and elsewhere what `plain` makes of it. No phone draws the views, so none
 * compiles the way through them. */
export function trueMirror(near:Node<'bool'>,p:V3,r:V3,plain:()=>V3):VarNode<'vec3',V3>{
  if(initialLevel.compact)return plain().toVar()
  const image=vec3(0).toVar()
  If(showing.greaterThan(0).and(near),()=>{image.assign(streetMirror(p,r).light())}).Else(()=>{
    if(rebuilt)mirrored.assign(20)
    image.assign(plain())
  })
  return image
}
