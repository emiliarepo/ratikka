import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {BufferAttribute,BufferGeometry,InterleavedBufferAttribute,Group,Mesh,Raycaster,Vector3} from 'three'
import {createSouth} from '../web/town/landmarks/south.js'
import {routesFrom} from '../web/core/route.js'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {createOlympia,replacedIds} from '../web/town/landmarks/olympia/index.js'
import {columns,world,local,outline,tubs} from '../web/town/landmarks/olympia/site.js'

const check=(model:ReturnType<typeof createOlympia>,u:number,v:number,y=8.7)=>model.blocks(...world(u,v),y)
const eye=(u:number,v:number)=>{const [x,z]=world(u,v);return {position:{x,z}}}

test('Olympia replaces only M1, preserves the open NW recess and upper walk',()=>{
  assert.deepEqual(replacedIds,['b740267'])
  const m=createOlympia()
  for(const [a,b] of outline){
    const [u,v]=local(...world(a,b))
    assert.ok(Math.hypot(u-a,v-b)<1e-8)
    assert.ok(check(m,a,b))
  }
  for(const [x,z] of [[683.81,983.85],[749.6,1036.58],[694.21,1020.42],[700.39,1028.9]]){
    assert.ok(m.blocks(x,z,8.7))
  }
  for(const u of tubs)assert.ok(check(m,u,4.19))
  for(const [u,v] of columns){
    assert.ok(check(m,u,v))
    assert.ok(!check(m,u,v,3))
  }
  assert.ok(!check(m,4,-3))
  assert.ok(check(m,40,2.4))
  assert.ok(!check(m,40,3.54))
  assert.ok(!check(m,40,6.9))
  m.dispose()
})

test('Independent near detail, finite packed meshes and stable disposal',()=>{
  for(const quality of [0,2]){
    let ready=false
    const m=createOlympia(quality,{surface:()=>({y:ready?8.7:-2})})
    m.update({night:0},eye(40,8))
    assert.equal(m.group.children.length,3)
    ready=true
    m.update({night:1},eye(40,8))
    assert.equal(m.group.children.length,4)
    let disposed=0,triangles=0,bytes=0
    for(const obj of m.group.children){
      const g=geometry(obj)
      assert.ok(g.index)
      const position=g.attributes.position
      assert.ok(position instanceof BufferAttribute)
      g.addEventListener('dispose',()=>disposed++)
      const buffers=new Set([g.index.array])
      for(const attr of Object.values(g.attributes)){
        assert.ok((attr instanceof BufferAttribute||attr instanceof InterleavedBufferAttribute) && attr.array.every(Number.isFinite))
        assert.equal(attr.count,position.count)
        buffers.add(attr.array)
      }
      bytes+=[...buffers].reduce((n,a)=>n+a.byteLength,0)
      triangles+=g.index.count/3
      assert.ok(g.index.array.every(i=>i<position.count))
    }
    assert.ok(bytes<550000 && triangles<7500)
    m.update({night:.2},eye(40,300))
    assert.equal(m.group.children.filter(o=>o.visible).length,1)
    m.update({night:0},eye(40,550))
    const distant=m.group.children.filter(o=>o.visible)
    assert.equal(distant.length,1)
    const index=geometry(distant[0]).index
    assert.ok(index && index.count/3<500)
    m.update({night:0},eye(40,3600))
    assert.ok(!m.group.visible)
    m.dispose()
    assert.equal(disposed,4)
    assert.equal(m.group.children.length,0)
  }
})

const source=new URL('../.local/captures/olympia/sample.json',import.meta.url)
function ground(crossings:unknown){
  const city=new URL('../web/city/',import.meta.url)
  const meta:unknown=JSON.parse(readFileSync(new URL('city.json',city),'utf8'))
  const g=new Ground(meta,{bridges:[],platforms:[],crossings})
  for(const key of ['3_4','3_5']){
    const tile=hydrate(JSON.parse(gunzipSync(readFileSync(new URL('tiles/'+key+'.rc',city))).toString()))
    g.tiles.set(key,tile)
  }
  return g
}

