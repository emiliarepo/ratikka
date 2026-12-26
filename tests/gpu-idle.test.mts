import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,BufferGeometry,CanvasTexture,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene,SRGBColorSpace} from 'three'
import {Idle,IdlePictures} from '../web/render/gpu/idle.js'
import {bePage,createCard} from './fixtures/gpu-card.mjs'

/** A card, and a street that is drawn 60 times a second. */
function setup(){
  const card=new Set<BufferGeometry>(),idle=new Idle({_geometries:{has:shape=>card.has(shape)}},shape=>card.delete(shape))
  let now=0
  const draw=(shapes:BufferGeometry[])=>{
    for(const shape of shapes)card.add(shape)
    idle.drawn(shapes.map(geometry=>({geometry})))
  }
  return {card,idle,draw,run(seconds:number,shapes:BufferGeometry[]){for(let i=0;i<seconds*60;i++){now+=1000/60;idle.step(now);draw(shapes)}},
    wait(seconds:number){now+=seconds*1000}}
}

test('what was built ahead and is not drawn for half a minute leaves the card, and comes back when it is seen',()=>{
  const {card,draw,run}=setup(),street=new BoxGeometry(),corner=new BoxGeometry()
  draw([street,corner])
  run(25,[street])
  assert.ok(card.has(corner))
  run(15,[street])
  assert.deepEqual([...card],[street])
  run(1,[street,corner])
  assert.ok(card.has(corner))
})

test('a page that was away does not lose what it showed',()=>{
  const {card,wait,run}=setup(),street=new BoxGeometry(),corner=new BoxGeometry()
  run(1,[street,corner])
  wait(600)
  run(1,[street])
  assert.equal(card.size,2)
})

test('numbers that a drawn shape shares stay',()=>{
  const {card,draw,run}=setup(),body=new BoxGeometry(),doors=new BufferGeometry(),{position}=body.attributes
  doors.setAttribute('position',position)
  draw([doors])
  run(40,[body])
  assert.ok(card.has(doors))
})

test('a new trip starts with an empty card',()=>{
  const {card,idle,run}=setup(),street=new BoxGeometry()
  run(1,[street])
  idle.release()
  assert.equal(card.size,0)
})

test('after a rest behind the map, one picture brings all of it back',()=>{
  const {card,idle,run}=setup(),street=new BoxGeometry()
  run(1,[street])
  idle.rest()
  assert.equal(card.size,0)
  assert.ok(idle.gone(street))
  idle.step(5000)
  idle.back(street,300)
  assert.ok(!idle.full,'the rest need not wait for the next frame')
  idle.step(5017)
  idle.back(street,300)
  assert.ok(idle.full,'and then it is a few at a time again')
})

test('drawn canvas pictures leave the card after a rest and return cleanly when seen again',async()=>{
  bePage()
  const {createDisplay}=await import('../web/render/gpu/display.js'),{steady}=await import('../web/render/gpu/nodes.js')
  const card=createCard()
  card.plug()
  const display=await createDisplay(card.canvas)
  assert.ok(display.idlePictures&&display.recorder)
  display.setSize(320,180,false)
  const scene=new Scene(),eye=new PerspectiveCamera(55,16/9,.5,300)
  eye.position.set(0,12,48);eye.lookAt(0,0,0)
  const canvas=Object.assign(document.createElement('canvas'),{width:64,height:64})
  const map=new CanvasTexture(canvas)
  map.colorSpace=SRGBColorSpace
  map.needsUpdate=true
  const mat=steady(new MeshBasicMaterial({map})),plain=steady(new MeshBasicMaterial())
  const meshes=[0,1,2,3,4,5].map(i=>{
    const m=new Mesh(new BoxGeometry(2,2,2),mat)
    m.position.set(4+i*3,1,6)
    m.matrixAutoUpdate=false
    m.updateMatrix()
    return m
  })
  const kept=[0,1,2,3,4,5].map(i=>{
    const m=new Mesh(new BoxGeometry(2,2,2),plain)
    m.position.set(-4-i*3,1,6)
    m.matrixAutoUpdate=false
    m.updateMatrix()
    return m
  })
  scene.add(...meshes,...kept)
  for(let i=0;i<30;i++){display.beginFrame();display.render(scene,eye)}
  assert.equal(display.holds(map),true)
  assert.equal(display.recorder.repeated,12)
  const before=display.info.memory.textures
  display.idlePictures.release()
  assert.equal(display.holds(map),false)
  assert.equal(display.info.memory.textures,before-1)
  // On the first frame back, the unaffected square stays recorded while the evicted texture re-uploads.
  display.beginFrame();display.render(scene,eye)
  assert.equal(display.holds(map),true)
  assert.equal(display.info.memory.textures,before)
  assert.equal(display.recorder.repeated,6)
  for(let i=0;i<40;i++){display.beginFrame();display.render(scene,eye)}
  assert.equal(display.recorder.repeated,12)
})

test('IdlePictures keeps drawn textures and evicts ones left behind',()=>{
  const card=new Map<object,{onDispose:()=>void}>(),evicted:unknown[]=[]
  const pics=new IdlePictures({_textures:{has:m=>card.has(m),get:m=>card.get(m)!}},30,ms=>evicted.push(...ms))
  const make=()=>{
    const map=new CanvasTexture({width:32,height:32} as unknown as HTMLCanvasElement)
    map.needsUpdate=true
    card.set(map,{onDispose:()=>card.delete(map)})
    return new MeshBasicMaterial({map})
  }
  const near=make(),far=make()
  let now=0
  pics.drawn([{material:near},{material:far}])
  for(let i=0;i<35*60;i++){now+=1000/60;pics.step(now);pics.drawn([{material:near}])}
  assert.equal(card.has(near.map!),true)
  assert.equal(card.has(far.map!),false)
  assert.deepEqual(evicted,[far])
})
