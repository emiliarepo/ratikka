import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene,type RenderTarget} from 'three'
import {createRainlight} from '../web/render/rainlight/index.js'
import {mirrorNormal,pane,street} from '../web/render/rainlight/shaders.js'
import {createSky,type SkyRenderer} from '../web/render/weather.js'

type Weather='rain'|'clear'
/** One tram at the origin, pointing along z, and a display that only notes what it draws into. */
function stand(){
  const drawn:(RenderTarget|null)[]=[],scene=new Scene(),camera=new PerspectiveCamera(60,1.6,.1,4000)
  let target:RenderTarget|null=null,rebound=0
  const display={shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},toneMappingExposure:1,
    getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,setRenderTarget(to:RenderTarget|null){target=to},
    adopt(){},rebind(){rebound++},render(){drawn.push(target)}}
  const sky=createSky(scene,display as unknown as SkyRenderer)
  const car=new Group(),glass=new Mesh(undefined,new MeshBasicMaterial({transparent:true}))
  glass.name='glass'
  car.add(glass)
  const empty=new Group(),model={group:new Group()},layers={terrain:empty,buildings:empty,trees:empty,objects:empty,landmarks:empty,bridges:empty}
  const city={active:new Map<string,never>(),layers,square:[],university:model,ring:model,ground:{surface:()=>({y:0})}}
  const tram={group:car,sections:[{group:new Group(),length:20}]}
  const rainlight=createRainlight(display as unknown as Parameters<typeof createRainlight>[0],scene,camera,city,sky,{player:tram,visible:[]})
  const frame=(x:number,weather:Weather='clear')=>{
    camera.position.set(x,4,0)
    camera.updateMatrixWorld()
    drawn.length=0
    rainlight.update({weather,season:'autumn',hour:12},3)
    return drawn
  }
  return {frame,rebound:()=>rebound}
}

test('the mirror in the panes keeps its side while the eye crosses the middle of the tram',()=>{
  const {frame}=stand()
  frame(3)
  assert.equal(mirrorNormal.value.x,1)
  for(const x of [.3,-.1,-.3])frame(x)
  assert.equal(mirrorNormal.value.x,1,'it flips on the middle line')
  for(let i=0;i<4;i++)frame(-3)
  assert.equal(mirrorNormal.value.x,-1)
})

test('only rain draws the street in the ground, and new sizes reach steady materials',()=>{
  const {frame,rebound}=stand()
  assert.ok(!frame(3).includes(street.target))
  assert.equal(street.live.value,0)
  const before=rebound()
  assert.ok(frame(3.5,'rain').includes(street.target))
  assert.equal(street.live.value,1)
  assert.equal(rebound(),before+1)
  frame(4,'rain')
  assert.equal(rebound(),before+1)
  assert.ok(pane.live.value>0)
})
