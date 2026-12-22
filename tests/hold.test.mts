import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createHold} from '../web/render/hold.js'

/** A renderer that draws every visible mesh and compiles only when told to. */
function setup(never:(o:T.Object3D)=>boolean=()=>false,waits:typeof never=()=>false){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera()
  const drawn:string[]=[],uploaded:T.Texture[]=[],programs:{done:boolean;isReady():boolean;getUniforms():void}[]=[]
  const versions=new Map<object,{__version?:number}>()
  let clock=0
  const display={
    info:{programs},clippingPlanes:[] as T.Plane[],
    properties:{get(o:object){let v=versions.get(o);if(!v)versions.set(o,v={});return v}},
    getRenderTarget:()=>null,setRenderTarget(){assert.fail('the target was right already')},
    compile(){const p={done:false,isReady(){return p.done},getUniforms(){assert(p.done,'waited for a shader')}};programs.push(p)},
    initTexture(map:T.Texture){uploaded.push(map);versions.set(map,{__version:map.version})},
    renderBufferDirect(_view:T.Camera,_root:T.Scene|null,_shape:T.BufferGeometry,_material:T.Material,o:T.Object3D){drawn.push(o.name)},
    render(root:T.Scene,view:T.Camera){
      root.traverseVisible(o=>{if(o instanceof T.Mesh)display.renderBufferDirect(view,root,o.geometry as T.BufferGeometry,o.material as T.Material,o)})
    },
  }
  const hold=createHold(display as unknown as T.WebGLRenderer,scene,camera,never,waits,()=>clock)
  function mesh(name:string,material:T.Material=new T.MeshBasicMaterial()){
    const o=new T.Mesh(new T.BoxGeometry(),material)
    o.name=name
    scene.add(o)
    return o
  }
  function frame(){
    drawn.length=0
    clock+=16
    display.render(scene,camera)
    return [...drawn]
  }
  return {scene,camera,display,hold,mesh,frame,programs,uploaded,wait(ms:number){clock+=ms}}
}

test('a new material is left out until its shader is ready, and the rest is drawn',()=>{
  const s=setup()
  s.mesh('street')
  s.hold.begin(1)
  assert.deepEqual(s.frame(),['street'],'whole pictures come first')
  const tower=s.mesh('tower')
  assert.deepEqual(s.frame(),['street'])
  assert.equal(s.hold.busy,true)
  assert.deepEqual(s.frame(),['street'],'still compiling')
  assert.equal(s.programs.length,1,'asked for once')
  s.programs[0].done=true
  s.frame()
  assert.deepEqual(s.frame(),['street','tower'])
  assert.equal(s.hold.busy,false)
  // Another mesh of the same kind needs nothing new.
  s.mesh('twin',tower.material)
  assert.deepEqual(s.frame(),['street','tower','twin'])
})

test('a shader that never reports back does not hide a shape for good',()=>{
  const s=setup()
  s.hold.begin(0)
  s.mesh('tower');s.frame()
  s.wait(3000)
  assert.equal(s.programs[0].done,false)
  s.frame()
  assert.deepEqual(s.frame(),['tower'])
})

test('large pictures are uploaded one a frame before the shape appears',()=>{
  const s=setup(),maps=[0,1].map(()=>{
    const map=new T.DataTexture(new Uint8Array(4),1,1)
    map.needsUpdate=true
    return map
  })
  const slow=s.display.initTexture
  s.display.initTexture=map=>{s.wait(40);slow(map)}
  s.hold.begin(0)
  s.mesh('sign',new T.MeshLambertMaterial({map:maps[0],emissiveMap:maps[1]}))
  s.frame()
  s.programs[0].done=true
  assert.deepEqual([s.frame(),s.uploaded.length],[[],1])
  assert.deepEqual([s.frame(),s.uploaded.length],[[],2])
  assert.deepEqual(s.frame(),['sign'])
})

