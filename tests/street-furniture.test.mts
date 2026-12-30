import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {complete} from '../web/core/works.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {Batch} from '../web/render/mesh.js'
import {readModel} from '../web/render/models.js'
import {gathering,upright,type Fine,type Stand} from '../web/town/streets/furniture.js'
import {drawSign,drawSignals} from '../web/town/streets/signals/posts.js'
import type {Head,Sign,Signals} from '../web/town/streets/signals/roadside.js'

const {buffer,byteOffset,byteLength}=gunzipSync(await readFile(new URL('../web/models/furniture.bin',import.meta.url)))
const model=complete(readModel(buffer.slice(byteOffset,byteOffset+byteLength) as ArrayBuffer))
const gathered=(stands:readonly Stand[])=>complete(gathering(model,stands))
const fine=():Fine=>({simple:new Batch(),stands:[]})
const here={x:3,y:5,z:-2,dx:0,dz:1}
const before=levels.indexOf(initialLevel)
test.before(()=>startGraphics(levels.length-1))
test.after(()=>startGraphics(before))

test('the model has every part and every material, and stands where the simple shape stood',()=>{
  const all=[...model.parts.keys()].map(part=>({part,at:upright({x:0,y:0,z:0,tx:1,tz:0})}))
  assert.ok(gathered(all))
  assert.equal(gathered([{part:'no such part',at:all[0].at}]),undefined)
})
test('a sign keeps its face and changes its post and its back',()=>{
  for(const kind of ['walk','yield','stop','parking','standing'] as const)for(const over of [undefined,'yield'] as const){
    const plain=new Batch(),front=new Batch(),own=fine(),sign:Sign={...here,kind,over,lean:.02}
    drawSign(sign,plain,0)
    drawSign(sign,front,0,own)
    assert.equal(front.i.length+own.simple.i.length,plain.i.length,kind)
    const shape=gathered(own.stands)
    assert.ok(shape,kind)
    shape.computeBoundingBox()
    const {min,max}=shape.boundingBox!
    assert.ok(Math.abs((min.x+max.x)/2-3)<.12&&Math.abs((min.z+max.z)/2+2)<.12,kind)
    assert.ok(max.y>5+(over?3.7:2.8)&&max.y<5+(over?3.9:3),`${kind} ends at ${max.y}`)
  }
})
test('a signal changes its cases and posts, and an arm over the road stays as it is',()=>{
  const heads:Head[]=[{...here},{...here,x:9,reach:3}]
  const row:Signals={id:'a',x:0,y:0,z:0,tx:1,tz:0,sx:0,sz:1,half:4,width:2,approaches:[{...here,half:1.8,rank:1,heads}],walks:[{...here,x:-4}],trams:[]}
  const plain=new Batch(),front=new Batch(),own=fine()
  drawSignals(row,plain,0)
  drawSignals(row,front,0,own)
  assert.equal(front.i.length+own.simple.i.length,plain.i.length)
  const count=(part:string)=>own.stands.filter(s=>s.part===part).length
  assert.deepEqual(['signal','signal-walk','signal-post','button'].map(count),[2,1,2,1])
  assert.ok(gathered(own.stands))
})
