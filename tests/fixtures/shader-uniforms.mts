import {BoxGeometry,Color,DirectionalLight,HemisphereLight,InstancedMesh,PerspectiveCamera,Scene,type Light,type Material} from 'three'
import {WebGPURenderer,type LightsNode,type Node} from 'three/webgpu'

interface Builder{
  scene:Scene;camera:PerspectiveCamera;material:Material;lightsNode:LightsNode;context:{material?:Material}
  uniforms:Record<'vertex'|'fragment'|'compute',{node:Node}[]>
  sortBindingGroups():void
  build():void
}
interface Cardless{
  backend:{createNodeBuilder(mesh:InstancedMesh,renderer:WebGPURenderer):Builder}
  lighting:{createNode(lights:Light[]):LightsNode}
}
/** Everything that answers to any call and any name with itself, for a canvas that nobody looks at. */
const anything:object=new Proxy(()=>anything,{get:(_,key)=>key===Symbol.toPrimitive?()=>0:anything,set:()=>true})

/** The uniforms in the shader of a material, which Three writes in full here. Only the graphics card is missing. */
export function uniformsOf(material:Material):Node[]{
  const saved=globalThis.document
  Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>anything})}})
  try{
    const canvas={addEventListener(){},removeEventListener(){},style:{},width:8,height:8} as unknown as HTMLCanvasElement
    const renderer=new WebGPURenderer({canvas}),{backend,lighting}=renderer as unknown as Cardless
    const mesh=new InstancedMesh(new BoxGeometry(),material,1)
    mesh.setColorAt(0,new Color())
    const builder=backend.createNodeBuilder(mesh,renderer)
    Object.assign(builder,{scene:new Scene(),camera:new PerspectiveCamera(),material,lightsNode:lighting.createNode([new DirectionalLight(),new HemisphereLight()]),
      // The order of the groups is kept with those of a real card.
      sortBindingGroups(){}})
    builder.context.material=material
    builder.build()
    return Object.values(builder.uniforms).flat().map(uniform=>uniform.node)
  }finally{Object.assign(globalThis,{document:saved})}
}
