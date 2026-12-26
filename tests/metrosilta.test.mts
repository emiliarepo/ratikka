import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,BufferGeometry,Group,Mesh,Raycaster,Vector3,type Object3D} from 'three'
import {SheenMaterial} from '../web/render/gpu/lit.js'
import {createMetrosilta} from '../web/town/bridges/metro/index.js'
import {readMetro} from '../web/town/bridges/metro/data.js'
import {terrainKit} from '../web/town/ground/terrain.js'
import {noLand} from './far-land.mjs'
import {xyz} from '../web/render/mesh.js'
import {record} from '../web/core/rc.js'
import {calm} from './calm-sky.mjs'

test('older cities stay empty, malformed approaches cannot leave a partial bridge',()=>{
  const root=new Group()
  assert.equal(createMetrosilta(root,undefined),undefined)
  const span={way:'w731943690',landing:1,piers:[],rows:[0,1,2].map(i=>[1900+i,-1910,1,0,2,12,12,-5,5])}
  const west={...span,way:'w1069674561',rows:span.rows.map(row=>[...row,5,11,0])}
  assert.equal(readMetro([west,span]).length,2)
  for(const broken of [null,west,{...span,rows:new Array(3)},{...span,landing:2},
    {...span,rows:[span.rows[0],...span.rows]},{...span,piers:[['x',1,0,1,3]]},
    {...span,rows:span.rows.map(row=>[...row.slice(0,8),Infinity])}]){
    assert.throws(()=>createMetrosilta(root,[west,broken]),/Invalid Kalasatama/)
    assert.equal(root.children.length,0)
  }
})

const file=new URL('../web/city/paths.rc',import.meta.url)
const raw:unknown=existsSync(file)?JSON.parse(gunzipSync(readFileSync(file)).toString()):null
const city=record(raw)?raw:undefined
function meshData(o:Object3D){
  assert.ok(o instanceof Mesh)
  const geometry:unknown=o.geometry,material:unknown=o.material
  assert.ok(geometry instanceof BufferGeometry&&material instanceof SheenMaterial)
  const cleanup:unknown=o.userData.dispose
  assert.ok(typeof cleanup==='function')
  return {geometry,material,cleanup}
}
test('both double tracks meet REDI and stay at 1.52 m on curves',{skip:!city?.pasila},()=>{
  const root=new Group()
  assert.ok(city)
  const bridge=createMetrosilta(root,city.metrosilta)
  assert.ok(bridge)
  assert.equal(root.children.length,4)
  const down=new Raycaster(new Vector3(),new Vector3(0,-1,0),0,.20)
  let triangles=0,bytes=0
  for(const mesh of root.children){
    const {geometry:g}=meshData(mesh)
    assert.ok(g.index)
    triangles+=g.index.count/3
    for(const attr of [...Object.values(g.attributes),g.index]){
      assert.ok(attr instanceof BufferAttribute&&attr.array.every(Number.isFinite))
      bytes+=attr.array.byteLength
    }
  }
  assert.ok(triangles<60000&&bytes<4800000)
  for(const {west,rows} of readMetro(city.metrosilta)){
    const mesh=root.children[west?0:2]
    for(const i of [1,Math.floor(rows.length/2),rows.length-2,west?rows.length-1:0]){
      const p=rows[i]
      for(const side of [-1,1]){
        const h=side<0?0:p.south-p.y
        for(const offset of [-.76,0,.76]){
          down.ray.origin.fromArray(xyz(p,side*p.half+offset,h+.08,west?-.02:.02))
          const hit=down.intersectObject(mesh)[0]
          if(offset===0)assert.ok(!hit)
          else assert.ok(hit&&Math.abs(hit.distance-.08)<.003)
        }
      }
    }
  }
  bridge.update({x:1742,z:-1942})
  assert.ok(root.children.every(m=>m.visible))
  bridge.update({x:5300,z:-1942})
  assert.ok(root.children.every(m=>!m.visible&&!m.castShadow))
  let released=0
  meshData(root.children[0]).material.addEventListener('dispose',()=>released++)
  for(const mesh of root.children){
    const {geometry,cleanup}=meshData(mesh)
    geometry.addEventListener('dispose',()=>released++)
    cleanup.call(mesh.userData)
  }
  assert.equal(released,5)
})

