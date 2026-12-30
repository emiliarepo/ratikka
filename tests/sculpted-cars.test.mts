import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {complete} from '../web/core/works.js'
import {exhaustAll} from '../web/life/winter/exhaust.js'
import type {Puffs} from '../web/life/winter/puffs.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {readModel} from '../web/render/models.js'
import {bodyOf,coachworks,SCULPTS,sculptOf,shapeOf,sizesOf} from '../web/vehicles/cars/coachwork.js'
import {seed} from '../web/life/people/kit.js'
import {sculpted} from '../web/vehicles/cars/sculpted.js'

const read=async()=>{
  const {buffer,byteOffset,byteLength}=gunzipSync(await readFile(new URL('../web/models/cars.bin',import.meta.url)))
  return complete(readModel(buffer.slice(byteOffset,byteOffset+byteLength) as ArrayBuffer))
}
const box=(p:Float32Array)=>[0,1,2].map(k=>{
  let low=Infinity,high=-Infinity
  for(let i=k;i<p.length;i+=3){low=Math.min(low,p[i]);high=Math.max(high,p[i])}
  return [low,high] as const
})

test('a sculpted car fills the place that traffic and parking keep for it, and its lamps lie where they shine',async()=>{
  const {materials,parts}=await read()
  for(let i=0;i<=coachworks.length;i++){
    const {l,w,roof,r,nose}=sizesOf(i)
    for(const name of ['','-half','-glass','-driver','-head','-wheel','-snow'])assert.ok(parts.has(i+name),i+name)
    for(const shape of [...parts.get(String(i))!,...parts.get(i+'-half')!]){
      const [x,,z]=box(shape.position)
      assert.ok(x[1]<w+.25&&-x[0]<w+.25&&z[1]<l+.08&&-z[0]<l+.03,`body ${i}: ${JSON.stringify([x,z])}`)
      const lens=[...shape.material].flatMap((m,k)=>materials[m]==='lens'?[k]:[])
      for(const k of lens)assert.ok(Math.abs(shape.position[3*k+1]-nose*.8)<.12&&shape.position[3*k+2]<-l+.42)
    }
    for(const shape of parts.get(i+'-half')!)assert.ok(shape.material.some(m=>materials[m]==='lens'))
    const [,glass]=box(parts.get(i+'-glass')![0].position)
    assert.ok(glass[1]<roof+.02)
    const [,tyre]=box(parts.get(i+'-wheel')![0].position)
    assert.ok(Math.abs(tyre[1]-r)<.002&&Math.abs(tyre[0]+r)<.002)
  }
})

test('only Ultra asks for the sculpted cars, and the electric one shares the sizes of the tall one',()=>{
  const before=levels.indexOf(initialLevel)
  startGraphics(4)
  assert.equal(sculpted(0),undefined)
  startGraphics(before)
  assert.equal(shapeOf(7),1)
  for(let i=0;i<SCULPTS;i++){
    const {l,w,axles:[front,rear],r}=sizesOf(i),plain=coachworks[shapeOf(i)]
    assert.deepEqual([l,w],[plain.l,plain.w])
    assert.ok(-front+r<l-.3&&rear+r<l-.3)
  }
  assert.deepEqual(new Set(Array.from({length:128},(_,h)=>sculptOf(1,h))),new Set([1,7]))
  for(const shape of [0,2,3,4,5,6])assert.equal(sculptOf(shape,64),shape)
})

test('in frost a waiting car steams from its pipe now and then, and an electric one never does',()=>{
  const before=levels.indexOf(initialLevel),puffs:number[]=[]
  startGraphics(5)
  const add:Puffs['add']=(...row)=>{puffs.push(row[4])}
  for(let id=0;id<40;id++){
    puffs.length=0
    for(let i=0;i<100;i++)exhaustAll({add} as Puffs,[{id,type:'car',x:0,y:0,z:0,yaw:0,speed:0}],{x:5,z:0},100+i*.05,100+(i+1)*.05)
    const h=seed(id+311),shape=bodyOf(h>>>9)
    if(sculptOf(shape,h)===7)assert.equal(puffs.length,0)
    else assert.ok(puffs.length>=8&&puffs.length<=16&&puffs.every(z=>z>1.8),`${id}: ${puffs.length}`)
  }
  startGraphics(before)
})
