import {BoxGeometry,BufferAttribute,Color,DirectionalLight,HemisphereLight,InstancedMesh,PerspectiveCamera,Scene,type Light,type Material,type Mesh} from 'three'
import {WebGPURenderer,type LightsNode,type Node} from 'three/webgpu'
import {mix,output,positionView,positionWorld,vec3} from 'three/tsl'

interface Builder{
  scene:Scene;camera:PerspectiveCamera;material:Material;lightsNode:LightsNode;context:{material?:Material}
  uniforms:Record<'vertex'|'fragment'|'compute',{node:Node}[]>
  fragmentShader:string;vertexShader:string;computeShader:string;fogNode?:Node
  sortBindingGroups():void
  build():void
}
interface Cardless{
  backend:{device:object|null;createNodeBuilder(drawn:Mesh|Node,renderer:WebGPURenderer):Builder}
  lighting:{createNode(lights:Light[]):LightsNode}
}
/** Everything that answers to any call and any name with itself, for a canvas that nobody looks at. */
const anything:object=new Proxy(()=>anything,{get:(_,key)=>key===Symbol.toPrimitive?()=>0:anything,set:()=>true})

/** A box to draw a material on. `extra` names attributes of four numbers that its shader reads. */
export function boxOf(material:Material,extra:readonly string[]=[]):Mesh{
  const box=new BoxGeometry(),points=box.attributes.position.count
  for(const name of extra)box.setAttribute(name,new BufferAttribute(new Float32Array(points*4),4))
  const mesh=new InstancedMesh(box,material,1)
  mesh.receiveShadow=true
  mesh.setColorAt(0,new Color())
  return mesh
}
/** The shader of a mesh, which Three writes in full here. Only the graphics card is missing. */
function written(mesh:Mesh,haze=false):Builder{
  const saved=globalThis.document,material=mesh.material as Material
  Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>anything})}})
  try{
    const canvas={addEventListener(){},removeEventListener(){},style:{},width:8,height:8} as unknown as HTMLCanvasElement
    const renderer=Object.assign(new WebGPURenderer({canvas}),{hasCompatibility:()=>true,hasFeature:()=>false}),{backend,lighting}=renderer as unknown as Cardless
    backend.device={limits:{maxUniformBufferBindingSize:65536,maxStorageBufferBindingSize:134217728},features:new Set()}
    const builder=backend.createNodeBuilder(mesh,renderer)
    Object.assign(builder,{scene:new Scene(),camera:new PerspectiveCamera(),material,lightsNode:lighting.createNode([new DirectionalLight(),new HemisphereLight()]),
      // The order of the groups is kept with those of a real card.
      sortBindingGroups(){}})
    builder.context.material=material
    // The haze of the game needs the way from the eye to a point and the height of it.
    if(haze)builder.fogNode=mix(output,vec3(positionWorld.y),positionView.z.clamp(0,1))
    builder.build()
    return builder
  }finally{Object.assign(globalThis,{document:saved})}
}

/** What a pixel of a mesh runs, under a sun that throws no shadow. */
export const fragmentOf=(mesh:Mesh):string=>written(mesh).fragmentShader
/** What a corner of a mesh runs. */
export const vertexOf=(mesh:Mesh):string=>written(mesh).vertexShader

/** What one point of a piece of computing runs. */
export function computeOf(work:Node):string{
  const saved=globalThis.document
  Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>anything})}})
  try{
    const canvas={addEventListener(){},removeEventListener(){},style:{},width:8,height:8} as unknown as HTMLCanvasElement
    const renderer=Object.assign(new WebGPURenderer({canvas}),{hasCompatibility:()=>true,hasFeature:()=>false}),{backend}=renderer as unknown as Cardless
    backend.device={limits:{maxUniformBufferBindingSize:65536,maxStorageBufferBindingSize:134217728},features:new Set()}
    const builder=backend.createNodeBuilder(work,renderer)
    Object.assign(builder,{compute:work,sortBindingGroups(){}})
    builder.build()
    return builder.computeShader
  }finally{Object.assign(globalThis,{document:saved})}
}

/** The uniforms in the shader of a material, or in its part for corners or for pixels alone. A card counts the pictures of each part by itself. */
export function uniformsOf(material:Material,part?:'vertex'|'fragment',extra?:readonly string[]):Node[]{
  const {uniforms}=written(boxOf(material,extra))
  return (part?uniforms[part]:Object.values(uniforms).flat()).map(uniform=>uniform.node)
}

/** How many values the corners of a mesh hand on to its pixels, and with `haze` in that of the game. The side that a pixel sees takes the place of one. */
export const handedOn=(mesh:Mesh,haze=false):number=>{
  const head=written(mesh,haze).fragmentShader.split('fn main(')[1]?.split('->')[0]??''
  return head.match(/@location|@builtin\( front_facing/g)?.length??0
}
