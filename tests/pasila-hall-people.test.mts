import test from 'node:test'
import assert from 'node:assert/strict'
import {createHall} from '../web/life/tripla/hall.js'
import {PASILA_LOW,PASILA_SOUTH,PASILA_TOP,pasilaSouth,doorsOf,footOf,pasilaFloor,pasilaKiosks,pasilaTubes} from '../web/stations/rail/pasila-plan.js'
import {pasilaLanes} from '../web/stations/rail/pasila-stairs.js'
import {demand} from '../web/life/central-passengers/flow.js'

const stops=[{name:'Pasila',s:100,side:1,platform:'2'},{name:'Lentoasema',s:500,side:1,platform:'1'}]
const paths={routes:{'I-0':{line:'I',length:1000,points:[[0,0,0],[1000,0,0]],stops}}}
const [,KIOSK]=pasilaKiosks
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
/** On the escalator that runs up from tracks 1 and 2. */
const onBelt=(a:Actor)=>Math.abs(a.x-pasilaLanes(pasilaTubes[5]).up)<.4&&a.z< -145&&a.z> -158
const indoors=(a:Actor)=>a.z< -64&&Math.abs(a.y-PASILA_TOP)<.01&&!pasilaTubes.some(q=>Math.abs(q.step-a.x)<2&&a.z<q.head+.4)

for(const hz of [15,60])test('people of the Pasila hall walk without jumps at '+hz+' Hz, and nobody appears or vanishes in it',()=>{
  const {frames}=run(hz,240,16)
  let queue=0,reading=0
  for(let i=1;i<frames.length;i++){
    const before=new Map(frames[i-1].map(a=>[a.id,a])),now=new Map(frames[i].map(a=>[a.id,a]))
    for(const a of frames[i]){
      const b=before.get(a.id)
      if(b)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<2.4/hz,a.id+' jumps')
      else assert.ok(!indoors(a),a.id+' appears at '+a.x+','+a.z)
      // Shops, benches, ticket machines, escalators and the kiosks stay clear.
      if(a.id<13_800_000||!indoors(a))continue
      assert.equal(pasilaFloor(a.x,a.z),'free',a.id+' in a wall at '+a.x+','+a.z)
      if(!a.speed&&Math.abs(a.x-KIOSK[0])<.3&&a.z>KIOSK[1]&&a.z<KIOSK[1]+9)queue++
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
    for(const [i,f] of frames.entries())if(i>70)for(const a of f)if(onBelt(a))ids.add(a.id)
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
      if(t>7)for(const a of out)if(onBelt(a))ids.add(a.id)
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
        assert.ok((z< -141||z>-117&&z< -108)&&y<25&&x>-40&&x<75)
        assert.ok(!joined.has(id))
        joined.add(id)
        return true
      }})
    if(t)assert.ok(!out.some(a=>joined.has(a.id)&&!a.speed))
  }
  assert.ok(joined.size>10,joined.size+' joined')
})

for(const hz of [15,60])test('people stand on the escalators of Pasila one behind the other, and walk down beside them, at '+hz+' Hz',()=>{
  const hall=createHall(paths,()=>31.9),doors=new Set<number>()
  let riders=0,walkers=0
  for(let i=0;i<120*hz;i++){
    const out:Actor[]=[],t=i/hz
    hall.update({dt:i?1/hz:0,clock:59400+t,hour:16.5,level:demand(16.5),eye:{u:63.7,v:-138,y:33.5},trains:[{key:'I-0',s:101,doors:t>5?1:0}],
      far:t>5?[{uid:'a',track:2}]:[],seen:()=>true,out,world:(u,v)=>({x:u,z:v}),yaw:0,
      approach:(x,z,y)=>{assert.ok(y===PASILA_LOW&&pasilaTubes.some(q=>Math.abs(q.step-x)<2.6&&Math.abs(z-doorsOf(q))<=3));doors.add(pasilaTubes.findIndex(q=>Math.abs(q.step-x)<2.6))}})
    if(t<40)continue
    const inside=out.filter(a=>a.z< -117&&a.y>PASILA_LOW+.05&&a.y<PASILA_TOP-.05)
    for(const a of inside){
      const tube=pasilaTubes.find(q=>Math.abs(q.step-a.x)<q.width/2&&a.z>footOf(q)&&a.z<q.head)
      assert.ok(tube,'walks through a wall at '+a.x)
      const {up,down,stairs}=pasilaLanes(tube)
      if(a.speed){walkers++;assert.ok(Math.abs(a.x-down)<stairs/2-.2,'on the stairs at '+a.x)}
      else{
        riders++
        assert.ok(Math.abs(a.x-up)<.35,'on the escalator at '+a.x)
        for(const b of inside)if(b!==a&&!b.speed&&Math.abs(b.x-a.x)<.6)assert.ok(Math.abs(b.z-a.z)>.6,'two on one step, '+a.id+' and '+b.id)
      }
    }
  }
  assert.ok(riders>50*hz&&walkers>5*hz,riders+' '+walkers)
  assert.ok(doors.has(5)&&!doors.has(-1))
})

for(const hz of [15,60])test('people take the southern stairs to and from the platforms step by step at '+hz+' Hz',()=>{
  const {frames}=run(hz,150,16,{eye:{u:25,v:-106,y:33.5}}),down=new Set<number>(),up=new Set<number>()
  for(let i=1;i<frames.length;i++){
    const before=new Map(frames[i-1].map(a=>[a.id,a]))
    for(const a of frames[i]){
      const b=before.get(a.id)
      if(!b||a.id<13_800_000||a.z>-64)continue
      assert.ok(Math.abs(a.y-b.y)<2/hz,a.id+' falls at '+a.x+','+a.z)
      if(a.z< -104||a.z> -89||a.y>PASILA_TOP-.05||a.y<24)continue
      const stair=pasilaSouth.find(q=>Math.abs(q.u-a.x)<PASILA_SOUTH.half-.3)
      assert.ok(stair,'through a wall at '+a.x+','+a.z);
      (a.y<b.y?down:up).add(a.id)
    }
  }
  assert.ok(down.size>1&&up.size>1,down.size+' '+up.size)
})
