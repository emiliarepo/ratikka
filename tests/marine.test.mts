import {createHash} from "node:crypto"
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,Material,Mesh,MeshBasicMaterial,MeshLambertMaterial,Vector3} from 'three'
import {createMarine,navigation} from '../web/town/water/boats/index.js'
import type {Weather} from '../web/render/weather.js'
import {routesFrom} from '../web/core/route.js'

const file=(name:string)=>new URL('../web/city/'+name+'.rc',import.meta.url)
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(file(name))).toString())
const local=existsSync(file('marine')) && existsSync(file('paths'))
const ctx={time:0,clock:0,hour:12,season:'summer',weather:'clear' as Weather,night:0}
const eye=new Vector3()
const circle={id:'test',kind:'sloop',speed:2,segments:[
  [45,-45,-145,-10,0,155,100,0],[45,45,10,-145,-155,0,0,100],
  [-45,45,145,10,0,-155,-100,0],[-45,-45,-10,145,155,0,0,-100]
]} as const

test('optional data, invalid route, seasonal transitions, disposal',()=>{
  const empty=createMarine()
  empty.update(ctx,eye)
  empty.dispose()
  assert.throws(()=>createMarine({version:1,sea:.2,routes:[{...circle,speed:NaN}]}))
  const layer=createMarine({version:1,sea:.2,routes:[circle]})
  const boat=layer.group.children[0]
  layer.update(ctx,eye)
  assert.ok(boat.visible)
  const position=boat.position.clone()
  layer.update({...ctx,weather:'rain'},eye)
  assert.ok(!boat.visible)
  layer.update({...ctx,season:'winter'},eye)
  assert.ok(!layer.group.visible)
  layer.update(ctx,eye.set(8000,0,0))
  assert.ok(!boat.visible)
  layer.update(ctx,eye.set(0,0,0))
  assert.ok(boat.position.equals(position))
  let disposed=0
  layer.group.traverse(o=>{if(o instanceof Mesh)o.geometry.addEventListener('dispose',()=>disposed++)})
  layer.dispose()
  assert.equal(disposed,3)
})

type NavigationInput=Parameters<typeof navigation>[0]
function isRoute(value:unknown):value is NavigationInput & {id:string}{
  return !!value&&typeof value==='object'&&'id' in value&&typeof value.id==='string'&&
    'speed' in value&&typeof value.speed==='number'&&'segments' in value&&
    Array.isArray(value.segments)&&value.segments.every(row=>
      Array.isArray(row)&&row.length===8&&row.every(Number.isFinite))
}

test('midnight and continuous motion over a full day',{skip:!local},()=>{
  const packed=read('marine')
  assert.ok(packed&&typeof packed==='object'&&'routes' in packed&&Array.isArray(packed.routes))
  for(const candidate of packed.routes as unknown[]) {
    assert.ok(isRoute(candidate))
    const route=candidate,locate=navigation(route)
    const a={x:0,z:0,heading:0,phase:0},b={...a}
    locate(-.01,a)
    for(let i=0;i<=86400;i++){
      locate(i,b)
      const d=Math.hypot(a.x-b.x,a.z-b.z)
      assert.ok(d<5 && (i===0||d>2),route.id)
      assert.ok(Math.cos(b.heading-a.heading)>.96)
      Object.assign(a,b)
    }
  }
})

test('line 12 camera in both directions agrees at 15 and 60 Hz',{skip:!local},()=>{
  const routes=routesFrom(read('paths'))
  for(const key of ['12-0','12-1']) {
    const path=routes[key], reference:(number[]|null)[][]=[]
    for(const hz of [15,60]) {
      const layer=createMarine(read('marine'))
      let seen=0
      for(let i=0;i<=path.length*hz/14;i++) {
        const {x,y,z}=path.pose(i*14/hz)
        ctx.clock=43200+i/hz
        layer.update(ctx,eye.set(x,y,z))
        if(i%(hz/15))continue
        const frame=layer.group.children.map(o=>o.visible?[o.position.x,o.position.z,o.rotation.y]:null)
        if(frame.some(Boolean))seen++
        if(hz===15)reference.push(frame)
        else assert.deepEqual(frame,reference[i/4])
      }
      assert.ok(seen>1000)
      layer.dispose()
    }
  }
})

