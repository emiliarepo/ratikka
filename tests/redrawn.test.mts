import test from 'node:test'
import assert from 'node:assert/strict'
import {CanvasTexture,DataTexture,Mesh,MeshStandardMaterial,PerspectiveCamera,PlaneGeometry,Scene,type Texture} from 'three'
import {MeshStandardNodeMaterial,type Node} from 'three/webgpu'
import {texture} from 'three/tsl'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {startGraphics} from '../web/render/levels.js'
import {scenePicture} from '../web/render/gpu/passes.js'
import {blankDrawing,ownTexture} from '../web/render/gpu/nodes.js'

// Ultra puts each picture together with those before it. Where a screen has a new number nothing moves, and the old one stayed below it for
// a third of a second. Every surface with a picture that the page draws says so in its mark, whatever kind of material it has.
bePage()
startGraphics(5)
const {createDisplay}=await import('../web/render/gpu/display.js')

async function stand(){
  const card=createCard(),shaders:string[]=[],mixes:(GPUBlendState|undefined)[]=[]
  card.plug()
  const ask=navigator.gpu.requestAdapter
  navigator.gpu.requestAdapter=async()=>{
    const adapter=await ask.call(navigator.gpu)
    if(!adapter)return null
    const make=adapter.requestDevice.bind(adapter)
    adapter.requestDevice=async()=>{
      const device=await make(),shader=device.createShaderModule.bind(device)
      device.createShaderModule=what=>{shaders.push(what.code);return shader(what)}
      const pipeline=device.createRenderPipeline.bind(device)
      device.createRenderPipeline=what=>{mixes.push([...what.fragment?.targets??[]][0]?.blend);return pipeline(what)}
      return device
    }
    return adapter
  }
  const display=await createDisplay(card.canvas),scene=new Scene(),eye=new PerspectiveCamera(55,16/9,.5,300)
  display.setSize(320,180,false)
  eye.position.set(0,0,20)
  const place=scenePicture(320,180)
  display.setRenderTarget(place)
  const draw=()=>{display.beginFrame();display.render(scene,eye)}
  return {display,draw,place,mixes,marked(){const n=shaders.filter(code=>/\* 1\.28/.test(code)).length;shaders.length=0;return n},
    add(paint:Mesh['material']){const mesh=new Mesh(new PlaneGeometry(2,2),paint);scene.add(mesh);return mesh}}
}
const drawn=()=>new CanvasTexture(document.createElement('canvas'))
const scanned=()=>{
  const map=new DataTexture(new Uint8Array(4),1,1),{magFilter,minFilter,generateMipmaps}=drawn()
  // As alike as two pictures can be to Three.
  return Object.assign(map,{magFilter,minFilter,generateMipmaps,needsUpdate:true})
}

test('whatever shows a picture that the page draws is marked, and nothing else',async()=>{
  const {draw,marked,add}=await stand()
  // Half as bright, as the card does not build the same shader twice.
  const own=(stand:Texture,map:Texture)=>Object.assign(new MeshStandardNodeMaterial(),{colorNode:(ownTexture(stand,()=>map) as unknown as Node<'vec4'>).mul(.5)})
  for(const [what,paint,wanted] of [
    ['a scanned wall',new MeshStandardMaterial({map:scanned()}),0],
    ['a sign on a wall',new MeshStandardMaterial({map:drawn()}),1],
    ['a lit sign',new MeshStandardMaterial({emissiveMap:drawn()}),1],
    ['a shader that reads a drawing',Object.assign(new MeshStandardNodeMaterial(),{colorNode:texture(drawn())}),1],
    ['a tram whose drawing comes later',own(blankDrawing(),drawn()),1],
    ['a pane with letters',new MeshStandardMaterial({map:drawn(),transparent:true}),0],
  ] as const){
    const mesh=add(paint)
    draw()
    assert.equal(marked(),wanted,what)
    mesh.removeFromParent()
  }
})

test('the display hears when a picture is drawn anew, and not when it is first shown',async()=>{
  const {display,draw,add}=await stand(),speed=drawn(),wall=scanned()
  speed.needsUpdate=true
  add(new MeshStandardMaterial({map:speed}))
  add(new MeshStandardMaterial({map:wall}))
  draw();draw()
  assert.equal(display.redrawn,false,'the first look at it has no past')
  wall.needsUpdate=true
  draw()
  assert.equal(display.redrawn,false,'the light on the ground is no display')
  speed.needsUpdate=true
  draw()
  assert.equal(display.redrawn,true)
})

test('a pane leaves the mark of what stands behind it, and only where there are marks',async()=>{
  const {display,draw,place,mixes,add}=await stand()
  add(new MeshStandardMaterial({transparent:true,opacity:.2,depthWrite:false}))
  const alpha=()=>{mixes.length=0;draw();return mixes.map(mix=>mix?.alpha)}
  assert.deepEqual(alpha(),[{srcFactor:'one',dstFactor:'one-minus-src-alpha',operation:'add'}],'a mirror needs to know how much it holds')
  const city=scenePicture(320,180)
  assert.equal(city.texture.format,place.texture.format)
  city.texture.userData.marks=2
  display.setRenderTarget(city)
  assert.deepEqual(alpha(),[{srcFactor:'zero',dstFactor:'one',operation:'add'}])
})
