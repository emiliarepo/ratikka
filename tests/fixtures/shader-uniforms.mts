import {BoxGeometry,BufferAttribute,Color,DirectionalLight,HemisphereLight,InstancedMesh,PerspectiveCamera,Scene,type Light,type Material} from 'three'
import {WebGPURenderer,type LightsNode,type Node} from 'three/webgpu'

interface Builder{
  scene:Scene;camera:PerspectiveCamera;material:Material;lightsNode:LightsNode;context:{material?:Material}
  uniforms:Record<'vertex'|'fragment'|'compute',{node:Node}[]>
  sortBindingGroups():void
  build():void
  fragmentShader:string
}
interface Cardless{
  backend:{device:object|null;createNodeBuilder(mesh:InstancedMesh,renderer:WebGPURenderer):Builder}
  lighting:{createNode(lights:Light[]):LightsNode}
}
/** Everything that answers to any call and any name with itself, for a canvas that nobody looks at. */
const anything:object=new Proxy(()=>anything,{get:(_,key)=>key===Symbol.toPrimitive?()=>0:anything,set:()=>true})

/** The shader of a material, which Three writes in full here. Only the graphics card is missing. `extra` names attributes of four numbers. */
function written(material:Material,extra:string[]=[]):Builder{
  const saved=globalThis.document
  Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>anything})}})
  try{
    const canvas={addEventListener(){},removeEventListener(){},style:{},width:8,height:8} as unknown as HTMLCanvasElement
    const renderer=new WebGPURenderer({canvas}),{backend,lighting}=renderer as unknown as Cardless
    backend.device={limits:{maxUniformBufferBindingSize:65536,maxStorageBufferBindingSize:134217728},features:new Set()}
    const box=new BoxGeometry(),points=box.attributes.position.count
    for(const name of extra)box.setAttribute(name,new BufferAttribute(new Float32Array(points*4),4))
    const mesh=new InstancedMesh(box,material,1)
    mesh.receiveShadow=true
    mesh.setColorAt(0,new Color())
    const builder=backend.createNodeBuilder(mesh,renderer)
    Object.assign(builder,{scene:new Scene(),camera:new PerspectiveCamera(),material,lightsNode:lighting.createNode([new DirectionalLight(),new HemisphereLight()]),
      // The order of the groups is kept with those of a real card.
      sortBindingGroups(){}})
    builder.context.material=material
    builder.build()
    return builder
  }finally{Object.assign(globalThis,{document:saved})}
}

/** The uniforms in the shader of a material. */
export const uniformsOf=(material:Material):Node[]=>Object.values(written(material).uniforms).flat().map(uniform=>uniform.node)

/** How many values the points of a shape hand on to its pixels. */
export const inputsOf=(material:Material,extra:string[]):number=>{
  const head=written(material,extra).fragmentShader.split('fn main(')[1]?.split('->')[0]??''
  return head.match(/@location|@builtin\( front_facing/g)?.length??0
}
