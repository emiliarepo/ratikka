import test from 'node:test'
import assert from 'node:assert/strict'
import {Flow,type Body} from '../web/life/traffic/flow/index.js'
import {exchange,type Streets} from '../web/life/traffic/flow/region.js'
import {drivenLanes} from '../web/life/traffic/flow/roads.js'
import {build} from '../web/life/traffic/flow/net.js'
import type {Way} from '../web/life/traffic/flow/map.js'
import type {Site} from '../web/life/traffic/flow/lanes.js'
import {createTraffic,overlaps} from '../web/life/traffic/index.js'

type Point=[number,number,number]
const way=(p:number[],rank:number):Way=>({p,rank,speed:12,daily:12000,oneway:false,forward:1,back:1,bridge:false,ring:false})
const site:Site={surface:()=>({y:10}),deck:()=>undefined,relief:()=>10,paving:()=>7}
// A tram street from west to east with a side road to the south at its middle.
const line=(x0:number,x1:number,z:number):Point[]=>Array.from({length:141},(_,i)=>[x0+(x1-x0)*i/140,10,z])
const bend=(x:number,z:number,s:number):Point[]=>[0,1,2,3,4].map(i=>[x+s*8*Math.sin(i*Math.PI/4),10,z*Math.cos(i*Math.PI/4)])
const data={version:1,modes:{car:[
  {p:line(-700,700,3.4),v:11,w:1,d:2,next:[[1,bend(700,3.4,1)]] as [number,Point[]][]},
  {p:line(700,-700,-3.4),v:11,w:1,d:2,next:[[0,bend(-700,-3.4,-1)]] as [number,Point[]][]}]}}
const rails:number[]=[]
for(let x=-700;x<=700;x+=10)rails.push(x,0)
const town=()=>build([way([-700,0,0,0,700,0],4),way([0,0,0,1500],1)],rails,[-1500,-1500,1500,1500],true,drivenLanes(data,rails))
const start=17*3600,focus={x:0,z:30}

// The side road dips just before the junction, and the detailed ground with its wider road arrives there last.
const dip=(z:number)=>10-.8*Math.exp(-(((z-22)/6)**2))
function run(hz:number,seconds:number,check=true,loads=-1){
  let clock=start
  const here=(z:number)=>z>1000||clock>=start+loads,rough:Site={surface:(x,z)=>({y:here(z)?dip(z):10}),deck:()=>undefined,relief:()=>10,paving:(x,z)=>here(z)?z<6||x>-4&&x<7?7:0:undefined}
  const height=loads<0?()=>10:(z:number)=>dip(z)
  const flow=new Flow(town(),loads<0?site:rough),traffic=createTraffic(data,{surface:(x,z)=>z<6||loads<0||here(z)?{y:height(z)}:null},{},undefined,1.5)
  let entered=0,left=0,before=new Map<number,{x:number;y:number;z:number;v:number;type:string;d:number;street:boolean}>()
  const streets:Streets={open:traffic.open,close:traffic.close,leaving:traffic.leaving,
    enter:(key,car)=>{const taken=traffic.enter(key,car);if(taken)entered++;return taken},
    release:id=>{left++;traffic.release(id)}}
  for(let i=0;i<=seconds*hz;i++){
    clock=start+i/hz
    if(flow.door!==streets)exchange(flow,streets)
    const actors=traffic.update({dt:i?1/hz:0,clock,focus,limit:Infinity,range:320})
    const bodies:Body[]=actors.map(a=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:2.4,w:.97,speed:a.speed}))
    flow.advance(clock,focus.x,focus.z,bodies)
    const cars=flow.visible(clock,focus.x,focus.z)
    traffic.around(cars.map(a=>({id:a.id,x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:a.type==='car'?2.25:2.66,w:1,speed:a.speed})),()=>exchange(flow,streets))
    if(!check)continue
    const now:typeof before=new Map()
    for(const a of [...actors,...cars]){
      assert.ok(!now.has(a.id),a.id+' exists twice at '+i/hz)
      now.set(a.id,{x:a.x,y:a.y,z:a.z,v:a.speed,type:a.type??'',d:Math.sqrt(a.d),street:actors.some(b=>b===a)})
    }
    for(const [id,a] of now){
      const was=before.get(id)
      if(!was)assert.ok(!i||a.d>280,id+' appeared at '+a.x+','+a.z)
      else{
        assert.ok(Math.hypot(a.x-was.x,a.z-was.z)<Math.max(a.v,was.v)/hz+.25,id+' jumped at '+a.x+','+a.z)
        if(a.street!==was.street){
          const way=Math.hypot(a.x-was.x,a.z-was.z)*hz,where=` at ${a.x},${a.z}, ${was.v} to ${a.v} m/s`
          assert.ok(a.v>was.v-1,id+' stopped dead on changing layer'+where)
          assert.ok(Math.abs(way-a.v)<.5+a.v*.2,id+' moved at '+way+' m/s on changing layer'+where)
        }
        // A tenth of a second of the way down to the real ground, and no more.
        assert.ok(Math.abs(a.y-was.y)<.12+2.4/hz,id+' dropped by '+(was.y-a.y).toFixed(2)+' at '+a.x+','+a.z)
        assert.equal(a.type,was.type)
      }
    }
    for(const [id,a] of before)assert.ok(now.has(id)||a.d>280,id+' vanished at '+a.x+','+a.z)
    before=now
    if(i%hz===0){
      const boxes=bodies.concat(cars.map(a=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:2.25,w:.95,speed:0})))
      boxes.forEach((a,j)=>{for(let k=0;k<j;k++)assert.ok(!overlaps(a,boxes[k],-.3),'overlap at '+a.x+','+a.z)})
    }
  }
  return {entered,left}
}

