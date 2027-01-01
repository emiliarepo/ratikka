import './fixtures/quick-rays.mjs'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import type {Point} from '../web/render/mesh.js'
import type {Lamp} from '../web/render/optics/lamps.js'
import {centralHall} from '../web/stations/rail/central-hall.js'
import {surfaceWater} from '../web/render/materials.js'
import {SHAPE} from '../web/town/adverts/wide-show.js'
import {createAsema} from '../web/town/landmarks/asema/index.js'
import {doorBays,porch,railFrontage} from '../web/town/landmarks/asema/hall-frontage.js'
import {dining,diningTop,hallFloor as F,doors,dryHalls,floorHeight,hallFloorAt,hallLocal,hallWorld,lobbies,lobby,onStall,outdoors,rooms,roomToWalk,screens,sheltered,stalls,well,westWays} from '../web/town/landmarks/asema/hall-plan.js'
import {inGate,overUnderpass,underpassWay,wing,wingDoors,wingFloor,wingGaps} from '../web/town/landmarks/asema/wing-plan.js'
import {eastTables,westTables} from '../web/town/landmarks/asema/dining-plan.js'
import {asemaJRailSocket} from '../web/stations/metro/central/asematunneli-east.js'
import {railwayHallFrame,railwayWell} from '../web/stations/metro/central/railway-hall-j.js'

const gradient={addColorStop(){}},nothing=()=>{}
const context=new Proxy<Record<string,unknown>>({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,measureText:()=>({width:1})},{get:(own,key)=>own[String(key)]??nothing})
function withHall(run:(hall:ReturnType<typeof centralHall>,root:Group,lamps:Lamp[])=>void){
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  const root=new Group(),lamps:Lamp[]=[],hall=centralHall(root,new MeshBasicMaterial(),lamps,{})
  try{run(hall,root,lamps)}finally{hall.dispose();Reflect.deleteProperty(globalThis,'document')}
}
type Spot=readonly [u:number,v:number]
/** Walk straight from place to place, as a player does. */
function walk(hall:ReturnType<typeof centralHall>,places:readonly Spot[],start:number,hz:number){
  let {x,z}=hallWorld(...places[0]),y=start
  for(const place of places.slice(1)){
    const to=hallWorld(...place)
    for(let i=0;Math.hypot(to.x-x,to.z-z)>.02;i++){
      const d=Math.hypot(to.x-x,to.z-z),step=Math.min(d,1.4/hz)
      const nx=x+(to.x-x)*step/d,nz=z+(to.z-z)*step/d,next=hall.contact([x,y,z],nx,nz)
      const {u,v}=hallLocal(nx,nz)
      assert.ok(typeof next==='number',`stopped at ${u.toFixed(2)} ${v.toFixed(2)} on the way to ${place.join(' ')}`)
      assert.ok(Math.abs(next-y)<.2)
      x=nx;z=nz;y=next
    }
  }
  return y
}
const main=doors.filter(d=>d.along==='v')
const across=(gate:number,side:number):Spot[]=>[[-47.5,-17],[-47.5,-44.5],[lobbies[gate]+side,-46.8],[lobbies[gate]+side,-59.2]]

for(const hz of [15,60])test(`every main door leads through the halls to every lobby and back at ${hz} Hz`,()=>withHall(hall=>{
  for(const {at} of main)for(const gate of [0,1,2])for(const side of [-2.4,2.4]){
    // The stairs to the Metro open behind the doors. People go round them on the side of their door.
    const round=at<-47.5?-52.2:-42.8
    const way:Spot[]=[[at,.4],[at,-3.4],[round,-4.6],[round,-15],...across(gate,side)]
    assert.equal(walk(hall,way,4.15,hz),4.15)
    assert.equal(walk(hall,[...way].reverse(),4.15,hz),4.15)
  }
}))

test('the doors to Asema-aukio and Rautatientori lead to the trains as well',()=>withHall(hall=>{
  for(const door of doors.filter(d=>/^(west|east)-/.test(d.id))){
    const west=door.from<-50,far=west?-96:-1,v=west?westWays[1]:-45
    const way:Spot[]=[[door.outside+(west?-.6:.6),door.at],[far,door.at],...(west?[[-92.5,-45]]:[]) as Spot[],[west?-84:-10,v],[west?-79:-14.5,v],...(west?[[-66.2,-46.1]]:[[-16.5,-48.2],[-29.2,-48.2]]) as Spot[],[west?-66.2:-29.2,-59.2]]
    assert.equal(walk(hall,way,door.floor,15),4.15)
    assert.equal(walk(hall,[...way].reverse(),4.15,60),door.floor)
  }
}))

