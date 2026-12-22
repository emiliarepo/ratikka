import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Color,Mesh} from 'three'
import {section} from '../web/town/bridges/index.js'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {createTripla} from '../web/town/landmarks/tripla/index.js'
import {createPasilansilta} from '../web/town/bridges/pasila/index.js'

const root=new URL('../web/city/',import.meta.url)
const read=(name: string)=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',root))).toString())
const c=Math.cos(.233),s=Math.sin(.233)
type UV = [number,number]
const world=(u: number,v: number): UV=>[-700+u*c+v*s,-3133-u*s+v*c]

test('Esterinportti has a continuous foundation and a recessed entrance',t=>{
  const tripla=createTripla()
  t.after(()=>tripla.dispose())
  const lampMesh=tripla.group.getObjectByName('Tripla · lamp')
  assert(lampMesh instanceof Mesh&&!Array.isArray(lampMesh.material)&&'emissive' in lampMesh.material&&lampMesh.material.emissive instanceof Color)
  const lamp=lampMesh.material
  const day=lamp.emissive.clone()
  tripla.update(1)
  assert.ok(lamp.emissive.r>day.r)
  tripla.update(0)
  assert.ok(lamp.emissive.equals(day))
  for(let v=-141;v< -41.3;v+=.25){
    if(Math.abs(v+91.4)>4)assert.ok(tripla.blocks(...world(-260,v),21.15))
    assert.ok(!tripla.blocks(...world(-262,v),23.6))
  }
  assert.ok(!tripla.blocks(...world(-258,-91.4),23))
  assert.ok(tripla.blocks(...world(-256.8,-91.4),23))
})

const keys=['-6_-18','-6_-17','-6_-16','-5_-17','-5_-16']
const available=keys.every(k=>existsSync(new URL('tiles/'+k+'.rc',root)))
test('West Pasila walks at grade, over and under the service access',{skip:!available},t=>{
  const paths=read('paths')
  if(!paths.pasila)return t.skip('No northern routes')
  const ground=new Ground(JSON.parse(readFileSync(new URL('city.json',root),'utf8')),paths,section)
  const tripla=ground.tripla=createTripla()
  const pasila=createPasilansilta(paths)
  assert(pasila)
  ground.pasila=pasila
  t.after(()=>{tripla.dispose();pasila.dispose()})
  for(const key of keys)ground.tiles.set(key,hydrate(read('tiles/'+key)))
  const at=(u: number,v: number,y?: number)=>ground.surface(...world(u,v),y)
  function walk(points: UV[],hz=15){
    const p=at(...points[0])
    assert.ok(!p.blocked)
    for(const [u,v] of points.slice(1)){
      const [x,z]=world(u,v)
      const n=Math.ceil(Math.hypot(x-p.x,z-p.z)*hz/3)
      const dx=(x-p.x)/n,dz=(z-p.z)/n
      for(let j=0;j<n;j++)assert.ok(ground.move(p,dx,dz),'blocked approaching '+[u,v])
    }
    return p.y
  }
  for(const hz of [15,60]){
    const loop: UV[]=[[-352,-229],[-352.4,-247.8],[-352.8,-268.9],[-355.1,-268.8],[-364.4,-268.8],
                [-370.8,-262],[-371,-252.1],[-371,-247.8],[-352.4,-247.8],[-352,-229]]
    walk(loop,hz)
    walk(loop.reverse(),hz)
    walk([[-262,-140],[-262,-40],[-262,-140]],hz)
    for(const [u,v] of [[-225,-22.46],[-219,-35.38],[-214,-44],[-200,-44],[-183,-44]]){
      const path: UV[]=[[u,v+2],[u,v-2],[u,v+2]]
      assert.ok(Math.abs(at(u,v-.12).y-at(u,v+.12).y)<.18,'grade at '+u)
      walk(path,hz)
    }
  }
  assert.ok(Math.abs(at(-262,-140).y-21.3)<.17)
  assert.ok(Math.abs(walk([[-262,-140],[-262,-91.4],[-257.6,-91.4]])-23.04)<.09)
  walk([[-262,-91.4],[-262,-39],[-228,-39],[-221,-49],[-220,-70]])
  walk([[-261.8,87],[-260,28],[-259,23]])
  const low=walk([[-352,-229],[-352,-248],[-352,-269],[-364,-269],
                  [-371,-262],[-371,-248],[-352,-248]])
  const high=walk([[-383,-246.4],[-352,-246.4],[-341,-246.4]])
  walk([[-352,-282],[-352,-246.4]])
  assert.ok(high-low>4)
  assert.equal(at(-364,-269).kind,'roadsetts')
  assert.equal(at(-352,-248).source,'w24284806')
})
