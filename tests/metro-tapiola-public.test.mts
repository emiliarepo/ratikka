import test from 'node:test'
import {localSurface} from '../web/town/ground/spatial.js'
import {plazaTile} from '../web/stations/metro/tapiola/plaza.js'
import assert from 'node:assert/strict'
import {finish,fitCuts,levelFaces} from '../web/stations/rail/ground-cuts.js'
import {DoubleSide,Group,Mesh,MeshBasicMaterial,Raycaster,Scene,Vector3} from 'three'
import {geometry,geometryDir,rideLift,walkingRoom,approach,type Ride} from './fixtures/metro-geometry.mjs'
import {TAPIOLA_GROUP,TAPIOLA_DOORS} from '../web/stations/metro/admission/native-tapiola.js'
import {bindNativeStreetDoors} from '../web/stations/metro/admission/native-activation.js'
import {add,sample,type Plan} from '../web/stations/parts/access/passage.js'
import {escalatorHeight} from '../web/stations/parts/escalator/index.js'
import {galleryCells} from '../web/stations/metro/tapiola/cells.js'
import {bankWidth,islandLift} from '../web/stations/metro/tapiola/layout.js'
import {publicWalk} from '../web/stations/metro/tapiola/public-walk.js'
import {createTapiola} from '../web/stations/metro/tapiola/index.js'
import {eastPassage,publicLifts,publicPlan,publicProfile} from '../web/stations/metro/tapiola/public-plan.js'
import {approaches,groundCuts} from '../web/stations/metro/tapiola/street.js'
import {hShaftWorld} from '../web/stations/metro/tapiola/h-shaft-optics.js'
import {helmakujaDeck} from '../web/stations/metro/tapiola/h-deck.js'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {tapiolaPlaces} from '../web/stations/metro/tapiola/scenery.js'
import {H_HALL_Y,H_PLATFORM_Y,H_POINT,isTapiolaH,upperHRoute,lowerHRoute} from '../web/stations/metro/tapiola/h-route.js'
import {attachTapiolaHStageOwner} from '../web/stations/metro/tapiola/h-native-factory.js'
import {stationFrame,type Point} from '../web/stations/parts/platforms/frame.js'

test('The two through lifts at A and the east lift face down the north aisle behind the first steps',()=>{
  const {platform,hall,terminal}=publicProfile
  const [helma,g]=publicLifts
  assert.equal(helma.yaw,g.yaw)
  assert.ok(Math.abs((helma.cx-g.cx)*Math.sin(helma.yaw)+(helma.cz-g.cz)*Math.cos(helma.yaw))<.001)
  const cars=publicLifts.filter(c=>c.levels[1]===platform)
  assert.equal(cars.length,3)
  for(const [id,count] of [['westLower',2],['eastLower',1]] as const){
    const {low:[a,,b],high:[x,,z]}=banks.find(r=>r.id===id)!
    const run=Math.hypot(x-a,z-b),c=(x-a)/run,s=(z-b)/run
    const bank=cars.filter(car=>Math.hypot(car.cx-a,car.cz-b)<12)
    assert.equal(bank.length,count,id)
    for(const car of bank){
      const offset=(car.cz-b)*c-(car.cx-a)*s
      assert.ok((id==='westLower'?offset:-offset)>bankWidth(3)/2+car.width,id+' north aisle')
      assert.ok((car.cx-a)*c+(car.cz-b)*s-car.depth>1.5,id+' clear approach')
      assert.ok(car.upperSide*(c*Math.sin(car.yaw)+s*Math.cos(car.yaw))>.999,id+' aligned')
      assert.deepEqual(car.stops.map(r=>r.y).sort((a,b)=>a-b),count===2?[platform,hall,terminal]:[platform,hall])
    }
  }
})

