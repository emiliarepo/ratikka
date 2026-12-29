import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene,type Material,type Object3D,type Texture,type WebGLRenderer} from 'three'
import {painted} from '../web/vehicles/seen.js'
import {createTram} from '../web/vehicles/artic/index.js'
import type {VehicleState} from '../web/vehicles/artic/index.js'
import {runningTrain} from '../web/vehicles/commuter/service.js'
import {createMetroTrain} from '../web/vehicles/m300/index.js'

const noop=()=>{},written:string[]=[]
// A screen that was painted a moment ago waits. The test moves the clock on instead.
let clock=0
performance.now=()=>clock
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

const shown=(paint:(state:VehicleState)=>unknown,mesh:Object3D,state:VehicleState)=>{
  written.length=0
  paint(state)
  draw(mesh,1)
  return written
}

test('every commuter cab shows the speed, the pressures or the next stop, and always drives forward',()=>{
  for(const stock of ['sm2','sm4','sm5','sm7'] as const){
    const train=runningTrain({line:'R',destination:'Helsinki',number:7,detail:'high'},stock),mesh=train.group.getObjectByName('Driver display')
    assert.ok(mesh)
    const said=shown(state=>{train.update(state)},mesh,{speed:15,limit:80,nextStop:'Pasila',doors:1,clock:43200,reverse:true})
    // The oldest type has no screens, and the newest no dials.
    const has={sm2:['km/h','bar'],sm4:['km/h','bar','Pasila','JUNAN TILA','12:00','OVET'],sm5:['km/h','bar','Pasila','JUNAN TILA','12:00:00','OVET'],sm7:['km/h','Pasila','12:00','OVET']}[stock]
    for(const word of has)assert.ok(said.some(text=>text.includes(word)),word+' in the '+stock)
    assert.equal(said.includes('bar'),stock!=='sm7')
    assert.equal(said.includes('Pasila'),stock!=='sm2')
    train.dispose()
  }
})

test('a Metro driver sees the next station and whether the train may leave',()=>{
  const state={speed:0,limit:20,distance:210,doors:0,power:0,brake:1,clock:86400,stop:'Kamppi',ready:true}
  for(const stock of ['M100','M200','M300'] as const){
    const train=createMetroTrain({stock})
    train.desk(state)
    const mesh=train.group.getObjectByName('Driver display')
    assert.ok(mesh)
    for(const [change,word] of [[{},'VALMIS'],[{ready:false},'SEIS'],[{speed:15},'AJOSSA'],[{doors:1},'OVET AUKI']] as const){
      written.length=0
      train.desk({...state,...change})
      clock+=1000
      draw(mesh,1)
      assert.ok(written.includes(word),stock+' '+word)
      assert.ok(written.includes('Kamppi')&&written.includes('72')&&written.includes('210 m'))
    }
    train.dispose()
  }
})
