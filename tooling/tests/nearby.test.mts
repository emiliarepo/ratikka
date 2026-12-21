import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {nearbyStations,updateVisibleOnly} from '../web/view/nearby.js'

function station(){
  const root=new T.Group(),box=new T.BoxGeometry(2,2,2)
  const hall=new T.Mesh(box),platform=new T.Mesh(box),lift=new T.Group()
  hall.position.y=11
  platform.position.y=-10
  lift.add(platform)
  root.add(hall,lift)
  return {root,hall,platform,lift,doors:[[0,10,0]] as const}
}

test('distant stations are left out of a draw and restored afterwards',()=>{
  const s=station(),draw=nearbyStations([s])
  const seen=(x:number,y=11.7,onTrack=false)=>{
    let flags:boolean[]=[]
    draw({x,y,z:0},()=>{flags=[s.root.visible,s.hall.visible,s.platform.visible]},onTrack)
    assert.deepEqual([s.root.visible,s.hall.visible,s.platform.visible],[true,true,true])
    return flags
  }
  assert.deepEqual(seen(150),[true,true,true])
  assert.deepEqual(seen(300),[true,true,false],'rooms below the pavement')
  assert.deepEqual(seen(950),[false,true,true])
  assert.deepEqual(seen(300,-8),[true,true,true],'the next platform from a tunnel')
  assert.deepEqual(seen(300,11.7,true),[true,true,true],'the next platform from an open cutting')
  s.root.visible=false
  draw({x:950,y:11.7,z:0},()=>{})
  assert.equal(s.root.visible,false,'an owner keeps its own hidden state')
  s.root.visible=true
  assert.throws(()=>draw({x:950,y:11.7,z:0},()=>{throw Error('draw')}),/draw/)
  assert.equal(s.root.visible,true)
})

test('hidden branches catch up with moved parents when shown',()=>{
  const scene=new T.Scene(),s=station()
  scene.matrixAutoUpdate=false
  updateVisibleOnly(scene)
  scene.add(s.root)
  scene.updateMatrixWorld()
  assert.equal(s.platform.matrixWorld.elements[13],-10)
  s.lift.visible=false
  s.root.position.y=3
  s.platform.position.y=-9
  scene.updateMatrixWorld()
  assert.equal(s.hall.matrixWorld.elements[13],14)
  assert.equal(s.platform.matrixWorld.elements[13],-10)
  scene.updateMatrixWorld()
  s.lift.visible=true
  scene.updateMatrixWorld()
  assert.equal(s.platform.matrixWorld.elements[13],-6)
  assert.equal(s.lift.matrixWorldNeedsUpdate,false)
})