test('Every underground wall at Tapiola keeps a walker clear of its face',()=>{
  const {rooms,openings}=publicPlan(),{contact,dispose}=publicWalk()
  const walls=galleryCells(rooms,openings).boundary.filter(({a,b})=>a[1]<0&&Math.hypot(b[0]-a[0],b[2]-a[2])>1)
  assert.ok(walls.length>20)
  for(const {room,a,b} of walls){
    const length=Math.hypot(b[0]-a[0],b[2]-a[2]),u=(b[0]-a[0])/length,v=(b[2]-a[2])/length
    for(const t of [.2,.5,.8]){
      const at=(d:number):Point=>[a[0]+u*length*t-v*d,a[1],a[2]+v*length*t+u*d]
      assert.ok(contact.obstructed(at(.4),at(.1)),room.id+' '+at(0))
    }
  }
  dispose()
})

test('Tapiola lift headers have one exposed face and the west shaft frames meet',{skip:!geometryDir},()=>{
  const {data}=geometry([])
  const station=data.stations.find(isTapiolaH)!,frame=stationFrame(station)
  const room=createTapiola(station,'light',publicProfile,true),walk=publicWalk()
  const scene=new Scene()
  scene.add(room.group,walk.group)
  scene.updateMatrixWorld(true)
  const conflicts:string[]=[]
  for(const {cx,cz,yaw,name,stops} of publicLifts)for(const {y,side} of stops){
    const s=Math.sin(yaw),c=Math.cos(yaw)
    for(const u of [-.41,.17,.42])for(const h of [2.4,2.55,2.803]){
      const origin=new Vector3(cx+u*c+side*s*2,y+h,cz-u*s+side*c*2)
      const ray=new Raycaster(origin,new Vector3(-side*s,0,-side*c),0,.8)
      const hits=ray.intersectObject(scene,true)
      assert.ok(hits.length,name+' missing header at '+[y,u,h])
      if(hits[1]&&hits[1].distance-hits[0].distance<.001)conflicts.push(name+' '+[y,u,h])
    }
  }
  const [left,right]=islandLift.west
  for(let mm=-10;mm<=10;mm++){
    const z=(left+right)/2+mm/1000
    const eye=new Vector3(...frame.world([3,4.5,z])),end=new Vector3(...frame.world([islandLift.front,4.5,z]))
    const ray=new Raycaster(eye,end.clone().sub(eye).normalize(),0,eye.distanceTo(end))
    assert.ok(ray.intersectObject(room.group,true).length,'gap between west lift shafts at '+z)
  }
  walk.dispose()
  room.dispose()
  assert.deepEqual(conflicts,[])
})

const banks=publicPlan().banks
function down(name:string):Plan[]{
  const {low:[a,,b],high:[x,,z],lanes}=banks.find(v=>v.id===name)!
  const theta=Math.atan2(z-b,x-a),s=Math.sin(theta),c=Math.cos(theta),side=lanes===2?-.9:-1.75
  const level=name==='eastLower'||name==='westLower'?4.84:.62
  return [[x+.62*c-side*s,z+.62*s+side*c],[a-level*c-side*s,b-level*s+side*c]]
}
const xz=([x,,z]:Point):Plan=>[x,z]
const west:Plan[]=[[-7943,-589],[-7932.848,-587.045],...down('westUpper'),[-7969,-573],[-7967,-566],
  ...down('westUpper2'),[-7944,-572],...down('westLower'),[-7917.672,-577.073]]
const mall:Plan[]=[...down('Heikintori'),[-7962,-581],[-7962,-592],[-7949,-592],...west]
const square:Plan[]=[[-7958,-549],[-7958,-576],[-7940,-576],[-7940,-581],...mall]
const north:Plan[]=[[-7802,-625],[-7806,-604],[-7814,-595],[-7825,-595],...down('Tuulikki'),[-7853,-613],[-7935,-592],...west]
const east:Plan[]=[...down('eastLower'),[-7855.413,-595.814]]
const fromBay10:Plan[]=[[-7879,-548],...down('eastUpper'),[-7823,-562],[-7829.82,-596.74],[-7831.68,-601.779],...east]
const fromHelmakuja=[...upperHRoute.slice(1).map(xz),rideLift(H_POINT[1],H_HALL_Y),...lowerHRoute.slice(0,7).map(xz)]
const paths:Record<string,(Plan|number|Ride)[]>={
  A:west,B:[[-7949,-585.76],...down('Sammon'),[-7930,-581],...mall],
  C:north,D:[[-7852,-625],...north],E:square,F:[[-7952,-525],[-7952,-549],...square],
  G:[[-7843,-546],[-7844,-548],[-7875,-547.6],...fromBay10],
  H:[...fromHelmakuja,[-7829.82,-596.74],[-7831.68,-601.779],...east],
  I:[[-7947,-518],[-7947,-525],[-7952,-525],[-7952,-549],...square],
}