const spine=(wing.south.u0+wing.south.u1)/2
for(const hz of [15,60])test(`the west wing leads from the long hall to each of its rooms and doors at ${hz} Hz`,()=>withHall(hall=>{
  const start:Spot[]=[[-79,westWays[0]],[-86,westWays[0]],[spine,westWays[0]]]
  const there=(...way:Spot[])=>{
    const all=[...start,...way],end=walk(hall,all,4.15,hz)
    assert.equal(walk(hall,[...all].reverse(),end,hz),4.15)
    return end
  }
  // Rooms off the hallway, each through its own opening.
  for(const [at,u] of [[-94,-96.4],[-82.4,-96.4],[-112.1,-98.4],[-147.3,-96.6],[-86.4,-88.9],[-97.3,-89.2],[-103.2,-89],[-136,-89]])
    assert.equal(there([spine,at],[u,at]),wingFloor)
  assert.equal(there([spine,-112.1],[-98.4,-112.1],[-98.4,-103.2]),wingFloor)
  // Out through the gateway to the square, and back in from the platforms.
  assert.equal(there([spine,-70.6],[-103,-70.6]),wingFloor)
  assert.equal(there([spine,-70.6],[-83,-70.6]),wingFloor)
  for(const d of wingDoors){
    const inside=d.from+Math.sign(d.from-d.to)*.6,north=d.at<-166
    const way:Spot[]=north?[[spine,-168.2],...d.at<-170?[[d.from<-95?-99.6:-92.1,-168.2],[d.from<-95?-99.6:-92.1,d.at]] as Spot[]:[],[inside,d.at]]:[[spine,-115.4],[-93.6,-115.4],[-93.6,d.at],[inside,d.at]]
    assert.equal(there(...way,[d.outside,d.at]),d.floor,d.id)
  }
  // The restaurants beside the entrance hall.
  for(const u of [-63,-32.2])assert.equal(walk(hall,[[-47.5,-20],[u,-20]],4.15,hz),4.15)
}))

test('nothing stands in a doorway of the west wing, and the stairs to the underpass stay open',()=>withHall(hall=>{
  for(const g of wingGaps)for(const side of [-.6,0,.6])for(const along of [g.from,(g.from+g.to)/2,g.to]){
    const [u,v]=g.along==='v'?[g.at+side*g.half,along]:[along,g.at+side*g.half],{x,z}=hallWorld(u,v)
    assert.ok(roomToWalk(u,v),`no way at ${u.toFixed(2)} ${v.toFixed(2)}`)
    assert.equal(hall.surface(x,z,floorHeight(u,v))?.blocked,false,`something stands at ${u.toFixed(2)} ${v.toFixed(2)}`)
  }
  // The underpass takes people over at the head of its stairs.
  const {u0,u1,v1}=underpassWay,from=hallWorld((u0+u1)/2,v1+.2),to=hallWorld((u0+u1)/2,v1-.1)
  assert.ok(overUnderpass((u0+u1)/2,v1-.1))
  assert.equal(hall.contact([from.x,floorHeight(-95,v1+.2),from.z],to.x,to.z),undefined)
  // The gateway is part of the street, and everything beside it is indoors.
  assert.ok(inGate(-90,-70.6)&&outdoors(-90,-70.6)&&!outdoors(spine,-66)&&!outdoors(spine,-90))
}))

