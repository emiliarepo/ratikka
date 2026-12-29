import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene,type Material,type Object3D,type Texture,type WebGLRenderer} from 'three'
import {painted} from '../web/vehicles/seen.js'
import {createTram} from '../web/vehicles/artic/index.js'
import {instruments} from '../web/vehicles/commuter/instruments.js'

const noop=()=>{},written:string[]=[]
Object.defineProperty(globalThis,'document',{configurable:true,value:{
  createElement:()=>({getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop:noop}),fillText:(said:string)=>{written.push(said)}},{get:(target,key)=>Reflect.get(target,key)??noop})})
}})

const scene=new Scene(),camera=new PerspectiveCamera(),renderer={} as WebGLRenderer
function draw(mesh:Object3D,metres:number){
  const m=mesh as Mesh
  mesh.updateWorldMatrix(true,false)
  camera.position.setFromMatrixPosition(mesh.matrixWorld)
  camera.position.x+=metres
  camera.updateMatrixWorld()
  m.onBeforeRender(renderer,scene,camera,m.geometry,m.material as Material,new Group() as never)
}

test('a screen is painted when it is drawn, five times a second near by and every other second far away',()=>{
  let ms=0,shown=0
  const screen=painted(()=>ms),mesh=screen.watch(new Mesh())
  for(let i=1;i<=100;i++)screen.change(()=>{shown=i})
  assert.equal(shown,0,'Nobody has looked yet')
  draw(mesh,40)
  assert.equal(shown,100,'The first look shows the latest numbers')
  const count=(metres:number)=>{
    let n=0
    for(let i=0;i<600;i++){ms+=1000/60;screen.change(()=>n++);draw(mesh,metres)}
    return n
  }
  const far=count(40),near=count(1)
  assert.ok(far>=4&&far<=6,far+' far away in ten seconds')
  assert.ok(near>=45&&near<=51,near+' near by in ten seconds')
  shown=0
  draw(mesh,1)
  assert.equal(shown,0,'Nothing has changed')
})

test('a tram that nobody looks at sends no picture of its driver’s screens, and both ends show them',()=>{
  const car=createTram(),screens:Mesh[]=[]
  car.group.traverse(o=>{if(o instanceof Mesh&&o.name==='Driver display')screens.push(o)})
  assert.equal(screens.length,2)
  const map=(screens[0].material as MeshBasicMaterial).map as Texture
  const before=map.version
  for(let i=0;i<100;i++)car.update({speed:i/10,distance:900-i})
  assert.equal(map.version,before)
  draw(screens[1],1)
  assert.equal(map.version,before+1)
  car.dispose()
})

test('the screens of a commuter train follow the same rule',()=>{
  const panel=instruments([1,2,2,1]),mesh=panel.watch(new Mesh()),before=panel.texture.version
  for(let i=0;i<50;i++)panel.draw({speed:i/2,clock:i})
  assert.equal(panel.texture.version,before)
  draw(mesh,1)
  assert.equal(panel.texture.version,before+1)
})

test('the desk of a train drives forward, whichever end of the vehicle leads',()=>{
  const shows=(state:Parameters<ReturnType<typeof instruments>['draw']>[0])=>{
    // A first look shows the newest numbers at once.
    const panel=instruments([1,2,2,1]),mesh=panel.watch(new Mesh())
    written.length=0
    panel.draw(state)
    draw(mesh,1)
    return ['AJO ETEEN','PERUUTUS','OVET AUKI'].filter(said=>written.includes(said)).join()
  }
  for(const reverse of [false,true]){
    assert.equal(shows({speed:22,reverse,...{direction:1}}),'AJO ETEEN')
    assert.equal(shows({speed:22,reverse}),'AJO ETEEN')
    assert.equal(shows({speed:-3,reverse,...{direction:-1}}),'AJO ETEEN')
    assert.equal(shows({reverse,doors:1}),'OVET AUKI')
  }
})

test('the four commuter cabs put different working instruments in the same canvas budget',()=>{
  for(const stock of ['sm2','sm4','sm5','sm7'] as const){
    const panel=instruments(stock==='sm2'||stock==='sm4'?[2,2]:[1,2,2,1],stock)
    const mesh=panel.watch(new Mesh())
    written.length=0
    panel.draw({speed:15,limit:80,nextStop:'Pasila',doors:1,clock:43200})
    draw(mesh,1)
    assert.equal(panel.texture.image.width*panel.texture.image.height,2400*320)
    assert.ok(written.includes('km/h'))
    assert.equal(written.includes('Pasila'),stock!=='sm2')
    assert.equal(written.includes('bar'),stock!=='sm7')
    assert.equal(written.includes('JUNAN TILA'),stock==='sm5')
    assert.equal(written.includes('OVET AUKI'),stock!=='sm2')
    panel.texture.dispose()
  }
})
