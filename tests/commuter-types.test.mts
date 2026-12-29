import test from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Group,Mesh,Raycaster,Vector3} from 'three'
import {Route,type Point} from '../web/core/route.js'
import {DutyTable} from '../web/travel/duties.js'
import {Session} from '../web/travel/session.js'
import {lineStocks,trains} from '../web/vehicles/train-type.js'
import {trainBody} from '../web/life/traffic/clearance.js'
import {createTrain,trainTypes} from '../web/vehicles/commuter/index.js'
import {rise,tread} from '../web/vehicles/commuter/interior.js'
import {saloon} from '../web/vehicles/commuter/saloon.js'
import {unitLength} from '../web/vehicles/commuter/coupling.js'
import {runningTrain} from '../web/vehicles/commuter/service.js'
import {Cab} from '../web/vehicles/desk/parts.js'

const drawing:Record<PropertyKey,unknown>=new Proxy({},{get:(target:Record<PropertyKey,unknown>,key)=>target[key]??(()=>drawing)})
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>drawing,width:1,height:1})},configurable:true})

const key='R-0',week='2026-12-14'
const route=new Route(key,{vehicle:'sm5',line:'R',first:60,last:3060,length:3120,
  points:Array.from({length:1561},(_,i):Point=>[0,0,-2*i]),speed:Array(1561).fill(120),
  stops:[{s:60,side:-1,code:'H0001'},{s:3060,side:1,code:'H0082'}]})
const table=new DutyTable({[key]:route},{week,routes:{[key]:[
  {date:week,trip_id:'riihimäki',arrivals:[28800,29040],departures:[28800,29040]}]}},{})
// Metres over the couplers, cars, and the highest places of the floor. The toilet stands before some windows.
const types:readonly {stock:'sm2'|'sm4'|'sm7',length:number,cars:number,doors:number,raised:readonly number[],wc?:readonly [number,number]}[]=[
  {stock:'sm2',length:53.25,cars:2,doors:4,raised:[-22,-12.8,-4,4,12.8,22]},
  {stock:'sm4',length:54.37,cars:2,doors:4,raised:[-22,-4,4,22],wc:[11.9,17.2]},
  {stock:'sm7',length:106.4,cars:4,doors:8,raised:[-47,47],wc:[10.4,15.2]},
]

test('R and Z have the Sm4, the Sm7 and the Sm2, D and T the Sm4, and the other lines their Sm5s',()=>{
  for(const line of ['R','Z'])assert.deepEqual(lineStocks(line),['sm4','sm7','sm2'])
  for(const line of ['D','T'])assert.deepEqual(lineStocks(line),['sm4'])
  for(const line of ['I','P','K','A','E','L','U','Y'])assert.deepEqual(lineStocks(line),['sm5'])
  assert.ok(Math.abs(unitLength('sm5')-75.2)<1e-9)
})

const meshes=(root:Group)=>{
  const out:Mesh[]=[]
  root.traverse(o=>{if(o instanceof Mesh){for(const m of [o.material].flat())m.side=DoubleSide;out.push(o)}})
  return out
}

for(const stock of ['sm2','sm4','sm5','sm7'] as const){
  test(stock+' has a working controller at both ends and one shared instrument texture',t=>{
    const train=runningTrain({line:stock==='sm5'?'I':'R',destination:'Helsinki',number:7,detail:'high'},stock)
    t.after(()=>train.dispose())
    const cabs=meshes(train.group).filter(m=>m instanceof Cab),lever=cabs[0].parts.find(p=>p.action==='lever')
    assert.equal(cabs.length,2)
    assert.equal(cabs[0].geometry,cabs[1].geometry)
    assert.ok(lever)
    const {position}=cabs[0].geometry.attributes,at=()=>Array.from(position.array.slice(lever.from*3,lever.to*3))
    const rest=at()
    train.update({traction:1,time:0})
    assert.ok(lever.value>.99)
    const pushed=at()
    // The oldest type has a wheel, which turns where it stands. A lever goes forward.
    const back=(points:number[])=>Math.max(...points.filter((_,i)=>i%3===2)),forward=back(rest)-back(pushed)
    assert.ok(stock==='sm2'?Math.abs(forward)<.03:forward>.03)
    const screens=meshes(train.group).filter(m=>m.name==='Driver display')
    assert.equal(screens.length,2)
    assert.equal(screens[0].material,screens[1].material)
  })

  test(stock+' has a solid tread behind every stair edge',t=>{
    const plan=trains[stock]
    const sections=plan.centres.map(z=>{
      const group=new Group()
      group.position.z=z
      return {group}
    })
    const rooms=saloon(sections,plan,trainTypes[stock].trim)
    t.after(()=>rooms.dispose())
    const parts=sections.flatMap(({group})=>{group.updateMatrixWorld(true);return meshes(group)})
    const ray=new Raycaster()
    for(const {at,up} of plan.stairs)for(const sign of [-1,1])for(let n=0;n<3;n++){
      const z=sign*(at+up*(n+.5)*tread),height=.6+rise*(n+1)
      ray.set(new Vector3(0,height+.05,z),new Vector3(0,-1,0))
      const hit=ray.intersectObjects(parts,false)[0]
      assert.ok(hit&&Math.abs(hit.point.y-height)<.001,'step at '+z+' expected '+height+' got '+hit?.point.y)
    }
  })
}

