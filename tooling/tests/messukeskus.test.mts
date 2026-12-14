import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,BufferAttribute,BufferGeometry,Group,Mesh,MeshBasicMaterial,MeshLambertMaterial,Vector3} from 'three'
import {createMessukeskus,replacedIds} from '../web/landmarks/messukeskus/index.js'

test('surveyed frontage remains a thin, disposable overlay above the public pavement',()=>{
  assert.deepEqual(replacedIds,[])
  const counts=[]
  for(const quality of [0,2]){
    const model=createMessukeskus(quality),parent=new Group()
    parent.add(model.group)
    parent.updateMatrixWorld(true)
    const b=new Box3().setFromObject(model.group)
    assert.ok(b.min.x>=-510&&b.max.x<=-496)
    assert.ok(b.min.z>=-3556.8&&b.max.z<=-3548)
    assert.ok(b.min.y>=16.23&&b.max.y<22.13)
    assert.equal(model.group.children.length,2)
    let triangles=0,disposals=0
    const to=new Vector3()
    for(const mesh of model.group.children){
      const {geometry,material}=part(mesh)
      const ps=geometry.getAttribute('position')
      assert.ok(ps instanceof BufferAttribute)
      triangles+=indexedCount(geometry)/3
      for(let i=0;i<ps.count;i++){
        model.group.localToWorld(to.fromBufferAttribute(ps,i))
        assert.ok(Number.isFinite(to.x+to.y+to.z))
        assert.ok(Math.hypot(to.x+510.148,to.z+3515.732)>30)
      }
      geometry.addEventListener('dispose',()=>disposals++)
      material.addEventListener('dispose',()=>disposals++)
    }
    assert.ok(triangles>=90&&triangles<280)
    counts.push(triangles)
    model.update(1)
    assert.ok(emission(model.group)>.3)
    model.update(0)
    assert.equal(emission(model.group),0)
    model.dispose()
    assert.equal(parent.children.length,0)
    assert.equal(disposals,4)
  }
  assert.ok(counts[1]>counts[0])
})

test('surveyed frontage retains its hall and stays clear of the actual line 2 alignment',async t=>{
  const city=process.env.RATIKKA_MESSUKESKUS_CITY
  if(!city)return t.skip('Set RATIKKA_MESSUKESKUS_CITY to a matching city directory')
  const {readFileSync}=await import('node:fs')
  const {gunzipSync}=await import('node:zlib')
  const unpack=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(city+'/'+name+'.rc')).toString())
  const tile=unpack('tiles/-3_-20')
  assert.ok(record(tile) && Array.isArray(tile.buildings))
  const buildings:unknown[]=tile.buildings
  const hall=buildings.find(b=>record(b)&&b.id==='b739591')
  assert.ok(record(hall) && hall.mesh && typeof hall.base==='number' && typeof hall.top==='number' && hall.base<16.24&&hall.top>22.13)
  assert.ok(Array.isArray(hall.rings) && Array.isArray(hall.rings[0]))
  const ring:unknown=hall.rings[0][0]
  assert.ok(Array.isArray(ring) && ring.every(point2))
  for(const [x,z] of [[-509.83,-3556.59],[-505.98,-3554.2],[-498.97,-3549.85],[-496.46,-3548.3]])
    assert.ok(ring.some(([X,Z])=>Math.hypot(X-x,Z-z)<.2))
  const model=createMessukeskus(0)
  const bounds=new Box3().setFromObject(model.group)
  const paths=unpack('paths')
  assert.ok(record(paths) && record(paths.routes))
  for(const key of ['2-0','2-1']){
    const route=paths.routes[key]
    assert.ok(record(route) && Array.isArray(route.points) && route.points.every(point3))
    const points: [number,number,number][]=route.points
    let clearance=Infinity
    for(const [x,,z] of points){
      clearance=Math.min(clearance,Math.hypot(Math.max(bounds.min.x-x,0,x-bounds.max.x),
        Math.max(bounds.min.z-z,0,z-bounds.max.z)))
    }
    assert.ok(clearance>30,key+' frontage clearance '+clearance)
  }
  model.dispose()
})

test('the street scene loads, hides, reuses and retires the entrance on desktop and mobile',async()=>{
  const [{createSouth},{replacements},{Ground},{anchor}]=await Promise.all([
    import('../web/landmarks/south.js'),
    import('../web/landmarks/replacements.js'),
    import('../web/core/spatial.js'),
    import('../web/landmarks/messukeskus/index.js')
  ])
  const camera=new Group()
  const find=(root:Group)=>root.getObjectByName('Messukeskus · eteläinen sisäänkäynti')
  const counts=[]
  assert.ok(!replacements.has('b739591'))
  for(const mobile of [false,true]){
    const root=new Group()
    const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
    const landmarks=createSouth(root,ground,2,mobile)
    const update=(offset:number,night=0)=>{
      camera.position.set(anchor.x+offset,18,anchor.z)
      landmarks.update({clock:0,night},camera)
    }
    try{
      update(1400)
      assert.equal(find(root),undefined)
      update(0,1)
      const group=find(root)
      assert.ok(group?.visible)
      assert.ok(emission(group)>.3)
      counts.push(group.children.reduce((sum,m)=>sum+indexedCount(part(m).geometry)/3,0))
      let disposed=0
      for(const m of group.children)part(m).geometry.addEventListener('dispose',()=>disposed++)
      update(anchor.radius+70)
      assert.equal(find(root),group)
      assert.equal(group.visible,false)
      update(30)
      assert.equal(find(root),group)
      assert.equal(group.visible,true)
      assert.equal(emission(group),0)
      update(1400)
      assert.equal(find(root),undefined)
      assert.equal(disposed,2)
      update(30)
      assert.notEqual(find(root),group)
      assert.ok(find(root)?.visible)
    }finally{landmarks.dispose()}
    assert.equal(find(root),undefined)
    assert.equal(ground.southBlocks,undefined)
  }
  assert.ok(counts[0]>counts[1])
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
function part(input:unknown){
  assert.ok(input instanceof Mesh)
  const geometry:unknown=input.geometry,material:unknown=input.material
  assert.ok(geometry instanceof BufferGeometry)
  assert.ok(material instanceof MeshBasicMaterial || material instanceof MeshLambertMaterial)
  return {geometry,material}
}
function indexedCount(geometry:BufferGeometry){
  assert.ok(geometry.index)
  return geometry.index.count
}
function emission(group:{children:readonly unknown[]}){
  const material=part(group.children[1]).material
  assert.ok(material instanceof MeshLambertMaterial)
  return material.emissive.r
}
