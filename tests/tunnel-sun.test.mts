import assert from 'node:assert/strict'
import test from 'node:test'
import {DirectionalLight,Group,Mesh,Scene,Vector3,type Material,type Object3D} from 'three'
import {DirectionalLightNode,LightsNode,PhongLightingModel,PhysicalLightingModel,type LightingModel,type Node,type NodeBuilder} from 'three/webgpu'
import {vec3} from 'three/tsl'
import {read,skip,TilesOnDemand} from './fixtures/baseline.mjs'
import {valueOf} from './tsl-value.mjs'
import {routesFrom} from '../web/core/route.js'
import {underRoof} from '../web/core/tunnel-sight.js'
import {mirroredSky,openSky,straight} from '../web/render/gpu/lit.js'
import {initialLevel} from '../web/render/levels.js'
import {underDecks} from '../web/core/decks.js'
import {createLighting,roofAt} from '../web/render/lighting.js'
import {createSky,type SkyRenderer,type SkyTime} from '../web/render/weather.js'
import {trainTunnels} from '../web/stations/rail/index.js'
import {section} from '../web/town/bridges/profile.js'
import {Ground,cellKey,localSurface} from '../web/town/ground/spatial.js'
import {linedTunnels} from '../web/town/places/jokeri/passages.js'
import {createTram} from '../web/vehicles/artic/index.js'
import {createTrain} from '../web/vehicles/commuter/index.js'
import {saloon} from '../web/vehicles/commuter/saloon.js'
import {createMetroTrain} from '../web/vehicles/m300/index.js'

const drawing:Record<PropertyKey,unknown>=new Proxy({},{get:(target:Record<PropertyKey,unknown>,key)=>target[key]??(()=>drawing)})
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>drawing,width:1,height:1})},configurable:true})

const renderer:SkyRenderer={toneMappingExposure:0,shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},
  getRenderTarget:()=>null,setRenderTarget(){},render(){}}
const sky=createSky(new Scene(),renderer),noon:SkyTime={season:'summer',weather:'clear',hour:13,time:10}
const open={levels:{secondary:()=>null,at:()=>null}},eye=new Vector3(179,8,-242),ahead=new Vector3(0,0,-1)
/** The light for an eye, with the ground so thin above it that it does not count as underground. */
const look=(light:ReturnType<typeof createLighting>,tunnel:number,dt=1/60)=>{
  sky.update({...noon,below:0},{position:eye},ahead,light(eye,dt,false,tunnel))
  return {seats:openSky.value,riders:straight.value,street:sky.sun.intensity}
}

test('by day no sun falls into a vehicle in a tunnel, and the street in its mouth keeps the sun',()=>{
  const light=createLighting(open,()=>initialLevel,true),outside=look(light,0)
  assert.deepEqual([outside.seats,outside.riders],[1,1])
  assert.ok(outside.street>1)
  let inside=look(light,1)
  assert.ok(inside.seats>.5,'it goes within a moment and not at once')
  for(let i=0;i<60;i++)inside=look(light,1)
  assert.ok(inside.seats<1e-6&&inside.riders<1e-6)
  assert.equal(inside.street,outside.street)
  for(let i=0;i<60;i++)inside=look(light,0)
  assert.ok(inside.seats>1-1e-6&&inside.riders>1-1e-6)
})

test('at the mouth of a tunnel the light changes softly, and after a cut the first picture is right',()=>{
  const roofed=({x}:{x:number})=>x>0,at=(x:number)=>{
    const place=new Vector3(x,8,0)
    sky.update({...noon,below:0},{position:place},ahead,createLighting(open,()=>initialLevel,true,true,undefined,roofed)(place,0))
    return [openSky.value,straight.value]
  }
  assert.deepEqual([at(-4),at(4)],[[1,1],[0,0]])
  for(const value of [...at(.5),...at(-.5)])assert.ok(value>.1&&value<.9,String(value))
})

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

test('in the cab the light comes back from the windscreen to the driver, and leaves in the same order',()=>{
  // The driver sits a metre and a half behind the glass and drives out towards -x.
  const light=createLighting(open,()=>initialLevel,true,true,undefined,({x})=>x>0),cabin=(x:number)=>light(new Vector3(x,8,0),.2,false,0,new Vector3(x-1.5,8,0))?.tunnel??NaN
  const way=[3,1.6,1.1,.75,.4,-.1,-3],out=way.map(cabin),back=way.toReversed().map(cabin).reverse()
  assert.equal(out[1],1,'dark while the glass is under the roof')
  assert.ok(out[2]<.9&&out[3]<.6&&out[4]<.4,'it comes back over the length of the cab: '+out.join())
  assert.ok(out[5]<.05,'all of it is there once the driver is out')
  assert.ok(back[5]<.01&&back[2]>.5&&back[1]>.95,back.join())
})

