import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {Lens,cameras,type CameraGame} from '../web/scene/lens.js'
import {roof} from '../web/town/buildings/roofs.js'
import {x54} from '../web/vehicles/artic/interior.js'
import {driverView,sights} from '../web/vehicles/desk/sight.js'
import {Cab} from '../web/travel/drive.js'
import {Session} from '../web/travel/session.js'
import {DutyTable} from '../web/travel/duties.js'
import {Route} from '../web/core/route.js'
import {makeCar} from '../web/scene/fleet.js'
import type {RoofTile} from '../web/town/buildings/roofs.js'
import {trains} from '../web/vehicles/train-type.js'
import type {Polygon} from '../web/town/buildings/walls.js'

const drawing:Record<PropertyKey,unknown>=new Proxy({},{get:(target:Record<PropertyKey,unknown>,key)=>target[key]??(()=>drawing)})
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>drawing})},configurable:true})

test('roof cache respects adjacent cells, courtyards, replacement tiles and malformed heights',()=>{
  const ring=(r:number):Polygon[number]=>[[-r,-r],[r,-r],[r,r],[-r,r]]
  const rings=[[ring(10),ring(3)]]
  const tiles=new Map<string,RoofTile>([['-1_0',{buildings:[{rings,top:15},{rings,top:'bad'}]}]])
  assert.equal(roof(tiles,5,0),15)
  assert.equal(roof(tiles,1,1),-Infinity)
  tiles.set('-1_0',{buildings:[{rings,top:32}]})
  assert.equal(roof(tiles,5,0),32)
})

