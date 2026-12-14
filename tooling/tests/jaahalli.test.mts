import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,BufferAttribute,BufferGeometry,Group,Mesh,MeshLambertMaterial} from 'three'
import {createJaahalli,replacedIds} from '../web/landmarks/jaahalli/index.js'

test('Ice Hall glazing stays above the elevated walk, follows the concrete crown and retains the hall',()=>{
  assert.deepEqual(replacedIds,[])
  const counts=[]
  for(const q of [0,2]){
    const object=createJaahalli(q),scene=new Group()
    scene.add(object.group)
    const b=new Box3().setFromObject(object.group)
    assert.ok(b.min.x>=-1322&&b.max.x<=-1304&&b.min.z>=-2221&&b.max.z<=-2208)
    assert.ok(b.min.y>=13.21&&b.max.y>25.8&&b.max.y<26.0)
    assert.equal(object.group.children.length,2)
    let count=0
    for(const mesh of object.group.children){
      assert.ok(mesh instanceof Mesh)
      const geometry:unknown=mesh.geometry
      assert.ok(geometry instanceof BufferGeometry && geometry.index)
      const position=geometry.getAttribute('position')
      assert.ok(position instanceof BufferAttribute)
      count+=geometry.index.count/3
      for(const v of position.array)assert.ok(Number.isFinite(v))
    }
    assert.ok(count>=100&&count<=160)
    counts.push(count)
    object.update(1)
    const glass=object.group.children[1]
    assert.ok(glass instanceof Mesh && glass.material instanceof MeshLambertMaterial && glass.material.emissive.r>.3)
    object.dispose()
    assert.equal(scene.children.length,0)
  }
  assert.ok(counts[1]>counts[0])
})

test('packed hall and both directions of lines 2, 3 and 7 remain clear',async t=>{
  const city=process.env.RATIKKA_JAAHALLI_CITY
  if(!city)return t.skip('Set RATIKKA_JAAHALLI_CITY to a matching city directory')
  const {readFileSync}=await import('node:fs')
  const {gunzipSync}=await import('node:zlib')
  const unpack=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(city+'/'+name+'.rc')).toString())
  const tile=unpack('tiles/-7_-12')
  assert.ok(record(tile) && Array.isArray(tile.buildings))
  const buildings:unknown[]=tile.buildings
  const hall=buildings.find(b=>record(b)&&b.id==='b739655')
  assert.ok(record(hall) && hall.mesh && typeof hall.base==='number' && typeof hall.top==='number' && hall.base<13.22&&hall.top>26.17)
  assert.ok(Array.isArray(hall.rings) && Array.isArray(hall.rings[0]))
  const ring:unknown=hall.rings[0][0]
  assert.ok(Array.isArray(ring) && ring.every(point2))
  for(const [x,z] of [[-1321.44,-2208.63],[-1313.16,-2215],[-1304.35,-2220.6]])
    assert.ok(ring.some(([X,Z])=>Math.hypot(X-x,Z-z)<.15))
  const model=createJaahalli(0),b=new Box3().setFromObject(model.group)
  const paths=unpack('paths')
  assert.ok(record(paths) && record(paths.routes))
  const {routes}=paths
  for(const k of ['2-0','2-1','3-0','3-1','7-0','7-1']){
    let clearance=Infinity
    const route=routes[k]
    assert.ok(record(route) && Array.isArray(route.points) && route.points.every(point3),k)
    const points:[number,number,number][]=route.points
    for(const [x,,z] of points)
      clearance=Math.min(clearance,Math.hypot(Math.max(b.min.x-x,0,x-b.max.x),Math.max(b.min.z-z,0,z-b.max.z)))
    assert.ok(clearance>50,k+' clearance '+clearance)
  }
  model.dispose()
})

function record(input:unknown):input is Record<string,unknown>{
  return !!input && typeof input==='object' && !Array.isArray(input)
}
function point2(input:unknown):input is [number,number]{
  return Array.isArray(input) && input.length>=2 && typeof input[0]==='number' && typeof input[1]==='number'
}
function point3(input:unknown):input is [number,number,number]{
  return Array.isArray(input) && input.length>=3 && typeof input[0]==='number' && typeof input[1]==='number' && typeof input[2]==='number'
}
