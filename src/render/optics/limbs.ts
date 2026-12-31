import {Frustum,Matrix4,Scene,Sphere,Vector3,type Mesh,type Object3D,type PerspectiveCamera} from 'three'
import type {Node} from 'three/webgpu'
import {modelViewMatrix,select,length,varyingProperty,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {number} from '../gpu/nodes.js'
import {numberPicture,pictureNode} from '../gpu/passes.js'
import {frustumOf} from '../depth.js'
import {inScene} from './later.js'

type V3=Node<'vec3'>
/** Metres within which it is worth it, as for the boxes of people. */
const REACH=22
/** The eye that asks. */
export interface Asking {
  /** How many points of the picture a thing moves that goes this far at this place, or 0 where nobody sees it. */
  points(at:Vector3,radius:number,metres:number):number}
/** Things that move in themselves: the limbs of a crowd, the wheels of the traffic. `ready` picks what moves by more than a point of the picture,
 * nearest first and never more than a fixed number, and gives the meshes that draw it. `passed` is called after each picture. */
export interface Mover {from:Object3D;ready(eye:Asking):readonly Mesh[];passed():void}
const all=new Set<Mover>()
/** The table of moving boxes knows how a person or a car goes, and not how a leg swings or a wheel turns: legs were drawn double.
 * So these are drawn once more, with how far each point lies from where it was. */
export function movesItself(mover:Mover){
  all.add(mover)
  return ()=>{all.delete(mover)}
}
/** No limb goes further between two pictures. Beyond, somebody else has taken its place. */
const STRIDE=1
const way=varyingProperty('vec4','limbWay')
/** For the vertices: note the way from `was` to `now`, seen from the eye. */
export function strode(now:V3,was:V3){
  way.assign(vec4(modelViewMatrix.mul(vec4(was.sub(now),0)).xyz,modelViewMatrix.mul(vec4(now,1)).z.negate()))
  return now
}
/** Its colour: that way, and the metres to the point. */
export const itsWay=()=>vec4(way.xyz,select(length(way.xyz).lessThan(STRIDE),way.w,0))

export interface Limbs {map:ReturnType<typeof pictureNode>;/** 1 when something near moves in itself. */some:Node<'float'>}
/** Draws them at the size of the city, with the same turned lens. */
export function createLimbs(){
  const picture=numberPicture({depthBuffer:true}),scene=new Scene(),some=number(),map=pictureNode(picture.texture)
  const view=new Frustum(),clip=new Matrix4(),ball=new Sphere(),eye=new Vector3()
  scene.matrixWorldAutoUpdate=false
  return {
    map,some,
    draw(display:Display,city:Scene,camera:PerspectiveCamera){
      eye.setFromMatrixPosition(camera.matrixWorld)
      frustumOf(view,clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera)
      const size=picture.height/2*camera.projectionMatrix.elements[5]
      const points=(at:Vector3,radius:number,metres:number)=>{
        const away=at.distanceTo(eye)
        return away<REACH&&view.intersectsSphere(ball.set(at,radius))?metres*size/Math.max(away,.3):0
      }
      scene.children.length=0
      for(const mover of all)if(inScene(mover.from,city))for(const mesh of mover.ready({points})){
        mesh.parent=scene
        scene.children.push(mesh)
      }
      some.value=scene.children.length?1:0
      if(scene.children.length){
        const alpha=display.getClearAlpha()
        display.setClearAlpha(0)
        display.setRenderTarget(picture)
        try{display.unhurried(()=>{display.render(scene,camera)})}
        finally{display.setClearAlpha(alpha)}
      }
      for(const {passed} of all)passed()
    },
    resize(w:number,h:number){picture.setSize(w,h)},
    dispose(){picture.dispose()}
  }
}
