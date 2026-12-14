import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Group,Vector3} from 'three'
import {Lens,cameras} from '../web/view/lens.js'
import {roof} from '../web/lento/roofs.js'
import {aisle} from '../web/interior/index.js'

test('roof cache respects adjacent cells, courtyards, replacement tiles and malformed heights',()=>{
  const ring=r=>[[-r,-r],[r,-r],[r,r],[-r,r]]
  const rings=[[ring(10),ring(3)]]
  const tiles=new Map([['-1_0',{buildings:[{rings,top:15},{rings,top:'bad'}]}]])
  assert.equal(roof(tiles,5,0),15)
  assert.equal(roof(tiles,1,1),-Infinity)
  tiles.set('-1_0',{buildings:[{rings,top:32}]})
  assert.equal(roof(tiles,5,0),32)
})

test('camera sequence, cab reversal, aisle, walking occlusion and free inspection',t=>{
  for(const [key,value] of Object.entries({innerWidth:1280,innerHeight:720})){
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>delete globalThis[key])
  }
  const eye=new PerspectiveCamera()
  let blocked=false
  const lens=new Lens(eye,{surface:()=>({y:0,blocked,kind:'street'})})
  const point={section:0,position:new Vector3(0,1.8,-3),yaw:0}
  const fleet={player:{driverEye:point,passengerEye:point,sections:Array.from({length:5},()=>({group:new Group()}))}}
  const g={view:'walk',train:{direction:1,s:0,speed:0},elapsed:0,
    route:{pose:(s,x=0)=>({x,y:0,z:-s,bearing:0,grade:0})}}
  const update=()=>lens.update(g,fleet,1/15,{fov:66,reduced:true,touch:false},{})
  for(const v of cameras){
    lens.next(g)
    assert.equal(g.view,v)
    update()
    assert.ok(eye.matrixWorld.elements.every(Number.isFinite))
    assert.equal(eye.near,v==='front'?.4:['chase','exterior'].includes(v)?.5:.065)
  }
  lens.choose(g,'cab')
  g.train.direction=-1
  update()
  assert.equal(eye.position.z,3)
  lens.choose(g,'front')
  for(const [stock,offset] of [['valmet',13.44],['x54',16.79]]){
    g.stock=stock
    update()
    assert.equal(eye.position.z,offset)
  }
  Object.assign(g,{standing:true,rider:aisle(),view:'aisle'})
  lens.look(g,.2,0)
  update()
  assert.equal(g.rider.bearing,.2)
  Object.assign(g,{standing:false,walking:true,walker:{...aisle(),y:0},view:'walk'})
  lens.next(g)
  update()
  assert.equal(g.showAvatar,true)
  blocked=true
  update()
  assert.equal(g.showAvatar,false)
  lens.fly()
  const start=eye.position.clone()
  lens.inspect(1,{run:true,right:1,lift:1})
  assert.ok(Math.abs(start.distanceTo(eye.position)-44)<1e-8)
  assert.equal(eye.near,.5)
  const z=eye.projectionMatrix.elements[14]
  lens.frame(eye.fov)
  assert.equal(eye.near,.065)
  assert.notEqual(eye.projectionMatrix.elements[14],z)
  lens.zoom(-9999)
  lens.frame(5)
  assert.equal(eye.fov,28)
  lens.choose(g,'walk')
  assert.equal(lens.free,null)
})
