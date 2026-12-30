import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Solids,type Bystander,type SolidTile} from '../web/town/ground/solids.js'
import {walkSpeed,stepWalker} from '../web/core/stride.js'
import {interior} from '../web/vehicles/stock.js'
import {Route} from '../web/core/route.js'

const open={move:(p:{x:number;z:number},dx:number,dz:number)=>{p.x+=dx;p.z+=dz;return true}}
/** Walks north from z=0. Returns the path. */
function walk(hz:number,seconds:number,tile:SolidTile,{people=[],x=0,bearing=0,ground=open,each}:{people?:Bystander[];x?:number;bearing?:number;ground?:typeof open;each?:(t:number)=>void}={}){
  const floor={...ground,tiles:new Map([['0_-1',tile],['-1_-1',tile]])},solids=new Solids(floor)
  const p={x,y:0,z:0,bearing},velocity={x:0,z:0},path=[]
  for(let i=0;i<hz*seconds;i++){
    each?.(i/hz)
    const from={x:p.x,y:0,z:p.z}
    stepWalker(p,velocity,{forward:1},1/hz,floor)
    solids.guide(p,from,1/hz,people)
    path.push({x:p.x,z:p.z,moved:Math.hypot(p.x-from.x,p.z-from.z)})
  }
  return path
}
const prop=(kind:string,x:number,z:number,yaw=0)=>({props:[[kind,x,0,z,yaw,1]]} as unknown as SolidTile)
const nearest=(path:{x:number;z:number}[],x:number,z:number)=>Math.min(...path.map(p=>Math.hypot(p.x-x,p.z-z)))

