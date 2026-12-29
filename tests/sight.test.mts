import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,PerspectiveCamera,Raycaster,Vector2,type Group,type Material,type Object3D,type Vector3} from 'three'
import {levels,startGraphics} from '../web/render/levels.js'

const pen:object=new Proxy({},{get:(_,key)=>key==='createLinearGradient'?()=>({addColorStop(){}}):key==='measureText'?()=>({width:10}):()=>undefined,set:()=>true})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
// Models keep the level they are built with, so load them as a phone does.
startGraphics(levels.findIndex(level=>level.compact))
const {driverView,sights}=await import('../web/vehicles/desk/sight.js')
const {createTram}=await import('../web/vehicles/artic/index.js'),{createX34}=await import('../web/vehicles/x34/index.js')
const {createValmet}=await import('../web/vehicles/valmet/index.js'),{createTram:createPub}=await import('../web/vehicles/sparakoff/index.js')
const {runningTrain}=await import('../web/vehicles/commuter/service.js'),{createMetroTrain}=await import('../web/vehicles/m300/index.js')

interface Cabbed {sections:readonly {group:Object3D}[];driverEye:{position:Vector3;pitch?:number}}
const train=(stock:'sm2'|'sm4'|'sm5'|'sm7')=>()=>{
  const car=runningTrain({line:'I',destination:'Helsinki',number:7,detail:'high'},stock)
  car.inside(true)
  return car
}
const cars:Record<keyof typeof sights,()=>Cabbed&{group:Group}>={
  x54:createTram,x34:createX34,valmet:createValmet,sparakoff:createPub,sm2:train('sm2'),sm4:train('sm4'),sm5:train('sm5'),sm7:train('sm7'),
  M100:()=>createMetroTrain({stock:'M100'}),M200:()=>createMetroTrain({stock:'M200'}),M300:()=>createMetroTrain({stock:'M300'})
}
const clear=({material}:Mesh)=>(Array.isArray(material)?material:[material]).every((m:Material)=>m.transparent)

test('a phone held upright sees the street up to the edge of its picture from every cab',()=>{
  for(const name of Object.keys(cars) as (keyof typeof cars)[]){
    const car=cars[name](),{position,pitch=-.05}=car.driverEye,body=car.sections[0].group
    for(const [w,h] of [[390,844],[360,800],[390,700]]){
      const seen=driverView(w/h,66,sights[name]),eye=new PerspectiveCamera(seen.fov,w/h,.065,60)
      eye.setViewOffset(w,h,0,seen.shift*h,w,h)
      eye.position.copy(position)
      eye.position.y+=seen.lift
      eye.position.z+=seen.back
      eye.rotation.set(pitch-seen.tilt,0,0,'YXZ')
      body.add(eye)
      car.group.updateMatrixWorld(true)
      const ray=new Raycaster(),solid:Object3D[]=[]
      body.traverseVisible(o=>{if(o instanceof Mesh&&!clear(o))solid.push(o)})
      for(const x of [0,.5]){
        ray.setFromCamera(new Vector2(x,.99),eye)
        const [hit]=ray.intersectObjects(solid,false)
        assert.ok(!hit,`${name} ${w}×${h}: ${hit?.object.name} hangs into the picture at ${hit?.distance.toFixed(2)} m`)
      }
      eye.removeFromParent()
    }
  }
})
