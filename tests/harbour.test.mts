import assert from 'node:assert/strict'
import test from 'node:test'
import {ashore,berths,moored} from '../web/town/water/boats/harbour.js'
import {boatAfloat,on} from '../web/core/calendar.js'

/** A quay along z = 0 with water to the north, and paving behind it. */
const quay=(from:number,to:number,rail:string|null=null,high=1.2)=>['s1',0,[from,high,0,0,-1,from],[to,high,0,0,-1,to],rail,[]]
const land={surface:(x:number,z:number)=>z<0?{y:-2,blocked:true,kind:'water'}:{y:1.2,blocked:false,kind:'setts'},clear:()=>true}
const bare={props:[],plants:[]}
test('boats keep their places over the border of a tile, and high quays and railings have none',()=>{
  const whole=berths({quays:[quay(0,600)]}),parts=[...berths({quays:[quay(0,200)]}),...berths({quays:[quay(200,600)]})]
  assert.ok(whole.length>20&&whole.length<120)
  assert.deepEqual(parts.map(b=>[Math.round(b.x*100),b.look,b.one]),whole.map(b=>[Math.round(b.x*100),b.look,b.one]))
  for(const [i,b] of whole.entries())if(i)assert.ok(b.x-whole[i-1].x>3.6)
  const corner=berths({quays:[['s1',0,[0,1.2,0,-1.2,-.5,0],[600,1.2,0,-1.2,-.5,600],null,[]]]})
  for(const b of corner)assert.ok(Math.abs(Math.hypot(b.nx,b.nz)-1)<1e-9)
  assert.equal(berths({quays:[quay(0,600,'steel'),quay(0,600,null,3)]}).length,0)
})
test('a boat floats in front of the quay and stands behind it, out of the way of people',()=>{
  const berth=berths({quays:[quay(0,600)]})[3]
  const out=moored(berth,7.4,land,.2)!,home=ashore(berth,7.4,2.54,land,bare)!
  assert.ok(out.z<-4&&home.z>4&&home.y>2)
  assert.equal(moored(berth,7.4,{...land,surface:()=>({y:1,blocked:false,kind:'setts'})},.2),undefined)
  assert.equal(ashore(berth,7.4,2.54,{...land,surface:(x,z)=>({...land.surface(x,z),blocked:true})},bare),undefined)
  // People walk along the quay five metres from its edge, so the boat moves on or lies along it.
  const lane=[berth.x-50,5,berth.x+50,5] as const,shifted=ashore(berth,7.4,2.54,{...land,ways:()=>[lane]},bare)
  assert.ok(!shifted||Math.abs(shifted.z-5)>1.7)
})
test('all boats are in the water at midsummer and ashore in November and March',()=>{
  const day=(month:number,date:number)=>({yday:on(month,date),usual:5,mean:5,rained:0,known:true})
  for(const one of [0,.3,.6,.99]){
    assert.ok(boatAfloat(day(6,21),one))
    for(const d of [day(11,2),day(1,10),day(3,20)])assert.ok(!boatAfloat(d,one))
  }
  assert.ok(boatAfloat(day(10,8),.99)&&!boatAfloat(day(10,8),.1))
})
