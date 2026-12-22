import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {BackSide,Color,DoubleSide,InstancedMesh,Mesh,MeshLambertMaterial,MeshStandardMaterial,Raycaster,Vector3,type Object3D} from 'three'
import {audit} from '../qa/overlaps.mjs'
import {coplanar} from '../qa/coplanar.mjs'
import {createRedi,replacedIds,replacedWays} from '../web/town/landmarks/redi/index.js'

function meshOf(object: Object3D|undefined): Mesh {
  assert(object instanceof Mesh)
  return object
}
function objectOf(object: Object3D|undefined): Object3D {
  assert(object)
  return object
}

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
  for(const mesh of model.group.children.map(meshOf)){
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
  const world=(u: number,y: number,v: number)=>group.localToWorld(new Vector3(u,y,v))
  for(const [u,v,d] of [[20,-8.63,-1],[-21,-16.9,1],[-21,-10.56,1],[20,49.5,-1]]){
    for(const offset of [-.3,.3]){
      const {x,z}=world(u+offset*d,4,v)
      assert.equal(blocks(x,z,4),offset<0)
    }
  }
  const decks=meshOf(group.getObjectByName('Junatie ja Kalasataman metroasema'))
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
  for(const mesh of model.group.children.map(meshOf)){
    const g=mesh.geometry
    for(const attr of [...Object.values(g.attributes),g.index,mesh instanceof InstancedMesh?mesh.instanceMatrix:null,mesh instanceof InstancedMesh?mesh.instanceColor:null]){
      if(!attr)continue
      assert.ok(attr.array.every(Number.isFinite))
      bytes+=attr.array.byteLength
    }
    triangles+=(mesh instanceof InstancedMesh?mesh.count:1)*g.index!.count/3
    g.addEventListener('dispose',()=>disposed++)
  }
  assert.ok(bytes<1024*1024)
  assert.ok(triangles<72000)
  // The park and canopy cull separately. Road and rail have one draw each.
  assert.ok(model.group.children.length<=13)
  assert.ok(model.group.children.map(meshOf).reduce((sum,m)=>sum+(m.geometry.groups.length&&Array.isArray(m.material)?m.geometry.groups.length:1),0)<=14)
  model.update({night:1},{position:{x:1742,z:-1942}})
  const panes=meshOf(model.group.getObjectByName('Lasiseinät'))
  assert(!Array.isArray(panes.material))
  const night=panes.material.opacity
  model.update({night:0},{position:{x:900,z:-1942}})
  assert.ok(panes.material.opacity>night)
  assert.equal(panes.visible,false)
  assert.equal(objectOf(model.group.getObjectByName('Kalasataman tornit')).visible,true)
  model.dispose()
  assert.equal(disposed,model.group.children.length)
})

test('copper, upper cladding and tower supports share no same-facing surface area',()=>{
  const model=createRedi()
  for(const name of ['Kauppakeskus ja Bryga','Kalasataman tornit','Junatie ja Kalasataman metroasema']){
    const mesh=meshOf(model.group.getObjectByName(name))
    assert.deepEqual(coplanar(mesh.geometry),[],name)
  }
  model.dispose()
})

test('Bryga meets the two graded bridge landings without closing the metro well',()=>{
  const {group,dispose}=createRedi()
  group.updateMatrixWorld()
  const roof=objectOf(group.getObjectByName('Kauppakeskus ja Bryga'))
  const down=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  function height(u: number,v: number){
    down.ray.origin.copy(group.localToWorld(new Vector3(u,33,v)))
    const hit=down.intersectObject(roof)[0]
    assert(hit)
    return hit.point.y
  }
  for(const [u,v,path] of [[55.6,3.35,22.92],[59,-22.2,26.34],[144,5,22.24],[150.7,-22.2,25.78]]){
    assert.ok(Math.abs(height(u,v)-(path-.12))<.001,`landing at ${u}, ${v}`)
  }
  for(const u of [56,103,149,193])assert.ok(height(u,-14)<19)
  assert.ok(Math.abs(height(100,15)-22.46)<.001)
  assert.ok(height(185,4)>22)
  assert.ok(Math.abs(height(185,29)-10.45)<.001)
  dispose()
})

