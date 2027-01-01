import {Vector3,type PerspectiveCamera} from 'three'
import type {Node,TextureNode,VarNode} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,cameraPosition,distance,dot,exp,float,log2,max,min,mix,smoothstep,step,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {matrix,number,pair,triple} from '../gpu/nodes.js'
import {Pass,look,place} from '../gpu/passes.js'
import {askedWays,mirroring} from '../gpu/marks.js'
import {initialLevel} from '../levels.js'
import type {Space} from '../optics/space.js'
import {withYou} from './yourself.js'
import {LAST,around,coatAround,glassAround,lightAround,lookAround,softAround,sheet,showing,smooth,viewsShown} from './around.js'
import {ROUND,noteWay,walkedAt} from './walked.js'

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

/** What still water at `p` shows along `r`, spread over `wide` metres for each metre on the way: from the last picture of the eye, where that
 * holds the place, and else from the views around it. */
export function groundMirrors(map:TextureNode){
  const looked=lookAround(map),kept=inLast(map)
  return (p:V3,r:V3,wide:F):V3=>{
    const found=looked(p,r).toVar(),t=found.x,q=p.add(r.mul(t)).toVar(),hit=kept(p,r,t).toVar(),at=inSheet(hit.xy).toVar()
    const blur=log2(max(1,wide.mul(hit.z).mul(smooth(map,at).a).div(last.texel)))
    return mix(lightAround(map,q,p,found.y,wide),smooth(map,at,blur).rgb,hit.w)
  }
}
/** Metres above the ground after which wet stone shows a third as much of a shape, metres to the last place where one is looked for, and the steps
 * there. Seen along the ground the way to the doors of a car is ten metres long, so the way itself says little. */
const CLEAR=1.1,NEXT=24,STEPS=12
/** What stands close behind wet stone at `p`, as its mirror shows it along `r`, and in alpha how much of its shape is left. The grain of the stone spreads
 * it more with each metre, so a car stands clear on its tyres and its roof dissolves. The views around the eye are some pictures old, and a car has
 * driven on since. So this walks through the last picture alone. */
export const nearMirrors=(map:TextureNode)=>Fn(([p,r,wide]:[V3,V3,F])=>{
  const from=last.clip.mul(vec4(p,1)).toVar(),way=last.clip.mul(vec4(r,0)).toVar(),out=vec4(0).toVar(),before=float(0).toVar(),live=trusted(way.w).toVar()
  /** How many metres behind what the eye sees the ray is there. */
  const look=(t:F)=>{
    const c=from.add(way.mul(t)).toVar(),uv=c.xy.div(max(c.w,.05)).mul(.5).add(.5).toVar(),seen=smooth(map,inSheet(uv)).a.max(1/SKY).toVar()
    return {uv,seen,behind:c.w.sub(seen.reciprocal()).toVar()}
  }
  If(live.greaterThan(0),()=>{Loop(STEPS,({i}:{i:Node<'int'>})=>{
    const part=float(i).add(1).div(STEPS).toVar(),t=part.mul(part).mul(.6).add(part.mul(.4)).mul(NEXT).toVar(),{behind}=look(t)
    If(behind.greaterThan(.03).and(behind.lessThan(t.sub(before).add(1.2))),()=>{
      const lo=before.toVar(),hi=t.toVar()
      Loop(4,()=>{
        const mid=lo.add(hi).mul(.5).toVar()
        If(look(mid).behind.greaterThan(.03),()=>{hi.assign(mid)}).Else(()=>{lo.assign(mid)})
      })
      const {uv,seen,behind:off}=look(hi),edge=min(uv,uv.oneMinus()).toVar(),blur=log2(max(1,wide.mul(hi).mul(seen).div(last.texel)))
      out.assign(vec4(smooth(map,inSheet(uv),blur).rgb,exp(hi.mul(r.y).div(-CLEAR)).mul(live).mul(smoothstep(0,.05,min(edge.x,edge.y))).mul(smoothstep(.4,1,off).oneMinus()).mul(smoothstep(NEXT*.7,NEXT,hi).oneMinus())))
      Break()
    })
    before.assign(t)
  })})
  return out
})
/** Metres to the eye within which a pane also shows what stands close before it. */
const NEAR=26
// When surfaces of the city read its triangles themselves (`streetMet`), an NVIDIA card stopped in the middle of a ride and the page was lost. Only a
// pass of its own may read them, `walk.ts`, and surfaces look up what that has found.
const met=walkedAt(around),glass=glassAround(around),glassMet=glassAround(around,met)
/** What `image` makes of the street along `r`. In the picture of all rays it is only noted, and costs nothing. */
const noted=(p:V3,r:V3,image:()=>V3):V3=>{
  if(initialLevel.passes<3)return image()
  const out=vec3(0).toVar()
  If(askedWays,()=>{noteWay(p,r)}).Else(()=>{out.assign(image())})
  return out
}
/** What the walk found for a coat, or else what `plain` makes of it. `turning` is half the turn of the rays within a pixel. A round edge far away shows
 * a whole street in each, and a single ray would pick one bright window or none, so the soft views answer there. */
