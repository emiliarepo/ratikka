import {normalSteps} from '../web/render/panels.js'
import {vec3} from 'three/tsl'
import {dress} from '../web/render/dress.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Batch as Room} from '../web/stations/parts/platforms/frame.js'
import {Batch,paint} from '../web/render/mesh.js'
import {batch} from '../web/vehicles/artic/geometry.js'
import {createValmet} from '../web/vehicles/valmet/index.js'
import {createKallio} from '../web/town/landmarks/kallio/index.js'

function geometry(o:T.Object3D|undefined):T.BufferGeometry{
  assert.ok(o instanceof T.Mesh && o.geometry instanceof T.BufferGeometry && o.geometry.index)
  return o.geometry
}

// Evaluate coverage independently from the rectangle splitter. Points are
// deliberately off the triangle diagonals and away from rectangle edges.
function owners(g:T.BufferGeometry,x:number,y:number,z:number){
  const {position:p,color,surfaceId}=g.attributes,idx=g.index
  assert.ok(idx)
  const point=new T.Vector3(x,y,z),tri=new T.Triangle(),owners=[]
  for(let k=0;k<idx.count;k+=3){
    const a=idx.getX(k)
    tri.setFromAttributeAndIndices(p,a,idx.getX(k+1),idx.getX(k+2))
    if(tri.closestPointToPoint(point,new T.Vector3()).distanceTo(point)<1e-8)
      owners.push([new T.Color().fromBufferAttribute(color,a).getHex(),surfaceId?.getX(a)])
  }
  return owners
}

test('overlapping, touching and reversed panels keep the painted union and an open courtyard',()=>{
  const rects=[
    [0,0,8,2,0xff0000],[0,2,2,8,0xff0000],[6,2,8,8,0xff0000],[2,6,6,8,0xff0000],
    [1,1,7,2,0x0000ff],[3,0,6,2,0xffff00],[4,0,5,1,0x00ffff],[4,0,5,1,0x00ff00],
  ]
  const m=paint(),build=()=>{
    const b=new Batch()
    for(const [l,t,r,d,c] of rects){
      const z=c===0x00ff00?1+1e-9:1
      b.quad([l,t,z],[r,t,z],[r,d,z],[l,d,z],c)
    }
    b.quad([1,1,1],[1,5,1],[2,5,1],[2,1,1],0x123456)
    return geometry(b.mesh(m,'ring')!)
  }
  const g=build(),again=build()
  rects.push([1,1,2,5,0x123456])
  assert.deepEqual(g.index?.array,again.index?.array)
  assert.deepEqual(g.attributes.position.array,again.attributes.position.array)
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){
    const expected=rects.findLast(([l,t,r,d])=>i>=l&&i<r&&j>=t&&j<d)
    assert.deepEqual(owners(g,i+.321,j+.239,1),expected?[[expected[4],undefined]]:[])
  }
})

test('retain distinct planes, twisted quads and special materials',()=>{
  const b=new Batch()
  for(const z of [1,1+2**-23])b.quad([0,0,z],[1,0,z],[1,1,z],[0,1,z],0)
  for(let i=0;i<2;i++)b.quad([0,0,1],[1,0,1],[1,1,2],[0,1,1],0)
  assert.equal(b.mesh(paint(),'untouched')?.geometry.index?.count,24)
  const custom=paint()
  custom.onBeforeCompile=()=>{}
  // Its nodes may read attributes that are added to the mesh later.
  const dressed=dress(paint(),{emissiveNode:vec3(1)})
  {
    const twice=()=>{
      const m=new Batch()
      for(let i=0;i<2;i++)m.quad([0,0,1],[1,0,1],[1,1,1],[0,1,1],i)
      return m
    }
    for(const material of [custom,dressed,paint({transparent:true}),paint({map:new T.Texture()}),
      paint({polygonOffset:true}),paint({depthWrite:false}),paint({side:T.FrontSide})])
      assert.equal(twice().mesh(material,'untouched')?.geometry.index?.count,12)
    assert.equal(twice().mesh(paint(),'plain')?.geometry.index?.count,6)
  }
})

