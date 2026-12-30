import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,BufferGeometry,Float32BufferAttribute,InterleavedBufferAttribute,Mesh,MeshBasicMaterial,MeshLambertMaterial} from 'three'
import {packPiece} from '../web/render/packed.js'

function shape(normal=1){
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute([0,0,0,1,0,0,0,0,1],3))
  g.setAttribute('normal',new Float32BufferAttribute([0,normal,0,0,1,0,0,1,0],3))
  g.setAttribute('color',new Float32BufferAttribute([.25,.5,1,0,0,0,1,1,1],3))
  return g
}

test('a lit piece of any size is stored in one format',()=>{
  for(const normal of [1,1.0000001192]){
    const mesh=new Mesh(shape(normal),new MeshLambertMaterial({vertexColors:true}))
    packPiece(mesh)
    const {normal:n,color}=mesh.geometry.attributes
    assert.ok(n instanceof InterleavedBufferAttribute&&color instanceof InterleavedBufferAttribute)
    assert.equal(n.getY(0),1)
    assert.ok(Math.abs(color.getX(0)-.25)<1/32767)
  }
  const long=new Mesh(shape(1.5),new MeshLambertMaterial({vertexColors:true}))
  packPiece(long)
  assert.ok(!(long.geometry.attributes.normal instanceof InterleavedBufferAttribute))
})

test('an unlit piece of one colour gets white corners and keeps its colour',()=>{
  const mesh=new Mesh(new BoxGeometry(),new MeshBasicMaterial({color:0x123456}))
  packPiece(mesh)
  assert.equal(mesh.material.vertexColors,true)
  assert.equal(mesh.material.color.getHex(),0x123456)
  assert.ok(mesh.geometry.attributes.color.array.every(v=>v===1))
})

test('unlit pieces with colours of their own or a glass pane stay as they are',()=>{
  const bright=new Mesh(shape(),new MeshBasicMaterial({vertexColors:true})),before=bright.geometry.attributes.color
  packPiece(bright)
  assert.equal(bright.geometry.attributes.color,before)
  const pane=new Mesh(new BoxGeometry(),new MeshBasicMaterial({transparent:true}))
  packPiece(pane)
  assert.equal(pane.geometry.attributes.color,undefined)
})
