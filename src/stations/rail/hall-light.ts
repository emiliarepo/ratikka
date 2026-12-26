import {tones,windowSun} from '../../render/rainlight/shaders.js'
import {rooms,well} from '../../town/landmarks/asema/hall-plan.js'
import type {Color,MeshLambertMaterial,MeshPhongMaterial,MeshStandardMaterial,Texture} from 'three'
import type {Node} from 'three/webgpu'
import {If,abs,cameraViewMatrix,clamp,diffuseColor,dot,exp,float,floor,fract,fwidth,length,min,normalWorldGeometry,materialEmissive,max,mix,normalView,normalize,positionWorld,select,smoothstep,step,texture,uv,varying,vec2,vec3,vec4} from 'three/tsl'
import {dress} from '../../render/dress.js'
import type {Shape} from '../../render/gpu/lit.js'
import {colour,number,ownNumber,steady} from '../../render/gpu/nodes.js'
import {fromEye,turned} from '../parts/platforms/gleam.js'

export interface Room {roomTop:{value:number}}
const roof=ownNumber<Room>(m=>m.roomTop.value),up=cameraViewMatrix.mul(vec4(0,1,0,0)).xyz
// Halls of one kind share a shader.
const shapes=new Map<string,Shape>()
function shapeOf(level:number,fade:number,above:number){
  const name=level+'/'+fade+'/'+above,known=shapes.get(name)
  if(known)return known
  const shape:Shape=({directDiffuse,indirectDiffuse,directSpecular,indirectSpecular})=>{
    const room=float(1).sub(smoothstep(roof.sub(fade),roof,positionWorld.y)).toVar()
    directDiffuse.mulAssign(float(1).sub(room))
    directSpecular.mulAssign(room.oneMinus())
    indirectSpecular.mulAssign(room.oneMinus())
    indirectDiffuse.assign(mix(indirectDiffuse,diffuseColor.rgb.mul(dot(normalView,up).mul(above).add(level)),room))
  }
  shapes.set(name,shape)
  return shape
}

/**
 * Light rooms below `top` evenly. Without this an underground hall takes the
 * sun and the shadows of the trees above it. Pass a uniform to move `top` later.
 * `shape` is how much more light comes from above than from below, and
 * `shine` is what the surface mirrors on top of that.
 */
export function roomLight<M extends MeshLambertMaterial|MeshPhongMaterial|MeshStandardMaterial>(material:M,top:number|{value:number},level=.52,fade=3,shape=.2,shine?:Shape){
  const room:Room={roomTop:typeof top==='number'?{value:top}:top}
  const even=shapeOf(level,fade,shape),light:Shape=shine?parts=>{even(parts);shine(parts)}:even
  const dressed=dress(Object.assign(material,room),{},light)
  if(typeof top==='number')steady(dressed)
  return dressed
}

/** Surfaces that lamps inside a glass hall keep bright after dark. */
export function eveningLight<M extends MeshLambertMaterial>(material:M,night:ReturnType<typeof number>=number(),level=.42){
  return steady(dress(material,{emissiveNode:materialEmissive.add(diffuseColor.rgb.mul(vec3(1,.93,.8)).mul(night.mul(level)))}))
}

/** An arched window in the end wall of a hall and the rings of lamps along its middle, in the hall's own metres. */
export interface HallGloss {
  /** The way of the hall's u axis on the map, east and south. */
  axis:readonly [number,number]
  /** The picture of the floor, and metres for one repeat of it. */
  stone:Texture
  tile:number
  floor:number;middle:number;half:number;from:number;to:number
  window:{half:number;low:number;arch:number;light:Color}
  rings:{first:number;step:number;height:number}
}

/** Light entering the arched window is clipped by the actual head, sill and
 * glazing bars. Use the same projection on plaster, furnishings and stone. */
