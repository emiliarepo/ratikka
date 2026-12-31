import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,OrthographicCamera,BufferGeometry,CanvasTexture,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene,SRGBColorSpace} from 'three'
import {MeshBasicNodeMaterial} from 'three/webgpu'
import {Idle,IdlePictures} from '../web/render/gpu/idle.js'
import {GONE,bePage,createCard} from './fixtures/gpu-card.mjs'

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

test('a street leaves over several frames, and all of it at once when asked',()=>{
  const card=new Set<BufferGeometry>()
  let clock=0,now=0
  const idle=new Idle({_geometries:{has:shape=>card.has(shape)}},shape=>{card.delete(shape);clock++},()=>clock)
  const fill=()=>{for(let i=0;i<10;i++)card.add(new BoxGeometry());idle.drawn([...card].map(geometry=>({geometry})))}
  fill()
  while(card.size===10)idle.step(now+=50)
  assert.equal(card.size,8)
  for(let i=0;i<4;i++)idle.step(now+=50)
  assert.equal(card.size,0)
  fill()
  idle.rest()
  assert.equal(card.size,0)
})

test('what is in view stays, far from the middle of the map too, where the finished picture is put on the screen',()=>{
  const {card,idle}=setup(),street=new BoxGeometry(),screen=new BoxGeometry(),eye={matrixWorld:{elements:new Float32Array(16)}}
  idle.eye=eye
  eye.matrixWorld.elements[12]=2000
  card.add(street).add(screen)
  for(let i=0;i<600;i++){
    idle.step(i*1000/60)
    idle.drawn([{geometry:street}],eye)
    idle.drawn([{geometry:screen}],new OrthographicCamera())
    assert.ok(card.has(street))
  }
})

