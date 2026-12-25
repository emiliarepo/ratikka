import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {stopCoords} from '../web/scene/metro-world.js'
import {Skins} from '../web/life/people/skin.js'
import {metroPeople} from '../web/life/metro-crowd/bodies.js'
import {createEscalator,createEscalatorView} from '../web/stations/parts/escalator/index.js'

test('stopCoords computes each stop pose once per route and returns identical coordinates',()=>{
  let calls=0
  const route={
    stops:[{s:100},{s:550},{s:1200}],
    pose(s:number){
      calls++
      return {x:s*2,z:-s*.5}
    },
  }
  const first=stopCoords(route)
  const second=stopCoords(route)
  assert.equal(calls,3,'pose is evaluated once per stop')
  assert.equal(first,second,'cached coordinate array is reused')
  assert.deepEqual(first,[{x:200,z:-50},{x:1100,z:-275},{x:2400,z:-600}])
})

test('createEscalatorView skips off-screen escalator tread updates and matches unconditionally on entry',()=>{
  const gated=createEscalator({run:18,rise:10,width:3,quality:'light'})
  const stock=createEscalator({run:18,rise:10,width:3,quality:'light'})
  const gatedTreads=gated.group.getObjectByName('Escalator treads') as T.InstancedMesh
  const stockTreads=stock.group.getObjectByName('Escalator treads') as T.InstancedMesh
  const cam=new T.PerspectiveCamera(55,16/9,.5,200)
  const withView=createEscalatorView(cam)

  // Initial pose at t=1.0
  gated.update(1)
  stock.update(1)
  const before=Array.from(gatedTreads.instanceMatrix.array)

  // Camera faces away from the escalator (+z looking further +z, escalator sits near x=0..18, z=0).
  cam.position.set(0,5,30)
  cam.lookAt(0,5,60)
  withView(()=>gated.update(5.5))
  stock.update(5.5)
  assert.deepEqual(Array.from(gatedTreads.instanceMatrix.array),before,'off-screen escalator skips tread update')

  // Camera turns back to face the escalator: first visible frame matches stock byte-for-byte.
  cam.lookAt(9,5,0)
  withView(()=>gated.update(5.5))
  assert.deepEqual(Array.from(gatedTreads.instanceMatrix.array),Array.from(stockTreads.instanceMatrix.array))
})

test('Skins.send skips DataTexture uploads when pose data is unchanged and uploads on any change',()=>{
  const group=new T.Group()
  const skins=new Skins(group)
  const tex=()=>skins.shelves[0].pages[0]?.mesh.userData.pose?.value as T.DataTexture|undefined

  skins.reserve(4)
  skins.shelves[0].take(true)
  const firstTex=tex()!
  assert.ok(firstTex)
  const v0=firstTex.version

  // First send after reserve always uploads.
  skins.place(0,1,2,3,.5,0,1)
  assert.equal(skins.send(),true)
  assert.equal(firstTex.version,v0+1)

  // Identical place on next frame: zero upload.
  skins.place(0,1,2,3,.5,0,1)
  assert.equal(skins.send(),false)
  assert.equal(firstTex.version,v0+1)

  // Bone matrix mutation in skins.data triggers upload.
  skins.data[skins.bones(0)]=1.25
  assert.equal(skins.send(),true)
  assert.equal(firstTex.version,v0+2)

  // No-op frame again: zero upload.
  assert.equal(skins.send(),false)
  assert.equal(firstTex.version,v0+2)

  // Hiding a row triggers upload once, then stops.
  skins.hide(0)
  assert.equal(skins.send(),true)
  assert.equal(firstTex.version,v0+3)
  skins.hide(0)
  assert.equal(skins.send(),false)
  assert.equal(firstTex.version,v0+3)

  // Growing the texture via reserve allocates a new DataTexture and uploads once.
  skins.reserve(16)
  const grownTex=tex()!
  assert.notEqual(grownTex,firstTex)
  const g0=grownTex.version
  assert.equal(skins.send(),true)
  assert.equal(grownTex.version,g0+1)
  assert.equal(skins.send(),false)
  assert.equal(grownTex.version,g0+1)

  skins.dispose()
})

test('metroPeople skips pose texture upload when standing riders are unchanged between frames',()=>{
  const people=metroPeople()
  const rider={id:42,x:10,y:-20,z:5,yaw:0,pose:'stand' as const,speed:0}
  const eye={x:12,y:-18,z:5}

  people.begin()
  people.draw(rider,100,'summer',2,eye)
  people.finish()
  const mesh=people.group.children.find(c=>c instanceof T.Mesh&&c.userData.pose) as T.Mesh
  assert.ok(mesh,'metroPeople created a skinned page mesh')
  const poseTex=mesh.userData.pose.value as T.DataTexture
  const vAfterFirst=poseTex.version

  // Exact same frame (e.g. paused or standing still at same clock): no texture upload.
  people.begin()
  people.draw(rider,100,'summer',2,eye)
  people.finish()
  assert.equal(poseTex.version,vAfterFirst,'unchanged pose skips GPU texture upload')

  // Moving the rider triggers an upload.
  people.begin()
  people.draw({...rider,x:10.5},100.5,'summer',2,eye)
  people.finish()
  assert.equal(poseTex.version,vAfterFirst+1,'moved rider uploads pose texture')

  people.dispose()
})
