import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,Vector3,type BufferGeometry} from 'three'
import {startGraphics} from '../web/render/levels.js'
import {wipers} from '../web/vehicles/artic/cab.js'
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
