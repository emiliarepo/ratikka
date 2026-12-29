import './fixtures/halves.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {DataUtils,DynamicDrawUsage,StaticDrawUsage,MeshBasicMaterial,BufferGeometry,Float32BufferAttribute,Frustum,InterleavedBufferAttribute,Matrix4,Mesh,Object3D,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {storeStationPanels,packStationLighting,packSurface} from '../web/render/packed.js'
import {canSharpen,createCadence,drawingRatio} from '../web/render/cadence.js'
import {terrainKit} from '../web/town/ground/terrain.js'
import {landOf,noLand} from './far-land.mjs'
import {calm} from './calm-sky.mjs'

import {levels,sharpness} from '../web/render/levels.js'

test('moving up the slider keeps the pixels already earned at the same pace',()=>{
  for(const [w,h,dpr] of [[375,667,3],[420,912,2],[450,1000,2],[451,1000,2],[820,1180,2],[375,667,1],[1440,900,1.5]]){
    // The stage passes last=false and leaves the emergency drop to the slider.
    for(const pace of sharpness.slice(1)){
      const widths=levels.map(level=>Math.floor(w*drawingRatio(level,dpr,w*h,pace)))
      for(const [low,width] of widths.entries())for(let high=low+1;high<levels.length;high++)
        assert.ok(widths[high]>=width,`${w}×${h} at ${dpr}× and ${pace}: step ${low+1} drew ${width}, step ${high+1} drew ${widths[high]}`)
    }
  }
  assert.equal(375*drawingRatio(levels[2],3,375*667,1.6),600)
  assert.ok(!canSharpen(levels[1],1,912*420)&&!canSharpen(levels[1],3,1180*820))
})

test('steady frames earn a boost, sustained misses back off with increasing cooldown',()=>{
  const c=createCadence()
  const run=(n:number,dt=1/60)=>Array.from({length:n},()=>c.sample(dt)).filter(x=>x!==undefined)
  assert.deepEqual(run(80,1/30),[])
  c.reset()
  assert.deepEqual(run(115),[])
  c.sample(.33)
  assert.deepEqual(run(130),[1.05])
  assert.deepEqual([...run(1,.08),...run(50)],[])
  assert.deepEqual(run(20,1/15),[.91])
  assert.deepEqual(run(500),[])
  assert.deepEqual(run(180),[1.05])
  assert.deepEqual(run(60,1/30),[.91])
  assert.deepEqual(run(900),[])
  c.reset()
  assert.deepEqual(run(250,1/100),[1.05])
})

test('a picture grows only on a calm ride, and may shrink at any time',()=>{
  const c=createCadence()
  c.reset(true)
  const run=(n:number,dt:number,calm:boolean)=>Array.from({length:n},()=>c.sample(dt,false,calm)).filter(x=>x!==undefined)
  assert.deepEqual(run(600,1/60,false),[],'not at 4x or while a street is built')
  assert.deepEqual(run(40,1/60,true),[1.6])
  assert.equal(run(40,1/30,false)[0],1.3)
})

const kit=terrainKit({bounds:[0,0,192,192]},noLand([0,0,192,192]),calm())
const tile={key:'-1_1',x:-192,z:192,h:Int16Array.from({length:193**2},(_,i)=>i*173%1709-880),
  factor:1,dim:194,ground:new Uint8Array(194**2)}
for(const level of [0,1,2] as const)test('rebuilt ground '+level+' keeps its material, faces, normals, skirt and winding',()=>{
  const whole=kit.create(tile,level), rebuilt=kit.create(tile,level,whole.material)
  const ids=new Map<string,number>(),remaining=new Set<string>(),v=new Vector3()
  function check(field:Object3D,original:boolean){
    field.traverse(mesh=>{
      if(!(mesh instanceof Mesh))return
      const {attributes:{position:p,normal:n},index,boundingSphere}=mesh.geometry
      assert.ok(index&&boundingSphere)
      const keys:number[]=[]
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i)
        assert.ok(boundingSphere.containsPoint(v))
        const key=[v.x,v.y,v.z,n.getX(i),n.getY(i),n.getZ(i)].join(',')
        if(original&&!ids.has(key))ids.set(key,i)
        const id=ids.get(key)
        assert.ok(id!==undefined)
        keys.push(id)
      }
      for(let i=0;i<index.count;i+=3){
        const face=[keys[index.getX(i)],keys[index.getX(i+1)],keys[index.getX(i+2)]].join(',')
        if(original)remaining.add(face)
        else assert.ok(remaining.delete(face))
      }
    })
  }
  check(whole,true)
  check(rebuilt,false)
  assert.equal(remaining.size,0)
  assert.equal(rebuilt.material,whole.material)
  let disposed=0
  whole.material.addEventListener('dispose',()=>disposed++)
  whole.userData.dispose(true)
  assert.equal(disposed,0)
  rebuilt.userData.dispose()
  assert.equal(disposed,1)
})