const coated=(p:V3,r:V3,wide:F,turning:F|undefined,plain:()=>V3):V3=>{
  if(initialLevel.passes<3)return plain()
  return noted(p,r,()=>{
    const street=met(p,r,wide).toVar(),image=vec3(0).toVar()
    if(turning)street.w.mulAssign(smoothstep(ROUND/3,ROUND,turning).oneMinus())
    If(street.w.lessThan(1),()=>{image.assign(plain())})
    return mix(image,street.rgb,street.w)
  })
}
/** What a pane at `p` shows along `r`, and what paint does. Only while `showing` is above 0. */
export const glassMirror=(p:V3,r:V3,wide?:F):V3=>noted(p,r,()=>(initialLevel.passes===3?glassMet:glass)(p,r,smoothstep(NEAR*.8,NEAR,distance(cameraPosition,p)).oneMinus().toVar(),wide))
const oldPaint=coatAround(around)
export const paintMirror=(p:V3,r:V3,wide:F,turning?:F):V3=>coated(p,r,wide.add(SOFT),turning,()=>oldPaint(p,r,wide))
/** Metres that paint spreads a mirror for each metre on the way, beside what its dirt does. */
const SOFT=.006
/** Metres to the eye within which lacquer needs smooth edges. */
const CLOSE=9
const coat=lookAround(around)
/** What new lacquer at `p` shows along `r`: the street itself, a little soft. It takes the looks of a pane without the search for people and posts
 * before it and without its smooth texels, as those cost twice as much and a coat hides them. Where nobody knows what it sees, it is as soft as old paint. */
export const lacquerMirror=(p:V3,r:V3,wide:F,turning?:F):V3=>coated(p,r,wide,turning,()=>{
  const found=coat(p,r).toVar(),image=vec3(0).toVar(),lost=smoothstep(.02,.09,found.y).toVar()
  // Within some metres of the eye a texel covers many pixels, and slanted edges would come in stairs.
  If(lost.lessThan(1),()=>{
    const there=p.add(r.mul(found.x)).toVar()
    If(distance(cameraPosition,p).lessThan(CLOSE),()=>{image.assign(softAround(around,there,p,found.y,wide))}).Else(()=>{image.assign(lightAround(around,there,p,found.y,wide))})
  })
  If(lost.greaterThan(0),()=>{image.assign(mix(image,oldPaint(p,r,wide.max(.02)),lost))})
  return image
})
/** What truly stands along `r`, on Ultra and where `near` holds, and elsewhere what `plain` makes of it. No phone draws the views, so none
 * compiles the way through them. */
export function trueMirror(near:Node<'bool'>,p:V3,r:V3,plain:()=>V3):VarNode<'vec3',V3>{
  if(initialLevel.compact)return plain().toVar()
  const image=vec3(0).toVar()
  If(viewsShown.greaterThan(0).and(near),()=>{image.assign(withYou(glassMirror(p,r),p,r,distance(cameraPosition,p).toVar(),last.texel))}).Else(()=>{image.assign(plain())})
  image.mulAssign(mirroring)
  return image
}
