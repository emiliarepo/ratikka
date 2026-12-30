import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createPrimer} from '../web/render/prime.js'
import {createApproach} from '../web/scene/metro-approach.js'
import {works} from '../web/core/works.js'

function setup(){
  const scene=new T.Scene(),layer=new T.Group(),view=new T.PerspectiveCamera()
  scene.add(layer)
  const renderer:Parameters<typeof createPrimer>[0]={ahead:()=>({done:false,ready:new Promise<void>(()=>{}),dropped:()=>false}),holds:()=>false,getRenderTarget:()=>null}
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

test('background uploads give the next platform a turn between rooms and streets',()=>{
  const {primer,sight,drawn,far,cab,renderer}=setup(),sent:T.Object3D[]=[]
  renderer.ahead=(_scene,_view,shapes)=>{sent.push(...shapes);return {done:true,ready:Promise.resolve(),dropped:()=>false}}
  primer.hide({...sight,streets:true})
  drawn()
  for(const _ of primer.catchUp());
  assert.ok(sent.includes(far))
  assert.ok(!sent.includes(cab))
  assert.ok(primer.waiting)
  for(const _ of primer.catchUp());
  assert.ok(sent.includes(cab))
  assert.ok(!primer.waiting)
  assert.deepEqual(drawn(),[true,true,true])
  primer.dispose()
})

test('people underground stay, though the numbers of their shape say nothing about where they are',()=>{
  const {primer,sight,drawn,far}=setup()
  far.frustumCulled=false
  primer.hide({...sight,streets:true})
  assert.deepEqual(drawn(),[false,true,true])
})

test('a street that is left before its turn is not made ready any more',()=>{
  const {primer,drawn,far,cab,renderer}=setup(),sent:T.Object3D[]=[]
  renderer.ahead=(_scene,_view,shapes)=>{sent.push(...shapes);return {done:true,ready:Promise.resolve(),dropped:()=>false}}
  drawn()
  const steps=primer.prepare(cab)
  steps.next()
  cab.geometry.dispose()
  for(const _ of steps);
  assert.equal(sent.length,0)
  for(const _ of primer.prepare(far));
  assert(sent.includes(far),'what is still there goes on')
})

test('all that a platform shows is ready before the train is near, also a hall above it, and again after its pictures left',()=>{
  const scene=new T.Scene(),layer=new T.Group(),halls=new T.Group(),view=new T.PerspectiveCamera(),eye={x:-400,y:2,z:0}
  scene.add(layer,halls)
  const [over,street]=[12.2,40].map(y=>{
    const o=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial())
    o.position.y=y
    halls.add(o)
    o.updateMatrixWorld()
    return o
  })
  const sent:T.Object3D[]=[],idlePictures={taken:0,left:false,gone(m:T.Material){return this.left&&m===over.material}}
  const display={ahead:(_:unknown,__:unknown,shapes:T.Object3D[])=>{sent.push(...shapes);idlePictures.left=false;return {done:true,ready:Promise.resolve(),dropped:()=>false}},
    holds:()=>true,getRenderTarget:()=>null,idlePictures}
  const approach=createApproach(display as unknown as Parameters<typeof createApproach>[0],scene,layer,[halls],[{id:'here',platform:[[0,0,0]]}])
  function draw(){
    const shown:boolean[]=[]
    approach.hide(eye)
    ;(scene.onBeforeRender as (...args:unknown[])=>void)(display,scene,view)
    shown.push(...[over,street].map(o=>o.layers.test(view.layers)))
    ;(scene.onAfterRender as (...args:unknown[])=>void)(display,scene,view)
    return shown
  }
  const ride=()=>{for(let i=0;i<20;i++){approach.follow(eye,true);approach.work();if(!i)draw()}}
  draw()
  ride()
  assert.ok(sent.includes(over))
  assert.ok(!sent.includes(street)||sent.indexOf(over)<sent.indexOf(street),'other levels come after it')
  eye.x=0
  assert.equal(draw()[0],true)
  eye.x=-400
  sent.length=0
  idlePictures.left=true
  idlePictures.taken++
  approach.follow(eye,true)
  approach.work()
  for(let i=0;i<20;i++){approach.follow(eye,true);approach.work()}
  assert.deepEqual(sent,[over])
  // A platform that was built and made ready long ago.
  layer.add(over)
  sent.length=0
  idlePictures.left=true
  idlePictures.taken++
  for(let i=0;i<20;i++){approach.follow(eye,true);approach.work()}
  assert.deepEqual(sent,[over])
  approach.dispose()
})

test('a hall under the street waits while a tram rides over it, and is made ready once the player gets off near it',()=>{
  const scene=new T.Scene(),layer=new T.Group(),halls=new T.Group(),view=new T.PerspectiveCamera()
  scene.add(layer,halls)
  const [door,near,far]=[[0,0],[-12,0],[-12,900]].map(([y,x])=>{
    const o=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial())
    o.position.set(x,y,0)
    halls.add(o)
    o.updateMatrixWorld()
    return o
  })
  const sent:T.Object3D[]=[],behind={riding:true,under(o:T.Object3D){return this.riding&&o.position.y<-4}}
  const display={ahead:(_:unknown,__:unknown,shapes:T.Object3D[])=>{sent.push(...shapes);return {done:true,ready:Promise.resolve(),dropped:()=>false}},
    holds:()=>true,getRenderTarget:()=>null,behind}
  const approach=createApproach(display as unknown as Parameters<typeof createApproach>[0],scene,layer,[halls],[])
  const draw=()=>{(scene.onBeforeRender as (...args:unknown[])=>void)(display,scene,view)}
  draw()
  const frames=(x:number)=>{for(let i=0;i<20;i++){draw();approach.follow({x,y:2,z:0},false);approach.work()}}
  for(const _ of works.prepare!(halls));
  frames(0)
  assert.deepEqual([door,near,far].map(o=>sent.includes(o)),[true,false,false])
  behind.riding=false
  frames(0)
  assert.deepEqual([door,near,far].map(o=>sent.includes(o)),[true,true,false])
  frames(800)
  assert.deepEqual([door,near,far].map(o=>sent.includes(o)),[true,true,true])
  approach.dispose()
})

test('a painted picture of a platform waits until there is room for it',()=>{
  const {primer,sight,drawn,far,renderer}=setup(),map=new T.Texture(),sent:T.Object3D[]=[]
  let room=false
  ;(far.material as T.MeshBasicMaterial).map=map
  renderer.ahead=(_scene,_view,shapes)=>{sent.push(...shapes);return {done:true,ready:Promise.resolve(),dropped:()=>false}}
  Object.assign(renderer,{sending:{paint:(one:T.Texture)=>one===map&&!room}})
  primer.hide({...sight,streets:false})
  drawn()
  const steps=primer.catchUp()
  for(let i=0;i<50;i++)steps.next()
  assert.ok(!sent.includes(far))
  room=true
  for(const _ of steps);
  assert.ok(sent.includes(far))
  primer.dispose()
})
