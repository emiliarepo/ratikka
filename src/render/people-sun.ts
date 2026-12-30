import {DirectionalLight,MathUtils,Vector3,type Camera,type Mesh,type Object3D,type RenderTarget,type Scene} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,dot,float,length,min,mix,normalWorldGeometry,positionWorld,smoothstep,vec3,vec4} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {matrix,number,triple} from './gpu/nodes.js'
import {lightMap,passes,pictureNode} from './gpu/passes.js'
import {streetSun} from './rainlight/shaders.js'
import {portraitSun} from './levels.js'

/** One patch of the street in front of the eye, shared by all the close bodies.
 * A person on its boundary still casts on somebody inside. */
const pages=new Map<Mesh,(centre:Vector3)=>boolean>()
export function portraitPage(mesh:Mesh,near:(centre:Vector3)=>boolean){
  pages.set(mesh,near)
  return ()=>pages.delete(mesh)
}

function uniforms(){
  const map=pictureNode(lightMap({}).depthTexture)
  map.mergeable=false
  return {map,clip:matrix(),strength:number(),direction:triple(),eye:triple()}
}
let patch:ReturnType<typeof uniforms>|undefined

/** What the map leaves of the `sun` at a place, looked up over `radius` metres. It fades along all six faces of the map and before the
 * detailed body changes. */
function left(place:Node<'vec3'>,n:Node<'vec3'>,radius:Node<'float'>,sun:Node<'float'>){
  const {map,clip,direction,eye}=patch??=uniforms()
  return Fn(()=>{
    const share=float(1).toVar(),near=sun.mul(smoothstep(2.4,3.5,length(place.sub(eye))).oneMinus()).toVar()
    If(near.greaterThan(0),()=>{
      const lift=mix(.004,.001,smoothstep(0,.66,dot(n,direction)))
      const at=clip.mul(vec4(place.add(n.mul(lift)).add(direction.mul(.0004)),1)).xyz.toVar()
      const rim=min(at,at.oneMinus()),edge=min(min(rim.x,rim.y),rim.z).toVar()
      If(edge.greaterThan(0),()=>{
        const wide=radius.div(portraitSun.width).toVar()
        let lit:Node<'float'>=float(0)
        for(let i=0;i<9;i++){
          const a=i*2.399963,r=Math.sqrt(i/9)
          lit=lit.add(passes(map,at.add(vec3(Math.cos(a)*r,Math.sin(a)*r,0).mul(wide))))
        }
        share.assign(mix(1,lit.div(9),smoothstep(0,.12,edge).mul(near)))
      })
    })
    return share
  })()
}

/** Only the direct light left by the buildings and trees can be intercepted. */
export function personSun(skin:Node<'float'>,direct:Node<'float'>){
  const {strength}=patch??=uniforms()
  // A little light crosses the edge of a shadow inside the skin.
  return left(positionWorld,normalWorldGeometry,mix(.003,.005,skin),strength.mul(smoothstep(.03,.35,direct)))
}
/** The share of the sun that the close bodies let through to a place in the finished picture. */
export function closeSun(place:Node<'vec3'>,n:Node<'vec3'>){
  const {strength}=patch??=uniforms()
  return left(place,n,float(.005),strength)
}

export const directSun=(day:number)=>.92*MathUtils.smoothstep(day,.23,.78)

export function createPeopleSun(display:Display){
  const light=new DirectionalLight(),{shadow}=light,{camera}=shadow,centre=light.target.position
  const {map,clip,strength,direction,eye}=patch??=uniforms()
  const casters:Mesh[]=[],riders:Mesh[]=[]
  let target:RenderTarget|undefined
  const half=portraitSun.width/2
  Object.assign(camera,{left:-half,right:half,top:half,bottom:-half,near:.5,far:6.5})
  display.adopt(camera)
  camera.updateProjectionMatrix()
  let day=0
  return {
    prepare(view:Camera,fill:number){
      day=directSun(fill)
      if(!day)strength.value=0
      eye.value.setFromMatrixPosition(view.matrixWorld)
      view.getWorldDirection(centre).multiplyScalar(1.65).add(eye.value)
    },
    draw(source:DirectionalLight,world:Scene,scene:Scene,like:RenderTarget){
      strength.value=0
      if(!day)return
      casters.length=riders.length=0
      for(const [mesh,near] of pages){
        if(!mesh.visible||!near(centre))continue
        let root:Object3D=mesh
        while(root.parent&&root.visible)root=root.parent
        if(root===world)casters.push(mesh)
      }
      if(!casters.length)return
      if(!target){
        target=like.clone()
        target.setSize(portraitSun.size,portraitSun.size)
        map.value=target.depthTexture!
        streetSun.edition.value++
        display.rebind()
      }
      const dir=direction.value.setFromMatrixPosition(source.matrixWorld).sub(light.position.setFromMatrixPosition(source.target.matrixWorld)).normalize()
      light.position.copy(centre).addScaledVector(dir,3.5)
      light.target.updateMatrixWorld()
      light.updateMatrixWorld()
      shadow.updateMatrices(light)
      clip.value.copy(shadow.matrix)
      const {children}=scene,{autoClear}=display
      scene.children=casters
      display.autoClear=true
      display.setRenderTarget(target)
      // Passengers inside a vehicle sit out the coarse street map.
      for(const mesh of casters)if(!mesh.castShadow){riders.push(mesh);mesh.castShadow=true}
      try{
        display.render(scene,camera)
        strength.value=day
      }finally{
        for(const mesh of riders)mesh.castShadow=false
        scene.children=children
        display.autoClear=autoClear
      }
    },
  }
}