test('independently moving parts retain their own faces, livery and transparent finishes keep their layers',()=>{
  for(const kind of ['livery','glass']){
    const root=new T.Group(),b=batch(root,{paint:paint({transparent:kind==='glass'})})
    b.livery(kind==='livery')
    for(let i=0;i<2;i++)b.box(i,0,1,0,2,2,2,'paint',.5)
    b.finish()
    assert.equal(geometry(root.children[0]).index?.count,72)
  }
})

test('box cutouts retain winding, interpolated shading and byte surface IDs on every axis',()=>{
  const root=new T.Group(),b=batch(root,{paint:paint()})
  b.surface(3)
  b.box(0xffffff,0,.5,0,2,1,2)
  b.surface(4)
  b.box(0xff0000,.75,.5,0,.5,.5,.5)
  b.box(0xff0000,0,.875,0,.5,.25,.5)
  b.box(0xff0000,0,.5,.75,.5,.5,.5)
  b.finish()
  const g=geometry(root.children[0]),{position:p,normal,color,surfaceId}=g.attributes
  assert.ok(surfaceId.array instanceof Uint8Array)
  assert.equal(surfaceId.count,p.count)
  assert.equal(color.count,p.count)
  assert.deepEqual(owners(g,1,.43,.015).map(a=>a[1]),[4])
  assert.deepEqual(owners(g,.02,1,.11),[[0xff0000,4]])
  assert.deepEqual(owners(g,.02,.43,1).map(a=>a[1]),[4])
  assert.deepEqual(owners(g,.81,1,.11),[[0xffffff,3]])
  for(let i=0;i<p.count;i++){
    if(surfaceId.getX(i)!==3)continue
    assert.ok(Math.abs(color.getX(i)-(.46+.54*p.getY(i)))<1e-6)
    assert.ok(new T.Vector3().fromBufferAttribute(p,i).sub(new T.Vector3(0,.5,0))
      .dot(new T.Vector3().fromBufferAttribute(normal,i))>0)
  }
})

test('Valmet section A has one housing top and keeps the uncovered desk',()=>{
  const context=new Proxy({}, {get:(target,key)=>Reflect.get(target,key)??(()=>{})})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  const car=createValmet()
  try{
    const g=geometry(car.sections[0].group.children.find(o=>o.name==='paint'&&!o.userData.door))
    for(const x of [-.607,-.566,-.371])
      assert.deepEqual(owners(g,x,Math.fround(1.63),-4.411),[[0x35443e,3]])
    assert.deepEqual(owners(g,-.656,Math.fround(1.63),-4.411),[[0x293535,3]])
  }finally{car.dispose();Reflect.deleteProperty(globalThis,'document')}
})

test('Kallio stonework retains its indexed coverage across independent builds',()=>{
  const first=createKallio(),second=createKallio()
  try{
    const a=geometry(first.group.children[0]),b=geometry(second.group.children[0])
    // Partially intersecting granite blocks in the east wing.
    assert.deepEqual(owners(a,16.3,29.67,Math.fround(-34.03)),[[0xb6aca0,undefined]])
    assert.deepEqual(owners(a,16.3,28.91,Math.fround(-34.03)),[[0xb4a79a,undefined]])
    assert.deepEqual(a.index?.array,b.index?.array)
    assert.deepEqual(a.attributes.position.array,b.attributes.position.array)
    assert.ok(a.index?.array.every(i=>i<a.attributes.position.count))
    assert.ok(a.attributes.normal.array.every(Number.isFinite))
  }finally{first.dispose();second.dispose()}
})

test('opposing parts resolve their internal paint independently before moving',()=>{
  const root=new T.Group()
  for(let j=0;j<2;j++){
    const leaf=new T.Group(),b=batch(leaf,{paint:paint()})
    for(const ink of [0xe76b14,0x775533])b.box(ink,0,1,0,2,2,2)
    b.finish()
    leaf.position.x=j*2
    root.add(leaf)
  }
  for(const leaf of root.children)assert.equal(geometry(leaf.children[0]).index?.count,36)
})

