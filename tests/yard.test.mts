import {traction} from '../web/town/landmarks/yard/line.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Box3,BufferAttribute,BufferGeometry,Mesh,Raycaster,Vector3} from 'three'
import {createYard,replacedIds} from '../web/town/landmarks/yard/index.js'
import type {YardData,YardPoint} from '../web/town/landmarks/yard/data.js'

type TestPad={x:number; z:number; platformX:number; bufferZ:number}
interface Fixture extends YardData {pads: readonly TestPad[]}

const fixture:Fixture={
  tracks:[{track:1,side:-1,points:[[6,-264],[6,-500]],stop:[6,-287],end:-500}],
  spans:[['deck',1,-264,-500,-3,-3,4.2,4.2],['bed',1,-264,-500,4.2,4.2,8,8]],
  branches:[],supports:[[0,-299,.56]],
  pads:[{x:6,z:-340,platformX:2.1,bufferZ:-287}]
}
function object(input:unknown):input is Record<string,unknown>{
  return !!input && typeof input==='object' && !Array.isArray(input)
}
function record(input:unknown):Record<string,unknown>{
  assert.ok(object(input),'YARD_JSON object')
  return input
}
function array(input:unknown):unknown[]{
  assert.ok(Array.isArray(input),'YARD_JSON array')
  return input
}
function num(input:unknown):number{
  assert.ok(typeof input==='number' && Number.isFinite(input),'YARD_JSON finite number')
  return input
}
function point(input:unknown):YardPoint{
  const [x,z]=array(input)
  return [num(x),num(z)]
}
function path(input:unknown):YardData['tracks'][number]['points']{
  const [first,...tail]=array(input)
  return [point(first),...tail.map(point)]
}
function load(input:unknown):Fixture{
  const data=record(input)
  return {
    tracks:array(data.tracks).map(entry=>{
      const t=record(entry)
      return {track:num(t.track),side:num(t.side),points:path(t.points),stop:point(t.stop),end:num(t.end)}
    }),
    branches:array(data.branches).map(entry=>({points:path(record(entry).points)})),
    spans:array(data.spans).map(entry=>{
      const [kind,track,a,b,l,m,r,t]=array(entry)
      assert.ok(kind==='deck'||kind==='bed','YARD_JSON span kind')
      return [kind,num(track),num(a),num(b),num(l),num(m),num(r),num(t)]
    }),
    supports:array(data.supports).map(entry=>{
      const [x,z,r]=array(entry)
      return [num(x),num(z),num(r)]
    }),
    pads:array(data.pads).map(entry=>{
      const p=record(entry)
      return {x:num(p.x),z:num(p.z),platformX:num(p.platformX),bufferZ:num(p.bufferZ)}
    }),
  }
}
const data=process.env.YARD_JSON?load(JSON.parse(readFileSync(process.env.YARD_JSON,'utf8'))):fixture

test('both rail feet clear the sleeper while the running surface stays at 3.55 m',()=>{
  const yard=createYard(fixture)
  yard.group.updateMatrixWorld()
  function height(x:number){
    const origin=yard.group.localToWorld(new Vector3(x,5,-264.24))
    const ray=new Raycaster(origin,new Vector3(0,-1,0))
    return ray.intersectObject(yard.group)[0].point.y
  }
  const sleeper=height(6)
  assert.ok(Math.abs(sleeper-3.4)<.001)
  for(const side of [-1,1]){
    const head=height(6+side*.762),foot=height(6+side*.828)
    assert.ok(Math.abs(head-3.55)<.001)
    assert.ok(foot>sleeper+.001&&foot<head,`rail foot ${foot}, sleeper ${sleeper}`)
  }
  yard.dispose()
})

test('station transform, opaque track troughs, supports and disposal',()=>{
  const yard=createYard(data)
  assert.deepEqual(replacedIds,['b739969'])
  const at=(u:number,v:number)=>{
    const {x,z}=yard.group.localToWorld(new Vector3(u,0,v))
    return yard.surface(x,z,4.1)
  }
  assert.equal(at(-60,-501),null)
  // The halls own the lobbies once they are drawn. Without them the whole front is closed.
  assert.equal(at(-75,-55)?.kind,'wall')
  assert.equal(at(-47.8,-55)?.kind,'wall')
  const open=createYard(data,true),lobby=open.group.localToWorld(new Vector3(-47.8,0,-55)),shop=open.group.localToWorld(new Vector3(-75,0,-55))
  assert.equal(open.surface(lobby.x,lobby.z,4.1),null)
  assert.equal(open.surface(shop.x,shop.z,4.1)?.kind,'wall')
  open.dispose()
  assert.equal(at(-130,-120),null)
  assert.equal(at(20,-220),null)
  for(const pad of data.pads){
    assert.equal(at(pad.x,pad.z)?.blocked,true)
    assert.equal(at(pad.x,pad.bufferZ)?.blocked,true)
    assert.equal(at(pad.platformX,pad.z)?.blocked,false)
    assert.equal(at(pad.platformX,pad.z)?.y,4.1)
  }
  for(const [x,z] of data.supports)assert.equal(at(x,z)?.kind,'support')
  const box=new Box3().setFromObject(yard.group)
  assert.ok(box.max.x<0&&box.max.z<0&&box.min.z< -590)
  for(const mesh of yard.group.children){
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry
    assert.ok(geometry instanceof BufferGeometry)
    const {position}=geometry.attributes
    assert.ok(position instanceof BufferAttribute && geometry.index)
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(geometry.index.array.every(i=>i<position.count))
  }
  yard.update()
  yard.dispose()
  assert.equal(yard.group.children.length,0)
})

test('each mast lamp shines on the paving below its arm in the rotated yard',()=>{
  const yard=createYard(fixture)
  const wires=traction(yard.group,fixture)
  assert.ok(wires.bases.length>0)
  assert.equal(wires.lamps.length,wires.bases.length)
  for(const [i,[x,z]] of wires.bases.entries()){
    const [u,h,v]=wires.lamps[i]
    const bulb=yard.group.worldToLocal(new Vector3(u,h,v))
    assert.ok(Math.abs(bulb.x-x-.98)<.001&&Math.abs(bulb.z-z)<.001)
    assert.ok(bulb.y>4.1&&bulb.y<9.21)
  }
  wires.update(0)
  const day=wires.heads.material.color.r
  wires.update(1)
  assert.ok(wires.heads.material.color.r>day)
  wires.release?.()
  yard.dispose()
})
