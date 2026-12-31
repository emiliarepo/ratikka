import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,MeshBasicMaterial,PerspectiveCamera,RenderTarget,Scene,Texture,type Object3D} from 'three'
import {buildEarly,firstGuess,firstOfViews,firstShadows,type First} from '../web/scene/early.js'

const eye=()=>{const e=new PerspectiveCamera(60,.6,.1,1000);e.updateProjectionMatrix();return e}
/** Each of these looks needs a shader of its own. */
const look=(n:number)=>new MeshBasicMaterial({transparent:!!(n&1),vertexColors:!!(n&2),alphaTest:n&4?.5:0})
const box=(material:MeshBasicMaterial,z:number,size=1)=>{const m=new Mesh(new BoxGeometry(size,size,size),material);m.position.z=z;m.geometry.computeBoundingSphere();m.updateMatrixWorld();return m}

const target=new RenderTarget(1,1),shapes=(found:readonly First[])=>found.map(f=>f.o)

test('Before the streets stand, one large shape before the eye stands for each shader',()=>{
  const scene=new Scene(),far=box(look(0),-90,9),near=box(look(0),-80,9),large=box(look(1),-60,20),behind=box(look(2),40,30),speck=box(look(3),-300,.5)
  scene.add(far,behind,near,large,speck)
  assert.deepEqual(shapes(firstGuess([],[scene],eye(),target)),[large,near])
})

test('The own vehicle counts wherever it waits, without the parts that it hides',()=>{
  const tram=new Group(),body=box(look(1),500),cab=new Group()
  cab.visible=tram.visible=false
  cab.add(box(look(2),500))
  tram.add(body,cab)
  assert.deepEqual(shapes(firstGuess([tram],[],eye(),target)),[body])
})

test('A mirror needs its own shader for the same shape, and the picture goes first',()=>{
  const a=box(look(0),-20),b=box(look(0),-30),c=box(look(1),-30),mirror=new RenderTarget(1,1),view=eye()
  const found=firstOfViews([{eye:view,target,drawn:[a,b,c]},{eye:view,target:mirror,drawn:[b]}])
  assert.deepEqual(found.map(f=>[f.o,f.target]),[[a,target],[c,target],[b,mirror]])
})

test('Shapes that look different can share the shader of their shadows',()=>{
  const scene=new Scene(),plain=box(look(0),-20),painted=box(look(2),-30),holes=box(look(4),30),far=box(look(1),-150,9)
  for(const o of [plain,painted,holes,far])o.castShadow=true
  scene.add(plain,painted,holes,far)
  assert.deepEqual(shapes(firstShadows([scene],eye())),[plain,holes])
})

/** Holds each order until the test lets it go. */
function card(){
  const orders:{shapes:readonly Object3D[];finish():void}[]=[],log:string[]=[]
  return {orders,log,
    holds:()=>false,initTexture(){log.push('picture')},sendShape(){log.push('shape');return 0},drawn:async()=>{log.push('sent')},
    ahead(_scene:unknown,_view:unknown,shapes:readonly Object3D[]){
      log.push('shader')
      let finish=()=>{}
      const ready=new Promise<void>(done=>{finish=done})
      orders.push({shapes,finish})
      return {ready,done:false,dropped:()=>false}
    }}
}
const soon=()=>new Promise(done=>setTimeout(done,5))
const start=(display:ReturnType<typeof card>,look:()=>readonly First[],rest:()=>Promise<boolean>,turn:()=>unknown=()=>0)=>
  buildEarly(display as unknown as Parameters<typeof buildEarly>[0],new Scene(),look,turn,rest,undefined,soon as ()=>Promise<void>)
const all=(...drawn:Mesh[])=>firstOfViews([{eye:eye(),target,drawn}])

test('One shader at a time, and none after Ride',async()=>{
  const display=card(),list=all(...[0,1,2,3].map(i=>box(look(i),-20-i)))
  let planning=true
  const done=start(display,()=>list,async()=>planning)
  await soon()
  assert.equal(display.orders.length,1)
  display.orders[0].finish()
  await soon()
  assert.equal(display.orders.length,2)
  planning=false
  display.orders[1].finish()
  assert.equal(await done,2)
  assert.equal(display.orders.length,2)
})

test('Its pictures are on the graphics card before a shader is ordered',async()=>{
  const display=card(),map=new Texture()
  map.needsUpdate=true
  const list=all(box(Object.assign(look(0),{map}),-20))
  void start(display,()=>list,async()=>true)
  await soon()
  assert.deepEqual(display.log,['picture','shape','sent','shader'])
})

test('A better list takes over at once, and nothing is built twice',async()=>{
  const display=card(),[a,b,c]=[0,1,2].map(i=>box(look(i),-20))
  let list=all(a,b),turn=0,planning=true
  const done=start(display,()=>list,async()=>planning,()=>turn)
  await soon()
  list=all(a,c)
  turn=1
  display.orders[0].finish()
  await soon()
  assert.deepEqual(display.orders.map(o=>o.shapes[0]),[a,c])
  planning=false
  display.orders[1].finish()
  await done
})
