import {BackSide,FloatType,InstancedMesh,Matrix4,Mesh,NearestFilter,NoBlending,RGFormat,RenderTarget,SkinnedMesh,Vector3,DoubleSide,type Box3,type Camera,type Material,type Object3D,type Scene} from 'three'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {faceDirection,positionView,uniform,vec4} from 'three/tsl'
import {drawable} from './hold.js'
import type {Display} from './gpu/display.js'

/** Points across the small picture, as many as a phone's screen has of its own units. */
const WIDE=390
/** What stands less than this many metres behind another may be a part of it. */
const LEAST=.5
/** So many points of copies are plenty, and the others need no look. */
const ENOUGH=1000

/** For each point the number of the piece in front and how far away it is, in metres. Zero where there is only sky. */
export interface Fronts {data:ArrayLike<number>;width:number;height:number;/** Numbers from one row to the next, and from one point to the next. */ row:number;step:number}

const corner=new Vector3()
/** In how many points something in this box could show before what the picture has in front. */
export function showing({min,max}:Box3,toView:Matrix4,toScreen:Matrix4,{data,width,height,row,step}:Fronts){
  let near=Infinity,left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity,most=-Infinity
  for(let i=0;i<8;i++){
    corner.set(i&1?max.x:min.x,i&2?max.y:min.y,i&4?max.z:min.z).applyMatrix4(toView)
    const far=-corner.z
    near=Math.min(near,far);most=Math.max(most,far)
    if(!(far>LEAST))continue
    corner.applyMatrix4(toScreen)
    left=Math.min(left,corner.x);right=Math.max(right,corner.x)
    top=Math.min(top,-corner.y);bottom=Math.max(bottom,-corner.y)
  }
  if(most<=0)return 0
  // The eye may be inside it.
  if(!(near>LEAST))return Infinity
  const x0=Math.max(0,Math.floor((left+1)/2*width)),x1=Math.min(width-1,Math.ceil((right+1)/2*width))
  const y0=Math.max(0,Math.floor((top+1)/2*height)),y1=Math.min(height-1,Math.ceil((bottom+1)/2*height))
  let points=0
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const front=data[y*row+x*step+1]
    if(!(front>0&&front<near-LEAST))points++
  }
  return points
}

const plain=(m:Material)=>{
  const own=m as Material&Partial<Record<'positionNode'|'vertexNode'|'maskNode'|'opacityNode'|'alphaMap',unknown>>
  return !m.transparent&&m.visible&&!m.alphaTest&&!m.alphaHash&&m.depthWrite&&!own.positionNode&&!own.vertexNode&&!own.maskNode&&!own.opacityNode&&!own.alphaMap
}
/** Whether what is behind this cannot be seen. Leaves and copies of a shape hide too little to be worth another shader. */
const solid=(o:Object3D)=>o instanceof Mesh&&!(o instanceof InstancedMesh)&&!(o instanceof SkinnedMesh)&&[o.material as Material|Material[]].flat().every(plain)
const sided=(o:Mesh)=>{
  const {side}=[o.material].flat()[0]
  return side===DoubleSide?0:side===BackSide?-1:1
}
/** The box of the shape. None where only its shader knows where it is. */
const boxes=(o:Mesh)=>{
  const moved=(name:string)=>[o.material].flat().some(m=>!!(m as Material&Record<string,unknown>)[name])
  if(moved('vertexNode')||!o.frustumCulled&&(!(o instanceof InstancedMesh)||moved('positionNode')))return
  if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
  return o.geometry.boundingBox??undefined
}

/** Measures how many points of a phone's screen each piece fills at most. Draws the scene once, in one shader. Leaves, glass and
 * copies are not drawn, so their boxes answer for them. What has no box may be anywhere, and what is `near` is all round the
 * eye, so both fill it all. What `passes` can be looked `through`, because a tram that hides a street now drives on a moment
 * later. The shapes should be on the graphics card already. */
export function createEyes(display:Display,scene:Scene,camera:Camera,near:(o:Object3D)=>boolean=()=>false,passes:(o:Object3D)=>boolean=()=>false){
  let paint:MeshBasicNodeMaterial|undefined
  const numbers=new Map<Object3D,number>()
  function material(){
    if(paint)return paint
    paint=new MeshBasicNodeMaterial({side:DoubleSide,blending:NoBlending,fog:false})
    paint.name='what stands in front'
    // A shell that shows one side is not there from the other.
    paint.maskNode=uniform(0,'float').onObjectUpdate(({object})=>sided(object as Mesh)).mul(faceDirection).greaterThanEqual(0)
    paint.colorNode=vec4(uniform(0,'float').onObjectUpdate(({object})=>numbers.get(object as Object3D)??0),positionView.z.negate(),0,1)
    return paint
  }
  async function measure(through=false){
    const hides=(o:Object3D)=>solid(o)&&!(through&&passes(o))
    const {width:w,height:h}=display.domElement,target=new RenderTarget(WIDE,Math.round(WIDE*h/w),{type:FloatType,format:RGFormat,minFilter:NearestFilter,magFilter:NearestFilter,generateMipmaps:false})
    const found:Mesh[]=[],points=new Map<Object3D,number>(),was=display.getRenderTarget(),{overrideMaterial}=scene
    numbers.clear()
    try{
      scene.overrideMaterial=material()
      display.setRenderTarget(target)
      display.withKeep(o=>{
        if(!drawable(o))return false
        if(near(o)){points.set(o,Infinity);return false}
        if(!numbers.has(o)){
          found.push(o as Mesh)
          numbers.set(o,found.length)
        }
        return hides(o)
      },()=>{display.render(scene,camera)})
    }finally{
      scene.overrideMaterial=overrideMaterial
      display.setRenderTarget(was)
    }
    // The eye goes on while the numbers come back.
    const {width,height}=target,toView=camera.matrixWorldInverse.clone(),toScreen=camera.projectionMatrix.clone()
    try{
      const data=await display.readRenderTargetPixelsAsync(target,0,0,width,height) as Float32Array
      const fronts={data,width,height,row:data.length/height,step:2},view=new Matrix4(),one=new Matrix4(),own=new Float64Array(found.length+1)
      for(let y=0;y<height;y++)for(let x=0;x<width;x++)own[data[y*fronts.row+x*2]]++
      for(const [i,o] of found.entries()){
        if(hides(o)){points.set(o,own[i+1]);continue}
        const box=boxes(o)
        if(!box){points.set(o,Infinity);continue}
        view.multiplyMatrices(toView,o.matrixWorld)
        if(!(o instanceof InstancedMesh)){points.set(o,showing(box,view,toScreen,fronts));continue}
        let sum=0
        for(let i=0;i<o.count&&sum<ENOUGH;i++){
          o.getMatrixAt(i,one)
          // Copies that are not in use have no size.
          if(one.determinant())sum+=showing(box,one.premultiply(view),toScreen,fronts)
        }
        points.set(o,sum)
      }
    }finally{
      target.dispose()
      numbers.clear()
    }
    return points
  }
  return {measure,dispose(){paint?.dispose();paint=undefined}}
}
