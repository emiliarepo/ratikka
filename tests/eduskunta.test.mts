import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Box3,BufferAttribute,BufferGeometry,Group,Mesh,MeshLambertMaterial,Raycaster,Vector3} from 'three'
import {Ground,hydrate,localSurface} from '../web/town/ground/spatial.js'
import {createEduskunta,eduskuntaSurface,replacedIds} from '../web/town/landmarks/eduskunta/index.js'

const angle=Math.atan2(.955,-.296),sin=Math.sin(angle),cos=Math.cos(angle)
function point(u:number,v:number){
  return {x:-694.53+u*cos+v*sin,z:-308.17-u*sin+v*cos,y:12.32,blocked:false}
}
function near(a:number,b:number,epsilon=1e-4){
  assert.ok(Math.abs(a-b)<epsilon,`${a} vs ${b}`)
}
function cast(root:Group,position:[number,number,number],direction:[number,number,number]){
  const origin=root.localToWorld(new Vector3(...position))
  const ray=new Raycaster(origin,new Vector3(...direction).transformDirection(root.matrixWorld))
  const hit=ray.intersectObject(root)[0]
  assert.ok(hit,`no hit from ${position}`)
  return root.worldToLocal(hit.point)
}

test('one surveyed register building, bounded topology, day/night lights and full disposal',()=>{
  assert.deepEqual(replacedIds,['b739664'])
  let count=0
  for(const quality of [0,1,100]){
    const model=createEduskunta(quality)
    const scene=new Group()
    scene.add(model.group)
    const size=new Box3()
    let triangles=0,bytes=0,cleaned=0
    assert.equal(model.group.children.length,3)
    const seen=new Set<string>()
    for(const mesh of model.group.children){
      const {geometry:g,material}=part(mesh)
      assert.ok(g.index)
      const p=g.attributes.position
      assert.ok(p instanceof BufferAttribute)
      for(const attr of Object.values(g.attributes)){
        assert.ok(attr instanceof BufferAttribute && attr.array.every(Number.isFinite))
        bytes+=attr.array.byteLength
      }
      bytes+=g.index.array.byteLength
      assert.ok(g.index.array.every(v=>v<p.count))
      g.computeBoundingBox()
      assert.ok(g.boundingBox)
      size.union(g.boundingBox)
      triangles+=g.index.count/3
      if(quality<=1){
        const a=new Vector3(),b=new Vector3(),c=new Vector3()
        for(let i=0;i<g.index.count;i+=3){
          a.fromBufferAttribute(p,g.index.getX(i))
          b.fromBufferAttribute(p,g.index.getX(i+1))
          c.fromBufferAttribute(p,g.index.getX(i+2))
          const key=[a.toArray(),b.toArray(),c.toArray()].sort().join('|')
          assert.ok(!seen.has(key),`duplicate face ${key}`)
          seen.add(key)
          assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-16,`collapsed face ${key}`)
        }
      }
      g.addEventListener('dispose',()=>cleaned++)
      material.addEventListener('dispose',()=>cleaned++)
    }
    near(size.max.y,48.1)
    near(size.min.x,-69.9,.2)
    near(size.max.x,70.2,.2)
    near(size.min.z,-57.73,.3)
    near(size.max.z,18.76,.05)
    assert.ok(triangles<(quality?34000:13000)&&bytes<3000000,`${quality}, ${triangles} faces, ${bytes} bytes`)
    if(quality>1)assert.equal(triangles,count)
    count=triangles
    const light=()=>Math.max(...model.group.children.map(o=>part(o).material.emissive.r))
    model.update(1,3600)
    const night=light()
    model.update(0,43200)
    assert.ok(night>light()+.3)
    model.dispose()
    assert.equal(cleaned,6)
    assert.equal(scene.children.length,0)
    assert.equal(model.group.children.length,0)
  }
})

test('fourteen round shafts with clear bays and an unbroken granite skyline in both presets',()=>{
  for(const q of [0,1]){
    const {group,dispose}=createEduskunta(q)
    group.updateMatrixWorld()
    const front=(x:number,y:number)=>cast(group,[x,y,5],[0,0,-1]).z
    for(let i=0;i<14;i++){
      const x=(i-6.5)*3.52
      near(front(x,25),-.28,.06)
      assert.ok(front(x+.54,25)<front(x,25)-.2)
      assert.ok(front(x,34)<front(x,21))
    }
    for(let i=-7;i<=7;i++){
      assert.ok(front(i*3.52,27)< -2.35)
      near(front(i*3.52,42),.04)
    }
    for(const x of [-35,35])near(front(x,44.82),-4.1)
    dispose()
  }
})

