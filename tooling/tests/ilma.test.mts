import test from 'node:test'
import assert from 'node:assert/strict'
import {DynamicDrawUsage,StaticDrawUsage,MeshBasicMaterial,BufferGeometry,Float32BufferAttribute,Frustum,InterleavedBufferAttribute,Matrix4,Mesh,Object3D,PerspectiveCamera,Raycaster,Vector3} from 'three'
import {storeStationPanels,packStationLighting,packSurface} from '../web/view/packed.js'
import {canSharpen,createCadence} from '../web/view/cadence.js'
import {terrainKit} from '../web/view/terrain.js'

test('only the small high-density coarse Light preset adapts',()=>{
  const base={quality:0,resolution:.91,shadows:false,reflections:false}
  const eligible=(settings:Partial<Parameters<typeof canSharpen>[0]>={},touch=true,dpr=3,area=912*420)=>canSharpen({...base,...settings},touch,dpr,area)
  assert.ok(eligible())
  for(const settings of [{quality:1},{quality:2},{resolution:.9},{resolution:1},{shadows:true},{reflections:true}]){
    assert.equal(eligible(settings),false)
  }
  assert.ok(!eligible({},false)&&!eligible({},true,1)&&!eligible({},true,3,1180*820))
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

const kit=terrainKit({bounds:[0,0,192,192]},{step:8,h:'',ground:''},{u:{}})
const tile={key:'-1_1',x:-192,z:192,h:Int16Array.from({length:193**2},(_,i)=>i*173%1709-880),
  factor:1,dim:194,ground:new Uint8Array(194**2)}
for(const mobile of [false,true])for(const level of [0,1,2] as const)test(
  (mobile?'mobile':'desktop')+' ground '+level+' preserves every face, normal, outer skirt and winding',()=>{
  const whole=kit.create(tile,level), split=kit.create(tile,level,mobile,whole.material)
  assert.equal(split.children.length,(mobile?[9,4,0]:[4,0,0])[level])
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
  check(split,false)
  assert.equal(remaining.size,0)
  assert.equal(split.material,whole.material)
  let disposed=0
  whole.material.addEventListener('dispose',()=>disposed++)
  whole.userData.dispose(true)
  assert.equal(disposed,0)
  split.userData.dispose()
  assert.equal(disposed,1)
})

test('a moving desktop eye skips offscreen dense ground and recovers it on reversal',()=>{
  const field=kit.create(tile,0,false)
  const eye=new PerspectiveCamera(50,16/9,.065,8000)
  eye.position.set(tile.x+96,3,tile.z+96)
  const seen=new Set<Object3D>()
  for(const direction of [1,-1]){
    eye.position.z=tile.z+96+direction*25
    eye.lookAt(eye.position.x,3,eye.position.z+direction)
    eye.updateMatrixWorld()
    const clip=new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse))
    const visible=field.children.filter(patch=>clip.intersectsObject(patch))
    assert.ok(visible.length>0&&visible.length<field.children.length)
    for(const patch of visible)seen.add(patch)
  }
  assert.equal(seen.size,field.children.length)
  field.userData.dispose()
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
  assert.equal(n.data.array.byteLength,normal.byteLength)
  for(const [a,values] of [[n,normal],[c,color]] as const){
    for(let i=0;i<values.length;i++)assert.ok(Math.abs(a.getComponent(Math.floor(i/3),i%3)-values[i])<=.50001/32767)
  }
  packSurface(geometry)
  assert.equal(n,geometry.attributes.normal)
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

test('far land keeps its visibility boundary and rebuilds after a distant jump',()=>{
  const h=new Int16Array(145*73)
  h.fill(123)
  const ground=terrainKit({bounds:[0,0,1152,576]},{step:8,h:Buffer.from(h.buffer).toString('base64'),ground:''},{u:{}})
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

test('coarse terrain supports overhanging walls at every edge and keeps offshore gaps submerged',()=>{
  const h=new Int16Array(49*25).fill(320)
  for(let col=18;col<=30;col++)h[col]=-160
  const kit=terrainKit({bounds:[-192,-192,192,0]},
    {step:8,h:Buffer.from(h.buffer).toString('base64'),ground:''},{u:{}})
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
  const h=new Int16Array(49*49).fill(400)
  const kit=terrainKit({bounds:[-192,-192,192,192],cells:['-1_-1','0_-1','0_0']},
    {step:8,h:Buffer.from(h.buffer).toString('base64'),ground:''},{u:{}})
  const heights=new Int16Array(193*193).fill(400)
  heights[192*193+4]=270
  const tile={key:'-1_-1',x:-192,z:-192,h:heights,ground:new Uint8Array(193*193),dim:193,factor:1}
  for(const level of [0,1,2] as const){
    const field=kit.create(tile,level,true)
    const ray=new Raycaster(new Vector3(-188,3, -1),new Vector3(0,0,1))
    assert.ok(ray.intersectObject(field).some(hit=>Math.abs(hit.point.z)<.001))
  }
})

test('station lighting halves storage without clipping highlights or touching moving colors',()=>{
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
  assert.equal(packed.array.byteLength,rgb.byteLength/2)
  assert.ok(Math.abs(packed.getX(0)-.03)<.0001)
  assert.ok(Math.abs(packed.getY(0)-.82)<.001)
  assert.ok(Math.abs(packed.getZ(0)-1.24)<.001)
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
  storeStationPanels(geometry)
  const mesh=new Mesh(geometry,new MeshBasicMaterial({vertexColors:true}))
  packStationLighting(mesh)
  assert.ok(geometry.boundingSphere)
  assert.ok(Object.getOwnPropertyDescriptor(position,'array')?.get)
  assert.deepEqual(position.array,xyz)
  assert.deepEqual(geometry.index?.array,new Uint16Array(indices))
  assert.equal(geometry.attributes.color.getX(14),1.25)
  position.setX(0,37)
  assert.equal(position.getX(0),37)
  assert.equal(position.array,position.array)
})
