import test from 'node:test'
import assert from 'node:assert/strict'
import {BackSide,BoxGeometry,BufferGeometry,Color,Float32BufferAttribute,InstancedMesh,InterleavedBufferAttribute,Mesh,MeshBasicMaterial,MeshLambertMaterial} from 'three'
import {headGlare} from '../web/render/gpu/lamplight.js'
import {glowHead,lampHead} from '../web/render/dress.js'
import {shapeKey} from '../web/render/hold.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {paint} from '../web/render/mesh.js'
import {packCopies,packPiece} from '../web/render/packed.js'
import {createAsema} from '../web/town/landmarks/asema/index.js'
import {createTram} from '../web/vehicles/artic/index.js'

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

const formats=(mesh:Mesh)=>shapeKey(mesh).split(',').filter(part=>!part.startsWith('uv')).sort()
test('what is drawn many times has the format of the city bikes',()=>{
  const bike=new InstancedMesh(shape(),paint(),1),tint=new Color(.2,.3,.4)
  bike.setColorAt(0,tint)
  const trim=new InstancedMesh(new BoxGeometry(),new MeshLambertMaterial(),1),tie=new InstancedMesh(new BoxGeometry(),new MeshLambertMaterial({color:0x938e84}),3)
  trim.setColorAt(0,tint)
  for(const mesh of [bike,trim,tie]){
    packCopies(mesh)
    assert.deepEqual(formats(mesh),formats(bike))
    const {vertexColors,side}=mesh.material as MeshLambertMaterial
    assert.deepEqual([vertexColors,side],[bike.material.vertexColors,bike.material.side])
  }
  const own=new Color()
  trim.getColorAt(0,own)
  assert.ok(Math.abs(own.g-.3)<1e-6)
  tie.getColorAt(2,own)
  assert.deepEqual(own.toArray(),[1,1,1])
  assert.equal(tie.material.color.getHex(),0x938e84)
  assert.equal(tie.material.shadowSide,BackSide)
  assert.equal(bike.material.shadowSide,null)
})

test('a lamp head on a phone is plain paint and still glares through rain',()=>{
  const before=levels.indexOf(initialLevel)
  try{
    for(const level of levels.keys()){
      startGraphics(level)
      const head=lampHead(0xffdd9d),plain=paint(),{compact}=initialLevel
      assert.equal(head.customProgramCacheKey()===plain.customProgramCacheKey(),compact)
      headGlare.value=3
      glowHead(head,2)
      assert.equal(head.emissiveIntensity,compact?6:2)
    }
  }finally{headGlare.value=1;startGraphics(before)}
})

test('the opal lamps of the central station share the shader of its panes, and only they are opal',()=>{
  const {group}=createAsema(),kinds:Record<string,unknown>={},keys=new Set<string>()
  group.traverse(o=>{
    const kind=/^Asema · (opal|warm|dim|cold)$/.exec(o.name)?.[1]
    if(!kind||!(o instanceof Mesh)||!(o.material instanceof MeshLambertMaterial))return
    kinds[kind]=(o.material as MeshLambertMaterial&{opal?:number}).opal
    keys.add([o.material.customProgramCacheKey(),formats(o)].join())
  })
  assert.deepEqual(kinds,{warm:0,dim:0,cold:0,opal:1})
  assert.equal(keys.size,1)
})

test('the bellows of an Artic are drawn with the shader of its painted body',()=>{
  const page=Object.getOwnPropertyDescriptor(globalThis,'document'),context=new Proxy({},{get:(o,k)=>Reflect.get(o,k)??(()=>{})})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  try{for(const detail of ['high','low'] as const){
    const {sections}=createTram({detail}),body:Mesh[]=[],bellows:Mesh[]=[]
    for(const {group} of sections)group.traverse(o=>{if(o instanceof Mesh)(o.name==='Bellows'?bellows:o.name==='paint'?body:[]).push(o)})
    assert.ok(bellows.length&&body.length)
    for(const mesh of bellows){
      const same=body.find(o=>o.material===mesh.material)
      assert.ok(same)
      assert.deepEqual([formats(mesh),mesh.receiveShadow],[formats(same),same.receiveShadow],detail)
    }
  }}finally{if(page)Object.defineProperty(globalThis,'document',page);else Reflect.deleteProperty(globalThis,'document')}
})
