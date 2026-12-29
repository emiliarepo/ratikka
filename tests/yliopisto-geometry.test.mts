import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,BufferGeometry,DataTexture,Group,Mesh,MeshBasicMaterial,MeshLambertMaterial,MeshStandardMaterial} from 'three'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {modelRows} from '../web/town/buildings/shopfronts/model.js'
import {oldHouse} from '../web/town/buildings/vuorikatu.js'
import {hydrate} from '../web/town/ground/spatial.js'
import {createYliopisto} from '../web/town/landmarks/yliopisto/index.js'

/** Makes something as a phone does, or as a desktop. */
function on<T>(compact:boolean,make:()=>T){
  const before=levels.indexOf(initialLevel)
  startGraphics(levels.findIndex(l=>l.compact===compact))
  try{return make()}finally{startGraphics(before)}
}
const bytes=(array:ArrayBufferView)=>Buffer.from(array.buffer,array.byteOffset,array.byteLength)

test('University station retains its original stair, campus façade, signs and night colors',()=>{
  const words:string[]=[]
  const doc=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElement(){return {getContext(){return {fillRect(){},fillText(text:string){words.push(text)}}}}},
  }})
  let model:unknown
  // A phone draws the house without glass of its own.
  try{model=on(true,()=>createYliopisto())}
  finally{
    if(doc)Object.defineProperty(globalThis,'document',doc)
    else Reflect.deleteProperty(globalThis,'document')
  }
  assert.deepEqual(words,['M  Helsingin yliopisto    Helsingfors universitet','A','↕','M'])
  assert.ok(model && typeof model==='object' && 'group' in model && model.group instanceof Group)
  assert.ok('update' in model && typeof model.update==='function')
  assert.ok('dispose' in model && typeof model.dispose==='function')
  model.update({night:.42})

  const actual=model.group.children.map(mesh=>{
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry,material:unknown=mesh.material
    assert.ok(geometry instanceof BufferGeometry)
    assert.ok(material instanceof MeshStandardMaterial || material instanceof MeshBasicMaterial)
    const hash=createHash('sha256')
    const attrs=Object.entries(geometry.attributes).sort(([a],[b])=>a.localeCompare(b))
    if(material instanceof MeshStandardMaterial){
      // Mesh emission order can change without changing any face. Keep exact
      // positions, normals, UVs and corner order (winding) for each triangle.
      const corners=geometry.index?.count??geometry.attributes.position.count
      assert.equal(corners%3,0)
      const triangles:string[]=[]
      for(let i=0;i<corners;i+=3){
        const components:Buffer[]=[]
        for(let corner=0;corner<3;corner++){
          const vertex=geometry.index?geometry.index.getX(i+corner):i+corner
          for(const [,attr] of attrs){
            assert.ok(attr instanceof BufferAttribute)
            const size=attr.itemSize*attr.array.BYTES_PER_ELEMENT
            components.push(bytes(attr.array).subarray(vertex*size,(vertex+1)*size))
          }
        }
        triangles.push(Buffer.concat(components).toString('hex'))
      }
      hash.update(triangles.sort().join('\n'))
    }else{
      for(const [name,attr] of attrs){
        assert.ok(attr instanceof BufferAttribute)
        hash.update(JSON.stringify([name,attr.itemSize,attr.count])).update(bytes(attr.array))
      }
      if(geometry.index)hash.update(bytes(geometry.index.array))
    }
    if(material instanceof MeshStandardMaterial)assert.ok(material.map instanceof DataTexture)
    if(material.map instanceof DataTexture){
      const texture:unknown=material.map.image
      assert.ok(texture && typeof texture==='object' && 'data' in texture && ArrayBuffer.isView(texture.data))
      if(material instanceof MeshStandardMaterial){
        const texHash=createHash('sha256').update(bytes(texture.data)).digest('hex')
        assert.equal(texHash,'2c39529557458efa072f1032dea3a5fe4394fa982d3c3b074de498bc75316f91')
      }else hash.update(bytes(texture.data))
    }
    return [hash.digest('hex'),mesh.castShadow,mesh.receiveShadow,material.type,
      material.color.toArray()]
  })
  // The street is at 6.2 m here. The brick stands in it on both sides of the big arch.
  const brick=model.group.children.at(-1)
  assert.ok(brick instanceof Mesh&&brick.geometry instanceof BufferGeometry)
  const {position,masonry}=brick.geometry.attributes
  for(const [x,z] of [[95.62,-181.9],[94.22,-160.2]]){
    let low=Infinity
    for(let i=0;i<position.count;i++)if(masonry.getX(i)&&Math.hypot(position.getX(i)-x,position.getZ(i)-z)<.4)low=Math.min(low,position.getY(i))
    assert.ok(low<6.1,`the brick at ${x}, ${z} ends at ${low}`)
  }
  // Original closed façade at a matching dusk sample; measured from the prior shipped model.
  assert.deepEqual(actual,[
    ['b678cf3c16cc509ebe59e2d3fe69a30f0cbadad2a15d659e79d9dd2d99f91c40',false,false,'MeshBasicMaterial',[1.2104,1.2104,1.2104]],
    ...Array.from({length:4},()=>['505ff7d07ffe614ab4a229d584d42b620f270f0b48101b13188da83267b41e5f',false,false,'MeshBasicMaterial',[1.2104,1.2104,1.2104]]),
    ['a0f126b2287df4715d88d3780ee6edac246a6f007453d2023ff392c08781ac3e',true,true,'MeshStandardMaterial',[1,1,1]],
  ])
  model.dispose()
})

