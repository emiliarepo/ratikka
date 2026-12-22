import test from 'node:test'
import assert from 'node:assert/strict'
import {createHall} from '../web/life/tripla/hall.js'
import {demand} from '../web/life/central-passengers/flow.js'

const stops=[{name:'Pasila',s:100,side:1,platform:'2'},{name:'Lentoasema',s:500,side:1,platform:'1'}]
const paths={routes:{'I-0':{line:'I',length:1000,points:[[0,0,0],[1000,0,0]],stops}}}
type Hall=ReturnType<typeof createHall>
type Moment=Parameters<Hall['update']>[0]
type Actor=Moment['out'][number]
const inside={u:24,v:-75,y:33.5}

function run(hz:number,seconds:number,hour:number,options:{eye?:Moment['eye'];walker?:Moment['walker'];doors?:(t:number)=>number;seen?:()=>boolean}={}){
  const hall=createHall(paths,()=>31.9),frames:Actor[][]=[]
  for(let i=0;i<=seconds*hz;i++){
    const out:Actor[]=[],t=i/hz
    hall.update({dt:i?1/hz:0,clock:hour*3600+t,hour,level:demand(hour),eye:options.eye??inside,walker:options.walker,
      trains:[{key:'I-0',s:101,doors:options.doors?.(t)??0}],seen:options.seen??(()=>true),out,world:(u,v)=>({x:u,z:v}),yaw:0})
    frames.push(out)
  }
  return {hall,frames}
}
const indoors=(a:Actor)=>a.z< -64&&a.z> -139

for(const hz of [15,60])test('people of the Pasila hall walk without jumps at '+hz+' Hz, and nobody appears or vanishes in it',()=>{
  const {frames}=run(hz,240,16)
  let queue=0,reading=0
  for(let i=1;i<frames.length;i++){
    const before=new Map(frames[i-1].map(a=>[a.id,a])),now=new Map(frames[i].map(a=>[a.id,a]))
    for(const a of frames[i]){
      const b=before.get(a.id)
      if(b)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<2.4/hz,a.id+' jumps')
      else assert.ok(!indoors(a),a.id+' appears at '+a.x+','+a.z)
      // Shops, benches, ticket machines and the kiosk stay clear.
      if(a.id<13_800_000||!indoors(a))continue
      if(a.z> -116)assert.ok(a.x> -7.6&&a.x<56)
      assert.ok(!(Math.abs(a.x-24.2)<2.5&&Math.abs(a.z+107.5)<2.5),'kiosk')
      for(const u of [10,38])for(const v of [-82,-101])assert.ok(!(Math.abs(a.x-u)<2.6&&Math.abs(a.z-v)<.55),'bench at '+a.x+','+a.z)
      assert.ok(!(a.x>15&&a.x<19.2&&Math.abs(a.z+66.5)<.5),'ticket machines')
      if(!a.speed&&Math.abs(a.x-24.2)<.3&&a.z< -98)queue++
      if(a.look)reading++
    }
    for(const b of frames[i-1])if(!now.has(b.id))assert.ok(!indoors(b),b.id+' vanishes at '+b.x+','+b.z)
  }
  assert.ok(queue>0&&reading>0)
})
test('the hall is busy in the rush hour and nearly empty at night',()=>{
  const mean=(hour:number)=>{
    const {frames}=run(4,300,hour)
    return frames.reduce((n,f)=>n+f.filter(indoors).length,0)/frames.length
  }
  const [rush,noon,night]=[mean(16),mean(12),mean(1)]
  assert.ok(rush>noon*1.3,rush+' '+noon)
  assert.ok(night<6&&night<noon/4,noon+' '+night)
})
test('people come up the stairs after a train has opened its doors',()=>{
  const climbing=(open:boolean)=>{
    const {frames}=run(10,60,16.5,{doors:t=>open&&t>5&&t<30?1:0,eye:{u:63.7,v:-138,y:33.5}}),ids=new Set<number>()
    for(const [i,f] of frames.entries())if(i>70)for(const a of f)if(a.x>62&&a.z< -145&&a.z> -158&&a.speed)ids.add(a.id)
    return ids.size
  }
  assert.ok(climbing(true)>climbing(false)+3)
})
test('more people come up from a long-distance train than from a commuter train, and only once',()=>{
  const up=(far:Moment['far'],doors:number)=>{
    const hall=createHall(paths,()=>31.9),ids=new Set<number>()
    for(let t=0;t<90;t+=.1){
      const out:Actor[]=[]
      hall.update({dt:t?.1:0,clock:59400+t,hour:16.5,level:demand(16.5),eye:{u:63.7,v:-138,y:33.5},trains:[{key:'I-0',s:101,doors:t>5?doors:0}],
        far:t>5?far:[],seen:()=>true,out,world:(u,v)=>({x:u,z:v}),yaw:0})
      if(t>7)for(const a of out)if(a.x>62&&a.z< -145&&a.z> -158&&a.speed)ids.add(a.id)
    }
    return ids.size
  }
  const none=up([],0),commuter=up([],1),long=up([{uid:'a',track:2}],0)
  assert.ok(long>commuter&&commuter>none,[none,commuter,long].join(' '))
  assert.ok(long<none+30)
})
test('nobody walks through the player',()=>{
  const walker={u:46,v:-90},{frames}=run(15,240,16,{walker})
  for(const f of frames.slice(150))for(const a of f)assert.ok(Math.hypot(a.x-walker.u,a.z-walker.v)>.35)
})

test('people who have come down join the crowd on the platform, and are never in both places',()=>{
  const hall=createHall(paths,()=>31.9),joined=new Set<number>()
  for(let t=0;t<240;t+=.1){
    const out:Actor[]=[]
    hall.update({dt:t?.1:0,clock:57600+t,hour:16,level:demand(16),eye:{u:60,v:-175,y:26},trains:[],seen:()=>true,out,
      world:(u,v)=>({x:u,z:v}),yaw:0,join:(id,x,z,y)=>{
        assert.ok(z< -160&&y<25&&x>-40&&x<75)
        assert.ok(!joined.has(id))
        joined.add(id)
        return true
      }})
    if(t)assert.ok(!out.some(a=>joined.has(a.id)&&!a.speed))
  }
  assert.ok(joined.size>10,joined.size+' joined')
})