test('Olympia upper court stops walkers at the vestibule, canopy columns and planters',{skip:!existsSync(source)},t=>{
  const data:unknown=JSON.parse(readFileSync(source,'utf8'))
  assert.ok(record(data))
  const g=ground(data.crossings)
  const south=createSouth(new Group(),g,1,false)
  t.after(()=>south.dispose())
  for(const [u,v] of [[40,2.4],[-36,6.96],[52,4.19]]){
    const [x,z]=world(u,v)
    const p=g.surface(...world(u,v+1))
    assert.equal(p.kind,'bridge')
    assert.ok(!p.blocked)
    assert.ok(!g.move(p,x-p.x,z-p.z),'walked through '+[u,v])
    assert.ok(g.surface(x,z).blocked)
    if(v>3)assert.equal(g.southBlocks?.(x,z,2,true),false,'upper fixtures must not close the quay below')
  }
})

test('2/3 clearance on both sides, canopy headroom and mapped approaches',{skip:!existsSync(source)},()=>{
  const data:unknown=JSON.parse(readFileSync(source,'utf8'))
  assert.ok(record(data) && record(data.routes) && record(data.walks))
  const g=ground(data.crossings)
  const fitted=createSouth(new Group(),g,1,false)
  const model=createOlympia()
  model.group.updateMatrixWorld()
  const ray=new Raycaster(new Vector3(),new Vector3(0,1,0))
  function above(x:number,z:number,y:number){
    ray.ray.origin.set(x,y+.01,z)
    return ray.intersectObject(model.group)[0]?.distance??Infinity
  }
  let checks=0,walk=0,lowest=Infinity,minDistance=Infinity
  const routes=routesFrom({version:1,routes:data.routes})
  for(const [key,code] of Object.entries({'2-0':'H0435','2-1':'H0434','3-0':'H0434','3-1':'H0435'})){
    const route=routes[key],stop=route.stops.find(s=>s.code===code)
    assert.ok(stop,key)
    const start=Math.max(0,stop.s-250),end=Math.min(route.length,stop.s+250)
    for(const fps of [15,60]){
      const before=checks
      for(let s=start;s<end;s+=6/fps){
        const {x,y,z,tx,tz}=route.pose(s)
        for(const d of [-1.86,0,1.86]){
          const a=x-tz*d,b=z+tx*d
          assert.ok(!model.blocks(a,b,y)&&above(a,b,y)>6.5,key+' at '+s)
          minDistance=Math.min(minDistance,Math.hypot(a-697,b-1025))
          checks++
        }
      }
      assert.ok(checks-before>2000*fps/15,key)
    }
  }
  for(const [key,path] of Object.entries(data.walks)){
    assert.ok(Array.isArray(path) && path.every(point),key)
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[a,b]=path[i],n=Math.ceil(Math.hypot(a-x,b-z)*10)
      for(let j=0;j<=n;j++){
        const p=x+(a-x)*j/n,q=z+(b-z)*j/n
        const [u,v]=local(p,q)
        // The OSM door spur ends inside the measured vestibule.
        if(key==='w327321397'&&v<3.36)break
        const surface=g.surface(p,q)
        assert.ok(!surface.blocked,key+" "+[u,v])
        const y=surface.y
        assert.ok(!model.blocks(p,q,y),key+' '+[u,v])
        const headroom=above(p,q,y)
        assert.ok(headroom>2.65,key+' '+[u,v,headroom])
        lowest=Math.min(lowest,headroom)
        walk++
      }
    }
  }
  for(const [u,v] of columns){
    const h=g.surface(...world(u,v)).y
    assert.ok(h>8 && h<9.2,JSON.stringify({u,v,h}))
    assert.ok(above(...world(u,v),h)<4)
  }
  assert.ok(checks>8000&&walk>1900&&Number.isFinite(lowest))
  console.log({checks,walk,lowest,minDistance})
  model.dispose()
  fitted.dispose()
})

function geometry(input:unknown){
  assert.ok(input instanceof Mesh)
  const geometry:unknown=input.geometry
  assert.ok(geometry instanceof BufferGeometry)
  return geometry
}
function record(input:unknown):input is Record<string,unknown>{
  return !!input && typeof input==='object' && !Array.isArray(input)
}
function numbers(input:unknown):input is number[]{
  return Array.isArray(input) && input.every((n:unknown)=>typeof n==='number' && Number.isFinite(n))
}
function point(input:unknown):input is [number,number]{
  return numbers(input) && input.length>=2
}
