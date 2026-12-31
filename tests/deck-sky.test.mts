import assert from 'node:assert/strict'
import test from 'node:test'
import {Scene,Vector3} from 'three'
import type {SkyRenderer,SkyTime} from '../web/render/weather.js'

const drawing:Record<PropertyKey,unknown>=new Proxy({},{get:(target:Record<PropertyKey,unknown>,key)=>target[key]??(()=>drawing)})
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>drawing,width:1,height:1})},configurable:true})
// What mirrors the sky has a number of its own on Ultra alone, and the modules read the step when they load.
const initialLevel=(await import('../web/render/levels.js')).startGraphics(5)
const [{mirroredSky,openSky,straight},{underDecks},{createLighting},{createSky}]=await Promise.all([
  import('../web/render/gpu/lit.js'),import('../web/core/decks.js'),import('../web/render/lighting.js'),import('../web/render/weather.js')])
const renderer:SkyRenderer={toneMappingExposure:0,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},
  getRenderTarget:()=>null,setRenderTarget(){},render(){}}
const sky=createSky(new Scene(),renderer),noon:SkyTime={season:'summer',weather:'clear',hour:13,time:10}
const open={levels:{secondary:()=>null,at:()=>null}},eye=new Vector3(179,8,-242),ahead=new Vector3(0,0,-1)

test('below a bridge on Ultra nothing mirrors the open sky, and the eye above it or beside it sees all of it',()=>{
  // A deck of a metre that climbs from 9 m to 19 m.
  const decked=underDecks([{points:[[0,9,-20],[100,19,-20],[100,19,20],[0,9,20]],thickness:1}])
  assert.deepEqual([decked(2,4,0),decked(98,14,0),decked(-1,4,0),decked(2,4,21),decked(2,12,0),decked(98,21,0)],[1,1,0,0,0,0])
  const at=(x:number)=>{
    const light=createLighting(open,()=>initialLevel,true,true,undefined,undefined,decked)(new Vector3(x,4,0),0)
    sky.update({...noon,below:0},{position:new Vector3(x,4,0)},ahead,light)
    return [mirroredSky.value,openSky.value,sky.u.decked.value,straight.value]
  }
  assert.deepEqual([at(-4),at(20)],[[1,1,0,1],[0,.5,1,1]],'the cab keeps half of its daylight')
  assert.ok(at(.5)[2]>.1&&at(.5)[2]<.95)
  // A bridge for a street does the same there, and is a full roof on the other steps.
  const street={levels:{secondary:()=>null,at:()=>({y:12})}}
  for(const [over,want] of [[decked,[0,.5,1]],[undefined,[0,0,0]]] as const){
    sky.update({...noon,below:0},{position:eye},ahead,createLighting(street,()=>initialLevel,true,true,undefined,undefined,over)(eye,0))
    assert.deepEqual([mirroredSky.value,openSky.value,sky.u.decked.value],want)
  }
})
