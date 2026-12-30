import {BoxGeometry,Color,DirectionalLight,HemisphereLight,InstancedMesh,Mesh,PerspectiveCamera,Scene,type Light,type Material} from 'three'
import {WebGPURenderer,type LightsNode,type Node} from 'three/webgpu'

interface Builder{
  scene:Scene;camera:PerspectiveCamera;material:Material;lightsNode:LightsNode;context:{material?:Material}
  uniforms:Record<'vertex'|'fragment'|'compute',{node:Node}[]>
  fragmentShader:string
  sortBindingGroups():void
  build():void
}
interface Cardless{
  backend:{createNodeBuilder(mesh:Mesh,renderer:WebGPURenderer):Builder}
  lighting:{createNode(lights:Light[]):LightsNode}
}
/** Everything that answers to any call and any name with itself, for a canvas that nobody looks at. */
const anything:object=new Proxy(()=>anything,{get:(_,key)=>key===Symbol.toPrimitive?()=>0:anything,set:()=>true})

/** The shader of a material, which Three writes in full here. Only the graphics card is missing. */
function written(material:Material,on?:Mesh):Builder{
  const saved=globalThis.document
  Object.assign(globalThis,{document:{createElement:()=>({getContext:()=>anything})}})
  try{
    const canvas={addEventListener(){},removeEventListener(){},style:{},width:8,height:8} as unknown as HTMLCanvasElement
    const renderer=Object.assign(new WebGPURenderer({canvas}),{hasCompatibility:()=>true,hasFeature:()=>true}),{backend,lighting}=renderer as unknown as Cardless
    const box=new InstancedMesh(new BoxGeometry(),material,1),mesh=on??box
    box.setColorAt(0,new Color())
    const builder=backend.createNodeBuilder(mesh,renderer)
    Object.assign(builder,{scene:new Scene(),camera:new PerspectiveCamera(),material,lightsNode:lighting.createNode([new DirectionalLight(),new HemisphereLight()]),
      // The order of the groups is kept with those of a real card.
      sortBindingGroups(){}})
    builder.context.material=material
    builder.build()
    return builder
  }finally{Object.assign(globalThis,{document:saved})}
}
export const uniformsOf=(material:Material):Node[]=>Object.values(written(material).uniforms).flat().map(uniform=>uniform.node)
/** How many values the corners of a mesh hand on to its pixels. */
export const handedOn=(mesh:Mesh):number=>[...written(mesh.material as Material,mesh).fragmentShader.matchAll(/@location\( ?\d+ ?\) \w+ : /g)].length