for(const hz of [15,60] as const)test(`Tapiola streets and both ticket halls connect to the island and back at ${hz} Hz`,{skip:!geometryDir},async()=>{
  const fixture=geometry(['-41_-3','-42_-3','-41_-4','-42_-4']),{data,ground}=fixture
  const scene=new Scene(),layers={bridges:new Group(),landmarks:new Group()}
  const doors=bindNativeStreetDoors(TAPIOLA_DOORS,TAPIOLA_GROUP.build('light',data.stations,{vuorikatuCover:false}))
  const h=doors.find(d=>d.label==='H')!,tapiola=helmakujaDeck(true)
  const tapiolaRoom=createTapiola(data.stations.find(isTapiolaH)!,'light',publicProfile,true)
  ground.tapiola=tapiola
  scene.add(layers.bridges,layers.landmarks,h.group)
  layers.bridges.add(tapiola.group)
  layers.landmarks.add(tapiolaRoom.group)
  tapiolaPlaces.set(ground,{deck:tapiola,room:tapiolaRoom})
  assert.ok(attachTapiolaHStageOwner(h,new StreetPortals(doors,new Set([h.station]),new Set(doors.map(d=>d.surfaceKey))),scene,data,{ground,layers}))
  scene.updateMatrixWorld(true)
  tapiolaRoom.updateStreet({x:0,y:30,z:0},43200,new Map())
  assert.ok(!tapiolaRoom.group.visible&&!h.group.visible,'unloaded station')
  for(const eye of [{x:-7963,y:29,z:-486},{x:-8040,y:23,z:-520},{x:-7963,y:23,z:-487}]){
    tapiolaRoom.updateStreet(eye,43200,ground.tiles)
    assert.ok(tapiolaRoom.group.visible&&h.group.visible,'the room must stay with the street furniture at '+JSON.stringify(eye))
  }
  // Sample off the triangulation diagonals so a shared edge is not a second hit.
  for(const [x,z] of [[-7956.2,-518.23],[-7956.2,-525.23],[-7951.8,-520.17],[-7967.3,-549.24]]){
    const hits=new Raycaster(new Vector3(x,16,z),new Vector3(0,-1,0),0,5).intersectObject(tapiolaRoom.group,true)
    assert.ok(hits[0]?.point.y>11.7,'missing outer roof at '+[x,z])
    assert.equal(hits.filter(h=>Math.abs(h.point.y-hits[0].point.y)<.001).length,1,'coplanar roof at '+[x,z])
  }
  const screens=h.departureScreens??[]
  assert.equal(screens.filter(s=>s.amber).length,2)
  const buses=screens.filter(s=>s.connections)
  assert.equal(buses.filter(s=>s.wall).length,1)
  const pair=buses.filter(s=>!s.wall)
  assert.equal(pair.length,2)
  assert.deepEqual(pair.map(b=>b.connections?.[0][2]),['Laituri 1 · Plattform 1','Laituri 11 · Plattform 11'])
  for(const {at:[x,y,z],width,bearing,wall} of screens){
    const c=Math.cos(bearing),s=Math.sin(bearing)
    for(const k of wall?[1]:[-1,1]){
      const eye=new Vector3(x-s*k*2.85,publicProfile.hall+1.62,z+c*k*2.85)
      for(const d of [-.42,0,.42]){
        const to=new Vector3(x+c*d*width-s*k*.17,y+width*.28,z+s*d*width+c*k*.17).sub(eye)
        const ray=new Raycaster(eye,to.clone().normalize(),0,to.length())
        assert.equal(ray.intersectObject(scene,true).length,0,'obscured departure board at '+[x,z,d])
      }
    }
  }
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
  const fire=eastPassage(tapiolaRoom.plan.rooms)
  for(const d of [-2.57,-1.55,-.58,0,.58,1.55,2.57]){
    const eye=new Vector3(...fire.at(d,1.62,1.54))
    const ray=new Raycaster(eye,new Vector3(-fire.axis[0],0,-fire.axis[1]),0,3.08)
    assert.equal(ray.intersectObject(tapiolaRoom.group,true).length>0,d===0||Math.abs(d)>2,'fire door at '+d)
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
      if(y===publicProfile.hall){
        const above=(d:number)=>new Vector3(...at(d,centre)).add(new Vector3(0,2.22,0))
        clear(above(1.5),above(length-1.5),id+' clearance above lane '+i)
      }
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
  const start=walkingRoom(fixture,doors,undefined,tapiolaRoom.obstacles,hz)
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
  const northAisle:Plan[]=[[-7852,-625],[-7863,-614],[-7890,-604],[-7910,-590]]
  const toSouth:Plan[]=[...northAisle,[-7898,-572],[-7896,-558]]
  for(let i=1;i<toSouth.length;i++){
    const [x,z]=toSouth[i-1],[a,b]=toSouth[i],length=Math.hypot(a-x,b-z)
    for(const lane of [-1.6,0,1.6]){
      const at=(u:number,v:number)=>new Vector3(u+(b-z)*lane/length,h.threshold.point[1]+1.62,v-(a-x)*lane/length)
      clear(at(x,z),at(a,b),'AINOA aisle '+i+' lane '+lane)
    }
  }
  const southBank:Plan[]=[...down('AINOA south'),[-7896,-534],[-7894,-534],[-7881.954,-548.333],...fromBay10]
  const eastLift:(Plan|number|Ride)[]=[[-7829.82,-596.74],[-7832.46,-606.48],[-7842.06,-603.807],
    [-7845.415,-602.881],7,[-7845.415,-602.881],[-7850.731,-601.412],[-7855.551,-600.081]]
  const alternatives:Record<string,(Plan|number|Ride)[]>={
    A:[[-7943,-589],[-7935.839,-582.783],[-7935.773,-576.504],[-7932.805,-577.324],rideLift(publicProfile.terminal,H_PLATFORM_Y),
      [-7932.805,-577.324],[-7927.481,-578.794],[-7921.87,-581.018]],
    G:[[-7843,-546],[-7844,-548],[-7847.36,-547.8],[-7847.92,-549.79],12,[-7847.92,-549.79],
      [-7848.47,-552.1],...lowerHRoute.slice(1,7).map(xz),...eastLift],
    H:[...fromHelmakuja,...eastLift],
    C:[[-7802,-625],...toSouth,...southBank],
    D:[...northAisle,[-7930,-581],...mall],
    I:[[-7947,-518],[-7947,-525],[-7908,-540],[-7896,-558],...southBank],
  }
  for(const [i,door] of doors.entries())for(const path of [paths[door.label],alternatives[door.label]].filter(Boolean)){
    const {label}=door,offset=i%2?.24:-.19,w=start(door,offset,i%2?0:1)
    w.walk(path)
    assert.equal(w.person.y,-24,label)
    w.walk([...path].reverse())
    w.go(approach(door.threshold,1.6,offset))
    assert.deepEqual(w.crossings,['in '+label,'out '+label])
  }
  for(const offset of [-.54,.48]){
    const acrossHall=start(h,offset,offset<0?0:1)
    const at=(t:number,u:number):Plan=>{
      const p=new Vector3(...westEnd).addScaledVector(along,t).addScaledVector(across,u)
      return [p.x,p.z]
    }
    const d=offset*2
    const eastSide=[...fromHelmakuja,xz(fire.at(d,0,2.4)),xz(fire.at(d,0,-1.2)),
      at(1.026,offset),at(.98,offset),at(.51,offset)]
    const westSide=[at(.02,offset),at(0,offset),at(0,8.54),[-7944,-572] as Plan,...down('westLower')]
    acrossHall.walk(eastSide)
    assert.equal(acrossHall.person.y,publicProfile.hall)
    acrossHall.resume()
    acrossHall.walk(westSide)
    assert.equal(acrossHall.person.y,publicProfile.platform)
    acrossHall.walk([...westSide].reverse())
    acrossHall.walk([...eastSide].reverse())
    acrossHall.go(approach(h.threshold,1.6,offset))
    assert.deepEqual(acrossHall.crossings,['in H','out H'])
  }
  const entranceA=doors.find(d=>d.label==='A')!
  for(const car of publicLifts.filter(c=>c.intermediate?.upperSide)){
    const {cx,cz,yaw}=car,s=Math.sin(yaw),c=Math.cos(yaw)
    const at=(d:number,offset=0):Plan=>[cx+d*s+offset*c,cz+d*c-offset*s]
    const w=start(entranceA,.36,0)
    const fromA:Plan[]=[[-7943,-589],[-7935.839,-582.783],at(3.1)]
    w.walk([...fromA,at(0,-.4),16,at(0,-.4),at(3.1)])
    assert.equal(w.person.y,publicProfile.hall)
    const hall:Plan[]=[[-7942.827,-575.914],[-7941.354,-570.563],[-7946.686,-569.06]]
    w.walk(hall)
    w.resume()
    w.walk([...hall].reverse())
    w.walk([at(3.1),at(0,-.4),16,at(0,-.4),at(-4.2),[-7921.87,-581.018]])
    assert.equal(w.person.y,publicProfile.platform)
    w.resume()
    w.walk([at(-4.2),at(0),16,at(0),...[...fromA].reverse()])
    assert.equal(w.person.y,publicProfile.terminal)
    w.go(approach(entranceA.threshold,1.6,.36))
    assert.deepEqual(w.crossings,['in A','out A'])
  }
  const block=ground.tiles.get('-41_-4')!
  const shell=block.buildings.find(o=>o.id==='bw537343831')!.renderTri!
  const vertex=(i:number)=>new Vector3(block.x+96+shell[i]*.01,shell[i+1]*.01,block.z+96+shell[i+2]*.01)
  for(const height of [2.62,5.5]){
    const ray=new Raycaster(new Vector3(-7786,height,-613),new Vector3(0,0,-1)).ray
    let blocked=false
    for(let i=0;i<shell.length;i+=9){
      const hit=ray.intersectTriangle(vertex(i),vertex(i+3),vertex(i+6),false,new Vector3())
      if(hit&&hit.z>-621)blocked=true
    }
    assert.equal(blocked,height>5,'bay 7 lift approach and facade above it')
  }
  const bridge=doors.find(d=>d.label==='C')!
  for(const via of [
    [[-7782,-631],[-7782,-613],[-7786,-613]],
    [[-7786,-631],[-7786,-621],6,[-7786,-621],[-7786,-613]],
  ] as (Plan|number|Ride)[][]){
    const w=start(bridge,.31)
    const route:(Plan|number|Ride)[]=[[-7802,-628],[-7797,-631],...via,[-7812,-616]]
    w.walk(route)
    assert.equal(w.person.y,publicProfile.terminal)
    w.walk([...route].reverse())
    w.go(approach(bridge.threshold,1.6,.31))
    assert.deepEqual(w.crossings,['in C','out C'])
  }
  const transfer=start(h,.58,0),helma=upperHRoute.slice(1).map(xz)
  transfer.walk(helma)
  transfer.go(xz(hShaftWorld(-.46,0,.03)))
  transfer.walk([rideLift(H_POINT[1],publicProfile.terminal)])
  assert.equal(transfer.person.y,publicProfile.terminal)
  const toG:Plan[]=[...lowerHRoute.slice(1,3).map(xz),[-7842.8,-548.609],[-7844,-548.609],[-7843,-546]]
  transfer.walk(toG)
  transfer.walk([...toG].reverse())
  transfer.go(helma.at(-1)!)
  transfer.walk([rideLift(H_POINT[1],publicProfile.terminal)])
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
    for(let i=0;i<(travel+5)*60;i++){
      const y=c.advanceSupport!(rider,1/60)!
      assert.ok(y>=rider[1]&&y-rider[1]<.06,name)
      rider[1]=y
    }
    assert.equal(rider[1],top,name)
  }
  h.dispose();tapiola.dispose();tapiolaRoom.dispose()
})