test('windows of the brick house are glass with some lamps behind them, and its street front is free for shops',()=>{
  const doc=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})}})
  let model:ReturnType<typeof createYliopisto>
  try{model=on(false,()=>createYliopisto())}
  finally{
    if(doc)Object.defineProperty(globalThis,'document',doc)
    else Reflect.deleteProperty(globalThis,'document')
  }
  const sheet=model.group.children.at(-2),wall=model.group.children.at(-1)
  assert.ok(sheet instanceof Mesh&&sheet.material instanceof MeshLambertMaterial&&sheet.geometry instanceof BufferGeometry)
  assert.ok(wall instanceof Mesh&&wall.geometry instanceof BufferGeometry)
  model.update({night:0})
  assert.equal(sheet.material.emissive.getHex(),0)
  model.update({night:1})
  assert.ok(sheet.material.emissive.r>.9)
  const {lamp}=sheet.geometry.attributes,lit=Array.from({length:lamp.count},(_,i)=>lamp.getX(i)>.4).filter(Boolean).length/lamp.count
  assert.ok(lit>.15&&lit<.5,`${lit} of the glass is lit`)
  // Nothing hangs on the wall where the shops go.
  const [[a,b],[c,d]]=[oldHouse.ring[12],oldHouse.ring[13]],run=Math.hypot(c-a,d-b)
  for(const mesh of [sheet,wall]){
    const {position}=mesh.geometry.attributes
    for(let i=0;i<position.count;i++){
      const x=position.getX(i)-a,z=position.getZ(i)-b,along=(x*(c-a)+z*(d-b))/run,out=(x*(d-b)-z*(c-a))/run
      if(along>.5&&along<run-.5&&out>.04&&out<.5)assert.ok(position.getY(i)>=10.3,`something at ${along.toFixed(1)} m, ${position.getY(i)} m high`)
    }
  }
  model.dispose()
})

const tile=new URL('../web/city/tiles/0_-1.rc',import.meta.url)
test('the brick house has a shop on every wall along the street and one door with its number',{skip:!existsSync(tile)},()=>{
  const land=hydrate(JSON.parse(gunzipSync(readFileSync(tile)).toString())),house=land.buildings.find(b=>b.id===oldHouse.id)
  assert.ok(house)
  const rows=modelRows(land,house,oldHouse)
  assert.equal(rows.length,3)
  assert.ok(rows.every(r=>r.shops.length))
  assert.deepEqual(rows.flatMap(r=>r.doors.map(d=>d.label)),['3'])
  const names=rows.flatMap(r=>r.shops.map(s=>s.name))
  assert.equal(new Set(names).size,names.length,'two shops with one name: '+names.join())
  for(const {shops,doors} of rows)for(const s of shops){
    assert.ok(s.y+3.3<oldHouse.top)
    for(const d of doors)assert.ok(Math.abs(d.x-s.x)>s.width/2+.9,'the door stands clear of the shop')
  }
})
