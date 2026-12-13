import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3} from 'three'
import {createMarine,navigation} from '../web/marine/index.js'
import {routesFrom} from '../web/core/route.js'

const file=name=>new URL('../web/city/'+name+'.rc',import.meta.url)
const read=name=>JSON.parse(gunzipSync(readFileSync(file(name))))
const local=existsSync(file('marine')) && existsSync(file('paths'))
const ctx={clock:0,hour:12,season:'summer',weather:'clear',night:0}
const eye=new Vector3()
const circle={id:'test',kind:'sloop',speed:2,segments:[
  [45,-45,-145,-10,0,155,100,0],[45,45,10,-145,-155,0,0,100],
  [-45,45,145,10,0,-155,-100,0],[-45,-45,-10,145,155,0,0,-100]
]}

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
  layer.group.traverse(o=>o.geometry?.addEventListener('dispose',()=>disposed++))
  layer.dispose()
  assert.equal(disposed,3)
})

test('midnight and continuous motion over a full day',{skip:!local},()=>{
  for(const route of read('marine').routes) {
    const locate=navigation(route),a={},b={}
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
    const path=routes[key], reference=[]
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
    const meshes=[]
    boat.traverse(o=>{if(o.isMesh)meshes.push(o)})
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
