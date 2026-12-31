import type {Camera,Mesh} from 'three'

/** Pictures in a row without a point of the sea, after which its mirror rests. */
const RESTS=6
interface Answers {api?:string;/** Three is building a shader ahead, and draws nothing. */preparing?:boolean;isOccluded?(object:object):boolean|null|undefined}

/** Whether houses hide all of the sea from this eye. The mirror of the sea is a second picture of the whole city, and from most streets near a bay nobody
 * sees any of it. The graphics card counts the points of the water that show. Its answer comes some pictures late, so one
 * point is enough to wake the mirror, and it takes several pictures without any to let it rest. */
export function watchSea(water:Pick<Mesh,'onBeforeRender'>&{occlusionTest?:boolean},display:Answers,eye:Camera){
  let without=0
  if(display.api==='WebGPU'){
    const before=water.onBeforeRender
    water.occlusionTest=true
    water.onBeforeRender=function(this:unknown,...drawing:Parameters<typeof before>){
      before.apply(this as never,drawing)
      // Only a picture has an answer. Three has no camera to look it up by while it builds a shader ahead, and throws.
      if(drawing[2]===eye&&!display.preparing)without=display.isOccluded?.(water)?without+1:0
    }
  }
  return {
    get hidden(){return without>=RESTS},
    /** The eye is somewhere else, and nobody knows yet what it sees. */
    forget(){without=0},
  }
}
