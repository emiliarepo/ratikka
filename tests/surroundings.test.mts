import {test} from 'node:test'
import assert from 'node:assert/strict'
import {IrradianceNode,type Node,type NodeBuilder} from 'three/webgpu'
import {LampLighting} from '../web/render/gpu/lamplight.js'

type Given=ConstructorParameters<typeof LampLighting>
type Lights={setupLights(builder:NodeBuilder,nodes:unknown[]):void}

/** What light reaches a surface, with plain numbers in place of shader nodes. */
function reaches(even:number,painted:number,around:(even:number)=>number){
  const sum={value:0,addAssign(n:{value:number}){sum.value+=n.value},assign(n:{value:number}){sum.value=n.value}}
  const part={toStack(){}},reflectedLight={directDiffuse:part,directSpecular:part,indirectDiffuse:part,indirectSpecular:part}
  const builder={context:{irradiance:sum,reflectedLight}} as unknown as NodeBuilder
  const sky={build(){sum.addAssign({value:even})}},glow=new IrradianceNode({value:painted} as unknown as Node<'vec3'>)
  Object.assign(glow,{build(){glow.setup(builder)}})
  const lighting=new LampLighting({shine(){}} as unknown as Given[0],
    {light:(_p:unknown,_n:unknown,{value}:{value:number})=>({value:around(value)})} as unknown as Given[1])
  ;(lighting.createNode() as unknown as Lights).setupLights(builder,[sky,glow])
  return sum.value
}

test('the handrails of a bridge light its walkway, whatever light comes from around',()=>{
  // The light in the middle of a walkway before there is light from around, and with it.
  assert.equal(reaches(.25,2,even=>even),2.25)
  assert.equal(reaches(.25,2,()=>.125),2.125,'only the even light of the sky is replaced')
})