test('AINOA shopfront blocks the lower footprint but preserves the sloping stair approach',{skip:!geometryDir},()=>{
  const {ground}=geometry(['-42_-3'])
  const original=ground.tiles.get('-42_-3')!,tile=plazaTile(original)
  const before=localSurface(original,-7964,-510)
  assert.equal(before.id,0)
  assert.deepEqual(localSurface(tile,-7964,-510),{...before,id:10,blocked:false})
  assert.equal(localSurface(tile,-7956,-518).blocked,true)
  assert.equal(localSurface(tile,-7956,-515).blocked,false)
  assert.deepEqual(localSurface(tile,-7952,-489),localSurface(original,-7952,-489))
})

test('the street near G stays above the buried escalator, with clearance at its head',()=>{
  const cut=(x:number,y:number,z:number)=>groundCuts.some(({p,s,r,above,below})=>{
    const a=(x-p.x)*p.tx+(z-p.z)*p.tz,b=(z-p.z)*p.tx-(x-p.x)*p.tz
    return a>s[0]&&a<s[1]&&b>r[0]&&b<r[1]&&y>(above??-Infinity)&&y<(below??Infinity)
  })
  assert.ok(!cut(-7836,2,-561))
  assert.ok(cut(-7875,2,-550.2))
})

test('the fitted street leaves the linings of long escalator tunnels clear',{skip:!geometryDir},()=>{
  const {data,ground}=geometry(['-41_-3','-42_-3','-42_-4'])
  const room=createTapiola(data.stations.find(isTapiolaH)!,'light',publicProfile,true)
  const [door]=bindNativeStreetDoors(TAPIOLA_DOORS,TAPIOLA_GROUP.build('light',data.stations,{vuorikatuCover:false}))
  const faces=[room.group,door.group].map(g=>finish(levelFaces(g,groundCuts)))
  const material=new MeshBasicMaterial({side:DoubleSide})
  const fills=[...ground.tiles.values()].map(tile=>new Mesh(finish(fitCuts(groundCuts,faces,tile)).floor.geometry(),material))
  const conflicts=new Set<string>()
  for(const {id,low:[x,y,z],high:[a,h,b],lanes} of banks){
    if(y>=0)continue
    const run=Math.hypot(a-x,b-z),tx=(a-x)/run,tz=(b-z)/run,half=bankWidth(lanes)/2+.065
    for(let d=.1;d<run-.1;d+=.05){
      const floor=y+escalatorHeight(d,run,h-y)
      if(floor+3.47<0)continue
      for(const side of [-1,1]){
        const edge=side*(half-.01)
        const bottom=new Vector3(x+d*tx-edge*tz,floor,z+d*tz+edge*tx)
        const vertical=new Raycaster(bottom,new Vector3(0,1,0),.15,3.4)
        if(vertical.intersectObjects(fills).length)conflicts.add(id+' cap '+side)
      }
      for(const side of [-1,1])for(const height of [.5,1.5,2.8,3.2]){
        const eye=new Vector3(x+d*tx,floor+height,z+d*tz)
        const ray=new Raycaster(eye,new Vector3(-side*tz,0,side*tx),half-.5,half-.001)
        if(ray.intersectObjects(fills).length)conflicts.add(id+' side '+side)
      }
    }
  }
  for(const fill of fills)fill.geometry.dispose()
  material.dispose()
  room.dispose()
  door.dispose()
  assert.deepEqual([...conflicts],[])
})
