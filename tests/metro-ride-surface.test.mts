import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import type {Direction} from '../web/stations/tunnel/alignment.js'
import {metroRideSurface,nearDaylight} from '../web/scene/metro-world.js'
import {drawEnclosedMetro,drawSealed} from '../web/scene/stage.js'

const pose=(s:number)=>({x:s,y:-24,z:0,tx:1,tz:0})
const track:Direction={
  id:0,bore:[0,4000],surface:[4000,5000],points:[[0,0,-24,0],[5000,5000,-24,0]],
  stops:[{station:'island',s:2000}],
  corridorSections:[{fromS:4600,toS:5000,kind:'covered'}],
}
const view=(s:number,x=s,route=track)=>metroRideSurface(route,pose,s,{x,y:-21.5,z:0})

test('the street streams before the cab reaches an island or daylight in either direction',()=>{
  assert.equal(view(1400,1443),'hidden')
  assert.equal(view(1550,1593),'warm')
  assert.equal(view(1670,1713),'full')
  assert.equal(view(2000),'full')
  assert.equal(view(2301,2260),'full')
  assert.equal(view(3300,3343),'warm')
  assert.equal(view(3410,3453),'full')
  assert.equal(view(4850),'full')
  const west:Direction={...track,id:1,surface:[0,1000],bore:[1000,5000],stops:[]}
  assert.equal(view(1549,1592,west),'full')
  assert.equal(view(1610,1653,west),'warm')
  assert.equal(view(1800,1843,west),'hidden')
})

test('the city stays in sight from stations with an open end, and not from other tunnel mouths',()=>{
  const span=(fromS:number,toS:number,kind:'open'|'bridge'|'covered')=>({fromS,toS,kind})
  // A short station open at both ends, a tunnel with a station deep inside it, and a station that ends the line.
  const line={stops:[1200,2600,4115].map(s=>({s})),corridorSections:[span(0,1000,'open'),span(1000,1320,'covered'),
    span(1320,2000,'bridge'),span(2000,2100,'covered'),span(2100,3200,'covered'),span(3200,4000,'open'),span(4000,4300,'covered')]}
  const seen=(...at:number[])=>at.map(s=>nearDaylight(line,s))
  assert.deepEqual(seen(500,1010,1160,1310,1500),[true,true,true,true,true])
  assert.deepEqual(seen(2010,2150,2600),[false,false,false])
  assert.deepEqual(seen(4010,4115,4189,4200,4290),[true,true,true,false,false])
  // On the way out the last metres show the street, on the way in nothing does.
  assert.deepEqual(seen(3149,3151),[false,true])
  // Myllypuro: the trains stop 67 m from one end and 256 m from the other.
  const long={stops:[{s:3125}],corridorSections:[span(1742,3058,'open'),span(3058,3381,'covered'),span(3381,4093,'open')]}
  assert.deepEqual([3060,3220,3370].map(s=>nearDaylight(long,s)),[true,true,true])
  assert.equal(nearDaylight(line,4500),undefined)
  assert.equal(nearDaylight({stops:[]},10),undefined)
})

test('an unproven bore or an eye off the train keeps the whole city',()=>{
  assert.equal(view(1200,1200,{...track,bore:undefined}),'full')
  assert.equal(view(1200,1200,{...track,surface:[4100,5000]}),'full')
  assert.equal(view(1200,1300),'full')
  assert.equal(metroRideSurface(track,pose,1200,{x:1200,y:8,z:0}),'full')
  assert.equal(metroRideSurface(track,pose,1200,{x:1200,y:-21.5,z:5}),'full')
})

test('the enclosed pass keeps actors and lights and restores the street even if drawing throws',()=>{
  const scene=new T.Scene(),root=new T.Group(),actor=new T.Mesh(),street=new T.Mesh()
  const sky={sun:new T.DirectionalLight(),fill:new T.HemisphereLight()}
  const layers={objects:new T.Group(),landmarks:new T.Group()}
  layers.landmarks.visible=false
  const shadow={autoUpdate:true,needsUpdate:true}
  root.add(actor)
  scene.add(street,sky.sun,sky.sun.target,sky.fill,root,layers.objects,layers.landmarks)
  const original=scene.children
  for(const fail of [false,true]){
    const render=()=>drawEnclosedMetro(scene,root,sky,layers,shadow,()=>{
      const visible=new Set<T.Object3D>()
      scene.traverseVisible(o=>visible.add(o))
      assert.ok(visible.has(actor)&&visible.has(sky.sun)&&visible.has(sky.fill))
      assert.ok(!visible.has(street)&&!layers.objects.visible&&!layers.landmarks.visible)
      assert.equal(root.parent,scene)
      assert.deepEqual(shadow,{autoUpdate:false,needsUpdate:false})
      if(fail)throw Error('interrupted draw')
    })
    if(fail)assert.throws(render,/interrupted draw/)
    else render()
    assert.equal(scene.children,original)
    assert.ok(scene.children.includes(street)&&layers.objects.visible&&!layers.landmarks.visible)
    assert.deepEqual(shadow,{autoUpdate:true,needsUpdate:true})
  }
})

test('a sealed station draws without the outdoors and restores only what was showing',()=>{
  const sky=new T.Mesh(),street=new T.Group(),off=new T.Group(),room=new T.Group()
  off.visible=false
  for(const fail of [false,true]){
    const render=()=>drawSealed([sky,street,off],()=>{
      assert.ok(!sky.visible&&!street.visible&&!off.visible&&room.visible)
      if(fail)throw Error('interrupted draw')
    })
    if(fail)assert.throws(render,/interrupted draw/)
    else render()
    assert.ok(sky.visible&&street.visible&&!off.visible)
  }
})