test('vehicles, shadows and a covered picture are never held',()=>{
  const s=setup(o=>o.name==='tram')
  s.hold.begin(0)
  s.mesh('tram')
  assert.deepEqual(s.frame(),['tram'])
  const other=new T.Scene(),box=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
  box.name='baked';other.add(box)
  s.display.render(other,s.camera)
  assert.equal(s.programs.length,0)
  s.hold.end()
  s.mesh('tower')
  assert.deepEqual(s.frame(),['tram','tower'])
})

test('what a station prepared out of sight is shown at once',()=>{
  const s=setup(o=>o.name==='speck')
  s.hold.begin(0)
  const speck=s.mesh('speck')
  s.frame()
  speck.removeFromParent()
  s.mesh('room',speck.material)
  assert.deepEqual(s.frame(),['room'])
})

test('a shape that left before its turn is not compiled',()=>{
  const s=setup()
  s.hold.begin(0)
  for(const name of ['a','b','c','d'])s.mesh(name)
  const gone=s.mesh('gone')
  gone.position.x=300
  s.scene.updateMatrixWorld()
  s.frame()
  assert.equal(s.programs.length,4,'the nearest go first')
  gone.removeFromParent()
  for(const p of s.programs)p.done=true
  s.frame();s.frame()
  assert.equal(s.programs.length,4)
  s.scene.add(gone)
  s.frame()
  assert.equal(s.programs.length,5,'it can ask again')
})

test('a new part of the city with known shaders shows at once',()=>{
  const s=setup()
  s.hold.begin(0)
  const strange=s.mesh('tile'),compile=s.display.compile
  assert.equal(s.hold.ready([strange]),false)
  s.programs[0].done=true
  s.frame()
  assert.equal(s.hold.ready([strange]),true)
  // The renderer finds the same shader for the next tile's own material.
  s.display.compile=()=>{}
  const next=s.mesh('next tile')
  assert.equal(s.hold.ready([next]),true)
  assert(s.frame().includes('next tile'))
  s.display.compile=compile
})

test('shaders around the eye are prepared before they are seen, without their pictures',()=>{
  const s=setup(),map=new T.DataTexture(new Uint8Array(4),1,1)
  map.needsUpdate=true
  s.hold.begin(0)
  const behind=s.mesh('behind',new T.MeshBasicMaterial({map})),far=s.mesh('far')
  far.position.x=5000
  // Outside the view a renderer never offers a mesh to be drawn.
  const outside=new T.Group()
  outside.add(behind,far)
  outside.traverseVisible=()=>{}
  s.scene.add(outside)
  s.scene.updateMatrixWorld()
  s.frame()
  assert.equal(s.programs.length,0,'looked around in a quiet frame')
  s.frame()
  assert.deepEqual([s.programs.length,s.uploaded.length,s.hold.busy],[1,0,false])
})

test('what waits for its shader is never left out, and is compiled ahead when out of view',()=>{
  const s=setup(()=>false,o=>o.name!=='ground')
  s.hold.begin(0)
  s.mesh('street');s.mesh('ground')
  assert.deepEqual(s.frame(),['street'])
  s.programs[0].done=true
  s.frame()
  assert.deepEqual(s.frame(),['street','ground'])
  const outside=new T.Group()
  outside.add(s.mesh('corner'))
  outside.traverseVisible=()=>{}
  s.scene.add(outside)
  s.camera.position.x=50
  s.camera.updateMatrixWorld()
  for(let i=0;i<3;i++)assert.deepEqual(s.frame(),['street','ground'])
  assert.equal(s.programs.length,2)
})

test('a shader that was deleted while it compiled is not asked about again',()=>{
  const s=setup()
  s.hold.begin(0)
  s.frame()
  s.mesh('tile').geometry.computeBoundingSphere()
  s.frame()
  const [gone]=s.programs.splice(0)
  gone.isReady=gone.getUniforms=()=>assert.fail('the shader is deleted')
  s.frame()
  s.frame()
  assert.equal(s.hold.busy,false)
})