test('a roof ends at its mouth, and a track above it lies in the open',()=>{
  const roofed=underRoof([[[0,0,0],[50,0,0],[100,1,20]],[[0,30,200],[90,30,200]]])
  assert.ok(roofed({x:3,y:2.4,z:2})&&roofed({x:80,y:3,z:14})&&roofed({x:40,y:32.4,z:208}))
  // Short pieces of track do not carry the roof out of the mouth.
  const bent=underRoof([[[0,0,0],[5,0,0],[10,0,0],[15,0,1]]])
  assert.deepEqual([-3,-.5,.5,7,14,16,19].map(x=>bent({x,y:2.4,z:Math.max(0,(x-10)/5)})),[false,false,true,true,true,false,false])
  for(const [x,y,z] of [[-1,2.4,0],[106,3.4,22],[40,10.5,0],[40,2.4,20],[40,2.4,200]] as const)assert.ok(!roofed({x,y,z}),[x,y,z].join())
})

/** What a finish makes of white light from the sun, or from a lamp. */
function falls(material:Material,lamp=false){
  const seen:Node[]=[],real=[PhysicalLightingModel,PhongLightingModel].map(model=>model.prototype.direct)
  const note=({lightColor}:{lightColor:Node})=>{seen.push(lightColor)}
  PhysicalLightingModel.prototype.direct=PhongLightingModel.prototype.direct=note
  try{
    const {setupLightingModel}=material as Material&{setupLightingModel?():LightingModel}
    const input={lightNode:lamp?new LightsNode():new DirectionalLightNode(new DirectionalLight()),lightColor:vec3(1),lightDirection:vec3(0,1,0)}
    setupLightingModel?.call(material).direct(input as unknown as Parameters<LightingModel['direct']>[0],{} as NodeBuilder)
  }finally{[PhysicalLightingModel,PhongLightingModel].forEach((model,i)=>{model.prototype.direct=real[i]})}
  return seen[0]?valueOf(seen[0])[0]:1
}
const unlit=(material:Material)=>/^MeshBasic/.test(material.type)
function finishesOf(model:Object3D){
  const found=new Set<Material>()
  model.traverse(o=>{if(o instanceof Mesh)for(const m of [o.material].flat() as Material[])if(!unlit(m))found.add(m)})
  return [...found]
}

test('train, Metro and tram lose the sun in a tunnel, and keep their lamps',()=>{
  // The rooms of a train are models of their own.
  const cars=Array.from({length:4},()=>({group:new Group()})),room=new Group()
  room.add(...cars.map(({group})=>group))
  saloon(cars)
  const vehicles={train:createTrain().group,'room of a train':room,Metro:createMetroTrain().group,tram:createTram().group}
  for(const [name,model] of Object.entries(vehicles)){
    const finishes=finishesOf(model)
    assert.ok(finishes.length,name)
    for(const material of finishes){
      straight.value=1
      assert.equal(falls(material),1)
      straight.value=0
      assert.equal(falls(material),0,name+' '+material.type)
      assert.equal(falls(material,true),1)
    }
  }
  straight.value=1
})

test('the map knows every roof over a track, however thin the ground on it, and none where the sky is open',{skip},()=>{
  const paths=read('paths.rc') as ConstructorParameters<typeof Ground>[1]&Parameters<typeof routesFrom>[0]
  const roofed=underRoof([...trainTunnels(paths),...linedTunnels(paths)])
  const ground=new Ground(read('city.json') as ConstructorParameters<typeof Ground>[0],paths,section)
  ground.tiles=new TilesOnDemand(ground.keys)
  // Metres of ground above an eye. A track lies on the ground wherever it is open.
  const THIN=1,seen=new Set<string>(),wrong:string[]=[]
  let under=0
  for(const [key,route] of Object.entries(routesFrom(paths)))for(let s=0,before=false;s<route.length;s+=12){
    const {x,y,z}=route.pose(s),place=[x,y,z].map(v=>Math.round(v/6)).join(),tile=ground.tiles.get(cellKey(x,z)),above={x,y:y+2.4,z}
    // Lines share most of their tracks.
    if(!tile||seen.has(place))continue
    seen.add(place)
    const over=localSurface(tile,x,z).y-above.y,roof=roofed(above)
    under+=Number(roof)
    // The lid of a tram tunnel is a deck, and not the ground. A portal stands a little way out of the hill.
    const now=over>THIN&&!roof||roof&&over<-THIN&&!roofAt(ground,x,above.y,z)
    if(now&&before)wrong.push(`${key} ${s} ${over.toFixed(1)}`)
    before=now
  }
  assert.ok(under>500,String(under))
  assert.deepEqual(wrong,[])
})
