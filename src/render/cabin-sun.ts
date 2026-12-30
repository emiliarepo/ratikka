import {DirectionalLight,Material,Matrix4,Mesh,Vector3,type Object3D,type RenderTarget,type Scene} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,cos,dot,float,interleavedGradientNoise,ivec2,max,min,mix,screenCoordinate,select,sin,smoothstep,step,vec2,vec4} from 'three/tsl'
import type {Display} from './gpu/display.js'
import {matrix,number,triple} from './gpu/nodes.js'
import {lightMap,passes,pictureNode} from './gpu/passes.js'
import {streetSun,tones} from './rainlight/shaders.js'

type V3=Node<'vec3'>

/** The car that the eye sits in: the part of it around the eye, half its width and its height in metres, and who rides in it. */
export interface Cabin {car:Object3D;body:Object3D;half:number;height:number;eye:Vector3;riders:Object3D;/** What swings or rolls in it. */loose?:readonly Object3D[]}

/** Points of the map along the car and across it, and metres of the car on both sides of the eye. */
const WIDE=4096,HIGH=1024,AROUND=10
/** Metres of soft edge for each metre from what throws the shadow: half the width of the sun. */
const DISC=.00465
/** Metres that a lit face is lifted off itself, and one that the sun only grazes. A round edge is made of flat strips, which would
 * shade each other in a row of teeth. */
const LIFT=.007,GRAZED=.024
/** The narrowest soft edge in metres to each side. Below the width of a point, the slanting edge of a seat shows the steps of the map. */
const NARROW=.0065

/** The map of what the sun reaches in the player's own car, five millimetres to a point. The one of the street has a point every
 * four centimetres, too few for a hand on a pole. */
const inside={map:pictureNode(lightMap({}).depthTexture),clip:matrix(),known:number(),metre:triple()}
inside.map.mergeable=false

/** The share of the sun that seats, poles, window frames and riders of the player's own car leave to a face which looks towards it.
 * 1 further along the car and in every other car. */
export const cabinSun=(world:V3,face:V3)=>Fn(()=>{
  const share=float(1).toVar()
  If(inside.known.greaterThan(.5),()=>{
    const at=inside.clip.mul(vec4(world.add(face.mul(mix(GRAZED,LIFT,smoothstep(0,.4,dot(face,tones.sunDir))))),1)).xyz.toVar(),edge=min(at,at.oneMinus()).toVar()
    const here=smoothstep(0,.04,min(edge.x,edge.y)).mul(step(0,edge.z)).toVar()
    If(here.greaterThan(0),()=>{
      const turn=(interleavedGradientNoise as unknown as (at:Node)=>Node<'float'>)(screenCoordinate.xy).mul(Math.PI*2).toVar()
      const beside=(i:number,n:number)=>{
        const angle=turn.add(i*2.399963)
        return vec2(cos(angle),sin(angle)).mul(Math.sqrt((i+.5)/n)).mul(inside.metre.xy)
      }
      // How far away is what stands before the sun?
      let far:Node<'float'>=float(0)
      for(let i=0;i<4;i++){
        const q=at.xy.add(beside(i,4).mul(.012))
        const depth=(inside.map.load(ivec2(vec2(q.x,q.y.oneMinus()).mul(vec2(WIDE,HIGH)))) as unknown as Node<'vec4'>).r
        far=max(far,depth.sub(at.z).div(inside.metre.z))
      }
      const wide=max(far.mul(DISC),NARROW).toVar()
      let lit:Node<'float'>=float(0)
      for(let i=0;i<6;i++)lit=lit.add(passes(inside.map,at.add(vec4(beside(i,6).mul(wide),0,0).xyz)))
      share.assign(mix(1,lit.div(6),here))
    })
  })
  return share
})()

const frame=new Matrix4(),spot=new Vector3(),along=new Vector3(),up=new Vector3(),sun=new Vector3()
/** Look from the sun `from` at the part of the car around the eye, with the length of the car along the map. Returns how many metres
 * the map covers along the car, across it and away from the sun. */
export function aim(light:DirectionalLight,{body,half,height,eye}:Cabin,from:DirectionalLight){
  const {shadow}=light,{camera}=shadow
  frame.copy(body.matrixWorld).invert()
  // Whole metres, so that the points of the map stay where they are while somebody only turns their head.
  const middle=Math.round(spot.copy(eye).applyMatrix4(frame).z)
  sun.setFromMatrixPosition(from.matrixWorld).sub(spot.setFromMatrixPosition(from.target.matrixWorld)).normalize()
  along.setFromMatrixColumn(body.matrixWorld,2)
  up.crossVectors(sun,along)
  if(up.lengthSq()<1e-4)up.set(0,1,0)
  camera.up.copy(up.normalize())
  light.target.position.set(0,height/2,middle).applyMatrix4(body.matrixWorld)
  light.position.copy(light.target.position).addScaledVector(sun,2*AROUND)
  light.target.updateMatrixWorld()
  light.updateMatrixWorld()
  shadow.updateMatrices(light)
  let x=0,y=0,z=0
  for(const i of [-1,1])for(const j of [0,1])for(const k of [-1,1]){
    spot.set(i*(half+.15),height*j,middle+k*AROUND).applyMatrix4(body.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
    x=Math.max(x,Math.abs(spot.x))
    y=Math.max(y,Math.abs(spot.y))
    z=Math.max(z,Math.abs(spot.z+2*AROUND))
  }
  Object.assign(camera,{left:-x,right:x,top:y,bottom:-y,near:2*AROUND-z,far:2*AROUND+z})
  camera.updateProjectionMatrix()
  shadow.updateMatrices(light)
  return [2*x,2*y,2*z] as const
}

/** Draws that map, right after the one of the street and with the same casters. */
export function createCabinSun(display:Display){
  const light=new DirectionalLight(),{matrix:clip,camera}=light.shadow
  let target:RenderTarget|undefined
  display.adopt(camera)
  return {
    /** `caster` is the car as one mesh. Without a car nothing inside throws a shadow. */
    draw(cabin:Cabin|undefined,caster:Object3D|undefined,from:DirectionalLight,scene:Scene,like:RenderTarget){
      inside.known.value=0
      if(!cabin||!caster)return
      if(!target){
        target=like.clone()
        target.setSize(WIDE,HIGH)
        inside.map.value=target.depthTexture!
        // Steady materials look at their maps again only when this goes up.
        streetSun.edition.value++
        display.rebind()
      }
      const [wide,high,deep]=aim(light,cabin,from)
      inside.metre.value.set(1/wide,1/high,(display.reversedDepthBuffer?1:-1)/deep)
      inside.clip.value.copy(clip)
      inside.known.value=1
      const {children}=scene,{autoClear}=display
      scene.children=[caster,cabin.riders,...cabin.loose??[]]
      display.autoClear=true
      display.setRenderTarget(target)
      try{display.withKeep(o=>!(o instanceof Mesh&&o.material instanceof Material&&o.material.transparent),()=>display.render(scene,camera))}
      finally{
        scene.children=children
        display.autoClear=autoClear
      }
    },
  }
}
