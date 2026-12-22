import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {BoxGeometry,Group,Mesh,Raycaster,Vector3} from 'three'
import {checkAnchors,triplaAnchors,type Anchor} from '../qa/anchors.mjs'
import {createTripla} from '../web/town/landmarks/tripla/index.js'

const bearing:Anchor={feature:'station',u:0,v:0,level:25,inside:30.5,role:'bearing'}
function box(bottom:number,top:number){
  const mesh=new Mesh(new BoxGeometry(2,top-bottom,2))
  mesh.position.y=(bottom+top)/2
  return mesh
}

test('a detached footing cannot hide an unsupported load, including on an elevated deck',()=>{
  const root=new Group()
  root.add(box(30,31),box(20,29))
  const floor=(x:number,z:number,level:number)=>level===25?25:20
  assert.equal(checkAnchors(root,[bearing],floor).findings[0].gap,5)
  root.add(box(29,30))
  assert.equal(checkAnchors(root,[bearing],floor).findings.length,0)
  root.clear().add(box(25,31))
  assert.equal(checkAnchors(root,[bearing],floor).findings.length,0)
  assert.equal(checkAnchors(root,[{...bearing,level:20}],floor).findings[0].gap,5)
  assert.equal(checkAnchors(root,[{...bearing,u:4}],floor).findings[0].status,'missing')
})

test('an open span over a passage is legal, a column within the passage is not',()=>{
  const root=new Group(),passage:Anchor={...bearing,role:'clearance',inside:29}
  root.add(box(30,32))
  assert.equal(checkAnchors(root,[passage],()=>23).findings.length,0)
  root.add(box(22,30))
  assert.equal(checkAnchors(root,[passage],()=>23).findings[0].status,'obstruction')
})

test('the Tripla podium bears on the east wall through the shared 30 m plane',t=>{
  const tripla=createTripla(undefined,'solids')
  t.after(()=>tripla.dispose())
  const {samples}=checkAnchors(tripla.group,[{...bearing,u:76.3,v:-130}],()=>23)
  assert.equal(samples[0].base,22.35)
  assert.equal(samples[0].status,'supported')
})

test('Ratapihantie has a continuous wall, except at the mapped Opastinsilta passage',t=>{
  const tripla=createTripla()
  t.after(()=>tripla.dispose())
  tripla.group.updateMatrixWorld(true)
  const ray=new Raycaster()
  const west=new Vector3(-1,0,0).transformDirection(tripla.group.matrixWorld)
  const blocked=(u:number,v:number)=>{
    const p=tripla.group.localToWorld(new Vector3(u,28.2,v))
    return tripla.blocks(p.x,p.z,p.y)
  }
  for(let v=-140;v<=-42;v+=.5){
    if(v===-89.5||v===-70.5)continue
    const passage=v>=-89&&v<=-71
    ray.set(tripla.group.localToWorld(new Vector3(80,28.2,v)),west)
    ray.far=5
    assert.equal(ray.intersectObject(tripla.group).length>0,!passage,'visible wall at '+v)
    assert.equal(blocked(76.3,v),!passage,'solid wall at '+v)
    assert.equal(blocked(73,v)||blocked(78.2,v),false,'open rail yard and pavement at '+v)
  }
})

test('packed Tripla terrain reaches the podium supports and keeps the yard open',
  {skip:!existsSync(new URL('../web/city/paths.rc',import.meta.url))},()=>{
    const {samples,findings}=triplaAnchors()
    assert.deepEqual(findings,[])
    assert.equal(samples.filter(s=>s.status==='supported').length,80)
    assert.equal(samples.filter(s=>s.status==='clear').length,316)
    const keys=samples.map(s=>s.key)
    assert.deepEqual(keys,[...new Set(keys)].sort())
  })
