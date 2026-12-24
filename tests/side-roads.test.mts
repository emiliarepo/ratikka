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
type Edge={p:Point[];v:number;w:number;d:number;next:[number,Point[]][]}
type Data={version:number;modes:{car:Edge[]}}
const data:Data={version:1,modes:{car:[
  {p:line(-700,700,3.4),v:11,w:1,d:2,next:[[1,bend(700,3.4,1)]]},
  {p:line(700,-700,-3.4),v:11,w:1,d:2,next:[[0,bend(-700,-3.4,-1)]]}]}}
const rails:number[]=[]
for(let x=-700;x<=700;x+=10)rails.push(x,0)
const town=()=>build([way([-700,0,0,0,700,0],4),way([0,0,0,1500],1)],rails,[-1500,-1500,1500,1500],true,drivenLanes(data,rails))
// The same streets, where the controller knows a lane along the side road too.
const path=(...p:[number,number][]):Point[]=>p.map(([x,z])=>[x,10,z])
const along=(x0:number,z0:number,x1:number,z1:number)=>path(...Array.from({length:101},(_,i):[number,number]=>[x0+(x1-x0)*i/100,z0+(z1-z0)*i/100]))
const edge=(p:Point[],...next:[number,Point[]][]):Edge=>({p,v:11,w:1,d:2,next})
const known:Data={version:1,modes:{car:[
  edge(along(-700,3.4,-5,3.4),[1,path([-5,3.4],[5,3.4])],[4,path([-5,3.4],[-2.6,4.8],[-1.7,8])]),
  edge(along(5,3.4,700,3.4),[2,bend(700,3.4,1)]),
  edge(along(700,-3.4,5,-3.4),[3,path([5,-3.4],[-5,-3.4])],[4,path([5,-3.4],[0,0],[-1.7,8])]),
  edge(along(-5,-3.4,-700,-3.4),[0,bend(-700,-3.4,-1)]),
  edge(along(-1.7,8,-1.7,1400),[5,path([-1.7,1400],[0,1402],[1.7,1400])]),
  edge(along(1.7,1400,1.7,8),[1,path([1.7,8],[2.6,4.8],[5,3.4])],[3,path([1.7,8],[0,0],[-5,-3.4])])]}}
const start=17*3600,focus={x:0,z:30}

// The side road dips just before the junction, and the detailed ground with its wider road arrives there last.
const dip=(z:number)=>10-.8*Math.exp(-(((z-22)/6)**2))
function run(hz:number,seconds:number,{net=town(),roads=data,seen=(_:{x:number;z:number})=>{},loads=-1}={}){
  let clock=start
  const here=(z:number)=>z>1000||clock>=start+loads,rough:Site={surface:(x,z)=>({y:here(z)?dip(z):10}),deck:()=>undefined,relief:()=>10,paving:(x,z)=>here(z)?z<6||x>-4&&x<7?7:0:undefined}
  const height=loads<0?()=>10:(z:number)=>dip(z)
  const flow=new Flow(net,loads<0?site:rough),traffic=createTraffic(roads,{surface:(x,z)=>z<6||loads<0||here(z)?{y:height(z)}:null},{},undefined,1.5)
  let entered=0,left=0,before=new Map<number,{x:number;y:number;z:number;v:number;type:string;d:number;street:boolean}>()
  const streets:Streets={open:traffic.open,close:traffic.close,cede:traffic.cede,leaving:traffic.leaving,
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
    if(i>hz)actors.forEach(seen)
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
  const {entered,left}=run(hz,200,{loads:40.03})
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
test('only one layer drives a road that both know',()=>{
  const {entered,left}=run(15,180,{roads:known,seen:a=>assert.ok(a.z<45,'two layers on the side road at '+a.z)})
  assert.ok(entered>4,entered+' cars drove out')
  assert.ok(left>1,left+' cars turned in')
})
test('cars drive straight on where the tracks leave the road',()=>{
  const bent=rails.filter((_,i)=>rails[i-i%2]<=0)
  const net=build([way([-700,0,0,0],4),way([0,0,1490,0],4)],bent,[-1500,-1500,1500,1500],true,drivenLanes(known,bent))
  // Without the side road there is no other way on.
  const plain={version:1,modes:{car:known.modes.car.slice(0,4).map(e=>({...e,next:e.next.filter(([i])=>i<4)}))}}
  const {entered,left}=run(15,120,{net,roads:plain,seen:a=>assert.ok(a.x<60,'two layers on the road at '+a.x)})
  assert.ok(entered>4,entered+' cars drove onto the tram street')
  assert.ok(left>4,left+' cars drove off it')
})
