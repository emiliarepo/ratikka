import test from 'node:test'
import assert from 'node:assert/strict'
import {wallCoverage,type Triangle} from '../web/solid/openings.js'
import {buildingKit,makeHorizon} from '../web/view/buildings.js'
import {openingData} from '../web/solid/openings.js'
import {Color,Group,Mesh} from 'three'
import {renderTriangles} from '../web/core/spatial.js'

function rect(x:number,y:number,u:number,v:number):Triangle[]{
  return [[[x,y],[u,y],[u,v]],[[x,y],[u,v],[x,v]]]
}

test('jamb and lintel clearance crosses internal diagonals but stops at a rake',()=>{
  const tri:Triangle[]=[[[0,0],[6,0],[6,3]],[[0,0],[6,3],[0,6]]]
  for(const faces of [tri,tri.slice().reverse(),[...tri,...tri],[
    [[0,0],[6,0],[0,6]],[[6,0],[6,3],[0,6]]] satisfies Triangle[]]){
    const fits=wallCoverage(faces)
    assert.ok(fits(.2,4,1,4))
    assert.ok(!fits(.2,4.01,1,4))
    assert.ok(!fits(-.1,2,1,2))
  }
})

test('interior holes and notches survive overlaps, T junctions and duplicated coverage',()=>{
  const left=rect(-4,0,1.1,6)
  const fits=wallCoverage([...left,...left,...rect(1,0,2,2),...rect(1,2.1,2,5),...rect(1.2,0,5,6)])
  assert.ok(fits(-3,4,1,1.9))
  assert.ok(fits(-3,4,2.1,5))
  assert.ok(!fits(-3,4,1,4))
  assert.ok(!fits(-3,4,4,5.1))
  assert.ok(!wallCoverage([])(0,1,0,1))
})

test('crossing sloped edges leave no crack at their intersection',()=>{
  const fits=wallCoverage([[[0,0],[4,0],[0,4]],[[0,0],[4,0],[4,4]]])
  assert.ok(fits(.5,3.5,.1,2))
  assert.ok(!fits(.5,3.5,.1,2.01))
})


const block={id:'stepped',base:0,top:12,floors:3,kind:'office',seed:25,mesh:true}
function shell(parts:Triangle[],depth=0){
  return parts.flatMap(tri=>tri.flatMap(([x,y])=>[x*100,y*100,depth]))
}
function build(parts:number[],x=-96){
  const kit=buildingKit({})
  const tri=new Int16Array(parts)
  const mesh=kit.build({x,z:-96,buildings:[{...block,tri}]},new Set())
  assert.ok(mesh)
  const data=openingData(mesh.geometry)
  assert.ok(data)
  const {houseInfo:h,fieldInfo:f}=mesh.geometry.attributes
  const cells=(vertex:number)=>{
    const start=Math.floor(Math.abs(h.getW(vertex))/4)*4
    return Array.from(data.subarray(start,start+4*f.getW(vertex)*f.getZ(vertex)))
  }
  mesh.geometry.dispose()
  kit.plaster.dispose()
  return {cells,f,h}
}

test('a party-wall cut blanks one opening without renumbering later bays',()=>{
  const wall=rect(0,0,11,12)
  const cut=[...rect(0,0,11,4),...rect(0,4,2.75,8),...rect(5.5,4,11,8),...rect(0,8,11,12)]
  const full=build(shell(wall)),actual=build(shell(cut))
  assert.equal(actual.f.getW(0),4)
  assert.equal(actual.f.getZ(0),3)
  const expected=full.cells(0)
  assert.ok(expected[16])
  expected.fill(0,16,20)
  assert.deepEqual(actual.cells(0),expected)
  const moved=cut.slice().reverse().map(t=>[t[1],t[2],t[0]] satisfies Triangle)
  const shifted=shell(moved).map((v,i)=>i%3===0?v-19200:v)
  assert.deepEqual(build(shifted,96).cells(0),expected)
  const behind=build([...shell(cut),...shell(wall,1)])
  assert.deepEqual(behind.cells(0),expected)
  assert.deepEqual(behind.cells(cut.length*3),full.cells(0))
})

