import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Sending,type Books} from '../web/render/gpu/sending.js'

const MB=2**20
function setup(){
  const held=new Map<object,{version?:number}>(),sent:object[]=[],landed:(()=>void)[]=[]
  const get=(of:object)=>{let it=held.get(of);if(!it)held.set(of,it={});return it}
  const books:Books={
    _attributes:{has:of=>held.has(of),update(of){sent.push(of);get(of).version=1}},
    _textures:{has:of=>held.has(of),get,updateTexture(of){sent.push(of);get(of).version=1}},
  }
  const sending=new Sending(books,()=>new Promise(resolve=>landed.push(resolve)))
  const shape=(mb:number)=>new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Uint8Array(mb*MB),1))
  const send=(...shapes:T.BufferGeometry[])=>{for(const g of shapes)books._attributes.update(g.getAttribute('position'),1)}
  const land=async()=>{for(const f of landed.splice(0))f();await new Promise(setImmediate)}
  return {held,books,sending,shape,send,land,o:new T.Object3D()}
}

test('a frame sends a megabyte, and the rest waits for the next',()=>{
  const {sending,shape,send,held,o}=setup(),[a,b,c]=[shape(.75),shape(.5),shape(.5)]
  assert.equal(sending.shape(o,a),false)
  send(a)
  assert.equal(sending.shape(o,b),true)
  assert.equal(held.has(b.getAttribute('position')),false,'a question leaves nothing behind')
  assert.equal(sending.shape(o,a),false,'it is on the card already')
  sending.step()
  assert.equal(sending.shape(o,b),false)
  send(b)
  assert.equal(sending.shape(o,c),false)
})

test('nothing more goes while three megabytes are on their way',async()=>{
  const {sending,shape,send,land,o}=setup()
  for(let i=0;i<3;i++){send(shape(1));sending.step()}
  assert.equal(sending.shape(o,shape(.1)),true)
  await land()
  assert.equal(sending.shape(o,shape(.1)),false)
})

test('a picture larger than all that may be on its way goes on its own',async()=>{
  const {sending,books,shape,send,land,o}=setup()
  const map=new T.DataTexture(new Uint8Array(4*MB),1024,1024)
  send(shape(1));sending.step()
  assert.equal(sending.picture(map),true)
  await land()
  assert.equal(sending.picture(map),false)
  books._textures.updateTexture(map)
  sending.step()
  assert.equal(sending.shape(o,shape(.1)),true)
  await land()
  assert.equal(sending.shape(o,shape(.1)),false)
})

test('the places and colours of copies count too',()=>{
  const {sending,send,shape}=setup(),copies=new T.InstancedMesh(new T.BoxGeometry(),undefined,16384)
  assert.equal(sending.shape(copies,copies.geometry),false)
  send(shape(.25))
  assert.equal(sending.shape(copies,copies.geometry),true)
})
