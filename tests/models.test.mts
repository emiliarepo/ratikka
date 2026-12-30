import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Group,Mesh,Vector3,type BufferGeometry,type Material,type Object3D} from 'three'
import type {MeshBasicNodeMaterial} from 'three/webgpu'
import {complete,works} from '../web/core/works.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {bring,geometryOf,model,modelNow,modelsComing,readModel,rideBegun} from '../web/render/models.js'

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
// The game loads its files before it knows the step of the graphics.
const {createTram}=await import('../web/vehicles/artic/index.js'),{createX34}=await import('../web/vehicles/x34/index.js'),{aglow}=await import('../web/vehicles/artic/shader.js')
/** Hide `now` once `fresh` stands in its place. */
const swap=(now:Group,name:string,fresh=new Group())=>bring(now.parent!,name,function*(){return fresh},()=>{now.visible=false})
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
  swap(now,'artic',fresh)
  swap(gone,'artic')()
  await new Promise(resolve=>setTimeout(resolve,20))
  assert.deepEqual(asked,[])
  assert.ok(now.visible)
  rideBegun()
  await ride(()=>{
    assert.ok(!now.visible||modelsComing(),'a picture knows that the shape in the code is still there')
    return !now.visible
  })
  await ride(()=>!modelsComing())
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
    swap(now,'nowhere')
    swap(now,'nowhere')
    await ride(()=>said.length>0)
    await new Promise(resolve=>setTimeout(resolve,20))
    assert.ok(now.visible&&parent.children.length===1)
    assert.equal(asked.filter(name=>name==='nowhere.bin').length,1)
  }finally{console.warn=warn}
})

const shown=(root:Object3D)=>{
  const out:Mesh<BufferGeometry,Material>[]=[]
  root.traverseVisible(o=>{if(o instanceof Mesh&&o.layers.mask)out.push(o)})
  return out
}
const corners=(list:Mesh<BufferGeometry>[])=>list.reduce((n,{geometry:{index,drawRange:{start,count}}})=>n+Math.min(index!.count-start,count),0)
test('the Artic from the model comes in place of the outside in the code, and never for who sits inside',async()=>{
  const layout=({geometry:{attributes,index}}:Mesh<BufferGeometry>)=>Object.entries(attributes).map(([name,a])=>[name,a.itemSize,a.normalized,a.array.constructor.name]).sort().join()+!!index
  startGraphics(4)
  const plain=createTram({detail:'high'}),paint=shown(plain.group).find(m=>m.name==='paint')!
  startGraphics(5)
  const tram=createTram({detail:'high'}),beside=new Vector3(3.2,1.65,-16),{group}=tram
  group.updateMatrixWorld(true)
  const code=corners(shown(group))
  // The saloon has more in it on Ultra, so only what lies in the skin of the car counts, or above its roof.
  const all=(root:Object3D)=>shown(root).filter(m=>m.name!=='Bellows'&&m.name!=='Wipers'&&m.parent?.name!=='Collector').reduce((n,{geometry:{index,drawRange:{start,count},attributes:{position}},matrixWorld})=>{
    for(let i=start;i<Math.min(index!.count,start+count);i++){
      const {x,y}=new Vector3().fromBufferAttribute(position,index!.getX(i)).applyMatrix4(matrixWorld)
      if(Math.abs(x)>1.19||y>2.95)n++
    }
    return n
  },0)
  plain.group.updateMatrixWorld(true)
  assert.ok(Math.abs(all(group)/all(plain.group)-1)<.02,'until then the shape in the code shows all of it')
  await ride(()=>{
    tram.look(beside)
    return shown(group).some(m=>m.geometry.userData.shared)
  })
  await ride(()=>works.idle)
  tram.look(beside)
  const near=shown(group),fresh=near.filter(m=>m.geometry.userData.shared)
  for(const mesh of fresh.filter(m=>m.name==='paint'))assert.equal(layout(mesh),layout(paint),'one program draws both')
  assert.ok(fresh.some(m=>m.name==='glass')&&fresh.some(m=>m.name==='head')&&fresh.some(m=>m.name==='tail'))
  // Everything of the outside in the code is dark, but still there to throw its shadow.
  const casting=(root:Object3D)=>{const out:Mesh[]=[];root.traverseVisible(o=>{if(o instanceof Mesh&&o.castShadow)out.push(o)});return out}
  assert.ok(casting(group).length>=casting(plain.group).length&&casting(group).every(m=>!m.geometry.userData.shared))

  // One tram beside a walker, one in the same street and one in the next.
  const cost=[beside,new Vector3(18,1.65,0),new Vector3(70,1.65,0)].map(eye=>{
    tram.look(eye)
    return corners(shown(group).filter(m=>m.geometry.userData.shared))/3
  })
  assert.ok(cost[0]>2*cost[1]&&cost[1]>4*cost[2],cost.join())
  assert.ok(cost[0]<220_000&&cost[2]<20_000,cost.join())

  // Doors open in the model as they do in the code.
  tram.look(beside)
  const reach=()=>{
    group.updateMatrixWorld(true)
    let far=0
    for(const m of shown(group).filter(m=>m.geometry.userData.shared&&m.name==='paint')){
      m.geometry.computeBoundingBox()
      far=Math.max(far,m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld).max.x)
    }
    return far
  }
  const shut=reach()
  tram.update({doors:1,doorSide:1})
  tram.look(beside)
  assert.ok(reach()>shut+.05,'a leaf stands out from the side')
  tram.update({doors:0})

  tram.look()
  assert.equal(corners(shown(group)),code,'a rider sees what they saw before')
  assert.ok(!shown(group).some(m=>m.geometry.userData.shared))

  // The next tram of the fleet has the same shapes.
  const second=createTram({detail:'high',fleetNumber:640}),count=(root:Object3D)=>{const all=new Set<BufferGeometry>();root.traverse(o=>{if(o instanceof Mesh&&o.geometry.userData.shared)all.add(o.geometry)});return all}
  await ride(()=>count(second.group).size>0&&works.idle)
  assert.deepEqual(count(second.group),count(group))
  plain.dispose()
  tram.dispose()
  second.dispose()
})

