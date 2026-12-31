import type {Mesh,Object3D} from 'three'
import {ages} from '../../render/standing.js'

/** What stands in a street, and the year in which its kind came to be usual there. These years are a rule of the film and no survey: nobody has written down
 * when each lamp and sign was put up. The first match counts. */
const KINDS:readonly (readonly [RegExp,number])[]=[
  [/bike|bicycle|pyörä|scooter|charg|display|screen|parcel|pakett/i,2008],
  [/advert|mainos|poster|bin\b|roska|recycl|kierr[äa]tys/i,1984],
  [/sign|merkki|signal|valo-ohjaus|parked|car\b|auto|parking/i,1962],
  [/paint|marking|crosswalk|suojatie|bollard|pollari/i,1955],
  [/shelter|katos|platform|laituri|kiosk/i,1948],
  [/lamp|valaisin|lantern/i,1908],
  [/wire|overhead|contact|pole|span|pylv/i,1900],
  // The tram keeps its rails, and so the bridges that carry them.
  [/Line \S+ bridges/,-1],
  [/flower beds/,1886],
  [/statue|patsas|bench|penkki|fence|aita|wall|muuri|step|stair|porra/i,1890]
]
/** The kind of what has no name that says it. */
const OTHER=1935
/** The year of landmarks beyond the map of plots, and of the parts that stand on no plot, such as canopies. Most towers of the skyline are about so old. */
const TOWERS=1912
export interface Layers {/** These go with their plots alone. */houses:readonly (Object3D|undefined)[];/** So do these, but their towers are seen from farther than the plots reach. */landmarks:readonly (Object3D|undefined)[]
  /** These go with their kind too. */things:readonly (Object3D|undefined)[]}

/** Tells each thing of the layers what becomes of it. Things on the plot of a house go with that house at the latest. */
export function fates(){
  const known=new Set<Object3D>()
  let next=0
  const words=(o:Object3D)=>{
    let text=''
    for(let up:Object3D|null=o;up&&text.length<200;up=up.parent)text+=' '+up.name
    const {material}=o as Mesh
    return text+' '+(Array.isArray(material)?material.map(m=>m.name).join(' '):material?.name??'')
  }
  return {
    /** Whatever stands in the scene and is missing here stays through all years. True if there was something new. */
    mark({houses,landmarks,things}:Layers,now=performance.now()){
      if(!ages()||now<next)return false
      next=now+400
      const before=known.size
      const take=(roots:readonly (Object3D|undefined)[],kind:(o:Object3D)=>number)=>{
        for(const root of roots)root?.traverse(o=>{
          if(!(o as Mesh).isMesh||known.has(o)||o.userData.fate!==undefined||[(o as Mesh).material].flat().some(m=>(m as {grows?:boolean}).grows))return
          known.add(o)
          o.userData.fate=kind(o)
        })
      }
      take(houses,()=>0)
      take(landmarks,o=>{o.userData.built=TOWERS;return 0})
      take(things,o=>{const text=words(o);return KINDS.find(([is])=>is.test(text))?.[1]??OTHER})
      return known.size>before
    },
    clear(){
      for(const o of known){delete o.userData.fate;delete o.userData.built}
      known.clear()
    }
  }
}
