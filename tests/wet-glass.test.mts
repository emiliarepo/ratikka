import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {skyUniforms,type Sky,type Weather} from '../web/render/weather.js'
import {wetGlass} from '../web/render/wet-glass.js'

test('the panes with drops ride with the car, and are only there in rain',()=>{
  const u={...skyUniforms(),grains:{value:new T.Texture()}},sky={u} as unknown as Sky
  const scene=new T.Scene(),car=new T.Group(),wipers=new T.Group(),camera=new T.PerspectiveCamera(),glass=wetGlass(sky)
  wipers.name='Wipers'
  wipers.userData.tip=2
  car.add(wipers)
  scene.add(car,glass.group)
  const [front,sides,cab]=glass.group.children
  const drive=(z:number,weather:Weather,view:boolean|undefined,outside=false)=>{
    car.position.set(100,5,z)
    camera.position.set(100.2,7,z+.5)
    const cabin=view===undefined?null:{x:100,y:5,z:z+.5,tx:0,tz:1,along:.5,front:view,car,outside}
    glass.update({time:z,weather,night:0,cabin},camera)
    scene.updateMatrixWorld()
    return [front,sides,cab].map(pane=>pane.visible)
  }
  const train=()=>{
    glass.update({time:35,weather:'rain',night:0,cabin:{x:100,y:5,z:31.2,tx:0,tz:1,along:.5,front:false,car,wide:true}},camera)
    scene.updateMatrixWorld()
  }
  drive(0,'clear',true)
  assert.deepEqual(drive(10,'rain',true),[true,false,true])
  for(const z of [20,30.7]){
    drive(z,'rain',true)
    const at=new T.Vector3().setFromMatrixPosition(front.matrixWorld)
    assert.ok(at.distanceTo(new T.Vector3(100,5,z))<1e-3,'the windscreen is where the car is in this very frame')
    const side=new T.Vector3(1.33,2,0).applyMatrix4(cab.matrixWorld)
    assert.ok(Math.abs(Math.abs(side.x-100)-1.33)<1e-3&&Math.abs(side.y-7)<1e-3&&Math.abs(side.z-z-.5)<1e-3)
  }
  const {x}=new T.Vector3(1.33,2,0).applyMatrix4((train(),sides.matrixWorld))
  assert.ok(Math.abs(Math.abs(x-100)-1.6)<1e-3,'a train is wider')
  assert.deepEqual(drive(40,'rain',false),[false,true,false],'in the saloon')
  assert.deepEqual(drive(50,'clear',true),[false,false,false])
  assert.deepEqual(drive(55,'rain',true,true),[false,false,false],'before the windscreen')
  assert.deepEqual(drive(60,'rain',undefined),[false,false,false],'outside the car')
  u.film.value=1
  assert.deepEqual(drive(70,'rain',false),[false,false,false],'High draws the drops in its final pass')
  u.film.value=0
  assert.deepEqual(drive(80,'rain',false),[false,true,false],'after a change from High to Medium')
})