test('soffits, bearing caps and piers clear the mapped streets',{skip:!city?.pasila},()=>{
  const root=new Group()
  assert.ok(city)
  createMetrosilta(root,city.metrosilta)
  const ray=new Raycaster(new Vector3(),new Vector3(0,1,0),0,12)
  // OSM chords cut by the 9 m core, with local upper bounds on packed ground.
  for(const [x,z,u,v,y,min] of [
    [1366.373,-2092.254,1362.363,-2084.100,3.57,4.5],
    [1371.901,-2080.875,1375.807,-2089.042,3.55,4.5],
    [2010.554,-1899.206,2011.530,-1889.732,3.82,6.8],
    [1946.2456,-1906.2042,1953.010,-1912.893,3.21,5.1],
    [1960.690,-1901.797,1966.791,-1909.590,3.21,5.1],
    [1970.113,-1908.796,1964.036,-1900.996,3.21,5.1]
  ]){
    for(let i=1;i<40;i++){
      ray.ray.origin.set(x+(u-x)*i/40,y,z+(v-z)*i/40)
      const hit=ray.intersectObject(root)[0]
      assert.ok(hit&&hit.distance>min,JSON.stringify([ray.ray.origin,hit?.distance]))
    }
  }
})

test('daylight opens only the western pair and seals each throat against the bore',{skip:!city?.pasila},()=>{
  assert.ok(city)
  const [west,east]=readMetro(city.metrosilta)
  const p=west.rows[0],q=east.rows.at(-1)!
  for(const daylight of [false,true]){
    const root=new Group()
    const bridge=createMetrosilta(root,city.metrosilta,daylight)
    assert.ok(bridge)
    assert.equal(!!bridge.terrainCut,daylight)
    const terrain=terrainKit({bounds:[768,-2304,1344,-2112]},noLand([768,-2304,1344,-2112]),calm(),bridge.terrainCut)
    for(const i of [4,5,6]){
      const tile={x:i*192,z:-2304,key:i+'_-12',h:new Int16Array(193**2),ground:new Uint8Array(193**2),dim:193,factor:1}
      const field=terrain.create(tile,2)
      assert.ok(field instanceof Mesh)
      const grid=daylight&&i>=5?193:49
      assert.equal(field.geometry.getAttribute('position').count,grid*grid+4*grid)
      // The single-mesh renderer must still retain the 1 m bore opening,
      // all four skirts, and the same faces on desktop and mobile.
      assert.equal(field.geometry.index!.count,6*((grid-1)**2+4*(grid-1)))
      // A correctly sized, partially unfilled index buffer still leaves holes.
      const skirts=field.geometry.index!.array.subarray(6*(grid-1)**2)
      const skirtVertices=new Set([...skirts].filter(index=>index>=grid*grid))
      assert.equal(skirtVertices.size,4*grid)
      const streamed=terrain.create(tile,2,field.material)
      assert.ok(streamed instanceof Mesh)
      assert.equal(streamed.children.length,0)
      assert.equal(streamed.material,field.material)
      assert.deepEqual(streamed.geometry.getAttribute('position').array,field.geometry.getAttribute('position').array)
      assert.deepEqual(streamed.geometry.index!.array,field.geometry.index!.array)
      streamed.userData.dispose(true)
      field.userData.dispose()
    }
    const ray=new Raycaster(new Vector3(),new Vector3(p.tx,0,p.tz),0,8.5)
    for(const sign of [-1,1]){
      const c=sign*p.half,floor=sign<0?0:p.south-p.y
      for(const x of [-1.6,0,1.6])for(const h of [.3,2.52,3.7]){
        ray.ray.origin.fromArray(xyz(p,c+x,floor+h,-6.25))
        ray.ray.direction.set(p.tx,0,p.tz)
        const hit=ray.intersectObject(root)[0]
        if(daylight)assert.equal(hit,undefined)
        else assert.ok(hit&&Math.abs(hit.distance-5.1)<.01)
      }
      if(daylight)for(const u of [-5.95,-4,-1.09,0,1.5]){
        ray.ray.origin.fromArray(xyz(p,c,floor+2,u))
        for(const [dx,dy,dz,d] of [[0,1,0,2.48],[0,-1,0,2.37],[-p.tz,0,p.tx,1.94],[p.tz,0,-p.tx,1.94]]){
          ray.ray.direction.set(dx,dy,dz)
          const hit=ray.intersectObject(root)[0]
          // Outside the bore the graded ballast and sleepers cover the floor.
          if(dy<0&&u>=0)assert.ok(hit&&hit.distance>2&&hit.distance<=2.38)
          else assert.ok(hit&&Math.abs(hit.distance-d)<.005,JSON.stringify({sign,u,d,actual:hit?.distance}))
        }
      }
      ray.ray.origin.fromArray(xyz(q,sign*q.half,2,-2))
      ray.ray.direction.set(q.tx,0,q.tz)
      assert.ok(ray.intersectObject(root)[0])
    }
  }
})