test('camera sequence, cab reversal, aisle, walking occlusion and free inspection',t=>{
  for(const [key,value] of Object.entries({innerWidth:1280,innerHeight:720})){
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>Reflect.deleteProperty(globalThis,key))
  }
  const eye=new PerspectiveCamera()
  let blocked=false,wall=(_x:number,_z:number)=>false,height=(_x:number,_level?:number)=>0
  const lens=new Lens(eye,{surface:(x,z,level)=>({x,y:height(x,level),z,blocked:blocked||wall(x,z),kind:'street',tile:'0_0'})})
  const point={section:0,position:new Vector3(0,1.8,-3),yaw:0,pitch:0}
  const straight=(key:string)=>new Route(key,{length:100,first:0,last:100,points:[[0,0,0],[0,0,-100]],speed:[10,10],
    stops:[{s:0,side:1},{s:100,side:1}]})
  const route=straight('test'),siding=straight('siding')
  route.pose=(s,x=0)=>({x,y:0,z:-s,bearing:0,grade:0,tx:0,tz:-1,limit:10,curvature:0})
  const stock=makeCar(route)
  for(const {group} of stock.sections){group.position.set(0,0,0);group.rotation.set(0,0,0)}
  stock.group.updateMatrixWorld()
  t.after(()=>stock.dispose())
  const fleet={player:{...stock,driverEye:point,passengerEye:point,seats:[]}}
  siding.pose=(s,x=0)=>route.pose(s,x+6.7)
  const g:CameraGame=new Session({test:route,siding},new DutyTable({},{week:'2026-12-14',routes:{}},{}))
  g.key='test';g.mode='drive';g.view='walk';g.train.s=0;g.train.direction=1
  const update=()=>lens.update(g,fleet,1/15,{fov:66,reduced:true,touch:false},{})
  for(const v of cameras){
    lens.next(g)
    assert.equal(g.view,v)
    update()
    assert.ok(eye.matrixWorld.elements.every(Number.isFinite))
    assert.equal(eye.near,v==='front'?.4:['chase','exterior'].includes(v)?.5:.065)
  }
  lens.choose(g,'cab')
  g.train.direction=-1
  update()
  // On a wide screen the driver leans to the windscreen by what the sight of this tram says, and never as far as the glass.
  const {back,lift}=driverView(innerWidth/innerHeight,66,sights.x54)
  assert.ok(back<=0&&back>-.35,`${back}`)
  assert.ok(Math.abs(eye.position.z-3+back)<1e-6,`${eye.position.z}`)
  assert.ok(Math.abs(eye.position.y-1.8-lift)<1e-6,`${eye.position.y}`)
  Object.defineProperty(globalThis,'innerWidth',{value:390})
  for(const stock of ['x54','valmet','x34'] as const){
    g.stock=stock
    update()
    assert.ok(eye.view?.enabled && eye.view.offsetY < -innerHeight*.1)
    assert.equal(eye.view.offsetX,0)
    // Keep the lower Valmet visor above the street, without cropping the dials.
    if(stock==='valmet')assert.ok(eye.fov>=64 && eye.fov<=68)
  }
  Object.defineProperty(globalThis,'innerWidth',{value:1280})
  update()
  assert.ok(!eye.view?.enabled)
  lens.choose(g,'front')
  for(const [stock,offset] of [['valmet',13.44],['x54',16.79]] as const){
    g.stock=stock
    update()
    assert.equal(eye.position.z,offset)
  }
  // Banks 4 m high stand 4 m from the track, below a deck and then in the open.
  const banks=(x:number)=>Math.abs(x)<4?0:4
  for(const covered of [true,false]){
    height=(x,level)=>covered&&level===undefined?8:banks(x)
    g.train.s=covered?0:300
    lens.choose(g,'exterior')
    update()
    if(covered)assert.ok(Math.abs(eye.position.x)<4&&eye.position.y<4.5,'in the tunnel with the train')
    else assert.ok(Math.abs(eye.position.x)>4&&eye.position.y>5,'above the bank')
  }
  // A thin wall stands before the bank, and further on only a pillar.
  wall=(x,z)=>Math.abs(Math.abs(x)-3)<.2&&(z>-700||Math.abs(z+930)<.4)
  height=(x,level)=>level===undefined?8:0
  for(const s of [600,900]){
    g.train.s=s
    lens.choose(g,'exterior')
    update()
    assert.equal(Math.abs(eye.position.x)<3,s===600)
  }
  wall=()=>false
  // Turned all the way round, it goes past the tram and never through it: below a deck, between close banks and in the open.
  g.stock='x54'
  for(const [bank,covered] of [[6,true],[2.4,true],[50,false]] as const){
    height=(x,level)=>covered&&level===undefined?8:Math.abs(x)<bank?0:4
    g.train.s=1200
    lens.choose(g,'exterior')
    for(let i=0;i<200;i++){
      lens.look(g,.04,0)
      lens.update(g,fleet,1/60,{fov:66,reduced:false,touch:false},{})
      const {x,y,z}=eye.position
      assert.ok(Math.abs(x)>1.4||Math.abs(-z-g.train.s)>16||y>3.7,`frame ${i} at ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`)
    }
    lens.choose(g,'chase')
  }
  height=()=>0
  // A tram that stands on the next track is not a place for the eye. One that drives past is no reason to move.
  for(const speed of [0,10]){
    g.traffic=[{...new Cab(siding,0),key:'siding',parked:true,uid:'own',number:1,run:{start:0},stock:'x54',s:1468,speed}]
    g.train.s=1500
    lens.choose(g,'exterior')
    update()
    // Beyond it one would not see the own tram, so the eye stays on this side.
    assert.equal(Math.abs(eye.position.x)<5,!speed)
  }
  g.traffic=[]
  g.mode='ride';g.rider=x54.aisle();g.view='aisle'
  lens.look(g,.2,0)
  update()
  assert.equal(g.rider.bearing,.2)
  g.mode='walk';g.walker={...x54.aisle(),y:0};g.view='walk';g.rider=null
  lens.next(g)
  update()
  assert.equal(g.showAvatar,true)
  blocked=true
  update()
  assert.equal(g.showAvatar,false)
  lens.fly()
  const start=eye.position.clone()
  lens.inspect(1,{run:true,right:1,lift:1})
  assert.ok(Math.abs(start.distanceTo(eye.position)-44)<1e-8)
  assert.equal(eye.near,.5)
  const z=eye.projectionMatrix.elements[14]
  lens.frame(eye.fov)
  assert.equal(eye.near,.065)
  assert.notEqual(eye.projectionMatrix.elements[14],z)
  lens.zoom(-9999)
  lens.frame(5)
  assert.equal(eye.fov,28)
  lens.choose(g,'walk')
  assert.equal(lens.free,null)
})

