import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,PlaneGeometry} from 'three'
import {eastMeshProbe} from '../web/stations/metro/admission/mesh-probe.js'

const paint=new MeshBasicMaterial()

/** A row of steps, one mesh for all, over a floor that lies far below. */
function steps(rise:number){
  const root=new Group(),floor=new Mesh(new PlaneGeometry(40,40).rotateX(-Math.PI/2).translate(0,-5,0),paint)
  const row=new InstancedMesh(new BoxGeometry(1,.2,1).translate(0,-.1,0),paint,20)
  row.name='steps'
  const lay=(from:number)=>{
    for(let i=0;i<row.count;i++)row.setMatrixAt(i,new Matrix4().makeTranslation(0,from+i*rise,i))
    row.instanceMatrix.needsUpdate=true
  }
  lay(0)
  root.add(floor,row)
  root.position.set(3,0,7)
  return {root,row,lay}
}

test('every step of a repeated shape carries a foot at its own height',()=>{
  const {root}=steps(.1),probe=eastMeshProbe(root)
  for(let i=0;i<20;i++){
    const y=probe.renderedFloor([3,i*.1,7+i],3.2,7.1+i)
    assert.ok(y!==undefined&&Math.abs(y-i*.1)<1e-6,`step ${i} at ${y}`)
  }
  assert.equal(probe.renderedFloor([3,0,30],3,30),undefined)
  assert.equal(probe.renderedFloor([4,0,7],4.6,7),undefined)
})

test('steps that move, or whose stairs move, are found where they are now',()=>{
  const {root,lay}=steps(0),probe=eastMeshProbe(root)
  assert.ok(Math.abs(probe.renderedFloor([3,0,10],3,10)!)<1e-6)
  lay(.15)
  assert.ok(Math.abs(probe.renderedFloor([3,0,10],3,10)!-.15)<1e-6)
  const car=new Group(),{root:inner}=steps(0)
  car.add(inner)
  const world=new Group()
  world.add(car)
  const lift=eastMeshProbe(world,car)
  car.position.y=2
  world.updateMatrixWorld(true)
  assert.equal(lift.renderedFloor([3,0,10],3,10),undefined)
  assert.ok(Math.abs(lift.renderedFloor([3,2,10],3,10)!-2)<1e-6)
})

test('a repeated shape stops a body, and its name says which',()=>{
  const {root}=steps(.5),probe=eastMeshProbe(root)
  // The fifth step stands two metres high, and somebody walks against it from the side.
  assert.equal(probe.body([1.5,.9,11],[2.8,.9,11]),true)
  assert.match(probe.debug()!,/steps/)
  assert.equal(probe.body([1.5,.9,11],[1.8,.9,11]),false)
  assert.equal(probe.body([1.5,.9,11],[2.8,.9,11],false),false)
})

test('indexed and unindexed floors share cells across the world origin',()=>{
  const root=new Group()
  const slab=(x:number,y:number)=>new PlaneGeometry(4,4).rotateX(-Math.PI/2).translate(x,y,0)
  root.add(new Mesh(slab(-1,0),paint),new Mesh(slab(1,.1).toNonIndexed(),paint))
  const probe=eastMeshProbe(root)
  for(const x of [-2.5,-.5,0,.5,2.5]){
    const y=probe.renderedFloor([x,0,0],x,0)
    assert.ok(y!==undefined&&Math.abs(y-(x< -1?0:.1))<1e-6,`floor at ${x} gave ${y}`)
  }
})
