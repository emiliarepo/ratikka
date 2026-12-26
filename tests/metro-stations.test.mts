import {platformLight,platformLightSteps} from '../web/stations/parts/platforms/illumination.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Mesh,Raycaster,Texture,Vector3} from 'three'
import {Batch,stationFrame,type Station,type Point} from '../web/stations/parts/platforms/frame.js'

const station:Station={
  id:'1000104',fi:'Helsingin yliopisto',sv:'H:fors universitet',entrances:[],
  platform:[[139.5765,-22,-237.0146],[206.4838,-22,-369.0275],[171.679,-22,-385.9862],[97.4745,-22,-257.9326]]
}

test('the taper preserves both boarding edges and the shared landing',()=>{
  const {world,half,length,local}=stationFrame(station)
  function close(a:Point,b:Point){
    assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<.001)
  }
  for(const [i,x] of [0,length,length,0].entries()){
    close(world([x,0,i<2?half(x):-half(x)]),station.platform[i])
  }
  const landing:Point=[113.841,-22,-254.267]
  close(world(local(landing)),landing)
  close(world([length/2,1.6,half(length/2)]),[173.03015,-20.4,-303.02105])
})

test('a tapered hall keeps one finish at each contact and closes exposed boxes',()=>{
  const group=new Group(),world=(p:Point):Point=>p
  const solid=new Batch(world,undefined,{floor:0,roof:{height:4,half:x=>4-x}})
  const stone=new Batch(world,new Texture())
  stone.quad([0,4,-4],[3,4,-1],[3,4,1],[0,4,4],0xffffff)
  stone.quad([0,0,-4],[3,0,-4],[3,0,4],[0,0,4],0xffffff)
  solid.box(1,0,0,1,4,2,0x777777)
  solid.box(2,1,2.4,1,3,1,0x777777)
  solid.box(2,1,0,.5,2,.5,0x777777)
  solid.finish(group)
  stone.finish(group)
  function levels(x:number,z:number){
    const ray=new Raycaster(new Vector3(x,5,z),new Vector3(0,-1,0))
    return ray.intersectObject(group).map(hit=>hit.point.y)
  }
  assert.deepEqual(levels(.9,.4),[4,0])
  assert.deepEqual(levels(2.4,2.3),[4,1,0])
  assert.deepEqual(levels(2.1,0),[4,3,1,0])
})

test('the floor and tactile strip share the overhead lights while the backlit map keeps its own colour',()=>{
  const group=new Group(),world=(p:Point)=>p
  const stone=new Texture(),strip=new Texture(),map=new Texture()
  const lamps=new Batch(world)
  lamps.quad([2,4,0],[4,4,0],[4,4,.2],[2,4,.2],0xffffff,[2,2,2,2])
  const clear=[lamps.finish(group)]
  for(const image of [stone,strip,map]){
    const b=new Batch(world,image)
    b.quad([0,0,0],[5,0,0],[5,0,1],[0,0,1],0xffffff)
    clear.push(b.finish(group))
  }
  const done=platformLight(group,{world,length:6},stone,'covered',strip)
  assert.ok(done)
  assert.deepEqual(group.children.map(mesh=>mesh instanceof Mesh&&'colorNode' in mesh.material),[true,true,true,false])
  done()
  clear.forEach(f=>f())
  for(const m of [stone,strip,map])m.dispose()
})

test('building platform lighting can pause between fittings without exposing a partial field',()=>{
  const group=new Group(),world=(p:Point)=>p,lamps=new Batch(world)
  for(let i=0;i<32;i++){
    const x=i*3
    lamps.quad([x,4,0],[x+2,4,0],[x+2,4,.2],[x,4,.2],0xffffff,[2,2,2,2])
  }
  const clear=lamps.finish(group),mesh=group.children[0]
  assert.ok(mesh instanceof Mesh)
  const steps=platformLightSteps(group,{world,length:96},undefined,'vault')
  let pauses=0
  for(;;){
    const step=steps.next()
    if(step.done){
      assert.ok(step.value)
      assert.ok('colorNode' in mesh.material)
      step.value()
      break
    }
    assert.ok(!('colorNode' in mesh.material))
    pauses++
  }
  assert.ok(pauses>2)
  clear()
})
