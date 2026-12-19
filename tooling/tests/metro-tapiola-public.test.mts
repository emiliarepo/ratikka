import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,Raycaster,Scene,Vector3} from 'three'
import {geometry,geometryDir,walkingRoom,approach} from './fixtures/metro-geometry.mjs'
import {TAPIOLA_GROUP,TAPIOLA_DOORS} from '../web/metro/access/native-tapiola.js'
import {bindNativeStreetDoors} from '../web/metro/access/native-activation.js'
import {add,sample,type Plan} from '../web/metro/access/passage.js'
import {escalatorHeight} from '../web/metro/escalator/index.js'
import {bankWidth} from '../web/metro/tapiola/layout.js'
import {createTapiola} from '../web/metro/tapiola/index.js'
import {publicLifts,publicPlan,publicProfile} from '../web/metro/tapiola/public-plan.js'
import {approaches} from '../web/metro/tapiola/street.js'
import {hShaftWorld} from '../web/metro/tapiola/h-shaft-optics.js'
import {helmakujaDeck} from '../web/metro/tapiola/h-deck.js'
import {isTapiolaH,upperHRoute,lowerHRoute} from '../web/metro/tapiola/h-route.js'
import {attachTapiolaHStageOwner} from '../web/metro/tapiola/h-native-factory.js'
import type {Point} from '../web/metro/stations/frame.js'

test('Tapiola lift doors share the east wall and the island fronts follow the platform',()=>{
  const [helma,g,,west,east]=publicLifts
  assert.equal(helma.yaw,g.yaw)
  assert.ok(Math.abs((helma.cx-g.cx)*Math.sin(helma.yaw)+(helma.cz-g.cz)*Math.cos(helma.yaw))<.001)
  for(const car of [west,east]){
    const [a,b]=publicPlan().rooms.find(r=>r.kind==='overlook')!.waypoints
    assert.ok(Math.abs((b[0]-a[0])*Math.sin(car.yaw)+(b[2]-a[2])*Math.cos(car.yaw))<.01)
  }
})

const banks=publicPlan().banks
function down(name:string):Plan[]{
  const {low:[a,,b],high:[x,,z],lanes}=banks.find(v=>v.id===name)!
  const theta=Math.atan2(z-b,x-a),s=Math.sin(theta),c=Math.cos(theta),side=lanes===2?-.9:-1.75
  return [[x+.62*c-side*s,z+.62*s+side*c],[a-.62*c-side*s,b-.62*s+side*c]]
}
const xz=([x,,z]:Point):Plan=>[x,z]
const west:Plan[]=[[-7943,-589],[-7932.848,-587.045],...down('westUpper'),[-7969,-573],[-7967,-566],
  ...down('westUpper2'),[-7944,-572],...down('westLower'),[-7923,-577]]
const mall:Plan[]=[...down('Heikintori'),[-7962,-581],[-7962,-592],[-7949,-592],...west]
const square:Plan[]=[[-7958,-549],[-7958,-576],[-7940,-576],[-7940,-581],...mall]
const north:Plan[]=[[-7802,-625],[-7802,-595],[-7825,-595],...down('Tuulikki'),[-7853,-613],[-7935,-592],...west]
const east:Plan[]=[...down('eastLower'),[-7854,-600]]
const fromBay10:Plan[]=[[-7879,-548],...down('eastUpper'),[-7823,-562],[-7832,-596],[-7832,-603],...east]
const paths:Record<string,(Plan|number)[]>={
  A:west,B:[[-7949,-585.76],...down('Sammon'),[-7930,-581],...mall],
  C:north,D:[[-7852,-625],...north],E:square,F:[[-7952,-525],[-7952,-549],...square],
  G:[[-7843,-546],[-7844,-548],[-7875,-547.6],...fromBay10],
  H:[...upperHRoute.slice(1).map(xz),16,...lowerHRoute.slice(0,10).map(xz),...east],
  I:[[-7949,-518],[-7949,-526],[-7952,-526],[-7952,-549],...square],
}

