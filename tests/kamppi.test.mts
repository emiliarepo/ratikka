import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,BufferGeometry,InterleavedBufferAttribute,Mesh,MeshBasicMaterial,MeshLambertMaterial,Raycaster,Triangle,Vector3} from 'three'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {createKamppi,replacedIds} from '../web/town/landmarks/kamppi/index.js'

test('both Kamppi wings belong to one shell, with separate surveyed roof levels',()=>{
  assert.deepEqual(replacedIds,['b739782'])
  for(const detail of [0,1]){
    const model=createKamppi(detail),root=model.group
    root.updateMatrixWorld()
    const hit=(x:number,z:number)=>{
      const eye=root.localToWorld(new Vector3(x,80,z))
      return new Raycaster(eye,new Vector3(0,-1,0)).intersectObjects(root.children)[0]?.point.y
    }
    for(const [x,z,height] of [[-25,85,50.2],[-39,49,44.4],[-20,28,46.79],[-93,69,48],
        [-177,68,48],[-136,67,48],[-131,43,46.3],[-83,78,44.1],[-118,55,25.14]]){
      const actual=hit(x,z)
      assert.ok(actual!==undefined&&Math.abs(actual-height)<.01,'roof at '+[x,z])
    }
    assert.equal(hit(-98,14),undefined)
    assert.equal(hit(15,9),undefined)
    model.dispose()
  }
})

test('three opaque draws, bounded storage, no invalid or repeated triangles, full cleanup',()=>{
  for(const q of [0,1]){
    const model=createKamppi(q),seen=new Set<string>(),buffers=new Set<ArrayBufferLike>()
    let released=0
    assert.equal(model.group.children.length,3)
    for(const mesh of model.group.children){
      const {geometry,material}=part(mesh)
      assert.ok(geometry.index)
      assert.ok(!material.map&&!material.transparent&&!geometry.groups.length)
      geometry.addEventListener('dispose',()=>released++)
      material.addEventListener('dispose',()=>released++)
      const p=geometry.getAttribute('position'),index=geometry.index.array
      assert.ok(p instanceof BufferAttribute)
      for(const a of Object.values(geometry.attributes)){assert.ok(a instanceof BufferAttribute||a instanceof InterleavedBufferAttribute);buffers.add(a.array.buffer)}
      buffers.add(index.buffer)
      assert.ok(p.array.every(Number.isFinite))
      assert.ok(index.every(x=>x<p.count))
      for(let j=0;j<index.length;j+=3){
        const pts=[0,1,2].map(k=>new Vector3().fromBufferAttribute(p,index[j+k]))
        assert.ok(new Triangle(pts[0],pts[1],pts[2]).getArea()>.00001)
        const key=pts.map(p=>p.toArray().join(',')).sort().join('/')
        assert.ok(!seen.has(key),key)
        seen.add(key)
      }
    }
    assert.ok(seen.size<(q?11000:8000))
    assert.ok([...buffers].reduce((n,b)=>n+b.byteLength,0)<(q?600000:447000))
    model.dispose()
    assert.equal(released,6)
    assert.equal(model.group.children.length,0)
  }
})

test('the campanile clock seeks in minutes and the lit signs follow dusk',()=>{
  const model=createKamppi(),lights=part(model.group.children[2]),p=lights.geometry.getAttribute('position')
  assert.ok(p instanceof BufferAttribute)
  const day=lights.material.color.r,version=p.version
  model.update(1,59)
  assert.ok(lights.material.color.r>day)
  assert.equal(p.version,version)
  model.update(1,3*3600)
  assert.equal(p.version,version+1)
  const [{start,count}]=p.updateRanges
  assert.equal(count,24)
  const tip=start/3+2
  // Local -v is right when viewed from the square. At 03:00 the hour
  // points to the right, and the longer minute hand points straight up.
  assert.ok(p.getZ(tip)<88.1&&p.getY(tip+4)>33.2)
  model.update(0,0)
  assert.ok(p.getY(tip)>32.95)
  model.dispose()
})

const url=(file:string)=>new URL('../web/city/'+file,import.meta.url)
const rc=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(url(name+'.rc'))).toString())
const keys=['-4_0','-4_-1','-5_0']
const available=keys.every(key=>existsSync(url('tiles/'+key+'.rc')))
test('mapped walls hold at the doors and leave both directions open under the canopies',{skip:!available},()=>{
  const ground=new Ground(JSON.parse(readFileSync(url('city.json'),'utf8')),rc('paths'))
  for(const key of keys)ground.tiles.set(key,hydrate(rc('tiles/'+key)))
  const model=createKamppi(),root=model.group
  root.updateMatrixWorld()
  const at=(u:number,v:number)=>{
    const {x,z}=root.localToWorld(new Vector3(u,0,v))
    return ground.surface(x,z)
  }
  for(const mesh of root.children){
    const p=part(mesh).geometry.getAttribute('position')
    for(let i=0;i<p.count;i++){
      if(p.getY(i)>22)continue
      const surface=at(p.getX(i),p.getZ(i))
      assert.ok(surface.blocked||p.getY(i)-surface.y>2.35)
    }
  }
  for(const [a,b,c,d] of [[-192,81.4,-32,81.4],[2.5,19,2.5,80],[-185,28,-69,28],
      [-64,-3,-1,-3],[-195.1,46,-195.1,79]]){
    for(const hz of [15,60])for(const reverse of [false,true]){
      const [from,to]=reverse?[at(c,d),at(a,b)]:[at(a,b),at(c,d)]
      assert.ok(!from.blocked&&!to.blocked)
      const n=Math.ceil(Math.hypot(a-c,b-d)*hz/4.67)
      const dx=(to.x-from.x)/n,dz=(to.z-from.z)/n
      for(let i=0;i<n;i++)assert.ok(ground.move(from,dx,dz),[a,b,c,d,hz,i].join(','))
    }
  }
  for(const [a,b,c,d] of [[2.3,38,-1,38],[-36.5,83,-36.5,79],[-188,82,-188,78],
      [-195.2,69,-192,69],[-72.2,78.8,-72.2,75.6]]){
    const from=at(a,b),to=at(c,d)
    assert.ok(!from.blocked&&to.blocked)
    assert.ok(!ground.move(from,to.x-from.x,to.z-from.z))
  }
  model.dispose()
})

function part(input:unknown){
  assert.ok(input instanceof Mesh)
  const geometry:unknown=input.geometry,material:unknown=input.material
  assert.ok(geometry instanceof BufferGeometry && (material instanceof MeshBasicMaterial || material instanceof MeshLambertMaterial))
  return {geometry,material}
}
