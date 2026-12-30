import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3} from 'three'
import {onRiders,outside} from '../web/scene/fleet.js'

test('a free camera inside a saloon has eyes used to its light, and one in the street has not',()=>{
  const sections=[0,1].map(i=>{
    const group=new Group()
    group.position.set(100+i*9,4,-50)
    group.rotation.y=Math.PI/2
    return {group,length:9}
  })
  const at=(x:number,y:number,z:number)=>outside(sections,sections[1].group.localToWorld(new Vector3(x,y,z)))
  for(const {group} of sections)group.updateMatrixWorld()
  assert.equal(at(0,1.6,0),0)
  // The joint between two cars, and a seat by the window.
  assert.equal(at(0,1.6,-4.5),0)
  assert.equal(at(1.1,1.2,3),0)
  // In front of the windscreen, on the platform and over the roof.
  for(const [x,y,z] of [[0,1.8,6],[2.4,1.7,0],[0,4,0]])assert.equal(at(x,y,z),1)
  const door=at(1.5,1.7,0)
  assert.ok(door>0&&door<1,'the eyes get used to it on the way in')
})

test('riders see each other as before, and from the street the lamps above light them, not an even glow',()=>{
  assert.deepEqual(onRiders(1),{even:1,above:0})
  const street=onRiders(3.7)
  // Even light once was as strong as the whole saloon there, and pale faces turned white.
  assert.ok(street.even<.6,`${street.even}`)
  assert.ok(street.above>4*street.even,`${street.above}`)
  let last=0
  for(let glow=1;glow<=3.7;glow+=.1){
    const {above}=onRiders(glow)
    assert.ok(above>=last,'it comes in without a jump')
    last=above
  }
})