test('Tapiola street, terminal and both ticket halls connect to the same island and back',{skip:!geometryDir},async()=>{
  const fixture=geometry(['-41_-3','-42_-3','-41_-4','-42_-4']),{data,ground}=fixture
  const scene=new Scene(),layers={bridges:new Group(),landmarks:new Group()}
  const doors=bindNativeStreetDoors(TAPIOLA_DOORS,TAPIOLA_GROUP.build('light',data.stations,{vuorikatuCover:false}))
  const h=doors.find(d=>d.label==='H')!,tapiola=helmakujaDeck(true)
  const tapiolaRoom=createTapiola(data.stations.find(isTapiolaH)!,'light',publicProfile,true)
  ground.tapiola=tapiola
  scene.add(layers.bridges,layers.landmarks,h.group)
  layers.bridges.add(tapiola.group)
  layers.landmarks.add(tapiolaRoom.group)
  assert.ok(attachTapiolaHStageOwner(h,scene,data,{ground,layers,tapiola,tapiolaRoom}))
  scene.updateMatrixWorld(true)
  for(const {threshold,label} of doors){
    const {point:[x,y,z],outward,halfWidth}=threshold,c=Math.cos(outward),s=Math.sin(outward)
    const limit=halfWidth-.22
    for(const d of [-limit,0,limit]){
      const ray=new Raycaster(new Vector3(x+d*c+.66*s,y+1.62,z+d*s-.66*c),new Vector3(-s,0,c),0,1.77)
      assert.equal(ray.intersectObject(scene,true).length,0,label+' blocked at '+d)
    }
  }
  const {waypoints:[westEnd,eastEnd],half}=tapiolaRoom.plan.rooms.find(r=>r.kind==='overlook')!
  const along=new Vector3(...eastEnd).sub(new Vector3(...westEnd))
  const across=new Vector3(along.z,0,-along.x).normalize()
  for(const [t,window] of [[.106,false],[.431,true],[.962,false]] as const){
    const eye=new Vector3(...westEnd).addScaledVector(along,t)
    eye.y+=1.62
    const ray=new Raycaster(eye,across,0,half+.15)
    const panel=ray.intersectObject(tapiolaRoom.group,true)[0]?.object
    assert.ok(panel instanceof Mesh&&!Array.isArray(panel.material))
    assert.equal(panel.material.transparent,window,'gallery glazing above the platform at '+t)
  }
  const atTurn=new Vector3(-7943,publicProfile.hall+1.62,-566)
  const underBank=new Raycaster(atTurn,new Vector3(-1,-.12,-.3).normalize(),0,9)
  assert.ok(underBank.intersectObject(tapiolaRoom.group,true).length,'gap under the west switchback')
  function clear(a:Vector3,b:Vector3,label:string){
    const delta=b.sub(a)
    const ray=new Raycaster(a,delta.clone().normalize(),0,delta.length())
    const hit=ray.intersectObject(scene,true)[0]
    assert.ok(!hit,label+' obstructed at '+hit?.point.toArray())
  }
  for(const {label,deck,steps} of approaches)for(const path of [deck,steps]){
    for(const lane of [.18,.5,.82])for(const height of [.54,1.76]){
      const at=(t:number)=>{
        const [x,z]=sample(path,t,lane)
        return new Vector3(x,path.y+path.rise*t+height,z)
      }
      clear(at(0),at(1),label+' street')
    }
  }
  for(const {id,low:[a,y,b],high:[x,top,z],lanes} of banks){
    const length=Math.hypot(x-a,z-b),c=(x-a)/length,s=(z-b)/length
    const width=bankWidth(lanes)/lanes
    const at=(d:number,offset:number):Point=>[a+d*c-s*offset,y+escalatorHeight(d,length,top-y),b+d*s+c*offset]
    for(let i=0;i<lanes;i++){
      const centre=(i+.5-lanes/2)*width
      const walker=at(length/2,centre)
      assert.ok(h.contact.obstructed(walker,at(length/2,centre+width/2)),id+' handrail')
      for(const side of [centre-.38,centre+.38]){
        assert.ok(!h.contact.obstructed(walker,at(length/2,side)),id+' tread')
        const eye=(d:number)=>{
          const [x,y,z]=at(d,side)
          return new Vector3(x,y+1.72,z)
        }
        for(const [u,v] of [[-.43,1.5],[1.5,length-1.5],[length-1.5,length+.43]])
          clear(eye(u),eye(v),id+' lane '+i)
      }
    }
  }
  for(const [key,t] of ground.tiles)ground.tiles.set(key,await h.fitTile!(t))
  const start=walkingRoom(fixture,doors,undefined,tapiolaRoom.obstacles)
  assert.deepEqual(doors.map(d=>d.label).sort(),Object.keys(paths))
  function walkPavement(label:string,street:Plan,turn:Plan,door:Plan){
    const p=ground.surface(...street)
    assert.ok(!p.blocked,label)
    for(const [x,z] of [turn,door,turn,street]){
      const n=Math.ceil(Math.hypot(x-p.x,z-p.z)/.06),dx=(x-p.x)/n,dz=(z-p.z)/n
      for(let i=0;i<n;i++){
        const y=p.y
        assert.ok(ground.move(p,dx,dz),label+' pavement')
        assert.ok(Math.abs(y-p.y)<.215,label+' pavement grade')
      }
    }
  }
  for(const {label,deck,steps,landing} of approaches){
    const {threshold}=doors.find(o=>o.label===label)!
    walkPavement(label,add(steps.start,steps.axis,steps.len+1.6),steps.start,approach(threshold,.2))
    for(const lane of [.225,.775]){
      const [x,z]=sample(landing,.65,lane),p=ground.surface(x,z)
      const ray=new Raycaster(new Vector3(x,p.y+.35,z),new Vector3(0,-1,0),0,.7)
      const tread=ray.intersectObject(scene,true)[0]
      assert.ok(tread&&Math.abs(tread.point.y-p.y)<.001,label+' landing contact')
      const street=add(sample(steps,1,lane),steps.axis,1.6)
      walkPavement(label,street,sample(steps,0,lane),sample(deck,.08,lane))
    }
  }
  const alternatives:Record<string,(Plan|number)[]>={
    A:[[-7943,-589],[-7946,-588],[-7946,-585],12,[-7946,-585],[-7946,-572],[-7946,-565],
      [-7923,-571.5],[-7923,-574.4],7,[-7923,-574.4],[-7923,-576.4],[-7921.6,-577]],
    G:[[-7843,-546],[-7844,-548],[-7847.36,-547.8],[-7847.92,-549.79],12,[-7847.92,-549.79],
      [-7848.47,-552.1],...lowerHRoute.slice(1,8).map(xz),[-7850.99,-590.27],[-7851.97,-594.02],7,
      [-7851.97,-594.02],[-7852.63,-596.55],[-7856,-597]],
    I:[[-7949,-518],[-7949,-525],[-7901,-541.3],[-7901,-557],[-7896,-557],...down('AINOA south'),
      [-7896,-534],[-7894,-534],[-7881.954,-548.333],...fromBay10],
  }
  for(const [i,door] of doors.entries())for(const path of [paths[door.label],alternatives[door.label]].filter(Boolean)){
    const {label}=door,offset=i%2?.24:-.19,w=start(door,offset,i%2?0:1)
    w.walk(path)
    assert.equal(w.person.y,-24,label)
    w.walk([...path].reverse())
    w.go(approach(door.threshold,1.6,offset))
    assert.deepEqual(w.crossings,['in '+label,'out '+label])
  }
  const bridge=doors.find(d=>d.label==='C')!
  for(const via of [
    [[-7782,-631],[-7782,-613],[-7786,-613]],
    [[-7786,-631],[-7786,-621],6,[-7786,-621],[-7786,-613]],
  ] as (Plan|number)[][]){
    const w=start(bridge,.31)
    const route:(Plan|number)[]=[[-7802,-628],[-7797,-631],...via,[-7812,-616]]
    w.walk(route)
    assert.equal(w.person.y,publicProfile.terminal)
    w.walk([...route].reverse())
    w.go(approach(bridge.threshold,1.6,.31))
    assert.deepEqual(w.crossings,['in C','out C'])
  }
  const transfer=start(h,.58,0),helma=upperHRoute.slice(1).map(xz)
  transfer.walk(helma)
  transfer.go(xz(hShaftWorld(-.46,0,.03)))
  transfer.lift(7)
  assert.equal(transfer.person.y,publicProfile.terminal)
  const toG:Plan[]=[...lowerHRoute.slice(1,3).map(xz),[-7842.8,-548.609],[-7844,-548.609],[-7843,-546]]
  transfer.walk(toG)
  transfer.walk([...toG].reverse())
  transfer.go(helma.at(-1)!)
  transfer.lift(7)
  assert.equal(transfer.person.y,h.threshold.point[1])
  transfer.walk([...helma].reverse())
  transfer.go(approach(h.threshold,1.6,.58))
  assert.deepEqual(transfer.crossings,['in H','out H'])
  for(const {cx,cz,levels:[top,bottom],upperSide,yaw,travel,name} of publicLifts){
    const station=(y:number,k:number):Point=>[cx+Math.sin(yaw)*k*upperSide,y,cz+Math.cos(yaw)*k*upperSide]
    const c=h.contact,wait=station(bottom,-1.85)
    const panel=(d:number):Point=>[cx+Math.cos(yaw)*d,top,cz-Math.sin(yaw)*d]
    assert.ok(c.obstructed(panel(1.34),panel(1.11)),name+' side cladding')
    assert.equal(c.interaction!(wait,true)?.handled,true,name)
    assert.equal(c.obstructed(wait,station(bottom,-1.13)),true,name)
    c.advanceSupport!(wait,travel+2)
    assert.equal(c.floor(wait,cx,cz),bottom,name)
    const rider=station(bottom,0)
    assert.equal(c.interaction!(rider,true)?.handled,true,name)
    for(let i=0;i<(travel+2)*60;i++){
      const y=c.advanceSupport!(rider,1/60)!
      assert.ok(y>=rider[1]&&y-rider[1]<.06,name)
      rider[1]=y
    }
    assert.equal(rider[1],top,name)
  }
  h.dispose();tapiola.dispose();tapiolaRoom.dispose()
})
