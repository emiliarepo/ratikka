import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,PerspectiveCamera,Scene,Vector3,WebGLRenderTarget,OrthographicCamera,type Object3D} from 'three'
import {createCasters} from '../web/render/optics/distance.js'
import {createCover} from '../web/render/optics/cover.js'
import {dryRooms,keepDry,MOST_BODIES} from '../web/render/dry.js'
import {createStock} from '../web/vehicles/long-distance/models.js'
import {vehiclesOf} from '../web/vehicles/long-distance/spec.js'
import {createMetroTrain} from '../web/vehicles/m300/index.js'
import {makeCar} from '../web/scene/fleet.js'
import {showers} from '../web/render/showers.js'

// Paint draws on a canvas, which Node does not have.
const pen:object=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:1}):key==='getImageData'?(_x:number,_y:number,w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
  String(key).includes('Gradient')||key==='createPattern'?()=>({addColorStop(){}}):()=>undefined,set:()=>true})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})

/** The same question as the drops ask in `showers.ts`. */
function dry(rooms:ReturnType<typeof dryRooms>,count:number,p:Vector3){
  for(let i=0;i<count;i++){
    const a=rooms.a[i],b=rooms.b[i],x=p.x-a.x,z=p.z-a.z,along=x*b.x+z*b.z,up=p.y-a.y-along*b.y
    if(Math.abs(along)<1&&Math.abs(x*b.z-z*b.x)<b.w&&up>-.5&&up<a.w)return true
  }
  return false
}
/** Puts a vehicle down, turned and on a slope, and asks about places given in its own axes. */
function stand(vehicle:Object3D,body:Object3D,eye=new Vector3(70,2,-40)){
  const root=new Group()
  root.add(vehicle)
  vehicle.position.set(80,3,-50)
  vehicle.rotation.set(.03,.7,0,'YXZ')
  root.updateMatrixWorld(true)
  const rooms=dryRooms(),count=rooms.collect([root],eye,42)
  return (x:number,y:number,z:number)=>dry(rooms,count,body.localToWorld(new Vector3(x,y,z)))
}

test('rain stays out of a train with open doors, and falls on the platform beside it',()=>{
  const metro=createMetroTrain({detail:'far'}),route={line:'P',destination:'Lentoasema'} as Parameters<typeof makeCar>[0]
  const far=createStock().vehicle(vehiclesOf()[1],false,0),near=makeCar(route,'low',1,'sm5')
  for(const [name,train,body] of [['Metro',metro.group,metro.group.children[1]],['long-distance',far.group,far.group],
    ...near.sections.map(({group},i)=>['commuter '+i,near.group,group] as const)] as const){
    const inside=stand(train,body)
    assert.ok(inside(0,1.8,5),name+': the vestibule')
    assert.ok(inside(1.5,1.8,-5),name+': just inside a door')
    assert.ok(!inside(1.75,1.8,5),name+': the platform')
    assert.ok(!inside(0,6,5),name+': above the roof')
  }
})

test('the nearest bodies count, hidden ones do not, and the own cabin comes first',()=>{
  const root=new Group(),cars=Array.from({length:MOST_BODIES+4},(_,i)=>{
    const car=new Group()
    car.position.set(4*i,0,0)
    keepDry(car,20,2.4)
    root.add(car)
    return car
  })
  root.updateMatrixWorld(true)
  const rooms=dryRooms(),eye=new Vector3()
  cars[0].visible=false
  assert.equal(rooms.collect([root],eye,1000),MOST_BODIES)
  assert.equal(rooms.a[0].x,4)
  const cabin={x:-9,y:0,z:0,tx:0,tz:1,along:0,front:false,car:cars[1]}
  assert.equal(rooms.collect([root],eye,1000,cabin),MOST_BODIES)
  assert.equal(rooms.a[0].x,-9)
  assert.equal(rooms.collect([root],eye,3),3)
})

test('the rain asks where the vehicles are now, also for somebody on foot',()=>{
  const scene=new Scene(),train=new Group(),camera=new PerspectiveCamera()
  keepDry(train,20,3.2)
  let asked=0
  const update=showers(scene)
  const drops=scene.children[0] as Mesh
  update({time:1,night:0,weather:'rain',cabin:null},{view:'exterior'},2,camera,{*[Symbol.iterator](){asked++;yield train}})
  assert.ok(drops.visible)
  assert.equal(asked,1)
  update({time:1,night:0,weather:'clear',cabin:null},{view:'exterior'},2,camera,{*[Symbol.iterator](){asked++;yield train}})
  assert.equal(asked,1,'nothing to do in dry weather')
})

test('the roof map holds the canopies and bridges of a railway, once',()=>{
  const layer=()=>new Group(),bridges=layer(),station=new Group(),canopy=new Mesh(),fence=new Mesh(),hall=new Mesh(),deck=new Mesh()
  deck.userData.roof=true
  station.add(canopy)
  bridges.add(station,fence,deck)
  let paint:((...drawing:unknown[])=>void)|null=null,kept=(_:Object3D)=>true
  const drawn:unknown[]=[]
  const display={adopt(){},getRenderTarget:()=>null,setRenderTarget(){},getRenderObjectFunction:()=>paint,setRenderObjectFunction(next:typeof paint){paint=next},
    withKeep(keep:typeof kept,draw:()=>void){kept=keep;draw();kept=()=>true},
    renderObject:(o:unknown)=>drawn.push(o),render(scene:Object3D){scene.traverse(o=>{if(o instanceof Mesh&&kept(o))paint?.(o)})}}
  const city={layers:{buildings:layer(),bridges,landmarks:layer()},active:new Map(),palette:[],changed:0}
  const card=display as unknown as Parameters<typeof createCasters>[0],casters=createCasters(card,city)
  casters.draw(new WebGLRenderTarget(),new OrthographicCamera(),[...casters.all(),station,hall],[station,hall])
  assert.deepEqual(drawn,[canopy,deck,hall],'what casts no shadow and is no roof stays out')
  drawn.length=0
  casters.draw(new WebGLRenderTarget(),new OrthographicCamera(),casters.all())
  assert.deepEqual(drawn,[],'the sun map stays as it was')

  const rooms:Group[]=[],eye=new PerspectiveCamera(),cover=createCover(card,casters,layer(),()=>rooms.slice())
  const frame=()=>{
    drawn.length=0
    cover.update(eye,true,true)
    return drawn
  }
  assert.deepEqual(frame(),[deck])
  assert.deepEqual(frame(),[],'keep the same map while waiting')
  const roof=new Mesh()
  roof.castShadow=true
  city.layers.buildings.add(roof)
  city.changed++
  for(let age=2;age<30;age++)assert.deepEqual(frame(),[],'let streets arrive together')
  assert.deepEqual(frame(),[roof,deck],'a street loaded while the camera stood still')
  rooms.push(station)
  assert.deepEqual(frame(),[roof,canopy,deck],'a station opened without moving the camera')
  assert.deepEqual(frame(),[])
  rooms.pop()
  assert.deepEqual(frame(),[roof,deck],'do not wait after leaving the room')
  cover.dispose()
  casters.dispose()
})