test('nobody walks through walls, kiosks or shut doors, or into the stairwell',()=>withHall(hall=>{
  const stops=(from:Spot,to:Spot)=>{
    const a=hallWorld(...from),b=hallWorld(...to)
    return hall.contact([a.x,floorHeight(...from),a.z],b.x,b.z)===false
  }
  assert.ok(stops([-47.5,-14.4],[-47.5,-13.6]),'the stairs belong to the Metro')
  assert.ok(stops([-51.5,-10],[-51.2,-10]),'the parapet of the stairs')
  assert.ok(stops([-57.6,-12],[-58.1,-12])&&stops([-57.6,-23],[-58.1,-23]),'the wall beside the restaurant')
  assert.ok(stops([-81.9,-48],[-82.3,-48]),'the wall between two doorways of the west end')
  assert.ok(stops([-70,-52],[-70,-52.7]),'the shops are only looked at')
  assert.ok(stops([-47.8,-2.1],[-47.8,-1.6]),'a shut leaf between the main doors')
  assert.ok(stops([-48.5,-2.4],[-48.8,-2.4]),'the edge of a leaf that stands open')
  for(const {u0,u1,v0,v1,kind} of stalls)assert.ok(stops([(u0+u1)/2,v0-.35],[(u0+u1)/2,v0+.1])||stops([(u0+u1)/2,v1+.35],[(u0+u1)/2,v1-.1])||stops([u0-.35,(v0+v1)/2],[u0+.1,(v0+v1)/2])||stops([u1+.35,(v0+v1)/2],[u1-.1,(v0+v1)/2]),kind+' at '+u0)
  for(const u of lobbies)assert.ok(stops([u,-51.9],[u,lobby.back-.35]),'the fixed glass')
}))

test('the plan keeps ways, kiosks and the stairs apart',()=>{
  for(const s of stalls){
    for(const [u,v] of [[s.u0,s.v0],[s.u1,s.v0],[s.u0,s.v1],[s.u1,s.v1]])
      assert.ok(!outdoors(u,v)&&(u<well.u0||u>well.u1||v<well.v0),s.kind+' stands in the hall')
    assert.ok(onStall((s.u0+s.u1)/2,(s.v0+s.v1)/2))
  }
  assert.equal(hallFloorAt(-46,-10),undefined)
  // Photographs show the stairs on the axis of the hall, with room for people between them and the doors.
  assert.ok(Math.abs((well.u0+well.u1)/2-(rooms.entrance.u0+rooms.entrance.u1)/2)<.01)
  assert.ok(rooms.entrance.v1-well.v1>5.5)
  const {world}=railwayHallFrame(asemaJRailSocket)
  for(const [s,d,u,v] of [[railwayWell.head,-railwayWell.halfWidth,well.u0,well.v0],[railwayWell.rim,railwayWell.halfWidth,well.u1,well.v1]]){
    const [x,,z]=world([s,0,d]),at=hallLocal(x,z)
    assert.ok(Math.hypot(at.u-u,at.v-v)<.08,'the stairs of the Metro fit the opening in the floor')
  }
  for(const s of screens)assert.ok(s.y-s.height/2>7.8,'the screens hang over the doors')
})

test('no wall of the west wing has the paint of another room in its own plane',()=>withHall((hall,root)=>{
  hall.contact([-250,4.15,-125],-250,-125.1)
  const inWing=hallWorld(spine,-90)
  assert.ok(hall.surface(inWing.x,inWing.z,wingFloor))
  root.updateMatrixWorld(true)
  let seen=0
  for(const g of wingGaps)for(const k of [.13,.31,.52,.74,.89])for(const side of [-1,1])for(const h of [1.23,2.31]){
    const along=g.from+(g.to-g.from)*k,[u,v]=g.along==='v'?[g.at,along]:[along,g.at],[u1,v1]=g.along==='v'?[g.at+side,along]:[along,g.at+side]
    const a=hallWorld(u,v),b=hallWorld(u1,v1),y=floorHeight(u,v)+h
    const walls=new Raycaster(new Vector3(a.x,y,a.z),new Vector3(b.x-a.x,0,b.z-a.z).normalize(),0,g.half+.4).intersectObject(root,true).filter(h=>(h.object as Mesh).geometry.attributes.uv)
    // Triangles of one sheet may share an edge there. Two sheets have different corners.
    const planes=new Set(walls.filter(h=>h.distance<walls[0].distance+.002).map(h=>h.faceIndex===undefined?0:Math.floor(h.faceIndex!/2)))
    seen+=planes.size
    assert.ok(planes.size<2,`two walls in one plane at ${u1.toFixed(2)} ${v1.toFixed(2)}, ${h} m up`)
  }
  assert.ok(seen>40,`${seen} walls met`)
}))

test('the roof of the west wing goes on through every doorway',()=>{
  for(let v=-45;v>-181;v-=.05){const {x,z}=hallWorld(spine,v);assert.ok(sheltered(x,z,5.8),`open at ${v.toFixed(2)}`)}
  for(const g of wingGaps){const [u,v]=g.along==='v'?[g.at,(g.from+g.to)/2]:[(g.from+g.to)/2,g.at],{x,z}=hallWorld(u,v);assert.ok(sheltered(x,z,5.8))}
})

