import test from 'node:test'
import assert from 'node:assert/strict'
import {Data3DTexture,PerspectiveCamera,Scene,Texture} from 'three'
import {vec3,texture} from 'three/tsl'
import {bePage,createCard} from './fixtures/gpu-card.mjs'
import {Display} from '../web/render/gpu/display.js'
import {createMist,lowMist} from '../web/render/optics/mist.js'
import {opticsUniforms} from '../web/render/optics/steps.js'
import {showers} from '../web/render/showers.js'
import {createSky,skyUniforms,type Season,type Weather} from '../web/render/weather.js'

bePage()
type Given=Parameters<typeof createMist>
/** The air of a street, on a graphics card that notes all that a shader reads. */
async function setup(){
  const card=createCard()
  card.plug()
  const device=await (await navigator.gpu.requestAdapter())?.requestDevice(),display=new Display(card.canvas,device)
  await display.init()
  const sky=skyUniforms(),u=opticsUniforms(),eye=new PerspectiveCamera(),map=()=>texture(new Texture())
  const mist=createMist(display,{ray:(uv=>vec3(uv,-1)) as Given[1]['ray']},sky,u,new Data3DTexture(new Uint8Array(1),1,1,1),{sun:map(),distantSun:map()})
  return {card,look(x:number,beam:number,low=0){
    eye.position.x=x
    eye.updateMatrixWorld()
    u.scattering.value=beam
    sky.mist.value=low
    card.take()
    const seen=mist.update(eye)
    return {seen,work:card.take()}
  }}
}

test('clear air costs nothing, and the first sunbeam or mist after it is what it would have been without a rest',async()=>{
  for(const [beam,low] of [[.4,0],[0,.94]] as const){
    const rested=await setup(),busy=await setup()
    // While the game loads, the walk is built once, but nobody reads it.
    assert.equal(rested.look(0,0).work.length,1)
    for(let x=1;x<20;x++){
      assert.deepEqual(rested.look(x,0),{seen:false,work:[]})
      busy.look(x,.1+x*.01,.3)
    }
    const first=rested.look(20,beam,low)
    assert.ok(first.seen)
    assert.equal(first.work.length,1,'in the same picture')
    assert.deepEqual(first,busy.look(20,beam,low),'nothing is left from before the rest')
    assert.notDeepEqual(first.work,busy.look(21,beam,low).work,'the note tells two places apart')
    assert.deepEqual(rested.look(21,0),{seen:false,work:[]})
    // All that the walk knows is in that note, as it only writes to its grid.
    assert.match(rested.card.code(),/texture_storage_3d<\s*rgba16float,\s*write\s*>/)
  }
})

test('the roofs of stations are drawn for low mist and for rain, and in the same picture',()=>{
  const sky=createSky(new Scene(),{toneMappingExposure:0,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},getRenderTarget:()=>null,setRenderTarget(){},render(){}})
  const eye=new PerspectiveCamera(),asked:boolean[]=[],open=()=>1
  const update=showers(new Scene(),sky,undefined,{update(_:unknown,wanted:boolean){asked.push(wanted)},open} as unknown as Parameters<typeof showers>[3])
  const wanted=(weather:Weather,hour:number,season:Season='summer')=>{
    const night=sky.update({weather,hour,season,time:0},eye,eye.position,{post:true,cover:0,adaptation:0})
    update({weather,night,time:0},{view:'exterior'},2,eye)
    return [asked.pop(),lowMist(sky.u)>0]
  }
  assert.deepEqual(wanted('clear',13),[false,false])
  assert.deepEqual(wanted('clear',13,'winter'),[true,true],'the sun is low all day')
  assert.deepEqual(wanted('mist',13),[true,true])
  assert.equal(wanted('rain',13)[0],true)
  assert.deepEqual(wanted('clear',13),[false,false])
})
