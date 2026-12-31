import type {Color,Material,Mesh,Object3D,PerspectiveCamera,Scene,Texture} from 'three'
import {CustomBlending,Mesh as Twin,OneFactor,OneMinusSrcAlphaFactor,Vector3} from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {materialColor,positionView,vec4} from 'three/tsl'

type F=Node<'float'>
/** What the drawing of a thing asks about the picture below it, at the point being drawn. */
export interface Below {
  /** How much of the place around has nothing before the thing. */
  open:F
  /** 1 where the picture shows the thing itself here and all around. */
  own:F}
interface Later {from:Mesh;make(below:Below):Material;/** The rebuilt picture has none of it. */only:boolean;mesh?:Mesh}
const all=new Set<Later>()

/** Ultra puts its picture together from smaller ones, and finds the past of a place by the metres to it. A number that changes on a display, or light
 * on the windscreen with the street far behind it, has no such past: digits smeared and the mirrored street had teeth. So these things of the own
 * cab are drawn over the finished picture, at the size of the screen. `only` takes the thing itself out of the city meanwhile. */
export function drawLater(from:Mesh,make:Later['make'],only=false){
  const entry:Later={from,make,only}
  all.add(entry)
  ;(from.material as Material).addEventListener('dispose',()=>{
    all.delete(entry)
    entry.mesh?.removeFromParent()
    ;(entry.mesh?.material as Material|undefined)?.dispose()
  })
  return from
}
/** A lit display. Its edges, and whatever stands before it, stay those of the city. */
export const displayLater=(from:Mesh,colour:()=>Node<'vec3'>=()=>(materialColor as unknown as Node<'vec4'>).rgb)=>drawLater(from,({own})=>{
  const {color,map}=from.material as Material&{color:Color;map:Texture|null},material=new MeshBasicNodeMaterial({map})
  // The desk dims its displays by this very colour.
  material.color=color
  material.fragmentNode=vec4(colour().mul(own),own)
  return Object.assign(material,{transparent:true,depthTest:false,depthWrite:false,fog:false,toneMapped:false,blending:CustomBlending,blendSrc:OneFactor,blendDst:OneMinusSrcAlphaFactor})
})

/** So many metres from the eye a thing is worth it. The cabs of other trams stay as they are. */
const REACH=4
const eye=new Vector3(),at=new Vector3()
/** Is this thing shown, with all that it belongs to? */
export function inScene(thing:Object3D,scene:Scene){
  for(let o:Object3D|null=thing;o;o=o.parent){
    if(!o.visible)return false
    if(o===scene)return true
  }
  return false
}
export function createLater(over:Scene,around:(ahead:F,/** 1 only if the picture shows the thing itself everywhere around. */all:boolean)=>F){
  let near:Later[]=[]
  return {
    /** Before the city is drawn: which things there are around the eye. Those that are only drawn later leave the city until `after`. */
    before(scene:Scene,camera:PerspectiveCamera){
      eye.setFromMatrixPosition(camera.matrixWorld)
      near=[...all].filter(({from})=>at.setFromMatrixPosition(from.matrixWorld).distanceTo(eye)<REACH&&inScene(from,scene))
      for(const {from,only} of near)if(only)from.layers.mask=0
    },
    after(){
      for(const {from} of near)from.layers.mask=1
      for(const entry of all)if(entry.mesh)entry.mesh.visible=false
      for(const entry of near){
        const {from}=entry
        if(!entry.mesh){
          const ahead=positionView.z.negate()
          const mesh=entry.mesh=new Twin(from.geometry,entry.make({open:around(ahead,false),own:around(ahead,true)}))
          Object.assign(mesh,{name:from.name+', later',matrixAutoUpdate:false,matrixWorldAutoUpdate:false,renderOrder:from.renderOrder})
          over.add(mesh)
        }
        entry.mesh.visible=true
        entry.mesh.matrixWorld.copy(from.matrixWorld)
      }
      near=[]
    }
  }
}