for(const hz of [15,60])test('cars cross between a side road and a tram street exactly once at '+hz+' Hz',()=>{
  const {entered,left}=run(hz,120)
  assert.ok(entered>4,entered+' cars drove out')
  assert.ok(left>1,left+' cars turned in')
})
for(const hz of [15,60])test('nobody jumps or vanishes when the ground of a side road loads, at '+hz+' Hz',()=>{
  const {entered,left}=run(hz,200,true,40.03)
  assert.ok(entered>1,entered+' cars drove out')
  assert.ok(left>0,left+' cars turned in')
})
test('a car waits on the side road until its whole turn is clear',()=>{
  const flow=new Flow(town(),site)
  let asked=0
  const streets:Streets={open:()=>0,close(){},leaving:()=>[],release(){},enter:()=>{asked++;return false}}
  for(let i=0;i<=900;i++){
    exchange(flow,streets)
    flow.advance(start+i/15,focus.x,focus.z)
    for(const a of flow.visible(start+i/15,focus.x,focus.z))assert.ok(a.z>5,'on the tram street at '+a.z)
  }
  assert.ok(asked>50)
})
test('a car is drawn at its place right up to the end of the side road',()=>{
  const flow=new Flow(town(),site),streets:Streets={open:()=>0,close(){},leaving:()=>[],release(){},enter:()=>false}
  let car:ReturnType<Flow['offers']>[number]|undefined,i=0
  for(;!car&&i<900;i++){exchange(flow,streets);flow.advance(start+i/10,focus.x,focus.z);car=flow.offers()[0]}
  assert.ok(car)
  const end=flow.links.length[flow.cars.link[car.i]],at=(s:number)=>{
    flow.cars.s[car.i]=s
    const row=flow.visible(start+i/10,focus.x,focus.z).find(a=>a.id===car.id)
    assert.ok(row)
    return row.z
  }
  const from=at(end-6)
  for(const left of [4,2,1,.2])assert.ok(Math.abs(from-at(end-left)-(6-left))<.05,left+' m before the end')
})
test('a car that arrives fast at an empty tram street can turn in',()=>{
  const traffic=createTraffic(data,{surface:()=>({y:10})},{},[{id:1,kind:'car',edge:0,s:5,speed:0}])
  // Little of the street is left beyond this turn.
  const z=[60,45,30,14],lane={x:z.map(()=>668),y:z.map(()=>10),z,length:46}
  traffic.advance(0,[],focus)
  assert.notEqual(traffic.open(2,lane,true),undefined)
  assert.ok(traffic.enter(2,{key:2,id:3,type:'car',half:2.25,s:40,v:17}))
})
test('a side road that joins a bus lane at a slant keeps its first car out of the way of the bus',()=>{
  // As at Viikin tiedepuisto: only buses use this lane, and the way out for cars lies beyond it.
  const heading=[.8,.6] as const,at=(d:number):Point=>[d*heading[0],10,d*heading[1]]
  const lane={x:[-40,-20,-10,0].map(d=>at(d)[0]),y:[10,10,10,10],z:[-40,-20,-10,0].map(d=>at(d)[2]),length:40}
  const buses=[{p:line(-300,300,-1.5),v:8,w:2,next:[[0,[[300,10,-1.5],[301,10,-1.5]]]] as [number,Point[]][]}]
  const cars=[{p:Array.from({length:60},(_,i)=>at(12+5*i)),v:8,w:1,next:[[0,[at(307),at(308)]]] as [number,Point[]][]}]
  const traffic=createTraffic({version:1,modes:{car:cars,bus:buses}},{surface:()=>({y:10})},{},[{id:1,kind:'bus',edge:0,s:200,speed:5}])
  traffic.advance(0,[],{x:0,z:0})
  const back=traffic.open(2,lane,true)
  assert.ok(back!==undefined)
  const [x,y,z]=at(-back-.8-2.66),van={id:7,x,y,z,tx:heading[0],tz:heading[1],h:2.66,w:1,speed:0}
  traffic.around([van])
  const look=()=>traffic.inspect({x:0,z:0},900)[0]
  for(let i=0;i<600&&look().x<20;i++)traffic.advance(.1,[],{x:0,z:0})
  const bus=look()
  assert.ok(bus.x>=20,`the bus still stands at ${bus.x.toFixed(1)} behind a van that waits ${back.toFixed(1)} m back, held by ${bus.blockedBy}`)
})