test('rain stops at the doors',()=>{
  const dry=(u:number,v:number,y=6)=>{const {x,z}=hallWorld(u,v);return sheltered(x,z,y)}
  assert.ok(dry(-47,-20)&&dry(-47,-20,21)&&dry(-100,-45)&&dry(3,-45)&&dry(-63.8,-55))
  assert.ok(!dry(-47,1)&&!dry(-105.5,-45)&&!dry(7,-45)&&!dry(-63.8,-60)&&!dry(-47,-20,30))
  for(const {u0,u1,v0,v1} of dryHalls.boxes)for(const {along,at,outside} of doors){
    const u=along==='u'?outside:at,v=along==='u'?at:outside+1
    assert.ok(u<u0||u>u1||v<v0||v>v1,'it rains outside every door')
  }
})

test('the mirror follows the level hall floor and never draws that floor into itself',()=>withHall((hall,root)=>{
  const at=(u:number,v:number,y=5.8)=>({...hallWorld(u,v),y})
  const eye=at(-47,-46)
  assert.equal(hall.polishedHall(eye),null)
  hall.update(eye,43200,0)
  const room=hall.polishedHall(eye)
  assert.ok(room)
  assert.equal(room.floor,floorHeight(-47))
  const floor=root.getObjectByName('Asemahallien lattia'),windows=root.getObjectByName('Asemahallien ikkunat')
  assert.ok(floor&&windows)
  assert.ok(room.objects.includes(windows)&&!room.objects.includes(floor))
  assert.equal(hall.polishedHall(at(-47,-32))?.objects,room.objects)
  // Nor does any other floor that shows the mirror come into it, as the card refuses such a pass.
  const mirrored=new Set<string>()
  for(const one of room.objects)one.traverse(({name})=>mirrored.add(name))
  assert.ok(mirrored.has('Ravintoloiden kalusteet'))
  for(const name of ['Asemahallien lattia','Asemahallien märkä lattia','Asemahallien pesty lattia','Ravintoloiden lattia'])assert.ok(root.getObjectByName(name)&&!mirrored.has(name),name)
  for(const outside of [at(-47,3),at(-47,-46,2),at(-47,-46,25),at(0,-46)])
    assert.equal(hall.polishedHall(outside),null)
  // The west end lies lower, and its floor mirrors at its own height.
  assert.ok(Math.abs((hall.polishedHall(at(-99,-46))?.floor??0)-floorHeight(-99))<1e-6)
  hall.update(at(400,200),43200,0)
  assert.equal(hall.polishedHall(eye),null)
}))

test('boards that warn of a wet floor stand inside the doors only while it rains, and stop people then',()=>withHall((hall,root)=>{
  const at=hallWorld(-101.5,-44.85),board=()=>hall.surface(at.x,at.z,floorHeight(-101.5))
  try{
    for(const [rain,stands] of [[0,false],[1,true],[0,false]] as const){
      surfaceWater.value=rain
      hall.update(at,43200,0)
      assert.equal(root.getObjectByName('Märän lattian kyltit')?.visible,stands)
      assert.equal(board()?.blocked,stands)
    }
  }finally{surfaceWater.value=0}
}))

test('the floor sees a smooth plaster vault up to its raised bands',()=>withHall((hall,root)=>{
  hall.update(hallWorld(-47,-30),43200,0)
  const vault=root.getObjectByName('Asemahallin holvi')
  assert.ok(vault instanceof Mesh)
  const {normal,position}=vault.geometry.attributes
  const byCorner=new Map<string,Vector3>()
  for(let i=0;i<position.count;i++){
    const corner=new Vector3().fromBufferAttribute(position,i).toArray().join(',')
    const n=new Vector3().fromBufferAttribute(normal,i)
    assert.ok(Math.abs(n.length()-1)<.001)
    const previous=byCorner.get(corner)
    if(previous)assert.ok(n.dot(previous)>.9999)
    byCorner.set(corner,n)
  }
  assert.ok(byCorner.size<position.count)
}))