test('crossbeams, pillars and plinths share one skin even on a rotated and tapered island',()=>{
  for(const axis of [0,1,2]){
    const turn=(x:number,y:number,z:number):[number,number,number]=>
      axis===0?[x,y,z]:axis===1?[z,x,y]:[y,z,x]
    const b=new Room(([x,y,z])=>[113+.8*x-.6*z+.02*x*z,y-22,-254+.6*x+.8*z])
    const panel=(start:number,end:number,base:number,top:number,ink:number)=>
      b.quad(turn(start,base,0),turn(end,base,0),turn(end,top,0),turn(start,top,0),ink)
    panel(-3,1,3.48,4.14,0x716b65)
    panel(.5,2,0,4.16,0xaaa090)
    panel(.5,1.5,0,.24,0x535559)
    const group=new T.Group(),dispose=b.finish(group)
    const g=geometry(group.children[0]),tri=new T.Triangle()
    for(const [x,y,colour] of [[.62,3.73,0xaaa090],[-2,3.79,0x716b65],[.74,.11,0x535559],[1.7,.1,0xaaa090]]){
      const [u,v,w]=turn(x,y,0),point=new T.Vector3(113+.8*u-.6*w+.02*u*w,v-22,-254+.6*u+.8*w)
      const hits:number[]=[]
      for(let j=0;j<g.index!.count;j+=3){
        const id=(k:number)=>g.index!.getX(j+k)
        tri.setFromAttributeAndIndices(g.attributes.position,id(0),id(1),id(2))
        if(tri.closestPointToPoint(point,new T.Vector3()).distanceTo(point)<.0001)
          hits.push(new T.Color().fromBufferAttribute(g.attributes.color,id(0)).getHex())
      }
      assert.deepEqual(hits,[colour],axis+' / '+x+' / '+y)
    }
    dispose()
  }
})

test('reversed diagonal walls share only their exact intersection',()=>{
  const walls=new Batch()
  walls.quad([0,0,1],[4,0,3],[4,3,3],[0,3,1],0xff0000)
  walls.quad([3,2,2.5],[3,1,2.5],[1,1,1.5],[1,2,1.5],0x00ff00)
  const dz=2**-22
  walls.quad([0,0,1+dz],[4,0,3+dz],[4,3,3+dz],[0,3,1+dz],0x0000ff)
  const g=geometry(walls.mesh(paint(),'walls')!)
  for(const [x,y,ink] of [[.33,1.1,0xff0000],[2.13,1.35,0x00ff00],[1.27,2.16,0xff0000]]){
    assert.deepEqual(owners(g,x,y,1+x/2),[[ink,undefined]])
    assert.deepEqual(owners(g,x,y,1+x/2+dz),[[0x0000ff,undefined]])
  }
})

test('pitched paint keeps the original shade and surface on the exposed span',()=>{
  const root=new T.Group(),b=batch(root,{paint:paint()})
  b.surface(5)
  b.box(0xffffff,0,.5,0,4,1,1,'paint',.37)
  b.surface(2)
  b.box(0xff0000,1,.5,0,4,1,1,'paint',.37)
  b.finish()
  const g=geometry(root.children[0]),{position:p,normal,color,surfaceId}=g.attributes
  const ray=new T.Raycaster()
  for(const [x,id] of [[-1.6,5],[.23,2]]){
    ray.set(new T.Vector3(x,3,.1),new T.Vector3(0,-1,0))
    const hits=ray.intersectObject(root)
    assert.deepEqual(hits.map(hit=>surfaceId.getX(hit.face!.a)),[id,id])
    assert.ok(normal.getY(hits[0].face!.a)>.9)
    assert.ok(normal.getY(hits[1].face!.a)<-.9)
  }
  for(let i=0;i<p.count;i++){
    if(surfaceId.getX(i)!==5)continue
    assert.ok(Math.abs(color.getX(i)-Math.min(1,.46+Math.max(0,p.getY(i)-.12)*.97))<1e-6)
  }
})

test('coincident pitched boxes include both rotated end caps',()=>{
  const root=new T.Group(),b=batch(root,{paint:paint()})
  for(const id of [3,4] as const){
    b.surface(id)
    b.box(0xffffff,0,1,0,3,2,1,'paint',.45)
  }
  b.finish()
  const g=geometry(root.children[0])
  assert.equal(g.index?.count,36)
  assert.ok(g.index?.array.every(i=>g.attributes.surfaceId.getX(i)===4))
})

