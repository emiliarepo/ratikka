import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Group,Mesh,Vector3,type BufferGeometry,type Material,type Object3D} from 'three'
import {complete,works} from '../web/core/works.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {geometryOf,model,modelNow,readModel,replace,rideBegun} from '../web/render/models.js'

const noop=()=>{}
Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:{
  createElement:()=>({getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop:noop})},{
    get:(target,key)=>Reflect.get(target,key)??noop,
  })}),
}})
const folder=new URL('../web/models/',import.meta.url)
const read=async(name:string)=>{
  const {buffer,byteOffset,byteLength}=gunzipSync(await readFile(new URL(name,folder)))
  return complete(readModel(buffer.slice(byteOffset,byteOffset+byteLength) as ArrayBuffer))
}
const asked:string[]=[],{fetch}=globalThis,before=levels.indexOf(initialLevel)
globalThis.fetch=async url=>{
  const name=new URL(url instanceof Request?url.url:url).pathname.split('/').at(-1)!
  asked.push(name)
  return readFile(new URL(name,folder)).then(file=>new Response(new Uint8Array(file)),()=>new Response('',{status:404}))
}
test.after(()=>{
  globalThis.fetch=fetch
  startGraphics(before)
})
/** Let the ride go on until this is true. */
async function ride(done:()=>boolean){
  for(let i=0;i<400&&!done();i++){
    works.run(50)
    await new Promise(resolve=>setTimeout(resolve,2))
  }
  assert.ok(done(),'nothing happened')
}

test('every model has whole triangles, normals of length one and materials with a name',async()=>{
  for(const name of (await readdir(folder)).filter(f=>f.endsWith('.bin'))){
    const {materials,parts}=await read(name)
    assert.ok(parts.size)
    for(const [part,shapes] of parts){
      assert.ok(shapes.length,`${name} ${part}`)
      for(const shape of shapes){
        const {position,normal,material,index,open}=shape,points=open.length
        assert.equal(index.length%3,0)
        assert.ok(index.every(i=>i<points)&&material.every(m=>m<materials.length)&&position.every(Number.isFinite),`${name} ${part}`)
        for(let i=0;i<points;i++)assert.ok(Math.abs(Math.hypot(...normal.subarray(3*i,3*i+3))-1)<1e-3)
        assert.equal(geometryOf(shape).attributes.baked.count,points)
      }
      const cost=shapes.map(s=>s.index.length)
      assert.deepEqual(cost,cost.toSorted((a,b)=>b-a),`${name} ${part} gets lighter with the distance`)
    }
  }
})

test('the faces of the lamp look out, and its light lies deep in the bowl',async()=>{
  const {materials,parts}=await read('artic.bin'),{position,normal,material,index,open}=parts.get('headlamp')![0]
  const at=(from:ArrayLike<number>,i:number)=>new Vector3(from[3*i],from[3*i+1],from[3*i+2]),deepest=new Map<string,number>()
  for(let i=0;i<index.length;i+=3){
    const [a,b,c]=[index[i],index[i+1],index[i+2]],face=at(position,b).sub(at(position,a)).cross(at(position,c).sub(at(position,a)))
    if(face.length()>1e-8)assert.ok(face.normalize().dot(at(normal,a).add(at(normal,b)).add(at(normal,c)).normalize())>.3)
  }
  for(let i=0;i<open.length;i++){
    const name=materials[material[i]]
    deepest.set(name,Math.max(deepest.get(name)??-1,position[3*i+2]))
  }
  assert.ok(deepest.get('light')!>.03&&deepest.get('mirror')!>.04)
  const mean=(name:string)=>{const own=[...open].filter((_,i)=>materials[material[i]]===name);return own.reduce((a,b)=>a+b,0)/own.length}
  assert.ok(mean('rubber')>mean('mirror')+20,'the bowl lies in its own shade')
})

test('phones and the steps up to High never ask for the model of the Artic, and Ultra waits for the ride',async()=>{
  for(let step=0;step<levels.length-1;step++){
    startGraphics(step)
    assert.equal(await model('artic'),undefined)
  }
  assert.ok(levels.slice(0,4).every(l=>l.models===0))
  startGraphics(5)
  const parent=new Group(),now=new Group(),gone=new Group(),fresh=new Group()
  parent.add(now,gone)
  replace(now,'artic',()=>fresh)
  replace(gone,'artic',()=>new Group())()
  await new Promise(resolve=>setTimeout(resolve,20))
  assert.deepEqual(asked,[])
  assert.ok(now.visible)
  rideBegun()
  await ride(()=>!now.visible)
  assert.ok(modelNow('artic')&&fresh.visible&&fresh.parent===parent)
  assert.ok(gone.visible&&parent.children.length===3,'what was let go of meanwhile stays as it was')
  assert.deepEqual(asked,['artic.bin'])
})

test('without the file the shape in the code stays, and is not asked for again',async()=>{
  const {warn}=console,said:unknown[]=[]
  console.warn=(...words)=>{said.push(words[0])}
  try{
    const parent=new Group(),now=new Group()
    parent.add(now)
    replace(now,'nowhere',()=>new Group())
    replace(now,'nowhere',()=>new Group())
    await ride(()=>said.length>0)
    await new Promise(resolve=>setTimeout(resolve,20))
    assert.ok(now.visible&&parent.children.length===1)
    assert.equal(asked.filter(name=>name==='nowhere.bin').length,1)
  }finally{console.warn=warn}
})

const meshes=(root:Object3D)=>{
  const out:Mesh<BufferGeometry,Material>[]=[]
  root.traverseVisible(o=>{if(o instanceof Mesh)out.push(o)})
  return out
}
test('the lamps of the Artic take the place of those in the code, and need no program of their own',async()=>{
  const {createTram}=await import('../web/vehicles/artic/index.js')
  const layout=({geometry:{attributes,index}}:Mesh<BufferGeometry>)=>Object.entries(attributes).map(([name,a])=>[name,a.itemSize,a.normalized,a.array.constructor.name]).sort().join()+!!index
  startGraphics(4)
  const plain=createTram({detail:'high'}),before=meshes(plain.group).length,paint=meshes(plain.group).find(m=>m.name==='paint')!
  startGraphics(5)
  const tram=createTram({detail:'high'}),fresh=meshes(tram.group).filter(m=>m.parent!.children.length===2&&m.parent!.children.some(o=>o.name==='head'||o.name==='tail'))
  assert.equal(fresh.length,4,'paint and light at each end')
  assert.ok(meshes(tram.group).length<=before+4)
  for(const mesh of fresh.filter(m=>m.name==='paint'))assert.equal(layout(mesh),layout(paint))
  plain.dispose()
  tram.dispose()
})