test('streets far behind leave the card sooner, but not those that a turn of the eye brings back',()=>{
  const {card,idle}=setup(),own=new BoxGeometry(),passed=new BoxGeometry(),beside=new BoxGeometry(),eye={matrixWorld:{elements:new Float32Array(16)}}
  idle.eye=eye
  for(const shape of [own,passed,beside])card.add(shape)
  let now=0
  // 48 metres a second is four times the speed of a tram.
  const ride=(from:number,to:number,shapes:BufferGeometry[])=>{for(let x=from;x<to;x+=.8){
    eye.matrixWorld.elements[12]=x
    idle.step(now+=1000/60)
    idle.drawn(shapes.map(geometry=>({geometry})),eye)
  }}
  ride(0,300,[own,passed,beside])
  ride(300,600,[own])
  assert.equal(card.size,3)
  ride(600,610,[own,beside])
  ride(610,900,[own])
  assert.deepEqual([card.has(own),card.has(passed),card.has(beside)],[true,false,true])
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

test('trams go on with their own prints after these left the card, however often they were painted',async()=>{
  bePage()
  const {createDisplay}=await import('../web/render/gpu/display.js'),{blankDrawing,ownTexture,steady}=await import('../web/render/gpu/nodes.js')
  const card=createCard()
  card.plug()
  const display=await createDisplay(card.canvas),pictures=display.idlePictures
  assert.ok(pictures)
  display.setSize(320,180,false)
  const scene=new Scene(),eye=new PerspectiveCamera(55,16/9,.5,300)
  eye.position.set(0,12,48);eye.lookAt(0,0,0)
  // As on a tram, all share one shader, and the picture lies one step inside the material.
  class Paint extends MeshBasicNodeMaterial{constructor(readonly coat:{atlas:CanvasTexture}){super()}}
  const print=ownTexture<Paint>(blankDrawing(),m=>m.coat.atlas)
  // Every new sign and next stop paints the prints again. The paint watches six things in all.
  const atlases=Array.from({length:24},(_,i)=>{
    const atlas=new CanvasTexture(Object.assign(document.createElement('canvas'),{width:64,height:32}))
    for(let n=0;n<=i;n++)atlas.needsUpdate=true
    const paint=new Paint({atlas}),mesh=new Mesh(new BoxGeometry(2,2,2),steady(paint,atlas,{value:1},{value:0},{value:.16},{value:3},blankDrawing()))
    paint.colorNode=print
    mesh.position.set(i%6*4-10,Math.floor(i/6)*3-4,6)
    scene.add(mesh)
    return atlas
  })
  const draw=()=>{
    card.take()
    display.beginFrame();display.render(scene,eye)
    const notes=card.take()
    assert.ok(notes.filter(note=>note.includes('/64/32/')).length>=atlases.length,'every tram is drawn with prints')
    return notes.filter(note=>note.includes(GONE)).length
  }
  const there=()=>atlases.filter(atlas=>display.holds(atlas)).length
  for(let i=0;i<5;i++)draw()
  assert.equal(there(),atlases.length)
  // A new trip lets go of all pictures.
  pictures.release()
  assert.equal(there(),0)
  assert.deepEqual([draw(),draw()],[0,0],'after a new trip')
  // So does a while without them, far away.
  const away=new PerspectiveCamera()
  away.position.x=400
  away.updateMatrixWorld()
  for(let i=1,now=performance.now();i<=400;i++){
    pictures.drawn([],away)
    pictures.step(now+i*100)
  }
  assert.equal(there(),0)
  assert.deepEqual([draw(),draw()],[0,0],'after a while far away')
})

/** Pictures on a card, and an eye that looks at some of them for a while. */
function gallery(){
  const card=new Map<object,{initialized?:boolean;onDispose?:()=>void}>(),taken:unknown[]=[]
  const pictures=new IdlePictures({_textures:{has:m=>card.has(m),get:m=>card.get(m)??card.set(m,{}).get(m)!}},30,ms=>taken.push(...ms))
  const hang=(map:CanvasTexture)=>card.set(map,{initialized:true,onDispose:()=>card.delete(map)}),eye=new PerspectiveCamera()
  let now=0
  return {card,taken,pictures,hang,ask:(map:object)=>card.get(map)??card.set(map,{}).get(map),
    make(){
      const map=new CanvasTexture({width:32,height:32} as unknown as HTMLCanvasElement)
      map.needsUpdate=true
      hang(map)
      return new MeshBasicMaterial({map})
    },
    look(x:number,seconds:number,...materials:MeshBasicMaterial[]){
      eye.position.x=x
      eye.updateMatrixWorld()
      for(let i=0;i<seconds*60;i++){now+=1000/60;pictures.step(now);pictures.drawn(materials.map(material=>({material})),eye)}
    }}
}

test('pictures leave the card once they are far behind, and are known to be gone until they are back',()=>{
  const g=gallery(),near=g.make(),far=g.make()
  g.look(0,1,near,far)
  g.look(200,60,near)
  assert.ok(g.card.has(far.map!),'a hall behind the corner keeps its signs, however long the wait')
  g.look(400,60,near)
  assert.ok(g.card.has(near.map!)&&!g.card.has(far.map!))
  assert.deepEqual([g.taken,g.pictures.taken],[[far],1])
  assert.deepEqual([near,far].map(m=>g.pictures.gone(m)),[false,true])
  g.ask(far.map!)
  assert.ok(g.pictures.gone(far),'also when somebody has only asked for it')
  g.hang(far.map as CanvasTexture)
  assert.equal(g.pictures.gone(far),false)
})

test('a picture that only the shader of a floor reads stays as long as the floor is in view',()=>{
  const g=gallery(),sign=g.make(),floor=g.make()
  g.look(0,1,sign,floor)
  g.pictures.bound({},floor,[{bindings:[{},{texture:sign.map}]}])
  g.look(400,60,floor)
  assert.ok(g.card.has(sign.map!))
  g.look(900,60)
  assert.ok(!g.card.has(sign.map!))
  assert.ok(g.pictures.gone(floor),'and the floor has to be bound to it anew')
  assert.ok(g.taken.includes(floor))
})
