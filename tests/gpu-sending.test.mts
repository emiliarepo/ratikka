import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {drawnPicture,shrink} from '../web/render/drawn.js'
import {Sending,type Books} from '../web/render/gpu/sending.js'

const MB=2**20
function setup(){
  const held=new Map<object,{version?:number}>(),sent:object[]=[],landed:(()=>void)[]=[]
  const get=(of:object)=>{let it=held.get(of);if(!it)held.set(of,it={});return it}
  const books:Books={
    _attributes:{has:of=>held.has(of),update(of){sent.push(of);get(of).version=1}},
    _textures:{has:of=>held.has(of),get,updateTexture(of){sent.push(of);get(of).version=1}},
    _geometries:{updateForRender(){}},
  }
  const sending=new Sending(books,()=>new Promise(resolve=>landed.push(resolve)))
  let clock=0
  /** A tenth of a second, in which a standing player gets 0.8 MB, or another time. */
  const step=(ms=100)=>sending.step(clock+=ms)
  const shape=(mb:number)=>new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Uint8Array(mb*MB),1))
  const send=(...shapes:T.BufferGeometry[])=>{for(const g of shapes)books._attributes.update(g.getAttribute('position'),1)}
  const land=async()=>{for(const f of landed.splice(0))f();await new Promise(setImmediate)}
  return {held,books,sending,step,shape,send,land,o:new T.Object3D()}
}

test('what is new waits while half a megabyte is owed',()=>{
  const {sending,shape,send,step,held,o}=setup(),[a,b,c]=[shape(.75),shape(.5),shape(.5)]
  assert.equal(sending.shape(o,a),false)
  send(a)
  assert.equal(sending.shape(o,b),true)
  assert.equal(held.has(b.getAttribute('position')),false,'a question leaves nothing behind')
  assert.equal(sending.shape(o,shape(.01)),false,'a small one never waits')
  assert.equal(sending.shape(o,a),false,'it is on the card already')
  step()
  assert.equal(sending.shape(o,b),false)
  send(b)
  assert.equal(sending.shape(o,c),false)
})

test('nothing more goes while three megabytes are on their way',async()=>{
  const {sending,shape,send,step,land,o}=setup()
  for(let i=0;i<3;i++){send(shape(1));step()}
  step()
  assert.equal(sending.shape(o,shape(.1)),true)
  await land()
  assert.equal(sending.shape(o,shape(.1)),false)
})

test('a picture larger than all that may be on its way goes on its own',async()=>{
  const {sending,books,shape,send,step,land,o}=setup()
  const map=new T.DataTexture(new Uint8Array(4*MB),1024,1024)
  send(shape(1));step()
  assert.equal(sending.picture(map),true)
  await land()
  assert.equal(sending.picture(map),false)
  books._textures.updateTexture(map)
  step()
  assert.equal(sending.shape(o,shape(.1)),true)
  await land()
  for(let i=0;i<4;i++)step()
  assert.equal(sending.shape(o,shape(.1)),false)
})

test('a shape that was drawn never waits for a list that no shader reads',()=>{
  const {sending,books,shape,send,held,o}=setup(),front=shape(.25)
  // Plain paint has no use for this, so Three leaves it where it is.
  front.setAttribute('uv',new T.BufferAttribute(new Uint8Array(.25*MB),1))
  const draw=(overrideMaterial?:object)=>{
    if(!held.has(front.getAttribute('position')))send(front)
    books._geometries.updateForRender({geometry:front,scene:{overrideMaterial}})
  }
  draw({})
  send(shape(.75))
  assert.equal(sending.shape(o,front,0,true),false,'its shadow is there')
  assert.equal(sending.shape(o,front),true,'its paint may read more than its shadow')
  draw()
  assert.equal(sending.bytes(o,front),0)
  assert.equal(sending.shape(o,front),false)
  held.delete(front.getAttribute('position'))
  assert.equal(sending.shape(o,front),true,'it has left the card and comes back like a new one')
})

test('the places and colours of copies count too',()=>{
  const {sending,send,shape}=setup(),copies=new T.InstancedMesh(new T.BoxGeometry(),undefined,16384)
  assert.equal(sending.shape(copies,copies.geometry),false)
  send(shape(.75))
  assert.equal(sending.shape(copies,copies.geometry),true)
})

test('a street that arrives at once becomes an even stream, faster on a fast train',async()=>{
  for(const [speed,least,most] of [[0,7,10],[22,14,19]] as const){
    const {sending,shape,send,step,land,o}=setup()
    for(let i=0;i<50;i++){sending.travelled(speed/10);step()}
    let sent=0
    for(let i=0;i<40;i++){
      for(let g=shape(.25);!sending.shape(o,g);g=shape(.25)){send(g);sent+=.25}
      sending.travelled(speed/40);step(25);await land()
    }
    assert.ok(sent>=least&&sent<=most,`${sent} MB in a second at ${speed} m/s`)
  }
})

test('what is drawn once is asked four times a second to take in what had to wait',()=>{
  let asked=0
  const books:Books={_attributes:{has:()=>false,update(){}},_textures:{has:()=>false,get:()=>({}),updateTexture(){}},_geometries:{updateForRender(){}}}
  const sending=new Sending(books,()=>new Promise(()=>{}),()=>{asked++})
  const big=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Uint8Array(4*MB),1)),o=new T.Object3D()
  for(let t=1000;t<2000;t+=20)sending.step(t)
  assert.equal(asked,0,'nothing waits')
  books._attributes.update(big.getAttribute('position'),1)
  for(let t=2000;t<3000;t+=20){
    assert.equal(sending.shape(o,big),true)
    sending.step(t)
  }
  assert.equal(asked,4)
})

test('painted pictures take turns, each for a second, however near they are',()=>{
  const names={matchMedia:()=>({matches:true}),document:{createElement:()=>({width:300,height:150,getContext:()=>({drawImage(){}})})}}
  for(const [name,value] of Object.entries(names))Object.defineProperty(globalThis,name,{configurable:true,value})
  try{
    const {sending,books,step}=setup(),sheet=()=>drawnPicture(1024,512,()=>{}),send=(map:T.Texture)=>books._textures.updateTexture(map)
    step()
    // One of 2 MB takes the room of three such: its canvas and two copies.
    for(let i=0;i<2;i++){
      const map=sheet()
      assert.equal(sending.paint(map),false)
      send(map)
    }
    const third=sheet()
    assert.equal(sending.paint(third),true)
    shrink(third,2)
    assert.equal(sending.paint(third),false,'a small copy of it has room')
    assert.equal(sending.paint(third,0),true,'but not when it is about to be sent in full')
    assert.equal(sending.paint(drawnPicture(64,64,()=>{})),false,'a lamp or a sign is not worth a wait')
    step(900)
    assert.equal(sending.paint(third,0),true)
    step(100)
    assert.equal(sending.paint(third,0),false)
    const large=drawnPicture(2048,2048,()=>{})
    assert.equal(sending.paint(large),false,'one that is larger than all the room goes on its own')
    send(large)
    step(500)
    assert.equal(sending.paint(third,0),true)
    // It is painted again when it has changed. Then it takes the same room.
    step(500)
    large.needsUpdate=true
    send(large)
    assert.equal(sending.paint(third,0),true)
  }finally{for(const name of Object.keys(names))Reflect.deleteProperty(globalThis,name)}
})