test('the drawn halls leave every way open to the eye and close the rest',()=>withHall((hall,root,lamps)=>{
  const asema=createAsema(true),all=new Group()
  hall.contact([-250,4.15,-125],-250,-125.1)
  const inWing=hallWorld(spine,-90)
  assert.ok(hall.surface(inWing.x,inWing.z,wingFloor))
  all.add(root,asema.group)
  all.updateMatrixWorld(true)
  const clear=(from:Spot,to:Spot,y=5.75)=>{
    const a=hallWorld(...from),b=hallWorld(...to),start=new Vector3(a.x,y,a.z),way=new Vector3(b.x,y,b.z).sub(start)
    return new Raycaster(start,way.clone().normalize(),0,way.length()).intersectObject(all,true).filter(h=>h.object.visible)
  }
  const name=(h:ReturnType<typeof clear>)=>h[0]&&`${h[0].object.name} at ${JSON.stringify(hallLocal(h[0].point.x,h[0].point.z))}`
  try{
    for(const {at} of main)assert.equal(name(clear([at,1.5],[at,-7.4],6.2)),undefined,'main door')
    // The five pairs are alike and stand in one row. The street shows through their panes too.
    assert.equal(doorBays.length,5)
    for(const [i,u] of doorBays.entries())for(const s of [-1,1]){
      const pane=u+s*railFrontage.leafHalf/2
      assert.equal(name(clear([pane,1.5],[pane,-7.4],6.595)),undefined,'pane of pair '+i)
      if(i%2===0)assert.ok(clear([pane+.4,1.5],[pane+.4,-7.4],6.595).length,'wood of pair '+i)
    }
    assert.equal(name(clear([-47.5,-3],[-47.5,-51.5],6.2)),undefined,'entrance hall to long hall')
    for(const u of lobbies)for(const s of [-2.4,2.4])assert.equal(name(clear([u+s,-50],[u+s,-61])),undefined,'lobby')
    assert.equal(name(clear([-80,-45],[-15,-45])),undefined,'along the long hall')
    for(const d of doors.filter(d=>/^(west|east)-/.test(d.id)))assert.equal(name(clear([d.outside*1.02,d.at],[d.from<-50?-90:-3,d.at])),undefined,d.id)
    assert.equal(name(clear([-47.5,-20],[-61.8,-20])),undefined,'west restaurant')
    assert.equal(name(clear([-47.5,-20],[-33.2,-20])),undefined,'east restaurant')
    // The hallway of the west wing lies open from the long hall to its north end, and so do its street doors.
    assert.equal(name(clear([-92.68,-46],[-92.68,-168.5])),undefined,'west wing')
    for(const d of wingDoors)assert.equal(name(clear([d.to,d.at],[d.from+Math.sign(d.from-d.to)*2,d.at])),undefined,d.id)
    // A roof, so that no sky shows from any place indoors.
    for(let u=-103.03;u<5;u+=.9)for(let v=u< -82?-181.2:-58;v<-2;v+=.9){
      if(hallFloorAt(u,v)===undefined||outdoors(u,v))continue
      const {x,z}=hallWorld(u,v)
      assert.ok(new Raycaster(new Vector3(x,5.8,z),new Vector3(0,1,0),0,30).intersectObject(root,true).length,`open to the sky at ${u.toFixed(1)} ${v.toFixed(1)}`)
      assert.ok(new Raycaster(new Vector3(x,5,z),new Vector3(0,-1,0),0,1.6).intersectObject(root,true).length,`no floor at ${u.toFixed(1)} ${v.toFixed(1)}`)
    }
    assert.ok(lamps.length>8)
  }finally{asema.dispose()}
}))

test('guests get through both restaurants to every table, and travellers along the middle of the long hall',()=>withHall(hall=>{
  const GRID=.2,free=(u:number,v:number)=>{
    if(!roomToWalk(u,v))return false
    const {x,z}=hallWorld(u,v)
    return hall.surface(x,z,floorHeight(u,v))?.blocked===false
  }
  for(const [room,plan,door] of [[rooms.westDining,westTables,-60.5],[rooms.eastDining,eastTables,-34.5]] as const){
    const seen=new Map<string,Spot>(),next:Spot[]=[[door,-20]]
    assert.ok(free(door,-20),'the door is open')
    for(let spot=next.pop();spot;spot=next.pop())for(const [du,dv] of [[GRID,0],[-GRID,0],[0,GRID],[0,-GRID]]){
      const u=spot[0]+du,v=spot[1]+dv,key=u.toFixed(1)+' '+v.toFixed(1)
      if(u<room.u0||u>room.u1||v<room.v0||v>room.v1||seen.has(key)||!free(u,v))continue
      seen.set(key,[u,v]);next.push([u,v])
    }
    const reached=[...seen.values()]
    for(const t of plan.tables)assert.ok(reached.some(([u,v])=>Math.hypot(u-t.u,v-t.v)<1.05),`no way to the table at ${t.u.toFixed(1)} ${t.v.toFixed(1)}`)
    for(const [i,t] of plan.tables.entries())for(const o of plan.tables.slice(i+1))assert.ok(Math.hypot(t.u-o.u,t.v-o.v)>1.3,`two tables at ${t.u.toFixed(1)} ${t.v.toFixed(1)}`)
    assert.deepEqual([...new Set(plan.tables.map(t=>t.setting))].sort(),['coffee','eaten','laid','left','reserved'])
    assert.ok(reached.length*GRID*GRID>90,'room to walk')
  }
  for(let u=-79;u< -14;u+=.25)for(const v of u< -67?[-46,-45.2,-44.4]:u< -28?[-46.8,-46,-45.2]:[-48.2,-47.2,-46.1])assert.ok(free(u,v),`something stands at ${u} ${v}`)
}))

