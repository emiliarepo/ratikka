import * as T from 'three'
import {float,ivec2,select,step} from 'three/tsl'
import type {Node} from 'three/webgpu'
import type {Display} from '../gpu/display.js'
import {number,pair} from '../gpu/nodes.js'
import {lightMap,pictureNode} from '../gpu/passes.js'
import type {Casters} from './distance.js'

/** Metres from the middle of the map to its edge, how far the eye may move before it is drawn again, and texels along a side. */
const HALF=48,STEP=12,SIZE=384
/** The map reaches this far above and below the eye. */
const UP=90,DOWN=60

/** What keeps rain and mist off around the eye: roofs, bridges, stop shelters and the `rooms` of stations from straight above, 25 cm to a texel.
 * Drawn in rain and snow, and near stations for the mist, whenever the eye has moved a few metres. */
export function createCover(display:Display,casters:Casters,shelters:T.Object3D,rooms:(eye:T.Vector3)=>readonly T.Object3D[]){
  const map=lightMap(display),depth=map.depthTexture
  // Drops ask for one texel, and nothing is compared.
  depth.compareFunction=null
  depth.minFilter=depth.magFilter=T.NearestFilter
  const eye=new T.OrthographicCamera(-HALF,HALF,HALF,-HALF,0,UP+DOWN)
  eye.up.set(0,0,-1)
  const middle=pair(),high=number(),ready=number(),reversed=!!display.reversedDepthBuffer
  let age=0,changed=-1,covered:number[]=[]
  /** Without `everywhere` the map is only drawn near a station, where rain and mist would get into its halls and lifts. */
  function update({position:p}:T.Camera,wanted:boolean,everywhere:boolean){
    const inside=wanted?rooms(p):[]
    if(!wanted||!everywhere&&!inside.length){ready.value=0;return}
    const far=Math.hypot(p.x-middle.value.x,p.z-middle.value.y),level=Math.abs(p.y+UP-high.value)
    // Let streets arrive together, but cover a new station room at once.
    if(ready.value&&far<STEP&&level<15&&++age<240&&(age<30||changed===casters.changed)&&
       inside.length===covered.length&&inside.every((room,i)=>room.id===covered[i])&&!casters.due(map))return
    age=0
    middle.value.set(Math.round(p.x*4)/4,Math.round(p.z*4)/4)
    high.value=p.y+UP
    eye.position.set(middle.value.x,high.value,middle.value.y)
    eye.lookAt(middle.value.x,high.value-1,middle.value.y)
    eye.updateMatrixWorld()
    display.adopt(eye)
    map.setSize(SIZE,SIZE)
    casters.draw(map,eye,[...casters.all(),shelters,...inside],inside)
    changed=casters.changed
    covered=inside.map(room=>room.id)
    ready.value=1
  }
  /** 1 under the open sky and 0 below a roof. Places beyond the map count as open. */
  function open(p:Node<'vec3'>){
    const at=p.xz.sub(middle).div(2*HALF).add(.5).toVar()
    const d=(pictureNode(depth).load(ivec2(at.mul(SIZE).clamp(0,SIZE-1))) as unknown as Node<'vec4'>).r.toVar()
    const down=reversed?float(1).sub(d):d,roof=high.sub(down.mul(UP+DOWN))
    const inside=step(0,at.x.min(at.y)).mul(step(at.x.max(at.y),1))
    return select(ready.mul(inside).greaterThan(.5).and(down.lessThan(.999)).and(p.y.lessThan(roof)),0,1) as unknown as Node<'float'>
  }
  /** How high the highest roof over a place lies, and far below everything where there is none. */
  function top(p:Node<'vec2'>){
    const at=p.sub(middle).div(2*HALF).add(.5).toVar(),d=(pictureNode(depth).load(ivec2(at.mul(SIZE).clamp(0,SIZE-1))) as unknown as Node<'vec4'>).r.toVar(),down=reversed?float(1).sub(d):d
    const inside=step(0,at.x.min(at.y)).mul(step(at.x.max(at.y),1))
    return select(ready.mul(inside).greaterThan(.5).and(down.lessThan(.999)),high.sub(down.mul(UP+DOWN)),-9999) as unknown as Node<'float'>
  }
  return {update,open,top,again(){ready.value=0},dispose(){map.dispose();depth.dispose()}}
}
export type Cover=ReturnType<typeof createCover>
