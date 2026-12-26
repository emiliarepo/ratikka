import type {Color,MeshLambertMaterial,MeshPhongMaterial,MeshStandardMaterial,Texture} from 'three'
import type {Node} from 'three/webgpu'
import {If,abs,cameraViewMatrix,clamp,diffuseColor,dot,exp,float,floor,length,materialEmissive,max,mix,normalView,normalize,positionWorld,select,smoothstep,step,texture,uv,varying,vec2,vec3,vec4} from 'three/tsl'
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

/** A honed stone floor. It shows the window and the lamps softly, and more so far away, without another pass. */
export function stoneGloss({axis,stone,tile,floor:level,middle,half,from,to,window,rings}:HallGloss):Shape{
  const pane=colour(window.light)
  return ({directSpecular})=>{
    // Three clears the light where it is first used, so use it outside the branch.
    const shine=vec3(0).toVar()
    const spot=uv().mul(tile).sub(vec2(middle,0)).toVar(),way=varying(turned(axis,fromEye()))
    If(spot.y.greaterThan(from).and(spot.y.lessThan(to+.4)).and(abs(spot.x).lessThan(half)),()=>{
      const ray=normalize(way).toVar(),down=max(ray.y.negate(),.02).toVar()
      const mirror=down.oneMinus().pow(5).mul(.95).add(.05).mul(texture(stone,uv()).g.mul(.9).add(.55))
      const far=max(float(to).sub(spot.y),.1).toVar(),go=far.div(max(ray.z,.02)).toVar()
      const hit=vec2(spot.x.add(ray.x.mul(go)),down.mul(go).sub(window.arch-level)).toVar()
      const side:Node<'float'>=select(hit.y.greaterThan(0),length(hit),abs(hit.x))
      const edge=max(float(window.low-window.arch).sub(hit.y),side.sub(window.half)),blur=far.mul(.14).add(.5)
      const glass=smoothstep(blur.negate(),blur,edge).oneMinus().mul(step(.02,ray.z))
      const up=spot.add(ray.xz.mul(float(rings.height-level).div(down))).toVar()
      const row=clamp(floor(up.y.sub(rings.first).div(rings.step).add(.5)),0,2).mul(rings.step).add(rings.first)
      const ring=length(vec2(up.x,up.y.sub(row).mul(.6))).sub(1.75)
      const lamp=exp(ring.mul(ring).mul(-.9))
      shine.assign(mirror.mul(pane.mul(glass).mul(.8).add(vec3(1,.86,.62).mul(lamp).mul(.6))))
    })
    directSpecular.addAssign(shine)
  }
}
