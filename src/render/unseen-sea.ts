import {Quaternion,type Camera,type Mesh} from 'three'

/** Pictures in a row without a point of the sea, after which its mirror rests. */
const RESTS=6
/** Half the angle of a turn from one picture to the next, after which the eye sees another place: ten degrees in all. */
const TURN=Math.cos(5*Math.PI/180)
interface Answers {api?:string;/** Three is building a shader ahead, and draws nothing. */preparing?:boolean;isOccluded?(object:object):boolean|null|undefined}

/** Whether houses hide all of the sea from this eye. The mirror of the sea is a second picture of the whole city, and from most streets near a bay nobody
 * sees any of it. The graphics card counts the points of the water that show. Its answer comes some pictures late, so one
 * point is enough to wake the mirror, and it takes several pictures without any to let it rest. */
export function watchSea(water:Pick<Mesh,'onBeforeRender'>&{occlusionTest?:boolean},display:Answers,eye:Camera){
  const way=new Quaternion().copy(eye.quaternion)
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
    /** Before each picture. After a jump or a quick turn the eye is somewhere else, and nobody knows yet what it sees. */
    look(jumped:boolean){
      if(jumped||Math.abs(way.dot(eye.quaternion))<TURN)without=0
      way.copy(eye.quaternion)
    },
  }
}