export function vaultedLight({axis,middle,floor:level,half,from,to,window,rings}:HallGloss,origin:readonly [number,number]):Shape{
  const sky=colour(window.light)
  const long=rooms.long
  return ({indirectDiffuse,directDiffuse})=>{
    const point=turned(axis,positionWorld.sub(vec3(origin[0],0,origin[1]))).toVar()
    const x=point.x.sub(middle),y=point.y,z=point.z
    const inside=smoothstep(from-1,from+.5,z).mul(smoothstep(half,half+1,abs(x)).oneMinus())
    const light=turned(axis,tones.sunDir)
    const travel=float(to).sub(z).max(0).div(max(.06,light.z))
    const hit=vec2(x,y).add(light.xy.mul(travel)).toVar()
    const top=length(vec2(hit.x,max(0,hit.y.sub(window.arch)))).sub(window.half)
    const edge=max(top,float(window.low).sub(hit.y))
    const blur=travel.mul(.005).add(.018)
    const bars=(at:Node<'float'>)=>{
      const width=fwidth(at).add(blur).min(.34)
      return smoothstep(.034,width.add(.068),abs(fract(at.add(.5)).sub(.5))).mul(.93).add(.07)
    }
    const opening=smoothstep(blur.negate(),blur,edge).oneMinus().mul(bars(hit.x.mul(8/window.half))).mul(bars(hit.y.sub(9).div(.95)))
    const sun=opening.mul(windowSun).mul(inside).mul(smoothstep(.04,.21,light.z)).mul(abs(dot(normalWorldGeometry,tones.sunDir)))
    const bay=(at:Node<'float'>,first:number,pitch:number,count:number)=>
      at.sub(clamp(floor(at.sub(first).div(pitch).add(.5)),0,count-1).mul(pitch).add(first))
    const row=bay(z,rings.first,rings.step,3)
    const ring=length(vec2(x,row)).sub(1.75).abs()
    const aisle=length(vec2(bay(point.x,long.u0+2.3,4.6,15),z.sub((long.v0+long.v1)/2)))
    const lamp=mix(aisle,ring,inside).toVar()
    const height=y.sub(mix(10.75,rings.height,inside)).abs()
    const falloff=float(22).div(lamp.pow2().mul(2.4).add(height.pow2().mul(.48)).add(7)).min(1.9)
    const wall=min(float(half).sub(abs(x)),min(z.sub(from),float(to).sub(z)))
    const skirting=smoothstep(.04,1.22,abs(wall).add(y.sub(level).abs())).mul(.7).add(.3)
    const rim=length(max(vec2(0),abs(vec2(x,z.sub((well.v0+well.v1)/2))).sub(vec2((well.u1-well.u0)/2,(well.v1-well.v0)/2))))
    const contact=skirting.mul(smoothstep(.03,.81,rim.add(y.sub(level).abs())).mul(.69).add(.31))
    const daylight=inside.mul(float(1).div(float(to).sub(z).mul(.09).add(1).max(1)).add(float(1).div(z.sub(from).mul(.18).add(1).max(1))))
    // The soffit above the arch sees progressively less of the window.
    const vault=smoothstep(window.arch-2,window.arch+6,y)
    const away=smoothstep(1,23,float(to).sub(z))
    const view=inside.mul(vault).mul(away.mul(.62).add(.18)).oneMinus()
    const diffuse=vec3(.18,.16,.17).add(sky.mul(vec3(.17,.21,.26)).mul(daylight).mul(view))
      .add(vec3(1,.72,.44).mul(falloff)).mul(contact)
    indirectDiffuse.mulAssign(diffuse)
    directDiffuse.addAssign(diffuseColor.rgb.mul(vec3(3.4,2.35,1.26)).mul(sun))
  }
}

/** A honed stone floor. It shows the window and the lamps softly, and more so far away, without another pass. */
export function stoneGloss({axis,stone,tile,floor:level,middle,half,from,to,window,rings}:HallGloss):Shape{
  const pane=colour(window.light)
  return ({directSpecular})=>{
    // Three clears the light where it is first used, so use it outside the branch.
    const shine=vec3(0).toVar()
    const spot=uv().mul(tile).sub(vec2(middle,0)).toVar(),way=varying(turned(axis,fromEye()))
    If(spot.y.greaterThan(from).and(spot.y.lessThan(to+.4)).and(abs(spot.x).lessThan(half)),()=>{
      const ray=normalize(way).toVar(),down=max(ray.y.negate(),.02).toVar()
      const mirror=down.oneMinus().pow(3).mul(.89).add(.11).mul(texture(stone,uv()).g.mul(.9).add(.55))
      const far=max(float(to).sub(spot.y),.1).toVar(),go=far.div(max(ray.z,.02)).toVar()
      const hit=vec2(spot.x.add(ray.x.mul(go)),down.mul(go).sub(window.arch-level)).toVar()
      const side:Node<'float'>=select(hit.y.greaterThan(0),length(hit),abs(hit.x))
      const edge=max(float(window.low-window.arch).sub(hit.y),side.sub(window.half)),blur=far.mul(.063).add(.28)
      const glass=smoothstep(blur.negate(),blur,edge).oneMinus().mul(step(.02,ray.z))
      const up=spot.add(ray.xz.mul(float(rings.height-level).div(down))).toVar()
      const row=clamp(floor(up.y.sub(rings.first).div(rings.step).add(.5)),0,2).mul(rings.step).add(rings.first)
      const ring=length(vec2(up.x,up.y.sub(row).mul(.6))).sub(1.75)
      const lamp=exp(ring.mul(ring).mul(-.9))
      const bars=abs(fract(hit.mul(vec2(8/window.half,1/.95)).add(.5)).sub(.5))
      const panes=smoothstep(.02,.18,bars.x.min(bars.y)).mul(.46).add(.54)
      shine.assign(mirror.mul(pane.mul(glass).mul(.085).mul(panes).add(vec3(1,.86,.62).mul(lamp).mul(1.54))))
    })
    const long=rooms.long
    If(spot.y.greaterThan(long.v0).and(spot.y.lessThan(long.v1)),()=>{
      const down=max(.03,normalize(way).y.negate())
      const reflected=spot.add(way.xz.mul(float(10.75-level).div(max(.04,way.y.negate()))))
      const bay=fract(reflected.x.add(middle-long.u0-2.3).div(4.6).add(.5)).sub(.5).mul(4.6)
      const span=reflected.y.sub((long.v0+long.v1)/2)
      const streak=exp(bay.pow2().mul(-.28).sub(span.pow2().mul(.55)))
      shine.assign(vec3(.39,.28,.16).mul(streak).mul(down.oneMinus()))
    })
    directSpecular.addAssign(shine)
  }
}
