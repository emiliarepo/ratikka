import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,DataTexture,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene} from 'three'
import {bePage,createCard,GONE} from './fixtures/gpu-card.mjs'
import {Display} from '../web/render/gpu/display.js'
import {sendOnce} from '../web/render/drawn.js'
import {heldBy} from '../web/render/held.js'

bePage()

test('a picture that is sent once leaves the page and stays on the graphics chip',async()=>{
  const card=createCard()
  card.plug()
  const display=new Display(card.canvas,await (await navigator.gpu.requestAdapter())?.requestDevice())
  await display.init()
  display.adjust(true)
  display.setSize(320,180,false)
  let gone=0
  const map=sendOnce(new DataTexture(new Uint8Array(1024*1024*4).fill(9),1024,1024),()=>{gone++}),scene=new Scene()
  map.needsUpdate=true
  scene.add(new Mesh(new BoxGeometry(),new MeshBasicMaterial({map})))
  const eye=new PerspectiveCamera(50,16/9,.5,200)
  eye.position.z=5
  assert.equal(heldBy(scene).picture,4)
  const drawn=()=>{
    display.beginFrame()
    display.render(scene,eye)
    return card.take()
  }
  const first=drawn()
  assert.ok(first.some(note=>note.includes('1024/1024')&&note.includes('×1#')))
  assert.equal(heldBy(scene).picture,0)
  assert.deepEqual([drawn(),drawn()].flat().filter(note=>note.includes(GONE)),[])
  assert.ok(drawn().some(note=>note.includes('×1#')),'nothing is sent again')
  assert.equal(gone,1)

  // Asked for again, the chip keeps what it has.
  const version=map.version
  map.needsUpdate=true
  assert.equal(map.version,version)
  assert.deepEqual(drawn().filter(note=>note.includes(GONE)),[])

  // Taken off the chip and drawn after all, it comes back blank. Nothing throws, now or later.
  map.dispose()
  for(let i=0;i<4;i++)assert.ok(drawn().some(note=>note.includes('×1#')))
  assert.equal(heldBy(scene).picture,0)
  assert.equal(gone,1)
})