test('nothing hides the adverts over the doors to the platforms',()=>withHall((hall,root)=>{
  const {x,z}=hallWorld(-47,-45)
  hall.update({x,z},43200,0)
  root.updateMatrixWorld(true)
  for(const s of screens){
    assert.ok(Math.abs(s.height/s.width-SHAPE)<1e-3,'the picture is not stretched')
    for(const du of [-.48,0,.48])for(const dy of [-.48,0,.48]){
      // From the eyes of a person on the other side of the long hall.
      const eye=hallWorld(s.u,-43.6),spot=hallWorld(s.u+du*s.width,s.v),from=new Vector3(eye.x,floorHeight(s.u)+1.6,eye.z)
      const [hit]=new Raycaster(from,new Vector3(spot.x,s.y+dy*s.height,spot.z).sub(from).normalize()).intersectObject(root,true)
      assert.equal(hit?.object.name,'Asemahallin mainosnäytöt')
      assert.ok(hit.object instanceof Mesh&&hit.uv&&Math.abs(hit.uv.x-.5-du)<.01&&Math.abs(hit.uv.y-.5-dy)<.01,'the right way round')
    }
  }
}))

test('the landing before the doors to Asema-aukio carries people from the square into the hall and along the front',()=>withHall(hall=>{
  const {u0,u1,v0,v1,floor}=porch
  for(const v of [v0+.3,-47,-44.8,-42.7,v1-.3]){
    const from=hallWorld(u0-.1,v),to=hallWorld(u0+.1,v)
    assert.equal(hall.contact([from.x,floor-.3,from.z],to.x,to.z),floor)
    // A step down to the paving is no wall.
    assert.equal(hall.contact([to.x,floor,to.z],from.x,from.z),undefined)
  }
  assert.equal(walk(hall,[[u0+.4,v0+.4],[u0+.4,v1-.4]],floor,15),floor)
  assert.ok(outdoors((u0+u1)/2,-44.8)&&!sheltered(...Object.values(hallWorld(u0+.4,-44.8)) as [number,number],floor))
}))

test('the stage remembers from frame to frame that the eye is in a hall',()=>{
  // `conditions` makes a new `ctx` for every frame. What eased from its own last value there stayed at nothing, and the light of the street lay on the walls.
  const stage=readFileSync(new URL('../src/scene/stage.ts',import.meta.url),'utf8')
  assert.match(stage,/ctx\.inHall=hallward\b/)
  assert.doesNotMatch(stage,/ctx\.(\w+)=\(?ctx\.\1\b[^\n]*Math\.exp/)
})

test('nobody looks through the arches over the ceiling of the restaurants',()=>withHall((hall,root)=>{
  const {entrance,westDining,eastDining}=rooms,middle=(entrance.u0+entrance.u1)/2,from=hallWorld(middle,dining.at)
  hall.contact([from.x,F,from.z],from.x,from.z-.1)
  root.updateMatrixWorld(true)
  for(const [side,room] of [[-1,westDining.u1],[1,eastDining.u0]] as const)for(const v of [-.9,.2,1.1]){
    const to=hallWorld(room+side*3,dining.at+v),eye=new Vector3(from.x,diningTop+.3,from.z),way=new Vector3(to.x-from.x,0,to.z-from.z)
    const hit=new Raycaster(eye,way.clone().normalize(),0,way.length()).intersectObject(root,true)
    assert.ok(hit.length,`open at ${side} ${v}`)
  }
}))
