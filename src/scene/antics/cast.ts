import {Group,type Camera,type MeshLambertMaterial,type MeshPhongMaterial} from 'three'
import {createPeople} from '../../life/people/crowd.js'
import {batches,type Part} from '../../life/people/kit.js'
import type {StreetPerson} from '../../life/people/index.js'
import {roomLight} from '../../stations/rail/hall-light.js'

export interface Light {time:number;season?:string;night:number}
/** Everything here is lit like the street, or evenly where there is no sky. */
export const roof={value:-1e6}
export function underRoof<M extends MeshLambertMaterial|MeshPhongMaterial>(material:M){
  // Lamps light each colour as it is.
  const prepare=material.onBeforeCompile
  material.onBeforeCompile=(shader,renderer)=>{
    prepare.call(material,shader,renderer)
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>','totalEmissiveRadiance *= diffuseColor.rgb;')
  }
  material.customProgramCacheKey=()=>'antic'
  return roomLight(material,roof,.7)
}

/** People and their things that belong to one of the antics. The traffic knows nothing about them. */
export function createCast<P>(name:string,props:(part:Part)=>P){
  const group=new Group(),pool=batches(group),crew=createPeople(group,pool.part),things=props(pool.part)
  group.name=name
  for(const m of [pool.materials.cloth,pool.materials.paint,crew.material])roomLight(m,roof,.7)
  const walked=new Map<number,number>()
  let light:Light={time:0,night:0},camera:Camera|undefined
  return {
    group,props:things,
    begin(next:Light,eye:Camera,lamps=0){
      light=next;camera=eye
      pool.materials.cloth.emissive.setScalar(lamps)
      crew.material.emissive.setScalar(lamps)
      pool.reset();crew.begin()
    },
    draw(person:StreetPerson,dt=0){
      const distance=(walked.get(person.id)??0)+person.speed*dt
      walked.set(person.id,distance)
      crew.draw(person,light.time,light.season??'summer',distance,camera?.position)
    },
    finish(){crew.finish();pool.flush()},
    dispose(){crew.dispose();pool.dispose();group.removeFromParent()},
  }
}
export type Cast<P>=ReturnType<typeof createCast<P>>
