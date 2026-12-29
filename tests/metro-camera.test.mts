import {createMetroTrain} from '../web/vehicles/m300/index.js'
import type {Car} from '../web/scene/metro-fleet.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Mesh,PerspectiveCamera,Vector3} from 'three'
import {metroSight} from '../web/scene/metro-world.js'
import type {MetroJourney} from '../web/travel/metro/journey.js'
import type {ClearGround} from '../web/scene/clearance.js'

const drawing:Record<PropertyKey,unknown>=new Proxy({},{get:(target:Record<PropertyKey,unknown>,key)=>target[key]??(()=>drawing)})
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>drawing})},configurable:true})

test('The metro view shows what is close, whatever the view before it cut away',()=>{
  const journey={walking:true,person:{x:0,y:0,z:0,bearing:0,pitch:0}}
  // The menu's street picture leaves the shared camera like this.
  Object.assign(globalThis,{innerWidth:1600,innerHeight:900})
  const camera=new PerspectiveCamera(66,16/9,.5,8000)
  const eyes=metroSight(journey as unknown as MetroJourney,camera,{} as ClearGround,{fov:66})
  const nearest=()=>{
    const half=Math.tan(camera.fov*Math.PI/360)
    return camera.near*Math.hypot(1,half,half*camera.aspect)
  }
  assert.equal(eyes.frame(undefined,1/60,false),'platform')
  assert.ok(nearest()<.25,'a wall at arm’s length stays whole')
  camera.near=.5
  eyes.frame(undefined,1/60,false)
  assert.ok(nearest()<.25,'also after another view has used the camera')
  journey.walking=false
  eyes.choose('cab')
  eyes.frame(undefined,1/60,false)
  assert.ok(nearest()<.12,'the cab shows what is right in front of the driver')
})

test('A Metro journey from the menu is not drawn off centre',()=>{
  Object.assign(globalThis,{innerWidth:1600,innerHeight:900})
  const camera=new PerspectiveCamera(),journey={walking:true,person:{x:0,y:0,z:0,bearing:0,pitch:0}}
  // The menu moves the tram aside to make room for its text.
  camera.setViewOffset(1600,900,-149,-31,1600,900)
  metroSight(journey as unknown as MetroJourney,camera,{} as ClearGround,{fov:66}).frame(undefined,1/60,false)
  assert.equal(camera.projectionMatrix.elements[8],0)
  assert.equal(camera.projectionMatrix.elements[9],0)
})

test('all three classic Metro screens fit an upright phone',()=>{
  const journey={walking:false,train:{}} as unknown as MetroJourney
  for(const stock of ['M100','M200'] as const){
    const model=createMetroTrain({stock})
    model.desk({speed:0,limit:70,distance:0,doors:0,power:0,brake:1,clock:0,stop:'Kamppi',ready:true})
    const camera=new PerspectiveCamera()
    const eyes=metroSight(journey,camera,{} as ClearGround,{fov:66})
    eyes.choose('cab')
    const panel=model.group.getObjectByName('Driver display')
    assert.ok(panel instanceof Mesh)
    const points=panel.geometry.getAttribute('position')
    for(const width of [360,390,430]){
      Object.assign(globalThis,{innerWidth:width,innerHeight:844})
      eyes.frame({model} as Car,1/60,false)
      camera.updateMatrixWorld()
      // The route, the speed and the doors.
      for(let i=0;i<12;i++){
        const point=panel.localToWorld(new Vector3().fromBufferAttribute(points,i)).project(camera)
        assert.ok(Math.abs(point.x)<1&&Math.abs(point.y)<1,stock+' at '+width+'px, corner '+i+' at '+point.toArray())
      }
    }
    model.dispose()
  }
})
