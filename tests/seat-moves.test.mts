import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,PerspectiveCamera,Quaternion,Raycaster,Vector3,DoubleSide,Group,type Object3D} from 'three'
import {Lens,type CameraGame} from '../web/scene/lens.js'
import {glide} from '../web/core/glide.js'
import {Session} from '../web/travel/session.js'
import {DutyTable} from '../web/travel/duties.js'
import {Route} from '../web/core/route.js'
import {interior,type Stock} from '../web/vehicles/stock.js'
import {makeCar,loadValmet} from '../web/scene/fleet.js'
import {saloonFor} from '../web/vehicles/m300/saloon.js'
import {saloonPlace} from '../web/vehicles/saloon/camera.js'
import {M300_FLOOR} from '../web/vehicles/m300/geometry.js'
import {createMetroTrain} from '../web/vehicles/m300/index.js'

const drawing:Record<PropertyKey,unknown>=new Proxy({},{get:(target:Record<PropertyKey,unknown>,key)=>
  key==='data'?new Uint8ClampedArray(4*2048*2048):target[key]??(()=>drawing)})
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>drawing,width:1,height:1})},configurable:true})
Object.assign(globalThis,{innerWidth:1280,innerHeight:720})

const numbers:Record<Stock,number>={x54:641,x34:450,valmet:80,sparakoff:175,sm2:1,sm4:1,sm5:1,sm7:1}
const rates=[15,60]

/** What stands between two places of the eye. */
function sight(root:Object3D){
  const meshes:Mesh[]=[]
  root.traverseVisible(o=>{
    if(!(o instanceof Mesh))return
    for(const m of [o.material].flat())m.side=DoubleSide
    meshes.push(o)
  })
  const ray=new Raycaster()
  ray.camera=new PerspectiveCamera()
  return (a:Vector3,b:Vector3)=>{
    const d=b.clone().sub(a),far=d.length()
    if(far<1e-6)return 0
    ray.set(a,d.normalize());ray.far=far
    return ray.intersectObjects(meshes,false).length
  }
}

async function ride(stock:Stock){
  if(stock==='valmet')await loadValmet().catch(()=>{})
  const line=stock==='sm5'?'K':stock==='sm2'||stock==='sm4'||stock==='sm7'?'R':'2'
  const route=new Route('2-0',{length:300,first:0,last:300,points:Array.from({length:301},(_,i)=>[0,0,-i]),
    speed:Array(301).fill(10),line,stops:[{s:0,side:1},{s:150,side:1},{s:300,side:1}]})
  const g:CameraGame=new Session({'2-0':route},new DutyTable({},{week:'2026-12-14',routes:{}},{}))
  Object.assign(g,{key:'2-0',stock,number:numbers[stock],seat:3})
  Object.assign(g.train,{s:150,stop:1,direction:1,doors:1,speed:0})
  const car=makeCar(route,'high',numbers[stock],stock)
  car.pose(150,g.train,{time:0,clock:43200,night:0,weather:'clear'})
  car.group.updateMatrixWorld(true)
  const eye=new PerspectiveCamera(),lens=new Lens(eye,{surface:(x,z)=>({x,y:0,z,blocked:false,kind:'platform',tile:'0_0'})})
  const frame=(dt:number,reduced=false,turn=0)=>lens.update(g,{player:car},dt,{fov:66,reduced,touch:false},turn?{turn}:{})
  const room=interior(stock),desk=()=>room.aisle(room.minZ+.2,0)
  const door=room.portals(route,g.train).find(d=>Math.abs(d.z)<12)??room.portals(route,g.train)[0]
  const place={
    aisle(){Object.assign(g,{mode:'ride',view:'aisle',rider:desk(),walker:null})},
    inside(){Object.assign(g,{mode:'ride',view:'aisle',rider:room.aisle(door.z,-door.side*Math.PI/2,0,door.side*.9),walker:null})},
    seat(){Object.assign(g,{mode:'ride',view:'saloon',rider:null,walker:null})},
    cab(){Object.assign(g,{mode:'drive',view:'cab',rider:null,walker:null})},
    platform(){
      const {x,z}=door.point(1.8,door.entryOffset??0)
      Object.assign(g,{mode:'walk',view:'walk',rider:null,walker:{x,y:door.y,z,bearing:-door.side*Math.PI/2-door.yaw,pitch:0}})
    },
  }
  return {g,car,eye,lens,frame,place,hits:sight(car.group)}
}
type Place=keyof Awaited<ReturnType<typeof ride>>['place']
const moves:[Place,Place][]=[['aisle','cab'],['cab','aisle'],['aisle','seat'],['seat','cab'],['cab','platform'],
  ['platform','inside'],['inside','platform'],['platform','cab']]

