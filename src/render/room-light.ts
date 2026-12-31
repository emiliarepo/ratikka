import type {MeshLambertMaterial,MeshPhongMaterial,MeshStandardMaterial} from 'three'
import {attribute,cameraViewMatrix,diffuseColor,dot,float,materialEmissive,mix,normalView,output,positionWorld,smoothstep,vec3,vec4} from 'three/tsl'
import {dress} from './dress.js'
import type {Shape} from './gpu/lit.js'
import {number,ownNumber,steady} from './gpu/nodes.js'
import {initialLevel} from './levels.js'
import {PLAIN,tracedRooms,withRoom} from './optics/rooms.js'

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

/** What the lamps leave on each corner, for a room whose light is traced. See `lampsOn` in stations/rail/hall-kit.ts. */
export const LAMPLIGHT='lamplight'
const plain=new Map<Shape,Shape>()
/** The same guess, which gives way to traced light. The light pass then knows how much falls on the paint. */
function giving(guess:Shape,baked:boolean){
  const known=plain.get(guess)
  if(known)return known
  const shape:Shape=light=>{
    guess(light)
    if(baked)light.indirectDiffuse.mulAssign(attribute<'vec3'>(LAMPLIGHT,'vec3'))
    light.indirectDiffuse.assign(mix(light.indirectDiffuse,diffuseColor.rgb.mul(PLAIN),tracedRooms))
  }
  plain.set(guess,shape)
  return shape
}

/**
 * Light rooms below `top` evenly. Without this an underground hall takes the
 * sun and the shadows of the trees above it. Pass a uniform to move `top` later.
 * `shape` is how much more light comes from above than from below, and
 * `shine` is what the surface mirrors on top of that. In a `traced` room Ultra finds the light itself, with lamps that are `baked` into the corners until then.
 */
export function roomLight<M extends MeshLambertMaterial|MeshPhongMaterial|MeshStandardMaterial>(material:M,top:number|{value:number},level=.52,fade=3,shape=.2,shine?:Shape,traced:false|'traced'|'baked'=false){
  const room:Room={roomTop:typeof top==='number'?{value:top}:top}
  const even=shapeOf(level,fade,shape),guess:Shape=shine?parts=>{even(parts);shine(parts)}:even,found=traced&&initialLevel.passes===3
  const dressed=dress(Object.assign(material,room),found?{outputNode:withRoom(output)}:{},found?giving(guess,traced==='baked'):guess)
  if(typeof top==='number')steady(dressed)
  return dressed
}

/** Surfaces that lamps inside a glass hall keep bright after dark. */
export function eveningLight<M extends MeshLambertMaterial>(material:M,night:ReturnType<typeof number>=number(),level=.42){
  return steady(dress(material,{emissiveNode:materialEmissive.add(diffuseColor.rgb.mul(vec3(1,.93,.8)).mul(night.mul(level)))}))
}
