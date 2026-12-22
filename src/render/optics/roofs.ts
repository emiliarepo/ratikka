import * as T from 'three'
import type {Node} from 'three/webgpu'
import {float,max,min,mix,pow,smoothstep,vec2,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {matrix,pair} from '../gpu/nodes.js'
import {lightMap,look,Pass,passPicture,pick,pictureNode,place} from '../gpu/passes.js'
import type {CasterCity,Casters} from './distance.js'

type F=Node<'float'>
type V3=Node<'vec3'>

/** Metres from the middle of the map to its edge, how far the eye may move before it is drawn again, and texels along a side. */
const HALF=320,STEP=48,SIZE=640
/** The map is drawn from this height, down to below the sea. */
const TOP=140,DEEP=180
/** Texels of the two soft maps. */
const NEAR=160,WIDE=80

/** The city from straight above: how high every roof, bridge and landmark is. Drawn when the eye has moved a
 * block, like the distant sun map, and with the same shaders. Two soft copies tell how much of the sky
 * the houses around a place leave open. */
export function createRoofs(display:Display,city:CasterCity|undefined,casters:Casters){
  const map=lightMap(display),depth=map.depthTexture
  depth.compareFunction=null
  depth.minFilter=depth.magFilter=T.NearestFilter
  const near=passPicture(),wide=passPicture(),half=passPicture()
  const eye=new T.OrthographicCamera(-HALF,HALF,HALF,-HALF,0,DEEP)
  // Up in the picture is north, so that a place on the map is a plain offset.
  eye.up.set(0,0,-1)
  /** Middle of the map in the world, and what turns eye space into it. */
  const middle=pair(),toWorld=matrix()
  const reversed=!!display.reversedDepthBuffer
  const size=vec2(SIZE)
  // Roof height times its share of the ground, and that share.
  const roofAt=(at:Node<'vec2'>)=>{
    const d=pick(pictureNode(depth),at,size).r.toVar(),down=reversed?float(1).sub(d):d
    const roof=down.lessThan(.999).toVar()
    return roof.select(vec4(float(TOP).sub(down.mul(DEEP)),1,0,1),vec4(0,0,0,1)) as unknown as Node<'vec4'>
  }
  /** A round, soft brush over `reach` steps of `step` texels. */
  const brush=(read:(at:Node<'vec2'>)=>Node<'vec4'>,reach:number,step:number)=>{
    let sum:Node<'vec4'>=vec4(0),total=0
    for(let y=-reach;y<=reach;y++)for(let x=-reach;x<=reach;x++){
      const w=Math.exp(-2*(x*x+y*y)/(reach*reach))
      sum=sum.add(read(place.add(vec2(x,y).mul(step))).mul(w))
      total+=w
    }
    return sum.div(total)
  }
  const thin=new Pass('Roofs',brush(roofAt,1,1/SIZE))
  const soft=new Pass('Roofs nearby',brush(at=>look(pictureNode(half.texture),at),4,1/NEAR))
  const broad=new Pass('Roofs around',brush(at=>look(pictureNode(near.texture),at),4,1/WIDE))
  const wanted=new T.Vector2()
  let changed=-1,age=0,ready=false
  function draw(){
    const target=display.getRenderTarget()
    eye.position.set(middle.value.x,TOP,middle.value.y)
    eye.lookAt(middle.value.x,0,middle.value.y)
    eye.updateMatrixWorld()
    display.adopt(eye)
    map.setSize(SIZE,SIZE)
    half.setSize(NEAR,NEAR)
    near.setSize(NEAR,NEAR)
    wide.setSize(WIDE,WIDE)
    casters.draw(map,eye)
    thin.draw(display,half)
    soft.draw(display,near)
    broad.draw(display,wide)
    display.setRenderTarget(target)
    ready=true
  }
  /** Is the map there, for an eye at this place? */
  function update(camera:T.PerspectiveCamera,enabled:boolean){
    if(!enabled||!city)return false
    age++
    const {position:{x,z},matrixWorld:{elements:e}}=camera,flat=Math.hypot(e[8],e[10])||1
    wanted.set(x-e[8]/flat*130,z-e[10]/flat*130)
    if(!ready||wanted.distanceTo(middle.value)>STEP&&age>20||city.changed!==changed&&age>90){
      // Whole texels of the soft maps keep the shade still between redraws.
      const step=2*HALF/WIDE
      middle.value.copy(wanted).divideScalar(step).round().multiplyScalar(step)
      changed=city.changed??0
      age=0
      draw()
    }
    toWorld.value.copy(camera.matrixWorld)
    return true
  }
  /** How much brighter or darker the light of the sky is where houses, bridges and landmarks stand around,
   * for a place and a normal in the space of the eye. A normal street keeps the light that the materials were painted for. */
  function skyOpen(p:V3,n:V3):F{
    const at=toWorld.mul(vec4(p,1)).xyz.toVar(),out=toWorld.mul(vec4(n,0)).xyz.toVar()
    const onMap=(ahead:number)=>{
      const q=at.xz.add(out.xz.mul(ahead)).sub(middle).div(2*HALF)
      return vec2(q.x.add(.5),float(.5).sub(q.y))
    }
    // How far roofs rise above this place, against how far off they stand.
    const closed=(soft:T.Texture,ahead:number,gap:number)=>{
      const s=look(pictureNode(soft),onMap(ahead)).toVar(),rise=max(0,s.x.sub(s.y.mul(at.y))).toVar()
      return rise.div(rise.add(gap))
    }
    const open=float(1).sub(closed(near.texture,7,16).mul(.55)).mul(float(1).sub(closed(wide.texture,16,34).mul(.6)))
    const e=onMap(0).sub(.5).abs().toVar()
    return mix(min(1.12,pow(open,1.6).mul(1.5).add(.04)),1,smoothstep(.42,.5,max(e.x,e.y)))
  }
  function release(){
    for(const target of [map,near,wide,half])target.dispose()
    ready=false
  }
  function dispose(){
    release()
    for(const own of [depth,thin,soft,broad])own.dispose()
  }
  return {update,skyOpen,release,dispose,depth,middle}
}
export type Roofs=ReturnType<typeof createRoofs>