test('streamed and resident skyline meshes use the same measured openings as the near pass',()=>{
  const parts=shell([...rect(0,0,11,8),...rect(0,8,5.5,12)])
  const near=build(parts)
  const raw=Buffer.from(new Int16Array(parts).buffer).toString('base64')
  for(const stream of [false,true]){
    const h=makeHorizon({skyline:{'0_0':[[-1.8,12,'office',[],block.id,block.seed,null,3,raw]]}},
      {u:{skyMid:{value:new Color()},night:{value:0},snow:{value:0}}},{makeTile:()=>new Group()},stream)
    h.update(96,96,new Set(),1000)
    const mesh=h.root.children[0]
    assert.ok(mesh instanceof Mesh)
    const field=mesh.geometry.attributes.openingField,data=openingData(mesh.geometry)
    assert.ok(data)
    const start=Math.floor((field.getZ(0)+65536*field.getW(0))/64)*4
    assert.deepEqual(Array.from(data.slice(start,start+near.cells(0).length)),near.cells(0))
    assert.equal(near.cells(0).at(-4),0)
    for(let i=0;i<field.count;i++){
      assert.ok(Math.abs(field.getX(i)/128-32-near.f.getX(i))<.004)
      assert.ok(Math.abs(field.getY(i)/128-32-near.f.getY(i))<.004)
    }
    mesh.geometry.dispose()
  }
})

test('a fractional party-wall cut keeps the survey grid and hides only the crossed column in both meshes',()=>{
  const kit=buildingKit({})
  const tri=new Int16Array(shell(rect(0,0,11,12)))
  const raw=Buffer.from(tri.buffer).toString('base64')
  const cuts=[
    [0,...shell([[[1.375,0],[11,0],[11,12]],[[1.375,0],[11,12],[1.375,1.5]]])],
    [1,...shell([[[1.375,1.5],[11,12],[1.375,12]]])]
  ]
  const visible=renderTriangles(tri,cuts,96,96)
  assert.deepEqual([...visible.renderSource],[0,0,1])
  const mesh=kit.build({x:0,z:0,buildings:[{...block,tri,...visible}]},new Set())
  assert.ok(mesh)
  const expected=build([...tri]).cells(0)
  assert.ok(expected[0]&&expected[4]&&expected[8]&&expected[12])
  expected.fill(0,0,12)
  const {position,fieldInfo:f,houseInfo:h,normal}=mesh.geometry.attributes
  assert.equal(position.count,9)
  assert.equal(position.getX(0),97.375)
  assert.equal(f.getW(0),4)
  assert.equal(f.getZ(0),3)
  assert.equal(f.getX(0),.5)
  assert.equal(normal.getZ(8),1)
  const start=Math.floor(Math.abs(h.getW(0))/4)*4
  assert.deepEqual(Array.from(openingData(mesh.geometry)!.slice(start,start+expected.length)),expected)
  for(const stream of [false,true]){
    const far=makeHorizon({skyline:{'0_0':[[-1.8,12,'office',[],block.id,block.seed,null,3,raw,null,false,cuts]]}},
      {u:{skyMid:{value:new Color()},night:{value:0},snow:{value:0}}},{makeTile:()=>new Group()},stream)
    far.update(96,96,new Set(),1000)
    const proxy=far.root.children[0]
    assert.ok(proxy instanceof Mesh)
    const {openingField:field}=proxy.geometry.attributes
    assert.equal(field.count,position.count)
    for(let i=0;i<position.count;i++){
      assert.ok(Math.abs(field.getX(i)/128-32-f.getX(i))<.004)
      assert.ok(Math.abs(field.getY(i)/128-32-f.getY(i))<.004)
    }
    const address=Math.floor((field.getZ(0)+65536*field.getW(0))/64)*4
    const data=openingData(proxy.geometry)
    assert.ok(data)
    assert.deepEqual(Array.from(data.slice(address,address+expected.length)),expected)
    proxy.geometry.dispose()
  }
  mesh.geometry.dispose()
  kit.plaster.dispose()
})

test('cut rows reject out-of-order, incomplete, duplicate and foreign face numbers',()=>{
  const tri=new Int16Array(shell(rect(0,0,11,12)))
  for(const invalid of [[[1],[0]],[[1,4,0,0]],[[0],[0]],[[-1]],[[2]],[[.5]],[[NaN]],[],false]){
    assert.throws(()=>renderTriangles(tri,invalid,0,0),/Bad RC/)
  }
})

test('fitted shop and entrance masks keep their ordinals on a split wall',()=>{
  const kit=buildingKit({})
  kit.fronts={stepped:[{wall:[0,0,11,0],shops:[{x:1.375,width:1.7}],doors:[{x:9.625}]}]}
  const tri=new Int16Array(shell([...rect(0,0,5.5,12),...rect(5.5,0,11,12)]))
  const tile={x:-96,z:-96,buildings:[{...block,tri}]}
  const mesh=kit.build(tile,new Set())
  assert.ok(mesh)
  const {houseInfo:h}=mesh.geometry.attributes
  for(let i=0;i<h.count;i++)assert.equal(h.getZ(i)>>1,9)
  assert.equal(kit.build(tile,new Set([block.id])),null)
  mesh.geometry.dispose()
  kit.plaster.dispose()
})