test('reversed beams touch on a rotated cap and keep both outer ends',()=>{
  const b=new Batch()
  b.beam([0,0,0],[4,0,3],2,2,0xff0000)
  b.beam([8,0,6],[4,0,3],2,2,0x0000ff)
  const g=geometry(b.mesh(paint(),'beams')!)
  assert.equal(g.index?.count,66)
  assert.deepEqual(owners(g,4,.23,3),[[0x0000ff,undefined]])
  assert.deepEqual(owners(g,0,.23,0),[[0xff0000,undefined]])
})

test('planes through the same origin keep distinct inclinations',()=>{
  const walls=new Batch()
  for(const z of [1,1+2**-23])walls.quad([0,0,0],[1,0,z],[1,1,z],[0,1,0],0xffffff)
  const g=geometry(walls.mesh(paint(),'inclinations')!)
  for(const z of [1,1+2**-23])assert.equal(owners(g,.75,.32,.75*z).length,1)
})

test('station collision defers vertex reads but keeps the original static room',async()=>{
  const {eastMeshProbe}=await import('../web/stations/metro/admission/mesh-probe.js')
  const root=new T.Group(),floor=new T.Mesh(new T.BoxGeometry(4,1,4))
  root.add(floor)
  floor.position.y=-.5
  const p=floor.geometry.getAttribute('position')
  let reads=0
  const read=p.getX.bind(p)
  p.getX=i=>{reads++;return read(i)}
  const probe=eastMeshProbe(root)
  assert.equal(reads,0)
  floor.position.x=20
  root.updateMatrixWorld()
  assert.equal(probe.contact([0,0,0],0,0),0)
  const first=reads
  assert.ok(first>0)
  assert.equal(probe.contact([20,0,0],20,0),undefined)
  assert.equal(reads,first)
})

test('overlapping station builds and recycled batches keep their own vertices and lighting',()=>{
  const group=new T.Group(),a=new Room(p=>p),b=new Room(p=>p)
  const add=(room:Room,x:number,color:number)=>room.quad([x,0,0],[x,1,0],[x,1,1],[x,0,1],color)
  for(let i=0;i<33;i++){
    add(a,i,0xff0000)
    add(b,100+i,0x0000ff)
  }
  a.finish(group)
  for(let i=0;i<33;i++)add(a,200+i,0x00ff00)
  b.finish(group)
  a.finish(group)
  for(const [index,channel] of [0,2,1].entries()){
    const g=geometry(group.children[index])
    assert.equal(g.index?.count,33*6)
    for(let i=0;i<33*4;i++){
      assert.equal(g.attributes.position.getX(i),index*100+Math.floor(i/4))
      assert.equal(g.attributes.color.getComponent(i,channel),1)
    }
  }
})

test('a dressed material stays the same object and may be dressed twice',()=>{
  const material=paint({color:0x808080}),key=material.customProgramCacheKey(),glow=vec3(1)
  assert.equal(dress(material,{emissiveNode:glow}),material)
  const once=material.customProgramCacheKey()
  assert.notEqual(once,key)
  // Vertex colours still count, as nothing has taken their place.
  assert.ok(material.vertexColors)
  dress(material,{colorNode:vec3(.5)},()=>{})
  assert.ok(material.customProgramCacheKey().startsWith(once))
  assert.equal(Reflect.get(material,'emissiveNode'),glow)
  assert.ok(!material.vertexColors)
})

test('landmark normal steps match Three on curved indexed panels and separate faces',()=>{
  const shell=new T.SphereGeometry(3,128,100)
  for(const geometry of [shell,shell.toNonIndexed()]){
    geometry.deleteAttribute('normal')
    const reference=geometry.clone()
    reference.computeVertexNormals()
    let pauses=0
    for(const _ of normalSteps(geometry)){
      assert.equal(geometry.attributes.normal,undefined)
      pauses++
    }
    assert.ok(pauses>1)
    assert.deepEqual(geometry.attributes.normal.array,reference.attributes.normal.array)
    geometry.dispose()
    reference.dispose()
  }
})
