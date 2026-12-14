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

test('REDI maintains deck seams, soffit clearance and the mapped door thresholds',()=>{
  const {group,blocks,dispose}=createRedi()
  group.updateMatrixWorld()
  const world=(u,y,v)=>group.localToWorld(new Vector3(u,y,v))
  for(const [u,v,d] of [[20,-8.63,-1],[-21,-16.9,1],[-21,-10.56,1],[20,49.5,-1]]){
    for(const offset of [-.3,.3]){
      const {x,z}=world(u+offset*d,4,v)
      assert.equal(blocks(x,z,4),offset<0)
    }
  }
  const decks=group.getObjectByName('Junatie ja Kalasataman metroasema')
  const down=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for(const u of [-37.99,221.99,-77.99,206.99]){
    const metro=u< -38 || u===206.99
    for(const v of metro?[-16.71,-15.19,-12.86,-11.34]:[4,12,23,30]){
      down.ray.origin.copy(world(u,13,v))
      const [hit]=down.intersectObject(decks)
      assert.ok(Math.abs(hit.point.y-(metro?12.2:12.8))<.001,`join ${u}, ${v} height ${hit.point.y}`)
    }
  }
  const up=new Raycaster(new Vector3(),new Vector3(0,1,0),0,10.379-3.8)
  for(const u of [-4.4,-2.8,-1.2,.4,2]){
    for(let v=-23;v<=35;v+=.5){
      up.ray.origin.copy(world(u,3.8,v))
      assert.equal(up.intersectObject(group).length,0,`low fixture at ${u}, ${v}`)
    }
  }
  dispose()
})

test('REDI detail is finite, locally culled and released',()=>{
  const model=createRedi()
  let bytes=0,triangles=0,disposed=0
  for(const mesh of model.group.children){
    const g=mesh.geometry
    for(const attr of [...Object.values(g.attributes),g.index,mesh.instanceMatrix,mesh.instanceColor]){
      if(!attr)continue
      assert.ok(attr.array.every(Number.isFinite))
      bytes+=attr.array.byteLength
    }
    triangles+=(mesh.count??1)*g.index.count/3
    g.addEventListener('dispose',()=>disposed++)
  }
  assert.ok(bytes<1024*1024)
  assert.ok(triangles<72000)
  assert.ok(model.group.children.length<=12)
  model.update({night:1},{position:{x:1742,z:-1942}})
  const panes=model.group.getObjectByName('Lasiseinät')
  const night=panes.material.opacity
  model.update({night:0},{position:{x:900,z:-1942}})
  assert.ok(panes.material.opacity>night)
  assert.equal(panes.visible,false)
  assert.equal(model.group.getObjectByName('Kalasataman tornit').visible,true)
  model.dispose()
  assert.equal(disposed,model.group.children.length)
})