// Flight extents are checked independently of the dimensions shared by drawing and walking.
const flights=[
  [18.76,13.97,16,12.43,15.4],
  [12.16,3.8,24,15.4,18.55],
  [2.14,.72,6,18.55,19.4]
]
test('all 46 physical treads agree with the walk query, including the two landings',()=>{
  const {group,dispose}=createEduskunta()
  group.updateMatrixWorld()
  let n=0
  for(const [front,last,count,base,top] of flights){
    for(let i=0;i<count;i++){
      const v=front-(i+.5)*(front-last)/(count-1),y=base+(i+1)*(top-base)/count
      const u=[-23.9,-8.4,.08,17,23.5][n%5]
      const p=point(u,v)
      const result=eduskuntaSurface(p)
      assert.equal(result.blocked,false)
      near(result.y,y)
      near(cast(group,[u,20,v],[0,-1,0]).y,y)
      n++
    }
  }
  assert.equal(n,46)
  for(const u of [-28.8,28.8])for(const v of [12.8,11.9,11.65]){
    near(cast(group,[u,20,v],[0,-1,0]).y,15.4)
    near(eduskuntaSurface(point(u,v)).y,15.4)
  }
  dispose()
})

test('handrails and open edges stop a walker without obstructing the landings or pavement',()=>{
  const occupied={...point(0,8),blocked:true}
  for(const p of [occupied,point(0,19.17),point(42,8),point(0,-5),point(0,62)]){
    assert.equal(eduskuntaSurface(p),p)
  }
  for(const sign of [-1,1]){
    for(const u of [3.52,21.15]){
      for(const v of [18.5,14,12,8,3.7])assert.ok(eduskuntaSurface(point(sign*u,v)).blocked)
      for(const v of [13,2.88,.8])assert.ok(!eduskuntaSurface(point(sign*u,v)).blocked)
    }
    assert.ok(eduskuntaSurface(point(sign*34.4,15)).blocked)
    assert.ok(eduskuntaSurface(point(sign*25.6,6)).blocked)
  }
})

const tile=new URL('../web/city/tiles/-4_-2.rc',import.meta.url)
test('city terrain, walls and 15 and 60 Hz walks from Mannerheimintie and back',{skip:!existsSync(tile)},()=>{
  const t=hydrate(JSON.parse(gunzipSync(readFileSync(tile)).toString()))
  assert.equal(t.buildings.find(b=>b.id==='b739664')?.ratu,2736)
  const ground=new Ground({cells:[t.key],sea:.2,materials:Array(256).fill('stone')},{bridges:[],platforms:[]})
  ground.tiles.set(t.key,t)
  const surface=ground.surface.bind(ground)
  ground.surface=(...args)=>eduskuntaSurface(surface(...args))
  const start=(u:number,v:number)=>{
    const {x,z}=point(u,v)
    const p=ground.surface(x,z)
    assert.equal(p.blocked,false)
    return p
  }
  for(const hz of [15,60])for(const speed of [1.76,4.67])for(const u of [-31,-23,-10,0,10,23,31]){
    const p=start(u,20.7),v=Math.abs(u)>25?11.68:.58
    const n=Math.ceil((20.7-v)*hz/speed),step=(20.7-v)/n
    for(let i=0;i<n;i++)assert.ok(ground.move(p,-sin*step,-cos*step),`up ${hz} ${u} ${i}`)
    near(p.y,v>10?15.4:19.4)
    assert.equal(ground.move(p,-sin*.55,-cos*.55),false)
    for(let i=0;i<n;i++)assert.ok(ground.move(p,sin*step,cos*step),`down ${hz} ${u} ${i}`)
    near(p.y,start(u,20.7).y)
  }
  assert.ok(Array.isArray(t.paths))
  const paths:unknown[]=t.paths
  const pathRecord=paths.find(entry=>Array.isArray(entry)&&String(entry[0])==='17780462')
  assert.ok(Array.isArray(pathRecord) && Array.isArray(pathRecord[1]) && pathRecord[1].every(point3))
  const path:[number,number,number][]=pathRecord[1]
  const walker=ground.surface(path[0][0],path[0][2])
  for(const [x,,z] of path){
    assert.deepEqual(ground.surface(x,z),surface(x,z))
    assert.ok(ground.move(walker,x-walker.x,z-walker.z))
  }
  for(const [half,v] of [[31,13],[25,2.88]]){
    const p=start(-half,v)
    assert.ok(ground.move(p,2*half*cos,-2*half*sin))
    assert.ok(ground.move(p,-2*half*cos,2*half*sin))
  }
  for(const v of [10,16]){
    const p=start(0,v)
    assert.ok(!ground.move(p,5*cos,-5*sin))
  }
  for(let u=-34;u<=34;u+=.25)for(let v=18.74;v>.5;v-=.075){
    if(Math.abs(u)>25.27&&v<12.16)continue
    const {x,z}=point(u,v)
    const p=ground.surface(x,z)
    if(!p.blocked)assert.ok(p.y>localSurface(t,x,z).y+.04,`terrain through stair at ${u}, ${v}`)
  }
})

function part(input:unknown){
  assert.ok(input instanceof Mesh)
  const geometry:unknown=input.geometry,material:unknown=input.material
  assert.ok(geometry instanceof BufferGeometry && material instanceof MeshLambertMaterial)
  return {geometry,material}
}
function point3(input:unknown):input is [number,number,number]{
  return Array.isArray(input) && typeof input[0]==='number' && typeof input[1]==='number' && typeof input[2]==='number'
}
