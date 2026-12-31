import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,Vector3,type BufferGeometry} from 'three'
import {levels,startGraphics} from '../web/render/levels.js'
import {wipers,x54Nose} from '../web/vehicles/artic/cab.js'
import {HUB,hubs,pairOfBlades,swing} from '../web/render/optics/cinema.js'
import {wiper} from '../web/vehicles/x34/ends.js'

function shapes(level:number,time:number){
  startGraphics(level)
  const nose=new Group(),state={weather:'rain',time}
  wipers(nose,16).refresh(state)
  wiper(nose)(state)
  assert.equal(nose.children.length,2)
  return nose.children.map(blades=>{
    assert.ok(blades instanceof Mesh)
    return blades.geometry as BufferGeometry
  })
}

test('all sides of a wiper face outwards, wherever the blade is',()=>{
  for(const time of [0,.4,.9])for(const {index,attributes:{position,normal}} of shapes(3,time)){
    assert.ok(index)
    const [a,b,c]=[0,1,2].map(()=>new Vector3()),n=new Vector3()
    for(let i=0;i<index.count;i+=3){
      for(const [k,v] of [a,b,c].entries())v.fromBufferAttribute(position,index.getX(i+k))
      const facing=b.sub(a).cross(c.sub(a))
      // The tip of a bar is a point, where a face can have no size.
      if(facing.length()<1e-10)continue
      n.set(0,0,0)
      for(let k=0;k<3;k++)n.add(a.fromBufferAttribute(normal,index.getX(i+k)))
      assert.ok(facing.dot(n)>0,`face ${i/3} at ${time} s`)
    }
  }
})

test('a phone draws a wiper as a few flat strips',()=>{
  for(const {attributes,index} of shapes(1,.4)){
    assert.ok(index&&index.count<=300)
    assert.deepEqual(Object.keys(attributes),['position'])
  }
})

test('the pair of blades wipes the glass before the driver down to its foot, and never the bodywork below',()=>{
  startGraphics(levels.findIndex(l=>l.passes===3))
  const nose=new Group(),pair=wipers(nose,16),{position}=pair.mesh.geometry.attributes,at=new Vector3()
  /** The lowest point of the blades between two distances from the middle. Arms and hubs stand further from the glass. */
  const lowest=(time:number)=>{
    pair.refresh({weather:'rain',time})
    let low=9,inner=9,outer=0
    for(let i=0;i<position.count;i++){
      at.fromBufferAttribute(position,i)
      const off=16+.345*(at.y-.97)+.221*(at.x/1.062)**2-at.z
      if(off>.016)continue
      const x=Math.abs(at.x)
      // A hub lies on the glass too, but it stays where it is.
      if(Math.hypot(x-hubs(),at.y-HUB)<.05)continue
      low=Math.min(low,at.y);inner=Math.min(inner,x);outer=Math.max(outer,x)
    }
    return {low,inner,outer}
  }
  const round=Array.from({length:39},(_,i)=>lowest(i*.04))
  assert.ok(Math.min(...round.map(r=>r.low))>=x54Nose.foot,'a blade leaves the glass')
  assert.ok(Math.max(...round.map(r=>r.low))<x54Nose.foot+.2,'the glass before the road stays wet')
  assert.ok(Math.min(...round.map(r=>r.inner))<.01,'the blades meet')
  assert.ok(Math.max(...round.map(r=>r.outer))>.88)
})

test('the picture knows how far each blade moves in one step',()=>{
  startGraphics(levels.findIndex(l=>l.passes===3))
  for(const [kind,arm] of [[1,pairOfBlades().arm],[2,.96]] as const){
    const nose=new Group(),state={weather:'rain' as const},refresh=kind===1?wipers(nose,16).refresh:wiper(nose)
    const at=(time:number)=>{
      refresh({...state,time})
      const {position}=(nose.children[0] as Mesh<BufferGeometry>).geometry.attributes
      return Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i))
    }
    for(const time of [.1,.4,1.1]){
      const from=swing(kind,time),to=swing(kind,time+.02),x=arm*(Math.sin(to)-Math.sin(from)),y=arm*(Math.cos(to)-Math.cos(from))
      const was=at(time),is=at(time+.02),moved=was.filter((p,i)=>Math.abs(is[i].x-p.x-x*(kind===1?Math.sign(p.x):1))<1e-4&&Math.abs(is[i].y-p.y-y)<1e-4)
      // Arms and hubs move less. Most points belong to the blade.
      assert.ok(moved.length>was.length*.5,`kind ${kind} at ${time} s: ${moved.length} of ${was.length}`)
    }
  }
})

test('the wiper of the Valmet is black rubber, or its paint would mirror the sky and hold the slush of the street',async()=>{
  const pen:object=new Proxy({},{get:(_,key)=>/Gradient$/.test(String(key))?()=>({addColorStop(){}}):key==='measureText'?()=>({width:10}):()=>undefined,set:()=>true})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
  startGraphics(levels.findIndex(l=>l.passes===3))
  const {createValmet}=await import('../web/vehicles/valmet/index.js')
  const valmet=createValmet(),blade=valmet.group.getObjectByName('Valmet wiper blade'),arm=valmet.group.getObjectByName('Valmet wiper arm')
  assert.ok(blade&&arm)
  // The two Artics draw theirs with this material too.
  const nose=new Group(),same=wipers(nose,16).mesh.material
  let gone=0
  for(const part of [arm,blade]){
    const meshes=part.children.filter((c):c is Mesh<BufferGeometry>=>c instanceof Mesh)
    assert.ok(meshes.length)
    for(const {material} of meshes){
      assert.ok(material instanceof same.constructor&&!Array.isArray(material))
      if(!gone++)material.addEventListener('dispose',()=>{gone=-1})
    }
  }
  // The picture looks up the angle of the arm, and the blade has to be at its end.
  const {upright}=arm.userData
  assert.ok(typeof upright==='number')
  for(const time of [.2,.5,.9]){
    valmet.update({time,weather:'rain'})
    assert.ok(Math.abs(blade.position.x-arm.position.x+upright*Math.sin(arm.rotation.z))<1e-6)
    assert.ok(Math.abs(blade.position.y-arm.position.y-upright*Math.cos(arm.rotation.z))<.003)
  }
  valmet.dispose()
  assert.equal(gone,-1)
})
