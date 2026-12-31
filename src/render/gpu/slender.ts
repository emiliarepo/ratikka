import {Vector2,type BufferGeometry,type Camera,type InstancedMesh,type PerspectiveCamera} from 'three'
import {NodeMaterial,type Node,type NodeBuilder} from 'three/webgpu'
import {abs,attribute,cameraPosition,cross,dot,float,fract,length,max,min,mix,modelViewMatrix,modelWorldMatrixInverse,normalize,positionLocal,referenceAttribute,
  renderGroup,select,smoothstep,step,uniform,vec3,vec4} from 'three/tsl'
import {THICK} from '../slim.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** Half the least width, in points of the city as it is drawn, which on Ultra are larger than those of the screen. */
export const HALF=.4
/** Points from the middle of a line to its edge, below which a ribbon draws it, if it has one. */
const RIBBON=1.2
/** What stands alone gets wider by this much at most. */
const MOST=2
const size=new Vector2()

/** Half the least width of a line one metre away, for the camera and the picture of now. */
export const leastOf=(camera:Pick<Camera,'projectionMatrix'>&{isPerspectiveCamera?:boolean}|null|undefined,height:number)=>
  camera?.isPerspectiveCamera&&height>0?HALF*2/(height*Math.abs(camera.projectionMatrix.elements[5])):0
const least=uniform(0,'float').setGroup(renderGroup).onRenderUpdate(({renderer,camera})=>
  leastOf(camera as PerspectiveCamera|null,renderer?.getRenderTarget()?.height??renderer?.getDrawingBufferSize(size).y??0))

/** Where a corner of something thin goes. `at` is the corner, `own` leads to it from the middle, `way` runs along it, and `eye` leads to the eye. */
export function widened(at:V3,own:V3,way:V3,eye:V3,half:F,rank:F){
  const radius=length(own).toVar(),sight=cross(way,eye).toVar(),far=length(sight).toVar()
  // Seen from its end it has no width to hold.
  const across=sight.div(max(far,1e-5)).toVar(),e=dot(own,across).toVar(),share=radius.div(max(half,1e-6))
  const there=select(rank.greaterThan(0),smoothstep(rank.mul(.8).sub(.01),rank.add(.01),share),select(rank.lessThan(0),step(RIBBON/HALF,share),1))
  const hold=select(rank.greaterThan(0),half,min(half,radius.mul(MOST)))
  const push=max(hold.sub(abs(e)),0).mul(smoothstep(.02,.1,far.div(max(length(eye),1e-5)))).mul(select(e.lessThan(0),-1,1))
  return at.add(mix(own.negate(),across.mul(push),there))
}

const {setupPosition}=NodeMaterial.prototype
NodeMaterial.prototype.setupPosition=function(this:NodeMaterial,builder:NodeBuilder){
  const place=setupPosition.call(this,builder),{geometry,object,camera}=builder as unknown as {geometry:BufferGeometry;object:InstancedMesh;camera?:{isOrthographicCamera?:boolean}}
  // What moves its corners itself knows better, and the sun sees everything as thin as it is.
  if(!geometry.hasAttribute('thin')||this.positionNode||camera?.isOrthographicCamera)return place
  const thin=attribute<'vec4'>('thin','vec4').toVar(),many=object.isInstancedMesh
  let own=thin.xyz.mul(THICK) as V3,way=attribute<'vec4'>('run','vec4').xyz as V3,rank=thin.w as F
  if(many){
    const matrix=referenceAttribute('instanceMatrix','mat4') as unknown as Node<'mat4'>
    own=matrix.mul(vec4(own,0)).xyz as V3
    way=matrix.mul(vec4(way,0)).xyz as V3
    const lots=rank.negate().mul(THICK),lot=fract(dot(matrix.mul(vec4(0,0,0,1)).xyz,vec3(91.7,37.3,53.9))).mul(.96).add(.04)
    rank=select(length(own).lessThan(lots),lot,0)
  }
  const eye=modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz.sub(positionLocal) as V3
  const depth=modelViewMatrix.mul(vec4(positionLocal,1)).z.negate().max(0)
  positionLocal.assign(select(dot(own,own).greaterThan(0),widened(positionLocal,own.toVar(),normalize(way.add(float(1e-6))).toVar(),eye.toVar(),depth.mul(least).toVar(),rank),positionLocal))
  return place
}