test('packed static normals and colours retain signed values within half a step',()=>{
  const geometry=new BufferGeometry()
  const normal=Float32Array.from({length:3072},(_,i)=>Math.sin(i))
  const color=Float32Array.from(normal,x=>(x+1)*.5)
  const position=new Float32BufferAttribute(normal,3)
  geometry.setAttribute('position',position)
  geometry.setAttribute('normal',new Float32BufferAttribute(normal,3))
  geometry.setAttribute('color',new Float32BufferAttribute(color,3))
  packSurface(geometry)
  const {normal:n,color:c}=geometry.attributes
  assert.equal(geometry.attributes.position,position)
  assert.ok(n instanceof InterleavedBufferAttribute&&c instanceof InterleavedBufferAttribute)
  assert.equal(n.data,c.data)
  assert.equal(n.data.array.byteLength,1024*16)
  assert.equal(n.offset%4+c.offset%4,0,'WebGPU reads four values from each')
  for(const [a,values] of [[n,normal],[c,color]] as const){
    for(let i=0;i<values.length;i++)assert.ok(Math.abs(a.getComponent(Math.floor(i/3),i%3)-values[i])<=.50001/32767)
  }
  packSurface(geometry)
  assert.equal(n,geometry.attributes.normal)
})

test('a small shape is packed only where all are',()=>{
  const small=()=>{
    const geometry=new BufferGeometry()
    for(const name of ['normal','color'])geometry.setAttribute(name,new Float32BufferAttribute(new Float32Array(36).fill(.5),3))
    return geometry
  }
  const alone=small(),house=small()
  packSurface(alone)
  packSurface(house,0)
  assert.ok(!alone.attributes.color.normalized&&house.attributes.color.normalized)
})

test('HDR tints do not get clipped',()=>{
  const geometry=new BufferGeometry()
  const a=new Float32BufferAttribute(new Float32Array(3072),3)
  geometry.setAttribute('normal',a)
  const c=a.clone()
  c.setZ(1023,1.001)
  geometry.setAttribute('color',c)
  packSurface(geometry)
  assert.equal(a,geometry.attributes.normal)
  assert.equal(c,geometry.attributes.color)
})

test('far land keeps its visibility boundary and rebuilds after a distant jump',async()=>{
  const h=new Int16Array(145*73)
  h.fill(123)
  const ground=terrainKit({bounds:[0,0,1152,576]},await landOf([0,0,1152,576],h),calm())
  const {children}=ground.distant
  assert.equal(children.length,0)
  ground.cull(288,288,100)
  assert.equal(children.length,1)
  const [first]=children
  assert.ok(first instanceof Mesh&&first.visible)
  let disposed=0
  first.geometry.addEventListener('dispose',()=>disposed++)
  ground.cull(-222,288,100)
  assert.equal(first.visible,false)
  assert.equal(disposed,0)
  ground.cull(-500,288,100)
  assert.equal(disposed,1)
  assert.equal(children.length,0)
  ground.cull(288,288,100)
  const restored=children[0]
  assert.ok(restored instanceof Mesh&&restored.geometry.index&&first.geometry.index)
  assert.notEqual(restored,first)
  assert.equal(restored.material,first.material)
  for(const name of ['position','normal'])assert.deepEqual(restored.geometry.attributes[name].array,first.geometry.attributes[name].array)
  assert.deepEqual(restored.geometry.index.array,first.geometry.index.array)
})

