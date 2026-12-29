import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,type BufferGeometry,type Object3D} from 'three'
import {Route} from '../web/core/route.js'
import {Fleet} from '../web/scene/fleet.js'
import {works} from '../web/core/works.js'
import {createStock} from '../web/vehicles/long-distance/models.js'
import {createFarTrains} from '../web/vehicles/long-distance/index.js'
import {vehiclesOf} from '../web/vehicles/long-distance/spec.js'

const ctx:Record<PropertyKey,unknown>=new Proxy({},{get:(target:Record<PropertyKey,unknown>,key)=>target[key]??(()=>ctx)})
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>ctx})},configurable:true})

for(const [stock,line] of [['x54','12'],['x34','4']] as const)test(`a detailed ${stock} is begun before a walker needs it, and shows from the same distance`,()=>{
  const route=new Route('test',{line,length:400,first:0,last:400,stops:[{s:0,side:1},{s:400,side:1}],speed:Array<number>(201).fill(10),
    points:Array.from({length:201},(_,i):[number,number,number]=>[0,0,-2*i])})
  // With no time for a frame's work, one step is made in each.
  const fleet=new Fleet({test:route},undefined,0),camera=new PerspectiveCamera(),entry={key:'test',s:0,uid:'a',unit:0,run:{number:441},stock,speed:0,doors:0,doorSide:1 as const,direction:1 as const}
  fleet.setRoute('test')
  const names=()=>[...fleet.pool.keys()].filter(key=>key.startsWith('high'))
  let time=0
  const look=(metres:number)=>{
    camera.position.set(0,2,-entry.s-metres)
    time+=1/60
    fleet.update({mode:'walk',view:'walk',others:[entry],ownsParkedCar:()=>false} as unknown as Parameters<Fleet['update']>[0],
      {time,clock:0,night:0,weather:'clouds'} as Parameters<Fleet['update']>[1],camera)
    return fleet.visible[0]
  }
  const making=()=>(fleet as unknown as {makings:Map<string,{made?:unknown}>}).makings
  look(150)
  assert.equal(making().size,0)
  look(144)
  assert.equal(making().size,1)
  assert.equal([...making().values()][0].made,undefined,'not all in one picture')
  for(let metres=144;metres>100.5;metres-=.15)assert.equal(look(metres).train.seats.length,0,'the simple one at '+metres)
  const ready=[...making().values()][0].made
  assert.ok(ready,'whole in time')
  assert.deepEqual(names(),[])
  const {train}=look(99.5)
  assert.ok(train.seats.length>0)
  assert.equal(names().length,1)
  assert.equal(making().size,0)
  look(120)
  assert.equal(making().size,0,'the pool still has it')
})

test('a Metro prepares one oncoming Artic early and still changes the model at 100 m',()=>{
  const route=new Route('test',{line:'15',length:400,first:0,last:400,stops:[{s:0,side:1},{s:400,side:1}],speed:Array<number>(201).fill(10),
    points:Array.from({length:201},(_,i):[number,number,number]=>[0,0,-2*i])})
  let joined=0
  const fleet=new Fleet({test:route},function*(){joined++;return ()=>{}},0),camera=new PerspectiveCamera()
  const entry={key:'test',s:0,uid:'b',unit:0,run:{number:703},stock:'x54',speed:14,doors:0,doorSide:1,direction:1}
  const game={mode:'walk',view:'walk',others:[entry],ownsParkedCar:()=>false} as unknown as Parameters<Fleet['update']>[0]
  const frame={time:1,clock:0,night:0,weather:'clear'}
  fleet.setRoute('test')
  function look(metres:number,aboard=true){
    camera.position.set(0,2,-metres)
    fleet.update(game,{...frame,metroRide:aboard},camera,false,{x:0,z:1},0)
    return fleet.visible[0].train
  }
  for(let i=0;i<300;i++)look(240,false)
  assert.equal(joined,1,'a walker does not need the detailed body so far away')
  look(235)
  assert.equal(joined,1,'only the first step')
  for(let i=0;i<300;i++)look(220)
  assert.equal(joined,2,'the whole body is ready before the ordinary approach')
  assert.equal(look(101).seats.length,0)
  assert.ok(look(99).seats.length>0)
  assert.equal(joined,2,'the prepared body is reused')
})

