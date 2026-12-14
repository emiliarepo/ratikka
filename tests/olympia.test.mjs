import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {Raycaster,Vector3} from 'three'
import {elevation} from '../web/core/spatial.js'
import {createOlympia,replacedIds} from '../web/landmarks/olympia/index.js'
import {columns,world,local,outline,tubs} from '../web/landmarks/olympia/site.js'

const check=(model,u,v,y=8.7)=>model.blocks(...world(u,v),y)
const eye=(u,v)=>{const [x,z]=world(u,v);return {position:{x,z}}}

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
      const g=obj.geometry
      g.addEventListener('dispose',()=>disposed++)
      const buffers=new Set([g.index.array])
      for(const attr of Object.values(g.attributes)){
        assert.ok(attr.array.every(Number.isFinite))
        assert.equal(attr.count,g.attributes.position.count)
        buffers.add(attr.array)
      }
      bytes+=[...buffers].reduce((n,a)=>n+a.byteLength,0)
      triangles+=g.index.count/3
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count))
    }
    assert.ok(bytes<550000 && triangles<7500)
    m.update({night:.2},eye(40,300))
    assert.equal(m.group.children.filter(o=>o.visible).length,1)
    m.update({night:0},eye(40,550))
    const distant=m.group.children.filter(o=>o.visible)
    assert.equal(distant.length,1)
    assert.ok(distant[0].geometry.index.count/3<500)
    m.update({night:0},eye(40,3600))
    assert.ok(!m.group.visible)
    m.dispose()
    assert.equal(disposed,4)
    assert.equal(m.group.children.length,0)
  }
})

const source=new URL('../.local/captures/olympia/sample.json',import.meta.url)
test('2/3 clearance on both sides, canopy headroom and mapped approaches',{skip:!existsSync(source)},()=>{
  const data=JSON.parse(readFileSync(source,'utf8'))
  const ground=(x,z)=>elevation(data.h,x-data.x,z-data.z,data.n+1)
  const model=createOlympia()
  model.group.updateMatrixWorld()
  const ray=new Raycaster(new Vector3(),new Vector3(0,1,0))
  function above(x,z,y){
    ray.ray.origin.set(x,y+.01,z)
    return ray.intersectObject(model.group)[0]?.distance??Infinity
  }
  let checks=0,walk=0,lowest=Infinity,minDistance=Infinity
  for(const {samples} of Object.values(data.paths)){
    for(const [x,y,z,tx,tz] of samples)for(const d of [-1.86,0,1.86]){
      const a=x-tz*d,b=z+tx*d
      assert.ok(!model.blocks(a,b,y)&&above(a,b,y)>6.5)
      minDistance=Math.min(minDistance,Math.hypot(a-697,b-1025))
      checks++
    }
  }
  for(const [key,path] of Object.entries(data.walks)){
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[a,b]=path[i],n=Math.ceil(Math.hypot(a-x,b-z)*10)
      for(let j=0;j<=n;j++){
        const p=x+(a-x)*j/n,q=z+(b-z)*j/n
        const [u,v]=local(p,q)
        // The OSM door spur ends inside the measured vestibule.
        if(key==='w327321397'&&v<3.36)break
        const y=ground(p,q)
        assert.ok(!model.blocks(p,q,y),key+' '+[u,v])
        const headroom=above(p,q,y)
        assert.ok(headroom>2.65,key+' '+[u,v,headroom])
        lowest=Math.min(lowest,headroom)
        walk++
      }
    }
  }
  for(const [u,v] of columns){
    const h=ground(...world(u,v))
    assert.ok(h>8 && h<9.2)
    assert.ok(above(...world(u,v),h)<4)
  }
  assert.ok(checks>8000&&walk>1900&&Number.isFinite(lowest))
  console.log({checks,walk,lowest,minDistance})
  model.dispose()
})
