import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch} from '../web/render/mesh.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {farTent,shapeOf,tent,wares} from '../web/town/streets/market/shapes.js'
import {drawSign,drawSignals} from '../web/town/streets/signals/posts.js'
import type {Head,Sign} from '../web/town/streets/signals/roadside.js'
import {coachwork,coachworks} from '../web/vehicles/cars/coachwork.js'

// Safari's graphics process has room for a few hundred megabytes. Every point of the street counts there.
const phone=levels.findIndex(l=>l.compact)
function on<T>(level:number,make:()=>T){
  const before=levels.indexOf(initialLevel)
  startGraphics(level)
  try{return make()}finally{startGraphics(before)}
}
const drawn=(draw:(m:Batch)=>void)=>{const m=new Batch();draw(m);return m.p.length/3}
const at={x:0,y:0,z:0,dx:0,dz:1}

test('a stall on a phone has a few hundred triangles, and a tent far off next to none',()=>{
  const size=(draw:typeof tent)=>on(phone,()=>shapeOf(draw).i.length/3)
  for(const kind of ['berries','roots'] as const)assert.ok(size(wares[kind])<700,kind+' '+size(wares[kind]))
  assert.ok(size(farTent)<40)
  const m=shapeOf(farTent),near=shapeOf(tent)
  for(const k of [0,1,2]){
    const reach=(p:number[],pick:(...n:number[])=>number)=>p.reduce((a,v,i)=>i%3===k?pick(a,v):a,k===1?1:0)
    for(const pick of [Math.min,Math.max])assert.ok(Math.abs(reach(m.p,pick)-reach(near.p,pick))<.15,'the two tents fill the same space')
  }
})

test('signals and signs near a phone cost what they cost in the next tiles, but round signs stay round',()=>{
  const signals=(level:number)=>drawn(m=>drawSignals({id:'a',x:0,y:0,z:0,tx:1,tz:0,sx:0,sz:1,half:4,width:3,
    approaches:[{...at,half:3,rank:1,heads:[at,{...at,x:3,reach:4}] satisfies Head[]}],walks:[{...at,x:6}],trams:[{...at,x:9,railX:9,railZ:3}]},m,level))
  assert.equal(on(phone,()=>signals(0)),on(phone,()=>signals(1)))
  assert.ok(on(phone,()=>signals(0))*3<on(levels.length-1,()=>signals(0)))
  const sign=(kind:Sign['kind'],level:number)=>drawn(m=>drawSign({...at,kind,lean:0},m,level))
  for(const kind of ['walk','parking','yield','stop','standing'] as const){
    const near=on(phone,()=>sign(kind,0))
    assert.ok(near<=on(levels.length-1,()=>sign(kind,0))*.76,kind)
    assert.ok(near>=on(phone,()=>sign(kind,1)),kind)
  }
  assert.ok(on(phone,()=>sign('standing',0))>on(phone,()=>sign('standing',1)))
})

test('the body of a car on a phone has no strips for gaps that its paint leaves out',()=>{
  const marks=(level:number)=>on(level,()=>coachworks.map(c=>{
    const g=coachwork(c),p=g.getAttribute('position').count
    g.dispose()
    return p
  }))
  const small=marks(phone),full=marks(levels.length-1)
  small.forEach((n,i)=>assert.ok(n<full[i],`car ${i}: ${n} of ${full[i]}`))
})
