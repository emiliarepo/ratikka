import * as T from 'three'
import {cameraPosition,cos,float,floor,ivec2,length,max,mix,sin,select,smoothstep,step,vec2,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import type {Display} from '../gpu/display.js'
import {number,pair} from '../gpu/nodes.js'
import {grain,speck} from '../gpu/grain.js'
import {initialLevel} from '../levels.js'
import {lightMap,pictureNode} from '../gpu/passes.js'
import type {Casters} from './distance.js'

/** Metres from the middle of the map to its edge, how far the eye may move before it is drawn again, and texels along a side. */
const HALF=48,STEP=12,SIZE=384
/** The map reaches this far above and below the eye. */
const UP=90,DOWN=60

type F=Node<'float'>
let above:{open:(p:Node<'vec3'>)=>F;soft:(p:Node<'vec3'>)=>F}|undefined
/** From 1 where rain falls to 0 below a roof, for a floor that stands partly under a canopy. On Ultra it fades over most of a metre, and single drops
 * have blown in farther. Elsewhere the edge only wanders. Call it inside `Fn`, for the map comes with the picture. Far from the eye there is no
 * map, and there most of a platform lies in the open. */
export const rainFalls=(p:Node<'vec3'>)=>{
  if(!above)return float(1)
  const away=smoothstep(HALF-STEP-10,HALF-STEP,p.xz.sub(cameraPosition.xz).length()),wander=grain(p.xz.mul(2.3)).sub(.5).toVar()
  if(initialLevel.passes!==3)return mix(above.open(p.add(vec3(wander,.3,wander))),1,away)
  const cell=p.xz.mul(23).toVar(),luck=speck(floor(cell)).toVar(),other=luck.mul(57).fract().toVar(),turn=luck.mul(311).fract().mul(6.283).toVar()
  // A drop belongs to the rain if it came from a place that has none of the roof: the farther in, the fewer.
  const from=vec3(cos(turn),0,sin(turn)).mul(other.mul(other).mul(1.5)).add(vec3(0,.3,0))
  const round=smoothstep(luck.mul(97).fract().mul(.16).add(.3),.12,length(cell.fract().sub(vec2(other,luck.mul(173).fract()).mul(.3).add(.35)))).mul(step(.35,luck))
  return mix(max(above.soft(p.add(vec3(wander.mul(.6),.3,wander.mul(-.6)))),round.mul(above.open(p.add(from))).mul(.75)),1,away)
}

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
  /** The same for a place between nine texels, so that it fades over three of them. */
  function soft(p:Node<'vec3'>){
    const texel=2*HALF/SIZE,t=p.xz.sub(middle).div(texel).toVar(),f=t.fract().toVar(),corner=t.floor().add(.5).mul(texel).add(middle).toVar(),g=f.oneMinus().toVar()
    const w=[g.mul(g).mul(.5),f.mul(g).add(.5),f.mul(f).mul(.5)].map(v=>v.toVar()),sum=float(0).toVar()
    for(const i of [0,1,2])for(const k of [0,1,2])
      sum.addAssign(open(vec3(corner.x.add((i-1)*texel),p.y,corner.y.add((k-1)*texel))).mul(w[i].x).mul(w[k].y))
    return sum
  }
  above={open,soft}
  return {update,open,top,again(){ready.value=0},dispose(){ready.value=0;if(above?.open===open)above=undefined;map.dispose();depth.dispose()}}
}
export type Cover=ReturnType<typeof createCover>