test('a tram behind the eye is made in steps before a turn shows it, and at once behind the loading cover',()=>{
  const route=new Route('test',{line:'12',length:400,first:0,last:400,stops:[{s:0,side:1},{s:400,side:1}],speed:Array<number>(201).fill(10),
    points:Array.from({length:201},(_,i):[number,number,number]=>[0,0,-2*i])})
  function scene(trams=1){
    let joined=0
    const fleet=new Fleet({test:route},function*(){joined++;return ()=>{}},0),camera=new PerspectiveCamera()
    const others=Array.from({length:trams},(_,i)=>({key:'test',s:i,uid:'b'+i,unit:0,run:{number:641+i},stock:'x54',speed:0,doors:0,doorSide:1,direction:1}))
    const game={mode:'walk',view:'walk',others,ownsParkedCar:()=>false} as unknown as Parameters<Fleet['update']>[0]
    fleet.setRoute('test')
    camera.position.set(0,2,-90)
    joined=0
    return {fleet,joined:()=>joined,
      look(back:boolean,times=1){
        for(let i=0;i<times;i++)fleet.update(game,{time:1,clock:0,night:0,weather:'clear'},camera,false,{x:0,z:back?1:-1},0)
        return fleet.visible
      }}
  }
  const street=scene()
  assert.equal(street.look(false).length,0)
  assert.equal(street.joined(),0,'not all in one picture')
  street.look(false,300)
  assert.equal(street.joined(),1)
  assert.equal(street.fleet.pool.size,0,'out of the picture until then')
  assert.ok(street.look(true)[0].train.seats.length>0,'in full the moment it is seen')
  assert.equal(street.joined(),1,'nothing was made in that picture')

  const terminus=scene(8)
  terminus.look(false,3000)
  assert.equal(terminus.joined(),3,'not the whole row')

  const start=scene()
  works.settling=true
  try{start.look(false)}finally{works.settling=false}
  assert.equal(start.joined(),1)
})

test('a surface tram prepared from the bore joins the scene only in the first open frame',()=>{
  const route=new Route('test',{line:'12',length:400,first:0,last:400,stops:[{s:0,side:1},{s:400,side:1}],speed:Array<number>(201).fill(10),
    points:Array.from({length:201},(_,i):[number,number,number]=>[0,0,-2*i])})
  let joined=0
  const fleet=new Fleet({test:route},function*(){joined++;return ()=>{}},0),camera=new PerspectiveCamera()
  const entry={key:'test',s:0,uid:'b',unit:0,run:{number:641},stock:'x54',speed:0,doors:0,doorSide:1,direction:1}
  const game={mode:'walk',view:'walk',others:[entry],ownsParkedCar:()=>false} as unknown as Parameters<Fleet['update']>[0]
  const frame={time:1,clock:0,night:0,weather:'clear'}
  fleet.setRoute('test')
  camera.position.set(0,2,60)
  fleet.prepare(game,frame,camera.position)
  assert.equal(joined,1,'only the player car after one step')
  for(let i=0;i<300;i++)fleet.prepare(game,frame,camera.position)
  assert.equal(joined,2)
  assert.equal(fleet.pool.size,0)
  assert.equal(fleet.visible.length,0)
  fleet.update(game,frame,camera)
  assert.equal(joined,2,'no new build on the street')
  assert.equal(fleet.visible.length,1)
  assert.ok(fleet.visible[0].train.seats.length)
})

const shapeOf=(root:Object3D)=>{
  const found:BufferGeometry[]=[]
  root.traverse(o=>{if('geometry' in o)found.push(o.geometry as BufferGeometry)})
  return found.map(g=>[...Object.values(g.attributes),g.index].map(a=>a&&[...a.array]))
}
test('a long-distance carriage made in steps is the same as one made at once',()=>{
  for(const v of vehiclesOf('Sr3 Ed Edo'))for(const high of [false,true]){
    const steps=createStock(),once=createStock()
    let pictures=0
    steps.soon(v,high,0,50)
    for(;pictures<3;pictures++)steps.work(0)
    // Whoever needs it before it is ready gets all of it.
    assert.deepEqual(shapeOf(steps.vehicle(v,high,0).group),shapeOf(once.vehicle(v,high,0).group))
    steps.dispose();once.dispose()
  }
})

for(const [stock,line,number] of [['x34','4',441],['sm5','I',32]] as const)test(`an approaching ${stock} stays out of the pool until visible`,()=>{
  const route=new Route('test',{line,length:400,first:0,last:400,stops:[{s:0,side:1},{s:400,side:1}],speed:Array<number>(201).fill(10),
    points:Array.from({length:201},(_,i):[number,number,number]=>[0,0,-2*i])})
  const fleet=new Fleet({test:route},undefined,0),camera=new PerspectiveCamera()
  const entry={key:'test',s:0,uid:'a',unit:0,run:{number},stock,speed:0,doors:0,doorSide:1 as const,direction:1 as const}
  fleet.setRoute('test')
  let time=0
  function approach(metres:number){
    camera.position.set(0,2,metres)
    time+=1/60
    fleet.update({mode:'walk',view:'walk',others:[entry],ownsParkedCar:()=>false} as unknown as Parameters<Fleet['update']>[0],
      {time,clock:0,night:0,weather:'clouds'} as Parameters<Fleet['update']>[1],camera,false,null,0)
    return fleet.visible[0]?.train
  }
  const pending=()=>(fleet as unknown as {approaching?:{made?:unknown}}).approaching
  approach(300)
  assert.ok(pending())
  assert.equal(pending()?.made,undefined)
  approach(320)
  assert.equal(pending(),undefined)
  for(let i=0;i<120;i++)assert.equal(approach(295-i/4),undefined)
  assert.equal(fleet.pool.size,0)
  const ready=pending()?.made
  assert.ok(ready)
  assert.equal(approach(259),ready)
  assert.equal(pending(),undefined)
  approach(280)
  assert.equal(pending(),undefined)
  assert.equal(approach(200),ready)
  assert.equal(fleet.pool.size,1)
})
