import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {Raycaster,Vector3} from 'three'
import {createRedi,replacedIds,replacedWays} from '../web/landmarks/redi/index.js'

test('REDI suppresses the register shells and keeps both grade crossings open',()=>{
  const model=createRedi()
  model.group.updateMatrixWorld()
  assert.equal(new Set(replacedIds).size,10)
  assert.ok(replacedWays.includes('w1069670013'))
  assert.ok(model.blocks(1763,-1885,3.8))
  assert.ok(model.blocks(1715,-1961,4))
  assert.ok(!model.blocks(1742,-1942,3.5))
  const ray=new Raycaster(new Vector3(),new Vector3(0,1,0))
  // Junatie and metro crossings, both routes, from compiler/overrides/13.json.
  for(const [x,z] of [[1738.57,-1925.31],[1735.48,-1925.98],[1744.88,-1953.57],[1741.86,-1954.26]]){
    assert.ok(!model.blocks(x,z,3.8))
    ray.ray.origin.set(x,3.8,z)
    const hit=ray.intersectObject(model.group)[0]
    assert.ok(hit.distance>6.5&&hit.distance<8)
  }
  for(const mesh of model.group.children){
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite))
  }
  model.update({night:1},{position:{x:0,z:0}})
  assert.equal(model.group.children.filter(m=>m.visible).length,3)
  model.update({night:0},{position:{x:1742,z:-1942}})
  assert.ok(model.group.children.every(m=>m.visible))
  model.dispose()
})

for(const [dir,start,end] of [[0,1050,1450],[1,4450,4800]]){
  const file=new URL(`../.local/sources/pasila/13-${dir}.csv`,import.meta.url)
  test(`13-${dir} through REDI at 6 m/s sampled at 15 Hz`,{skip:!existsSync(file)},()=>{
    const points=readFileSync(file,'utf8').trim().split('\n').slice(1).map(l=>l.split(',').map(Number))
    const model=createRedi()
    for(let frame=0;frame<(end-start)*15/6;frame++){
      const s=start+frame*6/15,j=Math.floor(s)
      const [,x,z]=points[j],[,a,b]=points[j+1]
      for(const d of [-1.6,0,1.6]){
        const u=x+(a-x)*(s-j)+d*(b-z),v=z+(b-z)*(s-j)-d*(a-x)
        assert.ok(!model.blocks(u,v,3.6),`blocked at ${s} m, offset ${d}`)
      }
    }
    model.dispose()
  })
}