test('an upright picture from outside shows every vehicle equally large, above the controls, and a wide one stays as it was',t=>{
  const screen=(innerWidth:number,innerHeight:number)=>{
    for(const [key,value] of Object.entries({innerWidth,innerHeight}))Object.defineProperty(globalThis,key,{value,configurable:true})
  }
  t.after(()=>{for(const key of ['innerWidth','innerHeight'])Reflect.deleteProperty(globalThis,key)})
  screen(390,844)
  const eye=new PerspectiveCamera(),lens=new Lens(eye,{surface:(x,z)=>({x,y:0,z,blocked:false,kind:'street',tile:'0_0'})})
  const route=new Route('line',{length:900,first:0,last:900,points:[[0,0,0],[0,0,-900]],speed:[10,10],stops:[{s:0,side:1},{s:900,side:1}]})
  const g:CameraGame=new Session({line:route},new DutyTable({},{week:'2026-12-14',routes:{}},{}))
  g.key='line';g.mode='drive';g.train.s=450;g.train.direction=1
  /** The place of a point beside the middle of the vehicle, from 0 to 1 across and down the picture. */
  const seen=(lead:number,aside:number,up:number)=>{
    const p=route.pose(450+lead,aside),{x,y}=new Vector3(p.x,p.y+up,p.z).project(eye)
    return {across:.5+x/2,down:.5-y/2}
  }
  const look=(view:'chase'|'exterior')=>{
    lens.choose(g,view)
    lens.update(g,{player:null},1/15,{fov:66,reduced:true,touch:false},{})
    eye.updateMatrixWorld()
  }
  const halves={x54:16.4,x34:13.4,valmet:13,sparakoff:5,sm2:trains.sm2.half,sm4:trains.sm4.half,sm5:trains.sm5.half,sm7:trains.sm7.half}
  for(const stock of ['x54','x34','valmet','sparakoff','sm2','sm4','sm5','sm7'] as const)for(const view of ['chase','exterior'] as const){
    g.stock=stock
    look(view)
    const end=halves[stock]*(view==='chase'?-1:1),corners=[-1.2,1.2].flatMap(aside=>[seen(end,aside,.3),seen(end,aside,3.6)])
    const across=corners.map(p=>p.across),down=corners.map(p=>p.down),what=`${stock} ${view} ${JSON.stringify(corners)}`
    assert.ok(Math.min(...across)>0&&Math.max(...across)<1,`whole end in the picture: ${what}`)
    assert.ok(Math.max(...across)-Math.min(...across)>.3,`large: ${what}`)
    assert.ok(Math.max(...down)>.7&&Math.max(...down)<.83,`above the controls, without empty ground: ${what}`)
    // Turned half round, the eye looks the other way along the vehicle.
    const way=eye.getWorldDirection(new Vector3()).z
    for(let i=0;i<10;i++)lens.look(g,Math.PI/10,0)
    lens.update(g,{player:null},1/15,{fov:66,reduced:true,touch:false},{})
    assert.ok(eye.getWorldDirection(new Vector3()).z*way<-.5,`turned: ${what}`)
  }
  screen(1280,720)
  g.stock='x54'
  for(const [view,fov,behind,high] of [['chase',63,30.7,4.7],['exterior',53,-32,3.64]] as const){
    look(view)
    assert.ok(!eye.view?.enabled)
    assert.equal(eye.fov,fov)
    assert.ok(Math.abs(eye.position.z+450-behind)<.01&&Math.abs(eye.position.y-high)<.01)
  }
})