for(const hz of [15,60,120]){
  for(const [kind,least] of [['light',.34],['bin',.44],['bollard',.31],['cabinet',.38]] as const)
    for(const x of [0,.1,-.2])test(`${hz} Hz: goes round a ${kind} met at ${x} m from the middle`,()=>{
      const path=walk(hz,6,prop(kind,0,-3),{x})
      assert.ok(nearest(path,0,-3)>=least)
      assert.ok(path.at(-1)!.z<-6,`stopped at ${path.at(-1)!.z}`)
      for(const {moved} of path)assert.ok(moved<=walkSpeed/hz*1.35)
    })
  for(const kind of ['cover','gully'])test(`${hz} Hz: walks straight over a ${kind}`,()=>{
    assert.deepEqual(walk(hz,4,prop(kind,0,-3)),walk(hz,4,prop('bin',9,-3)))
  })
  test(`${hz} Hz: goes round a bench met head on, and never through the seat`,()=>{
    for(const x of [0,.01,.1,-.05,.3]){
      const path=walk(hz,7.5,prop('seat',0,-3),{x})
      for(const p of path)if(Math.abs(p.x)<.6)assert.ok(p.z>-3+.49||p.z<-3-.49,`${p.x} ${p.z}`)
      assert.ok(path.at(-1)!.z<-5,`stuck from ${x} m`)
    }
  })
  test(`${hz} Hz: goes round somebody who comes the other way`,()=>{
    const other={id:7,x:.05,y:0,z:-6}
    let close=9
    const path=walk(hz,6,{},{people:[other],each:t=>{other.z=-6+1.3*t}})
    for(const [i,p] of path.entries())close=Math.min(close,Math.hypot(p.x-other.x,p.z-(-6+1.3*i/hz)))
    assert.ok(close>.38,`${close}`)
    assert.ok(path.at(-1)!.z<-7)
  })
  test(`${hz} Hz: a crowd across a closed corridor gives way`,()=>{
    const corridor={move:(p:{x:number;z:number},dx:number,dz:number)=>Math.abs(p.x+dx)<.7&&open.move(p,dx,dz)}
    const people=[-.7,-.25,.25,.7].map((x,id)=>({id,x,y:0,z:-2}))
    const path=walk(hz,7,{},{people,ground:corridor})
    assert.ok(path.at(-1)!.z<-4,`stuck at ${path.at(-1)!.z}`)
    assert.ok(path.some(p=>p.moved<.23*walkSpeed/hz),'nobody was in the way at all')
  })
  test(`${hz} Hz: whoever starts inside can leave in any direction`,()=>{
    for(let a=0;a<8;a++){
      const path=walk(hz,3,prop('bin',.05,-.02),{bearing:a*Math.PI/4,people:[{id:3,x:-.1,y:0,z:.1}]})
      assert.ok(Math.hypot(path.at(-1)!.x,path.at(-1)!.z)>2,`direction ${a}`)
    }
  })
}
test('a pedestrian on a fixed path bends round furniture without a jump',()=>{
  for(const [kind,yaw,least] of [['light',0,.38],['bin',0,.48],['seat',0,.5],['seat',1.2,.5]] as const)for(const x of [0,.2,-.3]){
    const solids=new Solids({...open,tiles:new Map([['0_-1',prop(kind,0,-3,yaw)]])})
    let last=x
    for(let z=0;z>-6;z-=.02){
      const p=solids.aside({x,z},0,0,-1)
      assert.ok(Math.abs(p.x-last)<.04,`${kind} ${p.x-last}`)
      const half=kind==='seat'?.68:0,t=half?Math.max(-1,Math.min(1,(p.x*Math.cos(yaw)+(p.z+3)*Math.sin(yaw))/half)):0
      assert.ok(Math.hypot(p.x-Math.cos(yaw)*half*t,p.z+3-Math.sin(yaw)*half*t)>=least-.02,`${kind} ${yaw} ${x} ${z}`)
      last=p.x
    }
    assert.ok(Math.abs(last-x)<1e-9)
  }
})
test('a pole on another level, riders and the own figure do not count',()=>{
  const path=walk(60,2,{props:[['light',0,-5,-2,0,1]]} as unknown as SolidTile,{people:[{id:98231,x:0,y:0,z:-1},{id:4,aboard:true,x:0,y:0,z:-3}]})
  assert.ok(path.every(p=>Math.abs(p.x)<1e-9))
})
test('a moving tram stops a walker at its side and at its nose, and lets go of anybody inside',()=>{
  const points=Array.from({length:101},(_,i):[number,number,number]=>[0,0,-i*2])
  const route=Object.create(Route.prototype) as Route
  Object.assign(route,{pose:(s:number,l=0)=>({x:l,y:0,z:-s,tx:0,tz:-1,bearing:0,grade:0,yaw:0,curve:0})})
  for(const stock of ['x54','valmet'] as const){
    const room=interior(stock),tram={s:100,speed:9,flip:false,stop:-1,doors:0,doorSide:1}
    const half=room.lengths.reduce((a,b)=>a+b,0)/2
    for(const side of [1,-1]){
      const p={x:side*1.2,y:0,z:-100},from={x:side*1.8,y:0,z:-100.02}
      room.guardBody(route,tram,p,from)
      assert.ok(p.x*side>=room.halfWidth+.2,`${stock} ${p.x}`)
    }
    for(const way of [1,-1]){
      const p={x:.2,y:0,z:-100-way*(half-.3)},from={x:.2,y:0,z:-100-way*(half+.6)}
      room.guardBody(route,tram,p,from)
      assert.ok(way*(-100-p.z)>=half-.1,`${stock} nose ${way} ${p.z}`)
    }
    const p={x:.5,y:0,z:-100},from={x:.4,y:0,z:-100}
    room.guardBody(route,tram,p,from)
    assert.deepEqual(p,{x:.5,y:0,z:-100})
  }
  assert.ok(points.length)
})

test('a parked car is as long as it is drawn, not as wide',()=>{
  // Along the way: the walker passes the whole side of it.
  const along=walk(60,9,prop('parked_car',0,-5,Math.PI/2),{x:.3})
  assert.ok(along.at(-1)!.z<-9,`stopped at ${along.at(-1)!.z}`)
  for(const z of [-3.9,-5,-6.1])assert.ok(nearest(along,0,z)>1,`${nearest(along,0,z)} m from the middle at ${z}`)
  // One that stands beside the way does not stick out into it.
  const beside=walk(60,6,prop('parked_car',2,-3,Math.PI/2))
  assert.ok(Math.max(...beside.map(p=>Math.abs(p.x)))<.05)
})