for(const stock of ['x54','x34','valmet','sparakoff','sm2','sm4','sm5','sm7'] as const)test(`the eye settles smoothly and clear of walls in the ${stock}`,async t=>{
  const {car,eye,lens,frame,place,hits}=await ride(stock)
  t.after(()=>car.dispose())
  for(const hz of rates)for(const [from,to] of moves){
    const name=`${from} to ${to} at ${hz} Hz`
    lens.reset()
    place[from]()
    for(let i=0;i<2*hz;i++)frame(1/hz)
    const turned=eye.quaternion.clone()
    place[to]()
    const path:Vector3[]=[],gaze:Quaternion[]=[]
    for(let i=0;i<1.5*hz;i++){
      frame(1/hz)
      path.push(eye.position.clone());gaze.push(eye.quaternion.clone())
    }
    const end=path.at(-1)!,still=path.findIndex((p,i)=>p.distanceTo(end)<.002&&gaze[i].angleTo(gaze.at(-1)!)<.002)
    assert.ok(still/hz<=glide+1/hz,name+' takes '+(still/hz).toFixed(2)+' s')
    assert.ok(turned.angleTo(gaze[0])<=turned.angleTo(gaze.at(-1)!)*.35+.03,name+' snaps the view')
    for(let i=1;i<path.length;i++)assert.equal(hits(path[i-1],path[i]),0,name+' meets a wall at frame '+i)
  }
})

test('a player who looks during the move owns the view, and reduced motion cuts',async t=>{
  const {car,eye,lens,frame,place,g}=await ride('x54')
  t.after(()=>car.dispose())
  for(const hz of rates){
    lens.reset();place.aisle()
    g.rider!.bearing=1
    for(let i=0;i<hz;i++)frame(1/hz)
    place.cab()
    frame(1/hz);frame(1/hz)
    const before=eye.quaternion.clone()
    lens.look(g,.1,0)
    frame(1/hz)
    assert.ok(Math.abs(before.angleTo(eye.quaternion)-.1)<.01,'only the player turns the view')
    const held=eye.quaternion.clone()
    for(let i=0;i<hz;i++)frame(1/hz)
    assert.ok(held.angleTo(eye.quaternion)<1e-4,'nothing pulls against the player')
    place.aisle();frame(1/hz,true)
    lens.reset();place.cab();frame(1/hz,true)
    const cut=eye.position.clone()
    frame(1/hz,true)
    assert.ok(cut.distanceTo(eye.position)<1e-9)
  }
})

test('the Metro driver sits down in one short move through the open cab door',()=>{
  for(const stock of ['M100','M200','M300'] as const){
    const layout=saloonFor(stock),train=createMetroTrain({stock,detail:'near',line:'M1',fi:'Vuosaari',sv:'Nordsjö'})
    const scene=new Group().add(train.group)
    assert.ok(train.leadCab)
    const hits=sight(train.group)
    const straight={pose:(s:number,x=0)=>({x,y:0,z:-s,tx:0,tz:-1,grade:0,bearing:0})}
    train.update(straight as never,100,0,'left')
    for(const hz of rates)for(const way of ['in','out'] as const){
      const rider=way==='in'?{x:.1,z:-layout.leadingDoor-.4,bearing:0,pitch:0}:layout.leaveControls(0,0)
      const move=way==='in'?layout.reachControls(rider):layout.enterSaloon(rider)
      const at=()=>{const at=new Vector3();saloonPlace(train,layout,{...layout.sectionAt(rider.z),x:rider.x,y:M300_FLOOR+move.eye,z:rider.z},at,new Quaternion());return at}
      let last=at(),seconds=0,done=false
      while(!done){
        done=move.advance(1/hz);seconds+=1/hz
        train.leadCab.partition.setAngle(move.angle)
        scene.updateMatrixWorld(true)
        const next=at()
        assert.equal(hits(last,next),0,`${stock} ${way} at ${hz} Hz after ${seconds.toFixed(2)} s`)
        last=next
      }
      assert.ok(seconds<=glide+1/hz)
      if(way==='in'){
        const seat=train.cab()
        assert.ok(last.distanceTo(new Vector3(seat.x,seat.y,seat.z))<.01)
      }
    }
    train.dispose()
  }
})