test('both sound covers have curved transparent roofs and leave lanes and rails clear',()=>{
  const {group,dispose}=createRedi()
  group.updateMatrixWorld()
  const up=new Raycaster(new Vector3(),new Vector3(0,1,0))
  const glass=objectOf(group.getObjectByName('Lasiseinät'))
  function height(u: number,v: number){
    up.ray.origin.copy(group.localToWorld(new Vector3(u,14,v)))
    const hit=up.intersectObject(glass)[0]
    assert(hit)
    return hit.point.y
  }
  assert.ok(height(201,15)>height(211,.5)+3)
  assert.ok(height(238,-14)>height(238,-17.5)+1)
  const frame=objectOf(group.getObjectByName('Bryga – katokset ja runko'))
  for(const u of [6,41,131,186,202,211]){
    for(const v of [-15.95,-12.1,.4,5.1,8.5,12,18.9,22.7,26.5,31]){
      up.ray.origin.copy(group.localToWorld(new Vector3(u,13.2,v)))
      const hit=up.intersectObject(frame)[0]
      if(hit)assert.ok(hit.point.y>16.5,`obstructed passage at ${u}, ${v}`)
    }
  }
  dispose()
})

test('road and rail use approach finishes and the sleeper grid continues through the platform',()=>{
  const {group,dispose}=createRedi()
  group.updateMatrixWorld()
  const decks=meshOf(group.getObjectByName('Junatie ja Kalasataman metroasema'))
  const down=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  function surface(u: number,v: number){
    down.ray.origin.copy(group.localToWorld(new Vector3(u,13,v)))
    const [hit]=down.intersectObject(decks)
    assert(Array.isArray(decks.material)&&hit.face)
    const material=decks.material[hit.face.materialIndex]
    const colour=new Color().fromBufferAttribute(decks.geometry.attributes.color,hit.face.a)
    return [material,colour.getHex(),hit.point.y] as const
  }
  for(const u of [-37.99,221.99]){
    const [m,c,y]=surface(u,7.4)
    assert.ok(m instanceof MeshStandardMaterial&&m.roughness===.65&&m.side===DoubleSide&&m.shadowSide===BackSide)
    assert.equal(c,0x494c50)
    assert.ok(Math.abs(y-12.8)<.001)
  }
  for(const v of [-15.95,-12.1]){
    for(const i of [291,292,330,444]){
      const u=207-(i+.5)*.64
      const [m,c,y]=surface(u,v)
      assert.ok(m instanceof MeshLambertMaterial&&m.side===DoubleSide&&m.shadowSide===BackSide)
      assert.ok(Math.abs(y-12.082)<.001&&[0x928e84,0x827d72].includes(c))
      assert.equal(surface(u+.12,v)[1],0x605e5a)
    }
    assert.equal(surface(21.08,v)[1],0x605e5a,'the approach supplies this sleeper')
    assert.equal(surface(206.98,v+.76)[1],0xbec1bc)
    assert.equal(surface(206.98,v)[1],0x605e5a)
  }
  dispose()
})

for(const extended of [false,true])test(`REDI ${extended?'with metro access':'landmark'} keeps coincident faces out of separate draws`,()=>{
  const {group,dispose}=extended?createRedi(true,new Set(['kalasatama-street','kalasatama-north-lift','kalasatama-south-lift','redi-hall'])):createRedi()
  try{
    const {overlaps}=audit(group)
    assert.equal(overlaps['coincident/cross/same']?.pairs??0,0)
    assert.equal(overlaps['coincident/cross/opposite']?.pairs??0,0)
  }finally{dispose()}
})

test('mobile tower balconies leave and return with the camera',()=>{
  const model=createRedi(false,new Set(),true)
  function visit(x:number){
    model.update({night:0},{position:{x,z:-1942}})
    return model.group.getObjectByName('Tornit – parvekkeet')
  }
  assert.equal(visit(0),undefined)
  const first=visit(1742)
  assert.ok(first instanceof InstancedMesh)
  assert.equal(visit(0),undefined)
  const again=visit(1742)
  assert.ok(again instanceof InstancedMesh)
  assert.deepEqual(first.instanceMatrix.array,again.instanceMatrix.array)
  model.dispose()
})
