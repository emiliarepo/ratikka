import test from 'node:test'
import assert from 'node:assert/strict'
import {Flow} from '../web/life/traffic/flow/index.js'
import {build} from '../web/life/traffic/flow/net.js'
import type {Way} from '../web/life/traffic/flow/map.js'
import {createTraffic,type Foreign,type RoadStart} from '../web/life/traffic/index.js'

const ground={surface:()=>({y:0})}
type Roads=Parameters<typeof createTraffic>[0]
/** A straight road along x at each z. The first one passes the player. */
const straight=(z:number)=>({p:Array.from({length:241},(_,i):[number,number,number]=>[i*10-1200,0,z]),v:10,w:z,next:[]})

for(const hz of [15,60])test('a driver who finds no room at the edge of the view does not appear inside it at '+hz+' Hz',()=>{
  // Enough others far away for the controller to look after those nearby only.
  const starts:RoadStart[]=[{id:1,kind:'car',edge:0,s:750,speed:8}]
  for(let i=0;i<330;i++)starts.push({id:2+i,kind:'car',edge:1+i%6,s:20+Math.floor(i/6)*20,speed:8})
  const roads=[0,5000,5100,5200,5300,5400,5500].map(straight) as unknown as NonNullable<Roads['modes']['car']>
  const sim=createTraffic({version:1,modes:{car:roads}},ground as never,{},starts)
  // Somebody stands on the whole edge of the view until the player has come closer.
  const queue=Array.from({length:14},(_,i):Foreign=>({x:-420+i*10,y:0,z:0,tx:1,tz:0,h:4.5,w:1,speed:0}))
  let before=new Set<number>(),came=0
  for(let i=0;i<120*hz;i++){
    const t=i/hz,focus={x:-Math.min(150,t*8),y:0,z:0}
    sim.around(t<20?queue:[])
    sim.advance(1/hz,[],focus)
    const now=new Set<number>()
    for(const a of sim.update({dt:0,focus,limit:Infinity,range:320})){
      now.add(a.id)
      if(before.has(a.id))continue
      came++
      assert.ok(Math.sqrt(a.d)>280,`car ${a.id} appears ${Math.sqrt(a.d).toFixed(0)} m away after ${t.toFixed(1)} s`)
    }
    before=now
  }
  assert.ok(came<=1)
})

test('somebody who rides past a post or over uneven ground does not blink, and nobody shows where the ground has not loaded',()=>{
  const ids=(surface:(x:number)=>object)=>{
    const sim=createTraffic({version:1,modes:{cycle:[straight(0)]}} as unknown as Roads,{surface} as never,{},[{id:1,kind:'cycle',edge:0,s:1180,speed:4}])
    return Array.from({length:100},()=>sim.update({dt:.1,focus:{x:0,z:0},limit:Infinity}).length)
  }
  assert.ok(ids(x=>({y:0,blocked:Math.abs(x)<.5})).every(n=>n===1))
  assert.ok(ids(x=>({y:Math.abs(x)<.5?-1.9:0})).every(n=>n===1))
  assert.ok(ids(x=>x>0?{y:0,blocked:true,missing:true}:{y:0}).at(-1)===0)
})

const way=(p:number[],rank:number):Way=>({p,rank,speed:13,daily:9000,oneway:false,forward:1,back:1,bridge:false,ring:false})
test('roads that load during a ride fill up from beyond the view',()=>{
  const net=()=>build([way([-1500,0,0,0,1500,0],4),way([0,-1500,0,0,0,1500],4)],[-1500,-1500,1500,1500])
  const site={surface:()=>({y:10}),deck:()=>undefined,relief:()=>10,paving:()=>7},at=17.5*3600
  const reach={fast:480,street:330}
  const cut=new Flow(net(),site,reach),ride=new Flow(net(),site,reach)
  cut.advance(at,0,20)
  assert.ok(cut.visible(at,0,20).length>5,'a cut shows the traffic at once')
  ride.seen=true
  const known=new Set<number>()
  let most=0
  for(let i=0;i<=90*20;i++){
    const clock=at+i/20
    ride.advance(clock,0,20)
    const cars=ride.visible(clock,0,20)
    most=Math.max(most,cars.length)
    for(const a of cars)if(!known.has(a.id)){
      known.add(a.id)
      assert.ok(a.d>450**2,`${a.type} appears ${Math.sqrt(a.d).toFixed(0)} m away after ${i/20} s`)
    }
  }
  assert.ok(most>5,'cars come in: '+most)
})

const small=(p:number[]):Way=>({p,rank:2,speed:9,daily:300,oneway:false,forward:1,back:1,bridge:false,ring:false})
test('a main street between small ones fills up from behind the houses',()=>{
  // Hardly anybody comes in at the rim, so without the houses the street stays empty.
  const ride=(hidden:(x:number)=>boolean)=>{
    const net=build([small([-1500,0,-700,0]),way([-700,0,0,0],4),way([0,0,700,0],4),small([700,0,1500,0]),small([0,-1500,0,0])],[-1500,-1500,1500,1500])
    const flow=new Flow(net,{surface:()=>({y:10}),deck:()=>undefined,relief:()=>10,paving:()=>7,hidden},{fast:900,street:330})
    const at=13*3600,known=new Set<number>(),born:number[]=[]
    let sum=0,most=0
    flow.advance(at,0,20);flow.visible(at,0,20);flow.seen=true
    for(let i=0;i<=400*20;i++){
      const clock=at+i/20
      flow.advance(clock,0,20)
      const cars=flow.visible(clock,0,20).filter(a=>Math.abs(a.z)<20&&Math.abs(a.x)<700)
      for(const a of cars)if(!known.has(a.id)){known.add(a.id);if(i)born.push(a.x)}
      if(i>200*20){sum+=cars.length;most=Math.max(most,cars.length)}
    }
    return {mean:sum/(200*20),most,born}
  }
  const empty=ride(()=>false),filled=ride(x=>x<-400)
  assert.ok(empty.mean<2,'few cars without houses: '+empty.mean)
  assert.ok(filled.mean>7&&filled.most<20,`the street gets its share and no more: ${filled.mean}, at most ${filled.most}`)
  // The one small street in view starts at the crossing. Everybody else comes from behind the houses.
  assert.deepEqual(filled.born.filter(x=>x>=-400&&Math.abs(x)>20),[])
})
