import assert from 'node:assert/strict'
import test from 'node:test'
import {RenderTarget,type Object3D} from 'three'
import {Parts,type Backend,type Context} from '../web/render/gpu/parts.js'

/** A backend that writes down what each pass was asked to do. */
function fake(){
  const log:string[]=[],info={update(_object:Object3D,_count:number,_instances:number){}},drawings=new Map<object,Record<string,unknown>>()
  const open=(descriptor:{colorAttachments:{loadOp:string}[];depthStencilAttachment:{depthLoadOp:string}})=>{
    log.push(descriptor.colorAttachments[0].loadOp+'/'+descriptor.depthStencilAttachment.depthLoadOp)
    return {end(){log.push('end')}}
  }
  const backend:Backend={
    get:of=>drawings.get(of)!,
    beginRender(context){
      const descriptor={colorAttachments:[{loadOp:'clear'}],depthStencilAttachment:{depthLoadOp:'clear'}}
      drawings.set(context,{descriptor,encoder:{beginRenderPass:open},currentPass:open(descriptor)})
    },
    finishRender(context){(drawings.get(context) as {currentPass:{end():void}}).currentPass.end()},
    draw({one}:{context:Context;one?:boolean}){info.update({isMesh:true,isInstancedMesh:!one} as unknown as Object3D,90_000,1);log.push('draw')},
    updateViewport(){log.push('viewport')},
    updateScissor(){log.push('scissor')},
    _resetRenderContextData(drawing){Object.assign(drawing,{fresh:true})},
  }
  const parts=new Parts(backend,info)
  const picture=(context:Context,draws:number,one=false)=>{
    log.length=0
    backend.beginRender(context)
    for(let i=0;i<draws;i++)backend.draw({context,one} as {context:Context},info)
    backend.finishRender(context)
    return log.join(' ')
  }
  return {parts,backend,picture,drawings}
}
const context=(options={}):Context=>({renderTarget:new RenderTarget(4,4,{samples:4,storeMultisampledColorBuffer:true,...options}),
  occlusionQueryCount:0,depth:true,stencil:false,viewport:true,scissor:false})

void test('a large picture goes on in further passes from the samples of the one before',()=>{
  const {picture}=fake(),street=context()
  assert.equal(picture(street,5),'clear/clear draw draw end load/load viewport draw draw end load/load viewport draw end')
})
void test('the parts are even once the size of the picture is known, and never more than three',()=>{
  const {picture}=fake(),street=context()
  picture(street,12)
  const second=picture(street,12).split(' end').map(part=>part.split('draw').length-1).filter(Boolean)
  assert.deepEqual(second,[4,4,4])
})
void test('a single large shape counts for the quarter of it that is in the view',()=>{
  const {picture}=fake(),parts=(one:boolean)=>picture(context(),8,one).match(/end/g)?.length
  assert.deepEqual([parts(false),parts(true)],[4,1])
})
void test('a small picture, and one that loses its samples, stay whole',()=>{
  const {picture}=fake()
  assert.equal(picture(context(),2),'clear/clear draw draw end')
  for(const options of [{storeMultisampledColorBuffer:false},{storeMultisampledDepthBuffer:false},{samples:0}])
    assert.equal(picture(context(options),9).match(/end/g)?.length,1)
})
void test('nothing is cut while a recording is made',()=>{
  const {backend,parts,drawings}=fake(),street=context()
  backend.beginRender(street)
  Object.assign(drawings.get(street)!,{currentPass:{finish(){}}})
  for(let i=0;i<9;i++)backend.draw({context:street},{})
  assert.equal(parts.full(street),false)
})
