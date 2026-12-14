import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Group} from 'three'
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
      count+=mesh.geometry.index.count/3
      for(const v of mesh.geometry.getAttribute('position').array)assert.ok(Number.isFinite(v))
    }
    assert.ok(count>=100&&count<=160)
    counts.push(count)
    object.update(1)
    assert.ok(object.group.children[1].material.emissive.r>.3)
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
  const unpack=name=>JSON.parse(gunzipSync(readFileSync(city+'/'+name+'.rc')))
  const hall=unpack('tiles/-7_-12').buildings.find(b=>b.id==='b739655')
  assert.ok(hall?.mesh&&hall.base<13.22&&hall.top>26.17)
  const ring=hall.rings[0][0]
  for(const [x,z] of [[-1321.44,-2208.63],[-1313.16,-2215],[-1304.35,-2220.6]])
    assert.ok(ring.some(([X,Z])=>Math.hypot(X-x,Z-z)<.15))
  const model=createJaahalli(0),b=new Box3().setFromObject(model.group)
  const {routes}=unpack('paths')
  for(const k of ['2-0','2-1','3-0','3-1','7-0','7-1']){
    let clearance=Infinity
    for(const [x,,z] of routes[k].points)
      clearance=Math.min(clearance,Math.hypot(Math.max(b.min.x-x,0,x-b.max.x),Math.max(b.min.z-z,0,z-b.max.z)))
    assert.ok(clearance>50,k+' clearance '+clearance)
  }
  model.dispose()
})

test('Ice Hall enters and retires in the street scene without replacing its source building',async()=>{
  const [{createSouth},{replacements},{Ground},{anchor}]=await Promise.all([
    import('../web/landmarks/south.js'),
    import('../web/landmarks/replacements.js'),
    import('../web/core/spatial.js'),
    import('../web/landmarks/jaahalli/index.js')
  ])
  const root=new Group(),camera=new Group()
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  const scene=createSouth(root,ground,2,true)
  const find=()=>root.getObjectByName('Helsingin jäähalli · pohjoisjulkisivu')
  try{
    assert.ok(!replacements.has('b739655'))
    camera.position.set(anchor.x,16,anchor.z)
    scene.update({clock:0,night:1},camera)
    const group=find()
    assert.ok(group?.visible && group.children[1].material.emissive.r>.3)
    const light=createJaahalli(0)
    try{
      assert.equal(group.children[0].geometry.index.count,light.group.children[0].geometry.index.count)
    }finally{light.dispose()}
    camera.position.x+=anchor.radius+270
    scene.update({clock:0,night:0},camera)
    assert.equal(find(),undefined)
  }finally{scene.dispose()}
})
