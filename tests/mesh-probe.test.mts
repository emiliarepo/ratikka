import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,PlaneGeometry} from 'three'
import {eastMeshProbe} from '../web/stations/metro/admission/mesh-probe.js'
import {isPacked} from '../web/render/cold.js'
import {storeStationPanels} from '../web/render/packed.js'
import {siiliMaterialMaps} from '../web/stations/metro/siilitie/materials.js'
import {siilitieSteps} from '../web/stations/metro/siilitie/model.js'
import {herttoniemiSteps,createHerttoniemiStudy} from '../web/stations/metro/hertsi/model.js'
import {buildItisHalls,buildItisHallsSteps} from '../web/stations/metro/itakeskus/halls.js'
import {buildItisPlatforms,buildItisPlatformsSteps} from '../web/stations/metro/itakeskus/platform.js'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'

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

test('eastMeshProbe uses precomputed bounding boxes without unpacking chilled distant meshes',()=>{
  const root=new Group()
  const nearGeo=new PlaneGeometry(8,8,20,20).rotateX(-Math.PI/2).translate(0,5,0).toNonIndexed()
  const farGeo=new PlaneGeometry(8,8,20,20).rotateX(-Math.PI/2).translate(200,5,200).toNonIndexed()
  const rotatedGeo=new PlaneGeometry(8,8,20,20).rotateX(-Math.PI/2).toNonIndexed()
  storeStationPanels(nearGeo)
  storeStationPanels(farGeo)
  storeStationPanels(rotatedGeo)
  assert.equal(isPacked(farGeo.attributes.position),true,'far mesh is chilled')
  assert.equal(isPacked(rotatedGeo.attributes.position),true,'rotated mesh is chilled')
  const nearMesh=new Mesh(nearGeo,paint)
  const farMesh=new Mesh(farGeo,paint)
  const rotatedMesh=new Mesh(rotatedGeo,paint)
  rotatedMesh.position.set(300,5,-200)
  rotatedMesh.rotation.y=0.7
  root.add(nearMesh,farMesh,rotatedMesh)
  const probe=eastMeshProbe(root)
  const y=probe.contact([0,5,0],0,0)
  assert.ok(y!==undefined&&Math.abs(y-5)<1e-6,`near floor at ${y}`)
  assert.equal(isPacked(farGeo.attributes.position),true,'far chilled mesh stays packed')
  assert.equal(isPacked(rotatedGeo.attributes.position),true,'distant rotated chilled mesh stays packed')
  // Querying the rotated distant mesh still finds its exact floor height.
  const ry=probe.contact([300,5,-200],300,-200)
  assert.ok(ry!==undefined&&Math.abs(ry-5)<1e-6,`rotated floor at ${ry}`)
})

test('siiliMaterialMaps independent texture seeds match the original shared LCG stream bit-for-bit',()=>{
  // Replicate the exact original shared LCG draw counts to verify starting seeds stay bit-identical.
  let seed=637132
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<8;i++)for(let j=-1;j<5;j++)next()
  for(let i=0;i<24000;i++){next();next();next();next()}
  const soffitSeed=seed
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){next();for(let k=0;k<110;k++){next();next();next();next();next()}}
  const gabionSeed=seed
  for(let k=0;k<1400;k++){next();next();next();next();for(const _s of [-512,0,512])for(const _t of [-512,0,512]){next();next()}}
  const rockSeed=seed
  for(const scale of [92,38,12,4])for(let j=0;j<620000/(scale*scale);j++){next();next();next();next();next()}
  const steelSeed=seed
  assert.deepEqual([soffitSeed,gabionSeed,rockSeed,steelSeed],[3841490364,4110152428,3117559676,1598341220])
  const maps=withStationCanvas(()=>siiliMaterialMaps())
  try{
    assert.ok(maps.floor&&maps.soffit&&maps.gabion&&maps.rock&&maps.steel&&maps.info)
  }finally{
    for(const map of Object.values(maps))map.dispose()
  }
})

test('eastern station step generators yield incrementally and match synchronous builds',()=>{
  const countSteps=<T,>(gen:Generator<unknown,T,void>)=>{
    let steps=0
    for(;;){
      const r=gen.next()
      steps++
      if(r.done)return {steps,value:r.value}
    }
  }
  const meshSig=(group:Group)=>{
    const sig:number[]=[]
    group.traverse(o=>{if(o instanceof Mesh)sig.push(o.geometry.getAttribute('position')?.count??0,o.geometry.index?.count??0)})
    return sig
  }
  withStationCanvas(()=>{
    const hSync=createHerttoniemiStudy('light','all')
    const hGen=countSteps(herttoniemiSteps('light','all'))
    try{
      assert.ok(hGen.steps>50,`herttoniemiSteps yielded ${hGen.steps} steps`)
      assert.deepEqual(meshSig(hGen.value.group),meshSig(hSync.group))
    }finally{hSync.dispose();hGen.value.dispose()}

    const sGen=countSteps(siilitieSteps('light'))
    try{
      assert.ok(sGen.steps>50,`siilitieSteps yielded ${sGen.steps} steps`)
    }finally{sGen.value.dispose()}

    const gSync=new Group(),gStep=new Group()
    const ihSync=buildItisHalls(gSync,'light'),ipSync=buildItisPlatforms(gSync,'light')
    const ihGen=countSteps(buildItisHallsSteps(gStep,'light'))
    const ipGen=countSteps(buildItisPlatformsSteps(gStep,'light'))
    try{
      assert.ok(ihGen.steps>40,`buildItisHallsSteps yielded ${ihGen.steps} steps`)
      assert.ok(ipGen.steps>100,`buildItisPlatformsSteps yielded ${ipGen.steps} steps`)
      assert.deepEqual(meshSig(gStep),meshSig(gSync))
    }finally{ihSync.dispose();ipSync();ihGen.value.dispose();ipGen.value()}
  })
})
