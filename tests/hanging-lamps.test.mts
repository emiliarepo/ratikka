import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh} from 'three'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {hydrate} from '../web/town/ground/spatial.js'
import {streetScene} from '../web/scene/street.js'

const zeros=(bytes:number)=>Buffer.alloc(bytes).toString('base64')
function tile(extra:object={}){
  return hydrate({version:1,i:0,k:0,factor:1,h:zeros(193**2*2),ground:zeros(194**2),blocked:zeros(4657),
    props:[],plants:[],buildings:[],rails:[],...extra})
}
const span=['ylre:1','span',50,8.5,60,[50,9,50],[50,9,70]]
const wall=['ylre:2','wall',80,5.5,51,[80,5.65,50]]

test('a lamp hangs from both walls and lights the street below it',t=>{
  const before=levels.indexOf(initialLevel)
  t.after(()=>startGraphics(before))
  startGraphics(1)
  const near=streetScene(tile({lamps:[span,wall]}),0)
  assert.ok(near)
  const lamps:number[][]=near.userData.lamps
  assert.deepEqual(lamps.map(l=>l.slice(0,3)),[[50,8.1,60],[80,5.1,51]])
  assert.ok(lamps.every(l=>l[3]>l[1]),'light reaches the ground')
  const furniture=near.children.find(o=>o.name==='street furniture'),heads=near.children.find(o=>o.name==='lamp heads')
  assert.ok(furniture instanceof Mesh&&heads instanceof Mesh)
  furniture.geometry.computeBoundingBox()
  const box=furniture.geometry.boundingBox
  assert.ok(box.min.z<=50&&box.max.z>=70&&box.min.y>5,'wires reach the walls and nothing stands on the street')
  // On a phone both share the existing street furniture and lamp head batches.
  assert.equal(near.children.length,2)
  assert.equal(streetScene(tile({lamps:[span]}),2),null)
})

test('a mast lamp joins the top of its tram mast to a head over the street',()=>{
  const near=streetScene(tile({lamps:[['estimated-mast:500:600','mast',50,8.7,61.7,[50,7.4,60]]]}),0)
  assert.ok(near)
  assert.equal(near.userData.lamps.length,1)
  const [furniture,heads]=near.children
  assert.ok(furniture instanceof Mesh&&heads instanceof Mesh)
  furniture.geometry.computeBoundingBox()
  heads.geometry.computeBoundingBox()
  const box=furniture.geometry.boundingBox,head=heads.geometry.boundingBox
  assert.ok(Math.abs(box.min.y-7.3)<.01,'starts inside the mast, not at the ground')
  assert.ok(Math.abs(box.max.z-61.7-.739/2)<.01,'the head points along its arm')
  assert.ok(head.max.x-head.min.x<head.max.z-head.min.z)
})

test('older city bundles have no lamp rows and malformed rows are rejected',()=>{
  assert.deepEqual(streetScene(tile(),0)?.userData.lamps,[])
  for(const bad of [{},[span.slice(0,6)],[['x','pole',...span.slice(2)]],[[...wall.slice(0,5),[80,null,50]]]])
    assert.throws(()=>streetScene(tile({lamps:bad}),0),/Bad RC hanging lamps/)
})

for(const step of [3,4])test(`on step ${step} a continuous ribbon joins the lamp to both anchors`,()=>{
  const before=levels.indexOf(initialLevel)
  try{
    startGraphics(step)
    const scene=streetScene(tile({lamps:[span,wall]}),0)
    const wires=scene?.getObjectByName('lamp wires')
    assert.ok(wires instanceof Mesh)
    const {position,wire}=wires.geometry.attributes
    assert.equal(wire.count,8)
    assert.deepEqual([0,1,4,5].map(i=>position.getZ(i)),[50,60,70,60])
    assert.equal(streetScene(tile({lamps:[wall]}),0)?.getObjectByName('lamp wires'),undefined)
  }finally{startGraphics(before)}
})
