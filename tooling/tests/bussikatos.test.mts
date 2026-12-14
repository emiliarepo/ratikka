import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,BufferGeometry,Material,Mesh,MeshBasicMaterial} from 'three'
import {createBussikatos,replacedIds} from '../web/landmarks/bussikatos/index.js'
import {services} from '../web/landmarks/bussikatos/signs.js'
import {hydrate,localSurface} from '../web/core/spatial.js'

const c=Math.cos(.052),s=Math.sin(.052)
const world=(x:number,z:number): [number,number]=>[x*c+z*s-200,z*c-x*s-100]

test('Eliel keeps the restaurant and both walking lanes open',()=>{
  const terminal=createBussikatos()
  const hit=(x:number,z:number)=>terminal.blocks(...world(x,z))
  assert.deepEqual(replacedIds,[])
  for(const [x,z] of [[-148.61,-163.2],[-148.2,-153.45],[-148.6,-153.45],
    [-147.16,-150.2],[-151.26,-56.2],[-178.61,-79.75]])assert.ok(hit(x,z))
  for(let i=0;i<9;i++){
    assert.ok(hit(-144.18,-109.7-6.7*i))
    assert.ok(!hit(-139.7,-109.7-6.7*i))
  }
  for(const dir of [-1,1])for(const dt of [1/15,1/60]){
    for(let d=0;d<71;d+=6*dt){
      const z=dir>0?-163+d:-92-d
      for(const x of [-150,-146,-137])assert.ok(!hit(x,z))
    }
  }
  for(let x=-169;x< -119;x+=.15)assert.ok(!hit(x,-174))
  terminal.dispose()
})

test('service week has no invented runs at unused bays',()=>{
  assert.deepEqual(services.flatMap((rows,i)=>rows.length?[i+20]:[]),[20,22,23,24,25,28,29,30])
  assert.equal(services[5][0],'300 Myyrmäki')
  assert.equal(services[10][0],'40 Kannelmäki')
})

test('two clock faces, night signage, finite geometry and cleanup',()=>{
  const terminal=createBussikatos()
  const meshes=terminal.group.children
  assert.equal(meshes.length,4)
  let triangles=0,disposed=0
  for(const mesh of meshes){
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry,material:unknown=mesh.material
    assert.ok(geometry instanceof BufferGeometry && material instanceof Material)
    for(const attr of Object.values(geometry.attributes))assert.ok(attr instanceof BufferAttribute && attr.array.every(Number.isFinite))
    if(geometry.index)assert.ok(geometry.index.array.every(i=>i<geometry.attributes.position.count))
    triangles+=(geometry.index??geometry.attributes.position).count/3
    for(const resource of [geometry,material])resource.addEventListener('dispose',()=>disposed++)
  }
  assert.ok(triangles<8000)
  const clock=terminal.group.getObjectByName('Eliel · viisarit')
  const signage=terminal.group.getObjectByName('Eliel · opasteet')
  assert.ok(clock instanceof Mesh && clock.geometry instanceof BufferGeometry)
  assert.ok(signage instanceof Mesh && signage.material instanceof MeshBasicMaterial)
  const hands=clock.geometry.attributes.position
  assert.ok(hands instanceof BufferAttribute)
  const signs=signage.material
  const day=signs.color.r
  terminal.update({time:10800,night:1})
  assert.ok(signs.color.r>day)
  assert.ok(hands.getX(2)<-146.95&&hands.getX(14)>-146.95)
  terminal.update({time:10800,hour:9})
  assert.ok(hands.getX(2)>-146.95&&hands.getX(14)<-146.95)
  terminal.dispose()
  assert.equal(disposed,8)
})

const tile=new URL('../web/city/tiles/-2_-2.rc',import.meta.url)
test('central platform lies on dry walkable pavement',{skip:!existsSync(tile)},()=>{
  const t=hydrate(JSON.parse(gunzipSync(readFileSync(tile)).toString()))
  for(let z=-163;z< -100;z+=.25)for(const x of [-150,-146]){
    const p=localSurface(t,...world(x,z))
    assert.ok(!p.blocked&&p.id===10&&p.y>4&&p.y<4.3,JSON.stringify(p))
  }
})
