import {Vector3,type DirectionalLight,type Group} from 'three'
import {createLife,type StreetPerson} from '../life/people/index.js'
import {SHADE} from '../render/shadows.js'
import {streetLight} from '../render/lamplight.js'

/** How many metres before a surface something must stand to shade it, on level ground. The sun map needs that, or each surface would shade itself.
 * It is most where the light comes in low, and there a shadow began a step away from the shoes. */
export function margin({position,target,shadow:{bias,camera,mapSize}}:DirectionalLight){
  const up=Math.max(.12,way.copy(position).sub(target.position).normalize().y)
  return -bias*(camera.far-camera.near)+1.1*(camera.right-camera.left)/mapSize.x/up
}
const way=new Vector3()

/** The body of whoever plays, for as long as they look out of its eyes. No eye sees it. The sun and the mirrors do. */
export function createYourself(home:Group){
  const life=createLife(undefined,streetLight()),{group}=life
  life.setShadows(true)
  group.name='Yourself'
  group.visible=false
  home.add(group)
  let feet:StreetPerson|undefined
  return {
    group,
    /** Where they stand, while they have a body. */
    get feet(){return feet},
    /** Bring what casts the shadow so far towards the sun that its shadow begins at the shoes. It falls on the same places, and no eye sees the body there. */
    cast(sun:DirectionalLight){
      if(!group.visible)return
      const metres=margin(sun)
      group.position.copy(way.copy(sun.position).sub(sun.target.position).normalize()).multiplyScalar(metres)
    },
    update(person:StreetPerson|undefined,sky:{time:number;season?:string;rain?:boolean;night?:number}){
      feet=person
      group.visible=!!person
      if(!person)return
      life.update({...sky,people:[person]})
      group.traverse(o=>{if(o!==group)o.layers.set(SHADE)})
      // The soft spot under the shoes belongs to the ground, and no mirror shows that.
      for(const o of group.children)if(o.name==='Foot shadows')o.visible=false
    }
  }
}
