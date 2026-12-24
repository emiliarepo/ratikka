import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Color,Float32BufferAttribute,Group,Mesh,MeshBasicMaterial} from 'three'
import {flush,flushOn,vehicleNames} from '../qa/flush.mjs'

const paint=new MeshBasicMaterial({vertexColors:true})
const plate=(x:number,color:number,size:number)=>{
  const geometry=new BoxGeometry(size,size,size),{r,g,b}=new Color(color)
  geometry.setAttribute('color',new Float32BufferAttribute(Array.from({length:geometry.attributes.position.count},()=>[r,g,b]).flat(),3))
  const mesh=new Mesh(geometry,paint)
  mesh.position.x=x-size/2
  return mesh
}

test('two colours in one plane count, a real gap or a covered spot does not',()=>{
  const fights=(...parts:Mesh[])=>flush(new Group().add(...parts)).some(s=>s.normal.x>.9)
  const wall=plate(1,0xff8800,.2)
  assert.equal(fights(wall,plate(1,0xffff00,.05)),true)
  assert.equal(fights(wall,plate(1,0xff8800,.05)),false)
  assert.equal(fights(wall,plate(1.004,0xffff00,.05)),false)
  assert.equal(fights(wall,plate(1,0xffff00,.05),plate(1.01,0x222222,.1)),false)
})

for(const name of vehicleNames)test(`no two colours of ${name} fight for the same place`,()=>{
  // Spots smaller than a coin, mostly the ends of thin strips, are left out.
  const spots=flushOn(name).filter(s=>s.areaM2>10e-4)
  assert.deepEqual(spots.map(s=>`${s.colors} at ${s.at.toArray().map(v=>v.toFixed(2)).join(' ')}`),[])
})