for(const {stock,length,cars,doors:count,raised,wc} of types){
  const {name}=trainTypes[stock],plan=trains[stock],room=plan.saloon

  test(`an ${name} is ${length} m long and opens every door on the platform side`,()=>{
    assert.ok(Math.abs(unitLength(stock)-length)<1e-9)
    const {parts,spec}=trainBody(route,1500,stock)
    assert.equal(parts.length,cars)
    assert.ok(Math.abs(spec.lengths.reduce((a,b)=>a+b)-length)<1e-9)
    const game=new Session({[key]:route},table)
    game.start({mode:'drive',key,time:28786,stock})
    assert.equal(game.stock,stock)
    assert.ok(game.number>=1&&game.number<=plan.units)
    const at={...game.train,doors:1,speed:0,stop:0},doors=room.portals(route,at)
    assert.equal(doors.length,count)
    for(const door of doors){
      assert.equal(room.entrance(route,at,{...door.point(2.4),y:.55})?.d.z,door.z)
      assert.equal(room.entrance(route,at,{...door.point(-2.4),y:.55}),null)
    }
  })

  test(`the ${name} aisle is clear from end to end, and its floor is level at doors, seats and joints`,()=>{
    for(const {z,side} of room.doors){
      for(const d of [-.65,0,.65])assert.equal(plan.floorAt(z+d),.6)
      const p=room.aisle(z),v={x:0,z:0}
      for(let i=0;i<90;i++)room.stride(p,v,{right:side},1/60)
      assert.equal(p.x,1.27*side)
    }
    for(const z of [...plan.joints,...raised])assert.ok(Math.abs(plan.floorAt(z)-1.12)<.001,'floor at '+z)
    for(const hz of [15,60]){
      const p=room.aisle(room.maxZ),v={x:0,z:0}
      for(let i=0;i<76*hz;i++){
        room.stride(p,v,{forward:1},1/hz)
        assert.ok(room.seats.every(s=>Math.abs(s.z-p.z)>.3||Math.abs(p.x-s.x)>.47))
      }
      assert.equal(p.z,room.minZ)
    }
    for(const s of room.seats){
      assert.ok(plan.doorCentres.every(z=>Math.abs(s.z-z)>1))
      assert.ok(Math.abs(plan.floorAt(s.z)-plan.floorAt(s.z-.22*s.facing))<.001,'level under the seat at '+s.z)
    }
  })

  test(`the door leaves of the ${name} stand where passengers walk in, and uncover the way`,t=>{
    const train=createTrain({stock,detail:1})
    t.after(()=>train.dispose())
    const parts=meshes(train.group),ray=new Raycaster()
    const depth=(z:number,side:number)=>{
      ray.set(new Vector3(side*3,1.7,z),new Vector3(-side,0,0))
      const hit=ray.intersectObjects(parts,false)[0]
      return 3-(hit?.distance??9)
    }
    for(const {z,side} of room.doors){
      const [lo,hi]=[z-.48,z+.48]
      train.update({doors:0,side})
      train.group.updateMatrixWorld(true)
      for(const at of [lo,z-.1,z+.1,hi])assert.ok(depth(at,side)>1.5,'closed at '+at)
      train.update({doors:1,side})
      train.group.updateMatrixWorld(true)
      for(const at of [lo,z-.1,z+.1,hi])assert.ok(depth(at,side)<1.3,'open at '+at)
      for(const at of [lo,hi])assert.ok(depth(at,-side)<-9||depth(at,-side)>1.5,'the far side stays shut')
    }
  })

  test(`an ${name} costs no more to draw than an Sm5`,t=>{
    const cost=(stock:'sm2'|'sm4'|'sm5'|'sm7',detail:'high'|'low')=>{
      const train=runningTrain({line:'R',destination:'Riihimäki',number:7,detail},stock)
      t.after(()=>train.dispose())
      let triangles=0
      const parts=meshes(train.group)
      for(const {geometry} of parts)triangles+=geometry.index!.count/3
      return {draws:parts.length,triangles}
    }
    for(const detail of ['low','high'] as const){
      const old=cost('sm5',detail),fresh=cost(stock,detail)
      t.diagnostic(`${detail}: Sm5 ${old.draws} draws, ${old.triangles} triangles; ${name} ${fresh.draws} draws, ${fresh.triangles} triangles`)
      assert.ok(fresh.draws<=old.draws)
      assert.ok(fresh.triangles<=old.triangles)
    }
  })

  test(`every window with seats in the ${name} can be seen through from the seat`,t=>{
    const sections=plan.lengths.map((_,i)=>{
      const group=new Group()
      group.position.z=plan.centres[i]
      return {group}
    })
    const rooms=saloon(sections,plan,trainTypes[stock].trim)
    t.after(()=>rooms.dispose())
    // Glass is no obstacle.
    const parts=sections.flatMap(({group})=>{group.updateMatrixWorld(true);return meshes(group)}).filter(({material})=>![material].flat().every(m=>m.transparent))
    assert.ok(typeof plan.windows!=='number')
    const ray=new Raycaster()
    for(const {at} of plan.windows)for(const side of [-1,1]){
      // The toilet stands before some of them.
      if(wc&&side<0&&at>wc[0]&&at<wc[1])continue
      if(!room.seats.some(s=>Math.abs(s.z-at)<.7&&s.x*side>0))continue
      ray.set(new Vector3(side*.4,plan.floorAt(at)+1.2,at),new Vector3(side,0,0))
      assert.equal(ray.intersectObjects(parts,false).length,0,'window at '+at)
    }
  })
}

test('a free camera outside a train sees its shell even after leaving the cab',t=>{
  const train=runningTrain({line:'I',destination:'Helsinki',number:7,detail:'high'})
  t.after(()=>train.dispose())
  const shell=meshes(train.group).find(m=>m.visible)!
  train.inside(true,new Vector3(0,2,0))
  assert.equal(shell.visible,false)
  train.inside(true,new Vector3(3.8,2,0))
  assert.equal(shell.visible,true)
})