test('from the street the ceiling lamps dazzle on Ultra, although the files loaded before the step was known',()=>{
  for(const [step,wanted] of [[4,false],[5,true]] as const){
    startGraphics(step)
    const tram=createTram({detail:'high'}),lamps=shown(tram.group).find(m=>m.name==='glow')!.material as MeshBasicNodeMaterial
    let dazzles=false
    lamps.colorNode!.traverse(node=>{dazzles||=node===aglow})
    assert.equal(dazzles,wanted,`step ${step}`)
    // Whoever sits inside is lit as much as the seats, and a rider sees no change.
    tram.update({night:1})
    assert.equal(tram.look(new Vector3(3,1.6,0))>3,wanted)
    assert.equal(tram.look(),1)
    // A pane finds the driver in the group that it hangs in, and the windscreen from the code hangs apart on Ultra.
    const {group,length}=tram.sections[0],screens:Object3D[]=[]
    group.traverse(o=>{
      // The leaves of the doors share their points with the windscreen.
      if(!(o instanceof Mesh)||o.name!=='glass'||o.parent?.name.endsWith('leaf'))return
      const {geometry}=o as Mesh<BufferGeometry>
      geometry.computeBoundingBox()
      if(geometry.boundingBox!.min.z<.9-length/2)screens.push(o)
    })
    assert.ok(screens.length,`step ${step}: no windscreen`)
    assert.ok(screens.every(o=>o.parent?.userData.cabSeat),`step ${step}: nobody behind the windscreen`)
    tram.dispose()
  }
})

test('only the small lights in the bowls of a model shine twice as much as the large lamps of other trams',()=>{
  startGraphics(5)
  const brightest=(tram:{group:Object3D;update(state:{night:number}):void})=>{
    tram.update({night:1})
    return Math.max(...shown(tram.group).filter(m=>m.name==='head').map(m=>(m.material as MeshBasicNodeMaterial).color.r))
  }
  const artic=brightest(createTram({detail:'high'})),other=brightest(createX34({detail:'high'}))
  assert.ok(artic>1.8*other&&other>5,`${artic} and ${other}`)
})
