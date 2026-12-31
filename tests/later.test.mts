import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,MeshBasicMaterial,PerspectiveCamera,PlaneGeometry,Scene} from 'three'
import {float} from 'three/tsl'
import {createLater,displayLater,drawLater} from '../web/render/optics/later.js'

function stand(){
  const city=new Scene(),over=new Scene(),cab=new Group(),eye=new PerspectiveCamera(),later=createLater(over,()=>float(1),float(1))
  const thing=()=>new Mesh(new PlaneGeometry(),new MeshBasicMaterial())
  city.add(cab)
  const picture=()=>{
    city.updateMatrixWorld(true)
    later.before(city,eye)
    const drawn=cab.children.filter(o=>o.layers.test(eye.layers))
    later.after()
    return {drawn,above:over.children.filter(o=>o.visible)}
  }
  return {cab,thing,picture}
}

test('the glass of the cab is drawn once, over the finished picture, and a display in both',()=>{
  const {cab,thing,picture}=stand(),display=displayLater(thing()),glass=drawLater(thing(),()=>new MeshBasicMaterial(),true)
  cab.add(display,glass)
  cab.position.set(1,2,-1)
  const {drawn,above}=picture()
  assert.deepEqual(drawn.map(o=>o.id),[display.id])
  assert.equal(above.length,2)
  for(const mesh of above)assert.deepEqual(mesh.matrixWorld.elements.slice(12,15),[1,2,-1])
  assert.ok(glass.layers.isEnabled(0),'other views still see the glass')
})

test('a hidden cab, one far away and one taken apart have nothing over the picture',()=>{
  const {cab,thing,picture}=stand(),display=displayLater(thing())
  cab.add(display)
  assert.equal(picture().above.length,1)
  cab.visible=false
  assert.equal(picture().above.length,0)
  cab.visible=true
  cab.position.x=30
  assert.equal(picture().above.length,0)
  cab.position.x=0
  assert.equal(picture().above.length,1)
  display.material.dispose()
  assert.equal(picture().above.length,0)
})

test('the desk dims a display by its colour, and the one above dims with it',()=>{
  const {cab,thing,picture}=stand(),display=displayLater(thing())
  cab.add(display)
  const [mesh]=picture().above as Mesh<PlaneGeometry,MeshBasicMaterial>[]
  display.material.color.setScalar(.3)
  assert.equal(mesh.material.color.r,.3)
})
