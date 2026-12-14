import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,BufferGeometry,Group,Mesh,MeshLambertMaterial,Raycaster,Vector3,type Object3D} from 'three'
import {createMetrosilta} from '../web/metrosilta/index.js'
import {readMetro} from '../web/metrosilta/data.js'
import {xyz} from '../web/view/mesh.js'
import {record} from '../web/core/rc.js'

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
  assert.ok(geometry instanceof BufferGeometry&&material instanceof MeshLambertMaterial)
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