test('coarse terrain supports overhanging walls at every edge and keeps offshore gaps submerged',async()=>{
  const h=new Int16Array(49*25).fill(320)
  for(let col=18;col<=30;col++)h[col]=-160
  const kit=terrainKit({bounds:[-192,-192,192,0]},
    await landOf([-192,-192,192,0],h),calm())
  kit.cull(0,0,100)
  const [mesh]=kit.distant.children
  assert.ok(mesh instanceof Mesh)
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  function height(x:number,z:number){
    ray.ray.origin.set(x,10,z)
    return ray.intersectObject(mesh)[0]?.point.y
  }
  for(const x of [-208,-100,208])for(const z of [-208,-100,16]){
    assert.ok(Math.abs(height(x,z)-3.2)<.001,`missing support at ${x},${z}`)
  }
  assert.ok(height(0,-208)<0)
  assert.ok(height(0,-168)>3)
})

test('a missing neighbour joins the coarse profile without lowering the detail surface',()=>{
  const kit=terrainKit({bounds:[-192,-192,192,192],cells:['-1_-1','0_-1','0_0']},
    noLand([-192,-192,192,192]),calm())
  const heights=new Int16Array(193*193).fill(400)
  heights[192*193+4]=270
  const tile={key:'-1_-1',x:-192,z:-192,h:heights,ground:new Uint8Array(193*193),dim:193,factor:1}
  for(const level of [0,1,2] as const){
    const field=kit.create(tile,level)
    const ray=new Raycaster(new Vector3(-188,3, -1),new Vector3(0,0,1))
    assert.ok(ray.intersectObject(field).some(hit=>Math.abs(hit.point.z)<.001))
  }
})

test('station lighting saves a third of its storage without clipping highlights or touching moving colors',()=>{
  const geometry=new BufferGeometry()
  const rgb=new Float32Array(512*3)
  rgb.set([.03,.82,1.24])
  const color=new Float32BufferAttribute(rgb,3)
  const position=new Float32BufferAttribute(new Float32Array(rgb.length),3)
  geometry.setAttribute('position',position)
  geometry.setAttribute('color',color)
  const mesh=new Mesh(geometry,new MeshBasicMaterial({vertexColors:true}))
  color.setUsage(DynamicDrawUsage)
  packStationLighting(mesh)
  assert.equal(geometry.attributes.color,color)
  color.setUsage(StaticDrawUsage)
  packStationLighting(mesh)
  const packed=geometry.attributes.color
  assert.equal(packed.array.byteLength,rgb.byteLength*2/3)
  assert.equal(packed.itemSize,4,'WebGPU has no format for three halves')
  const [r,g,b,a]=Array.from(new Uint16Array(packed.array.buffer,0,4),DataUtils.fromHalfFloat)
  assert.equal(a,1)
  assert.ok(Math.abs(r-.03)<.0001)
  assert.ok(Math.abs(g-.82)<.001)
  assert.ok(Math.abs(b-1.24)<.001)
  packStationLighting(mesh)
  assert.equal(geometry.attributes.color,packed)
  assert.equal(geometry.attributes.position,position)
})

test('cold Metro panels restore their exact arrays on first use and keep subsequent edits',()=>{
  const geometry=new BufferGeometry()
  const xyz=Float32Array.from({length:12288},(_,i)=>i%17===0?-0:Math.fround((i%13-6)*1234.56789))
  const position=new Float32BufferAttribute(xyz,3)
  geometry.setAttribute('position',position)
  geometry.setAttribute('color',new Float32BufferAttribute(new Float32Array(xyz.length).fill(1.25),3))
  const indices=Array.from({length:6144},(_,i)=>4*Math.floor(i/6)+[0,1,2,0,2,3][i%6])
  geometry.setIndex(indices)
  const reference=geometry.clone()
  reference.computeBoundingBox()
  reference.computeBoundingSphere()
  storeStationPanels(geometry)
  assert.deepEqual(geometry.boundingBox,reference.boundingBox)
  assert.deepEqual(geometry.boundingSphere,reference.boundingSphere)
  const mesh=new Mesh(geometry,new MeshBasicMaterial({vertexColors:true}))
  packStationLighting(mesh)
  assert.ok(geometry.boundingSphere)
  assert.ok(Object.getOwnPropertyDescriptor(position,'array')?.get)
  assert.deepEqual(position.array,xyz)
  assert.deepEqual(geometry.index?.array,new Uint16Array(indices))
  const {array}=geometry.attributes.color
  assert.equal(array.constructor.name,'Float16Array')
  assert.equal(DataUtils.fromHalfFloat(new Uint16Array(array.buffer)[14*4]),1.25)
  position.setX(0,37)
  assert.equal(position.getX(0),37)
  assert.equal(position.array,position.array)
})