test('deck fittings share the hull batches and drop out at distance',()=>{
  for(const kind of ['ferry','launch','sloop']) {
    const layer=createMarine({version:1,sea:.2,routes:[{...circle,kind}]})
    const boat=layer.group.children[0]
    const meshes:Mesh[]=[]
    boat.traverse(o=>{if(o instanceof Mesh)meshes.push(o)})
    assert.equal(meshes.length,3)
    const triangles=()=>meshes.reduce((sum,m)=>{
      const g=m.geometry
      return sum+Math.min(g.drawRange.count,g.index?.count??g.attributes.position.count)/3
    },0)
    layer.update(ctx,new Vector3())
    const close=triangles()
    assert.ok(close<9000)
    for(const {geometry} of meshes) {
      for(const attr of Object.values(geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
      geometry.computeBoundingBox()
      assert.ok(geometry.boundingBox)
      const {min,max}=geometry.boundingBox
      assert.ok(min.y>=-.73 && max.y<12.3)
      assert.ok(Math.max(Math.abs(min.z),Math.abs(max.z))<10)
    }
    const far=boat.position.clone().add(new Vector3(800,0,0))
    layer.update(ctx,far)
    assert.ok(boat.visible)
    assert.equal(meshes.filter(m=>m.visible).length,2)
    assert.ok(triangles()<2000 && triangles()<close)
    layer.update(ctx,new Vector3())
    assert.equal(triangles(),close)
    layer.dispose()
  }
})

test('marine mesh buffers, wakes, culling, and motion match original JS',()=>{
  const routes=['ferry','launch','sloop'].map(kind=>({...circle,kind,id:kind}))
  const scene=createMarine({version:1,sea:.2,routes})
  const hash=createHash('sha256')
  const add=(values:unknown)=>hash.update(JSON.stringify(values))
  try {
    scene.group.traverse(o=>{
      if(!(o instanceof Mesh))return
      assert.ok(o.material instanceof Material)
      add([o.castShadow,o.receiveShadow,o.renderOrder,o.material.type,o.material.vertexColors,
        o.material.side,o.material.transparent,o.material.depthWrite,o.material.forceSinglePass])
      for(const attr of Object.values(o.geometry.attributes)){
        assert.ok(attr instanceof BufferAttribute)
        const {array}=attr
        hash.update(Buffer.from(array.buffer,array.byteOffset,array.byteLength))
      }
    })
    for(const [clock,weather,season,hour,night,d] of [
      [0,'clear','summer',12,0,0],[.5,'clear','summer',12,0,0],
      [600,'rain','autumn',10,.48,40],[600.5,'clear','winter',10,.48,0],
      [74000,'clear','summer',23,.92,800],[86399.99,'clear','spring',12,.1,0],[86400,'clear','spring',12,.1,0]
    ] as const){
      scene.update({time:clock,clock,weather,season,hour,night},new Vector3(d,0,0))
      scene.group.traverse(o=>{
        add([o.visible,o.position.toArray(),o.rotation.toArray(),o.scale.toArray()])
        if(o instanceof Mesh){
          assert.ok(o.material instanceof MeshLambertMaterial||o.material instanceof MeshBasicMaterial)
          add([o.geometry.drawRange,o.material.opacity,o.material.color.toArray()])
        }
      })
    }
    assert.equal(hash.digest('hex'),'3c2b4b8d2ad1c795c6a1b73dda27906a6954d643a9737a43d0cd72d2cb0123b6')
  } finally {scene.dispose()}
})
