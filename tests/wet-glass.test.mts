import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {vec3} from 'three/tsl'
import {valueOf} from './tsl-value.mjs'
import {cinemaUniforms,createCinema,sidePane} from '../web/render/optics/cinema.js'
import {skyUniforms,type Sky,type Weather} from '../web/render/weather.js'
import {Rounds} from '../web/core/rounds.js'
import {wetGlass} from '../web/render/wet-glass.js'
import {wipers} from '../web/vehicles/artic/cab.js'
import {barPoints,bladePoints} from '../web/vehicles/wiper.js'

test('rain on High starts beyond the side of the current vehicle',()=>{
  const u=cinemaUniforms(),cinema=createCinema({u:skyUniforms()} as Sky,u)
  const camera=new T.PerspectiveCamera(),car=new T.Group()
  camera.position.set(.4,2,0)
  camera.updateMatrixWorld()
  for(const wide of [false,true])for(const side of [-1,1]){
    const cabin={x:0,y:0,z:0,tx:0,tz:1,along:0,front:false,car,wide}
    cinema.update({time:1,night:0,weather:'rain',cabin},camera,true,false)
    const at=(x:number)=>valueOf(sidePane(vec3(side*x-.4,0,1),u))[2]
    assert.equal(at(1.45),wide?0:1,'between tram glass and train glass')
    assert.equal(at(1.7),1,'outside both vehicles')
  }
})

test('the panes with drops ride with the car, and are only there in rain',()=>{
  const u={...skyUniforms(),grains:{value:new T.Texture()}},sky={u} as unknown as Sky
  const scene=new T.Scene(),car=new T.Group(),wipers=new T.Group(),camera=new T.PerspectiveCamera(),glass=wetGlass(sky)
  wipers.name='Wipers'
  wipers.userData.tip=2
  wipers.userData.rounds=new Rounds()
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

test('no two showers leave the same drops, and only snow brings flakes',()=>{
  const u=cinemaUniforms(),cinema=createCinema({u:skyUniforms()} as Sky,u),camera=new T.PerspectiveCamera(),car=new T.Group()
  const cabin={x:0,y:0,z:0,tx:0,tz:1,along:0,front:true,car},look=(time:number,weather:Weather)=>{
    cinema.update({time,night:0,weather,cabin},camera,true,false)
    return [...u.strewn.value.toArray(),u.flaky.value]
  }
  look(50000,'clear')
  const noon=look(50001,'rain')
  assert.deepEqual(look(50003,'rain'),noon,'the drops of one shower stay where they are')
  const night=look(80000,'rain'),snow=look(80001,'snow')
  assert.equal(new Set([noon,night,snow].map(([x,y])=>`${x} ${y}`)).size,3)
  assert.deepEqual([noon[2],night[2],snow[2]],[0,0,1])
})

test('the two blades of a low-floor tram meet in the middle of the glass and never cross',()=>{
  const {mesh,refresh}=wipers(new T.Group(),0),at=mesh.geometry.getAttribute('position'),half=at.count/2
  let left=-Infinity,right=Infinity
  for(let i=0;i<=200;i++){
    refresh({weather:'rain',time:100+i*.01})
    // The blade comes last in each wiper, and its lip of rubber first. Claws and spine are wider, but they wipe nothing.
    const reach=[half,at.count].map(end=>Array.from({length:barPoints(10)},(_,k)=>at.getX(end-bladePoints+k)))
    left=Math.max(left,...reach[0])
    right=Math.min(right,...reach[1])
  }
  assert.ok(left>=right-.003,`${(1000*(right-left)).toFixed()} mm between them stay wet`)
  assert.ok(left-right<.01,'one blade lies over the other')
})
