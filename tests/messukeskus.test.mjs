import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Group,Vector3} from 'three'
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
    for(const {geometry,material} of model.group.children){
      const ps=geometry.getAttribute('position')
      triangles+=geometry.index.count/3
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
    assert.ok(model.group.children[1].material.emissive.r>.3)
    model.update(0)
    assert.equal(model.group.children[1].material.emissive.r,0)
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
  const unpack=name=>JSON.parse(gunzipSync(readFileSync(city+'/'+name+'.rc')))
  const hall=unpack('tiles/-3_-20').buildings.find(b=>b.id==='b739591')
  assert.ok(hall?.mesh&&hall.base<16.24&&hall.top>22.13)
  const ring=hall.rings[0][0]
  for(const [x,z] of [[-509.83,-3556.59],[-505.98,-3554.2],[-498.97,-3549.85],[-496.46,-3548.3]])
    assert.ok(ring.some(([X,Z])=>Math.hypot(X-x,Z-z)<.2))
  const model=createMessukeskus(0)
  const bounds=new Box3().setFromObject(model.group)
  for(const key of ['2-0','2-1']){
    const points=unpack('paths').routes[key].points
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
  const find=root=>root.getObjectByName('Messukeskus · eteläinen sisäänkäynti')
  const counts=[]
  assert.ok(!replacements.has('b739591'))
  for(const mobile of [false,true]){
    const root=new Group()
    const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
    const landmarks=createSouth(root,ground,2,mobile)
    const update=(offset,night=0)=>{
      camera.position.set(anchor.x+offset,18,anchor.z)
      landmarks.update({clock:0,night},camera)
    }
    try{
      update(1400)
      assert.equal(find(root),undefined)
      update(0,1)
      const group=find(root)
      assert.ok(group?.visible)
      assert.ok(group.children[1].material.emissive.r>.3)
      counts.push(group.children.reduce((sum,m)=>sum+m.geometry.index.count/3,0))
      let disposed=0
      for(const m of group.children)m.geometry.addEventListener('dispose',()=>disposed++)
      update(anchor.radius+70)
      assert.equal(find(root),group)
      assert.equal(group.visible,false)
      update(30)
      assert.equal(find(root),group)
      assert.equal(group.visible,true)
      assert.equal(group.children[1].material.emissive.r,0)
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
