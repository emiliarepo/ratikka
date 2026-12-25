import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createPrimer} from '../web/render/prime.js'

function setup(){
  const scene=new T.Scene(),layer=new T.Group(),view=new T.PerspectiveCamera()
  scene.add(layer)
  const renderer:Parameters<typeof createPrimer>[0]={ahead:()=>({done:false,dropped:()=>false}),holds:()=>false,getRenderTarget:()=>null}
  const mesh=(parent:T.Object3D,x=0)=>{
    const o=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
    o.position.x=x
    parent.add(o)
    o.updateMatrixWorld()
    return o
  }
  const cab=mesh(scene),near=mesh(layer),far=mesh(layer,900),primer=createPrimer(renderer,scene,layer)
  const sight={eye:{x:0,y:0,z:0},height:10,reach:245}
  function drawn(){
    const before=scene.onBeforeRender as (...args:unknown[])=>void,after=scene.onAfterRender as (...args:unknown[])=>void
    before(renderer,scene,view)
    const shown=[cab,near,far].map(o=>o.layers.test(view.layers))
    after(renderer,scene,view)
    assert([cab,near,far].every(o=>o.layers.mask===1),'every shape gets its layer back')
    return shown
  }
  return {primer,sight,drawn,far,near,cab,renderer}
}

test('a tram or train in a tunnel stays in the picture while far station rooms wait',()=>{
  const {primer,sight,drawn}=setup()
  primer.hide({...sight,streets:false})
  assert.deepEqual(drawn(),[true,true,false])
  primer.hide()
  assert.deepEqual(drawn(),[true,true,true])
})

test('in the Metro the streets above wait until their shaders are ready',()=>{
  const {primer,sight,drawn}=setup()
  primer.hide({...sight,streets:true})
  assert.deepEqual(drawn(),[false,true,false])
})

test('people underground stay, though the numbers of their shape say nothing about where they are',()=>{
  const {primer,sight,drawn,far}=setup()
  far.frustumCulled=false
  primer.hide({...sight,streets:true})
  assert.deepEqual(drawn(),[false,true,true])
})

test('a street that is left before its turn is not made ready any more',()=>{
  const {primer,drawn,far,cab,renderer}=setup(),sent:T.Object3D[]=[]
  renderer.ahead=(_scene,_view,shapes)=>{sent.push(...shapes);return {done:true,dropped:()=>false}}
  drawn()
  const steps=primer.prepare(cab)
  steps.next()
  cab.geometry.dispose()
  for(const _ of steps);
  assert.equal(sent.length,0)
  for(const _ of primer.prepare(far));
  assert(sent.includes(far),'what is still there goes on')
})
