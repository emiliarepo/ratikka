import {Color,DepthTexture,FloatType,NearestFilter,Sphere,UnsignedIntType,Vector3,type BufferGeometry,type Material,type Object3D,type PerspectiveCamera,type Scene} from 'three'
import {Fn,If,abs,dot,screenCoordinate,select,step,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import type {Display} from '../gpu/display.js'
import {WAY,mirrorsStreet} from '../gpu/marks.js'
import {matrix,pair,triple} from '../gpu/nodes.js'
import {Pass,passPicture,pick,pictureNode,place,scenePicture} from '../gpu/passes.js'
import {sheet,showing} from './around.js'
import {planted,streetMet} from './met.js'
import {NEARBY,walked,wayOf} from './walked.js'

/** Metres along a ray before it may meet anything. The surface that it leaves is no obstacle. */
const LEAVE=.15
type Shaped=Object3D&{material?:Material|Material[];geometry?:BufferGeometry;boundingSphere?:Sphere|null}

/** Before the city is drawn, sends a ray from every second point of a pane or a coat near the eye through the triangles of the city, and puts what
 * they met into the sheet of mirrors. The surfaces note their rays themselves, with the shaders that draw them, so each stands exactly as it will be drawn. */
export function createWalk(display:Display,scene:Scene){
  const notes=scenePicture(1,1,{minFilter:NearestFilter,magFilter:NearestFilter,depthTexture:new DepthTexture(1,1,display.reversedDepthBuffer?FloatType:UnsignedIntType)})
  Object.assign(notes.texture.userData,{marks:2,surface:WAY})
  notes.texture.name='Rays of mirrors'
  const found=passPicture({minFilter:NearestFilter,magFilter:NearestFilter})
  const world=matrix(),eye=triple(),frustum=pair(),middle=pair(),{size}=walked,noteAt=(at:Node<'vec2'>)=>wayOf(pick(pictureNode(notes.texture),at,size).rgb.toVar())
  const aheadOf=(at:Node<'vec2'>)=>world.mul(vec4(vec3(at.mul(2).sub(1).add(middle).mul(frustum),-1),0)).xyz.normalize()
  const walk=new Pass('Mirrors, walked',Fn(()=>{
    const out=vec4(0).toVar(),way=noteAt(place)
    If(way.far.greaterThan(-.5),()=>{
      const away=way.away.normalize().toVar(),from=(at:Node<'vec2'>,far:Node<'float'>)=>eye.add(aheadOf(at).mul(far)).toVar()
      /** The ray of a texel beside this one, where that lies on the same surface. */
      const beside=(x:number,y:number)=>{
        const at=place.add(vec2(x,y).div(size)).toVar(),{away:r,far}=noteAt(at)
        return [from(at,far),r.mul(step(abs(far.sub(way.far)),way.far.mul(.05).add(.2)).mul(step(.95,dot(r,away)))).toVar()] as const
      }
      const met=streetMet(from(place,way.far).add(away.mul(LEAVE)).toVar(),away,...beside(1,0),...beside(0,1)).toVar()
      // The metres count from the surface, and those of a crown below zero.
      out.assign(vec4(met.rgb,met.w.add(select(met.w.greaterThan(0),LEAVE,select(met.w.lessThan(0),-LEAVE,0)))))
    })
    return out
  })())
  const own=new Pass('Mirrors, kept',Fn(()=>{
    const at=vec2(place.x.mul(2),place.y),left=at.x.lessThan(1)
    return select(left,pick(pictureNode(notes.texture),at,size),pick(pictureNode(found.texture),vec2(at.x.sub(1),at.y),size))
  })())
  const ball=new Sphere(),from=new Vector3(),before=new Color()
  const near=(object:Object3D)=>{
    const {material,geometry,boundingSphere}=object as Shaped
    if(!material||!geometry||!mirrorsStreet(material))return false
    const round=boundingSphere??geometry.boundingSphere
    return !round||ball.copy(round).applyMatrix4(object.matrixWorld).distanceToPoint(from)<NEARBY
  }
  return {
    /** With the camera that is about to draw the city at `w` by `h`. Says whether it has drawn the scene for it. */
    draw(camera:PerspectiveCamera,w:number,h:number){
      walked.live.value=0
      if(!planted.value||!showing.value)return false
      const {x,y}=size.value,{shadowMap,autoClear}=display,{autoUpdate,needsUpdate}=shadowMap,alpha=display.getClearAlpha(),{background}=scene,e=camera.projectionMatrix.elements
      if(notes.width!==x||notes.height!==y){
        notes.setSize(x,y)
        found.setSize(x,y)
      }
      camera.updateMatrixWorld()
      from.setFromMatrixPosition(camera.matrixWorld)
      display.getClearColor(before)
      try{
        shadowMap.autoUpdate=shadowMap.needsUpdate=false
        scene.background=null
        display.setClearColor(0,0)
        display.autoClear=true
        display.setRenderTarget(notes)
        display.withKeep(near,()=>display.render(scene,camera),undefined,NEARBY)
        world.value.copy(camera.matrixWorld)
        eye.value.copy(from)
        frustum.value.set(1/e[0],1/e[5])
        middle.value.set(e[8],e[9])
        walk.draw(display,found)
        display.autoClear=false
        sheet.viewport.set(0,walked.row.value,2*x,y)
        own.draw(display,sheet)
        walked.share.value.set(x/w,y/h)
        walked.live.value=1
        return true
      }finally{
        scene.background=background
        display.setClearColor(before,alpha)
        Object.assign(display,{autoClear})
        Object.assign(shadowMap,{autoUpdate,needsUpdate})
      }
    },
    /** Pictures through any other lens have no use for what was found. */
    done(){walked.live.value=0},
    release(){walked.live.value=0;notes.dispose();found.dispose()},
    dispose(){walked.live.value=0;notes.dispose();found.dispose();walk.dispose();own.dispose()}
  }
}
