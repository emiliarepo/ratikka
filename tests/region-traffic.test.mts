import test from 'node:test'
import assert from 'node:assert/strict'
import {Flow,type Body,type FlowCar} from '../web/life/traffic/flow/index.js'
import {Streets} from '../web/life/traffic/flow/streets.js'
import {Tracks} from '../web/life/traffic/flow/tracks.js'
import {share} from '../web/life/traffic/flow/day.js'
import {estimate,flatWays,packRoads,packedWays,type Way} from '../web/life/traffic/flow/map.js'
import {build,type Net} from '../web/life/traffic/flow/net.js'
import {halves} from '../web/life/traffic/hitch.js'
import {turnLine,type Site} from '../web/life/traffic/flow/lanes.js'
import {createTraffic,overlaps} from '../web/life/traffic/index.js'

const way=(p:number[],rank:number,more:Partial<Way>={}):Way=>({p,rank,speed:rank===5?22:13,daily:rank===5?50000:9000,
  oneway:false,forward:1,back:1,bridge:false,ring:false,...more})
const flat:Site={surface:()=>({y:10}),deck:()=>undefined,relief:()=>10,paving:()=>7}
const bounds=[-1500,-1500,1500,1500] as const
// A motorway, two main roads crossing at a junction and a side street.
const town=()=>[
  way([-1500,-300,1500,-300],5,{oneway:true,forward:2,back:0}),
  way([1500,-320,-1500,-320],5,{oneway:true,forward:2,back:0}),
  way([-1500,0,-600,0,0,0,400,0,1500,0],4),way([0,-250,0,0,0,300,0,1500],4),way([400,0,400,300,0,300],1),way([-600,0,-600,1500],4)]
const at=17.5*3600
const net=()=>build(town(),bounds)
const box=(a:FlowCar)=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),
  h:{car:2.25,van:2.66,lorry:4.7,artic:8.2,bus:6}[a.type],w:a.type==='car'?.95:1.25})
// A lorry with a trailer has two bodies.
const bodies=(a:FlowCar)=>a.type==='artic'?halves(a).map(b=>({...b,id:a.id,y:a.y,w:1.25})):[{...box(a),id:a.id}]
const copy=(rows:readonly FlowCar[])=>rows.map(r=>({...r}))
const near=(n:Net,x:number,z:number)=>{
  let best=Infinity
  for(let e=0;e<n.from.length;e++)if(n.open[e])for(let i=n.first[e]+1;i<n.first[e+1];i++){
    const ax=n.points[2*i-2],az=n.points[2*i-1],dx=n.points[2*i]-ax,dz=n.points[2*i+1]-az
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)))
    best=Math.min(best,Math.hypot(ax+dx*t-x,az+dz*t-z))
  }
  return best
}

test('the same journey meets the same traffic at 15 and 60 Hz',()=>{
  const run=(hz:number)=>{
    const flow=new Flow(net(),flat)
    for(let i=0;i<=40*hz;i++)flow.advance(at+i/hz,i/hz*12,20)
    return copy(flow.visible(at+40,480,20)).sort((a,b)=>a.id-b.id)
  }
  const slow=run(15),fast=run(60)
  assert.ok(slow.length>20)
  assert.deepEqual(slow.map(a=>a.id),fast.map(a=>a.id))
  slow.forEach((a,i)=>assert.ok(Math.hypot(a.x-fast[i].x,a.z-fast[i].z)<1e-3))
})

test('continuing or jumping to a time gives that time its own traffic',()=>{
  const fresh=(clock:number)=>{const f=new Flow(net(),flat);f.advance(clock,0,20);return copy(f.visible(clock,0,20))}
  const flow=new Flow(net(),flat)
  for(let i=0;i<100;i++)flow.advance(at+i/10,0,20)
  for(const clock of [at+4000,at-9000]){
    flow.advance(clock,0,20)
    assert.deepEqual(copy(flow.visible(clock,0,20)),fresh(clock))
  }
})

test('traffic that gets going in steps ends up like traffic that starts at once',()=>{
  let asked=0
  const site:Site={...flat,paving:()=>{asked++;return 7}}
  const once=new Flow(net(),site)
  once.advance(at,0,20)
  const whole=asked,flow=new Flow(net(),site)
  // It has been running somewhere else before.
  flow.advance(at-5000,900,20)
  let pictures=0,most=0
  for(;pictures<2000;pictures++){
    asked=0
    flow.approach(at,0,20,0)
    most=Math.max(most,asked)
    if(flow.now===once.now)break
  }
  assert.ok(pictures>50&&pictures<300,`${pictures} pictures`)
  assert.ok(most<whole/3,`${most} of ${whole} questions in one picture`)
  flow.approach(at,0,20,0)
  assert.deepEqual(copy(flow.visible(at,0,20)),copy(once.visible(at,0,20)))
  // Then it runs on, and whoever comes up in the middle of it gets all of it.
  const early=new Flow(net(),site)
  for(let i=0;i<10;i++)early.approach(at,0,20,0)
  for(let i=1;i<=60;i++){
    flow.approach(at+i/20,0,20,0)
    once.advance(at+i/20,0,20);early.advance(at+i/20,0,20)
  }
  assert.deepEqual(copy(flow.visible(at+3,0,20)),copy(once.visible(at+3,0,20)))
  assert.deepEqual(copy(early.visible(at+3,0,20)),copy(once.visible(at+3,0,20)))
})

test('a shared underground frame paces the first traffic even with several ticks, and an exit finishes it',t=>{
  const whole=new Flow(net(),flat),stepped=new Flow(net(),flat)
  whole.advance(at,0,20)
  let now=0
  t.mock.method(performance,'now',()=>now+=5)
  stepped.underground(()=>{
    for(let i=0;i<8;i++)stepped.advance(at,0,20)
  })
  assert.ok(stepped.now<whole.now)
  stepped.advance(at,0,20)
  assert.deepEqual(copy(stepped.visible(at,0,20)),copy(whole.visible(at,0,20)))
  stepped.begin()
  for(let i=0;i<500;i++)stepped.underground(()=>stepped.advance(at,0,20))
  assert.equal(stepped.now,whole.now)
  assert.deepEqual(copy(stepped.visible(at,0,20)),copy(whole.visible(at,0,20)))
})

test('a slow underground start catches up without throwing away the settled cars',t=>{
  const whole=new Flow(net(),flat),stepped=new Flow(net(),flat)
  let now=0
  t.mock.method(performance,'now',()=>now+=20)
  for(let i=0;i<=100;i++){
    const clock=at+i/10
    whole.advance(clock,0,20)
    stepped.underground(()=>stepped.advance(clock,0,20))
  }
  for(let i=0;i<500&&stepped.starting;i++)stepped.underground(()=>stepped.advance(at+10,0,20))
  assert.equal(stepped.starting,false)
  stepped.advance(at+10,0,20)
  assert.deepEqual(copy(stepped.visible(at+10,0,20)),copy(whole.visible(at+10,0,20)))
})

test('a timetable jump during setup starts at the new time',t=>{
  const whole=new Flow(net(),flat),stepped=new Flow(net(),flat)
  let now=0
  t.mock.method(performance,'now',()=>now+=20)
  stepped.underground(()=>stepped.advance(at,0,20))
  const later=at+3600
  stepped.underground(()=>stepped.advance(later,0,20))
  assert.ok(stepped.now>=later*10-50)
  for(const flow of [whole,stepped])flow.advance(later,0,20)
  assert.deepEqual(copy(stepped.visible(later,0,20)),copy(whole.visible(later,0,20)))
})

test('phone detail does not shrink the traffic area partway through the first start',t=>{
  const whole=new Flow(net(),flat),stepped=new Flow(net(),flat)
  const street=new Streets(stepped,{}),reference=new Streets(whole,{})
  let now=0
  t.mock.method(performance,'now',()=>now+=10)
  whole.advance(at,0,20)
  reference.scale(0,true)
  do{
    stepped.underground(()=>stepped.advance(at,0,20))
    street.scale(0,true)
    if(stepped.starting)assert.deepEqual(stepped.visible(at,0,20),[])
    assert.ok(now<20000)
  }while(stepped.starting)
  assert.deepEqual(stepped.reach,whole.reach)
  for(const time of [at,at+1,at+5,at+10]){
    for(const flow of [stepped,whole])flow.advance(time,0,20)
    const cars=copy(whole.visible(time,0,20,215,215))
    assert.ok(cars.length)
    assert.deepEqual(copy(stepped.visible(time,0,20,215,215)),cars)
  }
})

test('cars never jump, overlap, appear in view or drive on the left',()=>{
  const flow=new Flow(net(),flat),known=new Map<number,FlowCar>()
  let most=0
  for(let i=0;i<=1800;i++){
    const clock=at+i/20
    flow.advance(clock,0,20)
    const cars=copy(flow.visible(clock,0,20)),now=new Set(cars.map(c=>c.id))
    most=Math.max(most,cars.length)
    for(const c of cars){
      const was=known.get(c.id)
      if(was)assert.ok(Math.hypot(c.x-was.x,c.z-was.z)<=Math.max(c.speed,was.speed)*.05+.3,'jump of '+c.id)
      else if(i)assert.ok(c.d>300**2,'appeared at '+Math.sqrt(c.d))
      if(Math.abs(c.z)<5&&Math.abs(c.x)>40&&Math.abs(c.x)<380){
        const east=-Math.sin(c.yaw)
        assert.ok(east*c.z>0,'wrong side at '+c.x+','+c.z)
      }
    }
    for(const [id,c] of known)if(!now.has(id))assert.ok(c.d>300**2,'vanished at '+Math.sqrt(c.d))
    known.clear()
    for(const c of cars)known.set(c.id,c)
    if(i%10===0){
      const all=cars.map(box)
      all.forEach((a,j)=>{for(let k=0;k<j;k++)assert.ok(!overlaps(a,all[k],-.12),'overlap at '+a.x+','+a.z)})
    }
  }
  assert.ok(most>30)
})

test('traffic follows the hour',()=>{
  assert.ok(share(8*3600)>5*share(3*3600))
  const count=(clock:number)=>{const f=new Flow(net(),flat);f.advance(clock,0,20);return f.population}
  assert.ok(count(at)>4*count(3*3600))
})

test('roads that cross without a shared point have no junction',()=>{
  const roads=[way([-1500,0,1500,0],4),way([0,-1500,0,1500],4)]
  assert.equal(build(roads,bounds).from.length,2)
  assert.equal(build(roads,bounds,false).from.length,4)
})

test('queues on unrelated roads leave the same traffic passing on a clear road',()=>{
  const roads=[0,50,100,150].map(z=>way([-1500,z,1500,z],4,{oneway:true,back:0,daily:20000}))
  const stops=[50,100,150].map(z=>({x:0,y:10,z,tx:1,tz:0,h:4,w:3,speed:0}))
  const passing=(obstacles:Body[])=>{
    const flow=new Flow(build(roads,bounds),flat),ids=new Set<number>()
    for(let i=0;i<3600;i++){
      flow.advance(at+i/10,0,20,obstacles)
      // Let the initial cars pass. Only later arrivals cross in the last two minutes.
      if(i>=2400)for(const car of flow.visible(at+i/10,0,20))
        if(Math.abs(car.z)<10&&Math.abs(car.x)<4)ids.add(car.id)
    }
    return ids
  }
  const clear=passing([])
  assert.ok(clear.size>0)
  assert.deepEqual(passing(stops),clear)
})

test('two motorway carriageways that join let both queues through',()=>{
  const roads=[way([-1500,0,0,0],5,{oneway:true,forward:1,back:0,daily:30000}),
    way([-1450,-400,-150,-30,0,0],5,{oneway:true,forward:1,back:0,daily:30000}),
    way([0,0,1500,0],5,{oneway:true,forward:1,back:0,daily:30000})]
  const flow=new Flow(build(roads,bounds),flat),since=new Map<number,number>(),from={a:new Set<number>(),b:new Set<number>()}
  const side=new Map<number,'a'|'b'>()
  let longest=0
  for(let i=0;i<=2400;i++){
    flow.advance(at+i/10,0,20)
    const cars=copy(flow.visible(at+i/10,0,20))
    for(const c of cars){
      since.set(c.id,c.speed>.5?0:(since.get(c.id)??0)+.1)
      longest=Math.max(longest,since.get(c.id)??0)
      if(c.x<-160)side.set(c.id,c.z<-15?'b':'a')
      const s=side.get(c.id)
      if(c.x>30&&s)from[s].add(c.id)
    }
    if(i%10===0){
      const all=cars.map(box)
      all.forEach((a,j)=>{for(let k=0;k<j;k++)assert.ok(!overlaps(a,all[k],-.2),'overlap at '+a.x+','+a.z)})
    }
  }
  assert.ok(from.a.size>20&&from.b.size>20,from.a.size+' and '+from.b.size+' cars')
  assert.ok(longest<60,'a car stood for '+longest+' s')
})

test('a driver keeps the same speed when the loaded paving lengthens a bend',()=>{
  let loaded=false
  const site:Site={...flat,paving:(x,z)=>loaded?Math.abs((x<-15?z:-x)+4)<3?7:0:undefined}
  const flow=new Flow(build([way([-500,0,0,0],4),way([0,0,0,500],4)],[-450,-450,450,450]),site,undefined,0)
  flow.advance(at,0,0)
  loaded=true
  for(let i=1;i<=21;i++)flow.advance(at+i/10,0,0)
  assert.ok(flow.accept(0,876,'car',466,5))
  let old:FlowCar|undefined
  for(let i=22;i<120;i++){
    const clock=at+i/10
    flow.advance(clock,0,0)
    const [car]=flow.visible(clock,0,0)
    if(old)assert.ok(Math.hypot(car.x-old.x,car.z-old.z)<=Math.max(car.speed,old.speed)*.13+.06)
    old={...car}
  }
  assert.ok(old&&old.z>15)
})

test('lanes run straight on where the paving changes from one section to the next',()=>{
  // The map cuts the road at x=0, and the second half has a lay-by along one side.
  const roads=[way([-1500,0,0,0],4,{speed:19}),way([0,0,1500,0],4,{speed:19}),way([0,0,0,-600],1)]
  const site:Site={...flat,paving:(x,z)=>Math.abs(z)<3.6||x>0&&z>0&&z<7?7:0}
  const flow=new Flow(build(roads,bounds),site),known=new Map<number,number>()
  for(let i=0;i<=900;i++){
    flow.advance(at+i/10,0,20)
    for(const c of flow.visible(at+i/10,0,20)){
      if(Math.abs(c.z)>9||Math.abs(c.x)>200)continue
      const was=known.get(c.id)
      if(was!==undefined)assert.ok(Math.abs(c.z-was)<.6,'sideways at '+c.x+','+c.z)
      known.set(c.id,c.z)
    }
  }
  assert.ok(known.size>10)
})

test('a road without its deck stays empty over the gap',()=>{
  const roads=[way([-1500,0,-60,0],5,{oneway:true,forward:2,back:0}),
    way([-60,0,60,0],5,{oneway:true,forward:2,back:0,bridge:true}),
    way([60,0,1500,0],5,{oneway:true,forward:2,back:0})]
  const low=(x:number)=>Math.abs(x)<40?1:10
  const site:Site={...flat,relief:low,surface:x=>({y:low(x)})}
  const flow=new Flow(build(roads,bounds),site)
  let west=0,east=0
  for(let i=0;i<300;i++){
    flow.advance(at+i/5,0,30)
    for(const c of flow.visible(at+i/5,0,30)){
      assert.ok(Math.abs(c.x)>=38,'over the gap at '+c.x)
      assert.ok(c.y>9.9)
      if(c.x<0)west++
      else east++
    }
  }
  assert.ok(west&&east)
})

test('drivers stop for a body on the road and then carry on',()=>{
  const flow=new Flow(net(),flat),body:Body={x:120,y:10,z:1.6,tx:0,tz:1,h:.4,w:.4,speed:0}
  for(let i=0;i<900;i++){
    flow.advance(at+i/10,60,20,[body])
    if(i>20)for(const c of flow.visible(at+i/10,60,20))
      assert.ok(!overlaps(box(c),body,0),'ran over at '+c.x+','+c.z)
  }
  const held=flow.visible(at+89.9,60,20).filter(c=>c.z>.5&&c.z<3&&c.x>0&&c.x<120&&c.speed<.5).length
  assert.ok(held>0)
  for(let i=900;i<1300;i++)flow.advance(at+i/10,60,20,[])
  assert.equal(flow.visible(at+129.9,60,20).filter(c=>c.z>.5&&c.z<3&&c.x>60&&c.x<115&&c.speed<.5).length,0)
})

test('the interacting controller queues behind flow vehicles',()=>{
  const line=(x0:number,x1:number)=>[[x0,10,0],[x1,10,0]] as const
  const road=[{p:line(0,300),v:10,w:1,next:[[1,[[300,10,0],[301,10,0]]] as const]},
    {p:line(301,900),v:10,w:2,next:[]}]
  const ground={surface:()=>({y:10})}
  const run=(blocked:boolean)=>{
    const traffic=createTraffic({version:1,modes:{car:road}},ground,{},[{id:1,kind:'car',edge:0,s:20,speed:5}])
    traffic.around(blocked?[{x:150,y:10,z:0,tx:1,tz:0,h:2.25,w:1,speed:0}]:[])
    for(let i=0;i<250;i++)traffic.advance(.1,[],{x:150,z:0})
    return traffic.inspect({x:150,z:0},900)[0].x
  }
  assert.ok(run(false)>200)
  const stopped=run(true)
  assert.ok(stopped>130&&stopped<146,'stopped at '+stopped)
})

test('surveyed directions and packed rows replace the estimates',()=>{
  const street=[[7,[[0,0],[200,0]],'Katu']] as const,none=new Set<number>()
  const known=(x0:number,x1:number)=>[{id:7,x0,z0:0,x1,z1:0,v:8}]
  assert.equal(estimate([],street,none)[0].oneway,false)
  assert.equal(estimate([],street,none,known(0,200))[0].oneway,true)
  assert.equal(estimate([],street,none,[...known(0,200),...known(200,0)])[0].oneway,false)
  assert.equal(flatWays({version:1},true),undefined)
  const [w]=packedWays(flatWays({ways:[[5,3,2,0,80,40000,0,0,1000,0,500,20]]},true)!)
  assert.deepEqual(w.p,[0,0,100,0,150,2])
  assert.ok(w.bridge&&w.oneway&&!w.ring)
  assert.throws(()=>flatWays({ways:[[5,3]]},true))
})

test('source roads pack to the rows the client reads',()=>{
  const line=[[0,0],[1000,5],[1500,25]] as const
  const roads=[['Kehä I','trunk',1,3,0,80,line],['Kehä I','trunk_link',3,1,0,0,line],['Kehä I','secondary',1,2,0,0,line],
    ['Kuja','residential',0,2,1,30,line],[null,'tertiary',5,2,0,50,line]] as const
  const rows=packRoads(roads),ways=packedWays(flatWays({ways:rows},true)!)
  assert.deepEqual(ways.map(w=>w.rank),[5,3,4,1,2])
  assert.deepEqual(ways.map(w=>[w.forward,w.back]),[[3,0],[1,0],[2,0],[1,1],[1,0]])
  assert.deepEqual(ways.map(w=>Math.round(w.speed*3.6)),[80,60,80,30,30])
  assert.deepEqual(ways.map(w=>w.daily),[63000,7000,63000,1400,4500])
  assert.deepEqual(ways.map(w=>[w.oneway,w.bridge,w.ring]),[[true,false,false],[true,true,false],[true,false,false],[false,false,false],[true,false,true]])
  for(const w of ways)assert.deepEqual(w.p,[0,0,100,.5,150,2.5])
  assert.equal(packedWays(flatWays({ways:rows},false)!).length,3,'phones keep to the main roads')
  // The bits for who may drive: everybody, and buses with taxis alone.
  const [open,shut]=packRoads([['Tie','tertiary',0b111111<<4,1,1,0,line],['Alikulku','tertiary',0b110110<<4|8,1,1,0,line]])
  assert.deepEqual([open[1],shut[1]],[0b111111<<4,0b110110<<4|8],'the rows keep who may drive')
  assert.ok(shut[5]<open[5]/5,'a street without cars is quiet')
})

test('a busy roundabout runs anticlockwise and never locks up',()=>{
  // Drawn from east to north, since z points south. Wide paving shifts the lane outwards by up to 4 m.
  const at8=(i:number)=>[11*Math.cos(-i*Math.PI/4),11*Math.sin(-i*Math.PI/4)].map(v=>Math.round(v*10)/10)
  const roads=[...Array(4).keys()].map(i=>way([...at8(2*i),...at8(2*i+1),...at8(2*i+2)],4,{oneway:true,back:0,ring:true,speed:8,daily:40000}))
  for(let i=0;i<4;i++){
    const [x,z]=at8(2*i),[u,v]=[Math.sign(Math.round(x)),Math.sign(Math.round(z))]
    roads.push(way([1500*u,1500*v,x,z],4,{daily:16000}))
  }
  const flow=new Flow(build(roads,bounds),flat),since=new Map<number,number>()
  const seen=new Set<number>()
  let longest=0
  for(let i=0;i<=3000;i++){
    const clock=at+i/10
    flow.advance(clock,0,20)
    const cars=copy(flow.visible(clock,0,20)).filter(c=>Math.hypot(c.x,c.z)<60)
    if(i%5===0)cars.flatMap(bodies).forEach((a,j,all)=>{for(let k=0;k<j;k++)assert.ok(a.id===all[k].id||!overlaps(a,all[k],-.4),'overlap at '+a.x+','+a.z)})
    for(const c of flow.visible(clock,0,20)){
      if(c.speed>.5)since.delete(c.id)
      else since.set(c.id,(since.get(c.id)??0)+.1)
      longest=Math.max(longest,since.get(c.id)??0)
      const d=Math.hypot(c.x,c.z)
      if(d>15||c.speed<1)continue
      seen.add(c.id)
      assert.ok((c.x*-Math.cos(c.yaw)-c.z*-Math.sin(c.yaw))/d<.35,'clockwise at '+c.x+','+c.z)
    }
  }
  assert.ok(seen.size>40,seen.size+' cars went round')
  assert.ok(longest<90,'a car stood for '+longest+' s')
})

test('lorries with a trailer bend on their way round',()=>{
  const at8=(i:number)=>[16*Math.cos(-i*Math.PI/4),16*Math.sin(-i*Math.PI/4)].map(v=>Math.round(v*10)/10)
  const roads=[...Array(4).keys()].map(i=>way([...at8(2*i),...at8(2*i+1),...at8(2*i+2)],4,{oneway:true,back:0,ring:true,speed:8,daily:20000}))
  // They come by motorway, which turns into a main road before the roundabout.
  roads.push(way([-1500,0,-150,0],5,{oneway:true,back:0,speed:16}),way([-150,0,-16,0],4,{oneway:true,back:0}),
    way([16,0,1500,0],4),way([0,-16,0,-1500],4),way([0,16,0,1500],4))
  const flow=new Flow(build(roads,bounds),flat),bends=new Map<number,number>()
  let sharpest=0
  for(let i=0;i<=3000;i++){
    flow.advance(at+i/10,0,20)
    const cars=copy(flow.visible(at+i/10,0,20)).filter(c=>Math.hypot(c.x,c.z)<90)
    for(const c of cars){
      if(c.type!=='artic'){assert.equal(c.bend,0);continue}
      const was=bends.get(c.id)
      assert.ok(was===undefined||Math.abs(c.bend-was)<.25,'the tractor of '+c.id+' snapped from '+was+' to '+c.bend)
      bends.set(c.id,c.bend)
      sharpest=Math.max(sharpest,Math.abs(c.bend))
    }
  }
  assert.ok(bends.size>0&&sharpest>.35,bends.size+' lorries bent up to '+sharpest)
})

test('cars keep off the island of a roundabout, also beside its arms',()=>{
  // Asphalt from 9.5 to 14 m from the middle, and arms that open it outwards.
  const ring=(i:number)=>[11.5*Math.cos(-i*Math.PI/6),11.5*Math.sin(-i*Math.PI/6)].map(v=>Math.round(v*10)/10)
  const arcs=[0,3,6,9].map(i=>way([0,1,2,3].flatMap(k=>ring(i+k)),4,{oneway:true,back:0,ring:true,speed:8,daily:20000}))
  const arms=[0,3,6,9].map(i=>{const [x,z]=ring(i);return way([Math.round(x/11.5)*1500,Math.round(z/11.5)*1500,x,z],4,{daily:12000})})
  const paved=(x:number,z:number)=>{
    const d=Math.hypot(x,z)
    return d<9.5?6:d<14||Math.min(Math.abs(x),Math.abs(z))<4.5+Math.max(0,20-d)/2?7:24
  }
  const flow=new Flow(build([...arcs,...arms],bounds),{...flat,paving:paved})
  let seen=0
  for(let i=0;i<=1800;i++){
    flow.advance(at+i/10,0,20)
    for(const c of flow.visible(at+i/10,0,20)){
      const d=Math.hypot(c.x,c.z)
      if(d>16||c.type!=='car'||Math.abs(c.x*-Math.sin(c.yaw)+c.z*-Math.cos(c.yaw))/d>.05)continue
      seen++
      assert.ok(d>10.2&&d<13,'off the lane at '+d.toFixed(1)+' m')
    }
  }
  assert.ok(seen>200)
})

test('a side road gets its turn at a busy main road',()=>{
  const roads=[way([-1500,0,0,0,1500,0],4,{daily:26000}),way([0,1500,0,0],2,{daily:5000})]
  const flow=new Flow(build(roads,bounds),flat),since=new Map<number,number>(),crossed=new Set<number>()
  let longest=0
  for(let i=0;i<=3600;i++){
    flow.advance(at+i/10,0,40)
    for(const c of flow.visible(at+i/10,0,40)){
      since.set(c.id,c.speed>.5?0:(since.get(c.id)??0)+.1)
      longest=Math.max(longest,since.get(c.id)!)
      if(Math.abs(c.x)<8&&c.z>15&&c.z<60&&Math.cos(c.yaw)>0)crossed.add(c.id)
    }
  }
  assert.ok(crossed.size>10,crossed.size+' cars came out')
  assert.ok(longest<60,'a car stood for '+longest.toFixed(0)+' s')
})

test('neighbouring streets keep moving between departure waves',()=>{
  const roads=Array.from({length:16},(_,i)=>way([-1500,20*i-150,1500,20*i-150],1,{speed:10,daily:1400}))
  const flow=new Flow(build(roads,bounds),flat),counts=Array<number>(12).fill(0)
  const passed=new Set<number>()
  for(let i=0;i<1200;i++){
    const clock=16*3600+i/10
    flow.advance(clock,0,0)
    for(const car of flow.visible(clock,0,0))if(Math.abs(car.x)<1&&!passed.has(car.id)){
      passed.add(car.id)
      counts[Math.floor(i/100)]++
    }
  }
  assert.ok(counts.every(n=>n>0),'vehicles passing every ten seconds: '+counts.join(', '))
})

test('weekend demand rises later, peaks around midday and repeats weekly',()=>{
  const at=(day:number,hour:number)=>share((day*24+hour)*3600)
  for(const day of [5,6]){
    assert.ok(at(day,8)<at(0,8))
    assert.ok(at(day,12)>at(day,8))
    assert.ok(at(day,12)>at(day,17))
    assert.equal(at(day,12),at(day-7,12))
    assert.ok(Math.abs(at(day,24)-at(day,24-1/3600))<.0001)
  }
  assert.equal(at(0,8),at(7,8))
})

test('an estimated one-way street draws about the same turns as one direction of its two-way twin',()=>{
  function turns(oneway:boolean){
    const roads=[way([-900,0,0,0],4),way([0,0,0,900],4,{oneway,back:oneway?0:1}),way([0,0,0,-900],4)]
    const flow=new Flow(build(roads,[-900,-900,900,900]),flat,undefined,0),right:number[]=[]
    for(let id=1;id<=24;id++){
      flow.begin()
      flow.advance(at,0,0)
      assert.ok(flow.accept(0,id,'car',855,8))
      for(let i=1;i<=110;i++)flow.advance(at+i/10,0,0)
      const [car]=flow.visible(at+11,0,0)
      assert.ok(Math.abs(car.z)>10)
      if(car.z>0)right.push(id)
    }
    return right
  }
  const both=turns(false)
  assert.ok(both.length>0&&both.length<24)
  // The two-way twin also sends cars into the junction, so a few drivers may choose otherwise.
  assert.ok(Math.abs(turns(true).length-both.length)<=4)
})

test('a two-lane one-way main street keeps both lanes of demand unless another carriageway returns',()=>{
  function shareOfTurns(returnRoad:boolean){
    const outbound={oneway:true,forward:2,back:0}
    const roads=[way([-900,0,0,0],4),way([0,0,0,900],4,outbound),way([0,0,0,-900],4,{oneway:true,back:0})]
    if(returnRoad)roads.push(way([18,900,18,0],4,outbound))
    const flow=new Flow(build(roads,[-900,-900,18,900],true),flat)
    const exits:{f:number;weight:number}[]=flow['exits'](0,false)
    const total=exits.reduce((n,x)=>n+x.weight,0)
    return exits.find(x=>flow.net.forward[x.f]===2)!.weight/total
  }
  assert.ok(Math.abs(shareOfTurns(true)-.5)<.01)
  assert.ok(Math.abs(shareOfTurns(false)-2/3)<.01)
})

test('a street that turns off a busier one gets the cars its count asks for',()=>{
  // A seventh of the traffic belongs on the small street, although nearly all drivers keep to the main road.
  const flow=new Flow(build([way([-900,0,0,0],4,{daily:30000,oneway:true,back:0}),way([0,0,900,0],4,{daily:30000,oneway:true,back:0}),
    way([0,0,0,900],4,{daily:5000,oneway:true,back:0})],[-900,-900,900,900]),flat,undefined,0)
  flow.begin();flow.advance(at,0,0)
  const exits:{f:number;weight:number}[]=flow['exits'](0,false),all=exits.reduce((a,x)=>a+x.weight,0)
  assert.ok(Math.abs(exits.find(x=>flow.net.daily[x.f]===5000)!.weight/all-1/7)<.01)
})

test('more drivers turn into a main street that is short of cars, and fewer into one that has too many',()=>{
  const flow=new Flow(build([way([-900,0,0,0],4),way([0,0,900,0],4),way([0,0,0,900],3)],[-900,-900,900,900]),flat,undefined,0)
  flow.begin();flow.advance(at,0,0)
  const into=(cars:number)=>{
    flow['load']=(link:number)=>flow['owner'][link]>>3===2?cars:1
    flow['countMissing']()
    let n=0
    for(let id=1;id<=600;id++)if(flow['choose'](0,id,0)>>3===2)n++
    return n
  }
  const few=into(30),many=into(0)
  assert.ok(many>few*1.4,`${many} and ${few}`)
  flow['jam'].set(4,1)
  let jammed=0
  for(let id=1;id<=600;id++)if(flow['choose'](0,id,0)>>3===2)jammed++
  assert.ok(jammed<many*.6,`${jammed} and ${many}`)
})

// A tram so many metres beside a small street with a side street every 150 m. Houses stand along all of it.
function tramStreet(away:number,houses:boolean,clock=at){
  const roads:Way[]=[]
  for(let x=-900;x<900;x+=150)roads.push(way([x,0,x+150,0],1,{daily:1400,speed:11}),way([x,0,x,200],1,{daily:1400,speed:11}),way([x,200,x+150,200],1,{daily:1400,speed:11}))
  const site:Site={...flat,hidden:(_x,_y,z)=>houses&&z>60}
  const flow=new Flow(build(roads,[-900,-900,900,900],true),site)
  const x=Array.from({length:361},(_,i)=>-900+5*i)
  flow.tracks=new Tracks([{key:'6-0',x,y:x.map(()=>10),z:x.map(()=>-away),s:x.map(v=>v+900)}])
  let cars=0
  const near:number[]=[],known=new Set<number>()
  for(let i=0;i<=1800;i++){
    flow.advance(clock+i/10,0,-7)
    for(const a of flow.visible(clock+i/10,0,-7)){
      if(i>0&&!known.has(a.id)&&Math.hypot(a.x,a.z+7)<325)near.push(Math.hypot(a.x,a.z+7),a.z)
      known.add(a.id)
      if(i>600&&Math.abs(a.z)<5&&Math.abs(a.x)<150)cars++
    }
  }
  return {cars:cars/1200,near}
}
test('a street that trams drive along is never bare by day, whatever its class',()=>{
  const plain=tramStreet(60,true).cars,day=tramStreet(7,true).cars,night=tramStreet(7,true,3*3600).cars
  assert.ok(day>3&&day>plain*1.5,`${day.toFixed(1)} cars within 150 m, ${plain.toFixed(1)} with the tram a block away`)
  assert.ok(night<day/3,`${night.toFixed(1)} at night`)
})
test('only the lanes clear of the rails ask for more cars on a tram street',()=>{
  const wanted=(z:number)=>{
    const flow=new Flow(build([way([-900,0,900,0],4,{oneway:true,forward:2,back:0})],[-900,-900,900,900],true),flat)
    const x=Array.from({length:361},(_,i)=>-900+5*i)
    flow.tracks=new Tracks([{key:'9-0',x,y:x.map(()=>10),z:x.map(()=>z),s:x.map(v=>v+900)}])
    return flow['demand'][0]
  }
  assert.ok(Math.abs(wanted(-1.7)/wanted(-7)-.5)<.01,`${wanted(-1.7)} and ${wanted(-7)}`)
})
test('cars set out near the player only behind houses, for a tram street that is short of them',()=>{
  const open=tramStreet(7,false).near,hidden=tramStreet(7,true).near
  assert.deepEqual(open,[])
  assert.ok(hidden.length>10)
  for(let i=0;i<hidden.length;i+=2)assert.ok(hidden[i]>110&&hidden[i+1]>60,`${hidden[i].toFixed(0)} m away`)
})

test('a main street with short blocks starts with the cars its count asks for',()=>{
  let room=0,cars=0
  for(const daily of [9000,16000,24000]){
    const roads:Way[]=[]
    for(let x=-600;x<600;x+=60)roads.push(way([x,0,x+60,0],4,{daily}),way([x,0,x,600],1))
    const flow=new Flow(build(roads,[-700,-700,700,700]),flat)
    flow.begin();flow.advance(at,0,0)
    for(const m of flow['mains']){
      room+=m.room
      for(let i=flow['tail'][m.link];i>=0;i=flow.cars.ahead[i])cars++
    }
  }
  assert.ok(room>50&&cars>room*.67,`${cars} of ${room.toFixed(1)}`)
})

test('a car at the start of a ride never comes again as one that drives in later',()=>{
  const roads:Way[]=[]
  for(let x=-600;x<600;x+=60)roads.push(way([x,0,x+60,0],4,{daily:16000}),way([x,0,x,600],1))
  const flow=new Flow(build(roads,[-700,-700,700,700]),flat)
  // Only those who are there from the start.
  flow['feed']=()=>{}
  flow.begin();flow.advance(at,0,0)
  let cars=0
  for(const {link} of flow['mains']){
    const ids=new Set<number>()
    for(let i=flow['tail'][link];i>=0;i=flow.cars.ahead[i]){ids.add(flow['id'][i]);cars++}
    if(ids.size)for(let m=0;m<20000;m++)assert.ok(!ids.has(flow['draw'](flow['owner'][link],m).id),`car ${m}`)
  }
  assert.ok(cars>10)
})

test('cars that join a road never wait for each other in a circle',()=>{
  const fast={oneway:true,back:0,speed:22.2,daily:45000,forward:3}
  const roads=[way([800,-140,121.1,-22.5,62.6,-12.8,-3.2,-3.3],4,fast),
    way([800,-225,285.2,-79.7,175.9,-48.6,-3.2,-3.3],3,{...fast,speed:13.9,daily:7000,forward:1}),
    way([-3.2,-3.3,-94.9,9.4,-189,19.9,-246.6,25.6,-800,80],4,fast)]
  for(let wide=0;wide<3;wide++)for(let inner=0;inner<3;inner++){
    const flow=new Flow(build(roads,[-700,-700,700,700]),flat,undefined,0),c=flow.cars
    flow.begin();flow.advance(at,0,0)
    let id=100
    for(const [lane,k] of flow['lanes']){
      const slip=lane>>3===1,side=lane&3
      if(lane>>3===2)continue
      // The second car on the slip road heads for another lane than the first and is already in the way.
      for(let n=0;n<4;n++){
        assert.ok(flow.accept(lane*2,++id,'car',flow.links.length[k]-(slip?21.5:side===1?22.8:34.2)-6.5*n,0))
        const i=flow['id'].indexOf(id)
        flow['pick'][i]=16+(slip?n%2:side===1?wide:side===0?inner:2)
        flow['wait'][i]=slip?8:12
      }
    }
    for(let i=1;i<=600;i++)flow.advance(at+i/10,0,0)
    for(let i=0;i<flow['high'];i++)assert.ok(c.link[i]<0||flow['wait'][i]<20,`${wide} ${inner}: ${flow['wait'][i].toFixed()} s`)
  }
})

test('a long turn follows the dip in the street and stays above a lower road',()=>{
  const lane=(x:number)=>({x:[x,x+5],z:[0,0],y:[10,10],v:[8,8],length:5})
  const dip=(x:number)=>10-.7*Math.sin(Math.PI*x/54)
  const crossing=(site:Site)=>turnLine(lane(-5),lane(54),8,site)!
  const road=crossing({...flat,surface:x=>({y:dip(x)})})
  for(const [i,x] of road.x.entries())assert.ok(Math.abs(road.y[i]-dip(x))<.01)
  const over=crossing({...flat,surface:x=>({y:x>15&&x<40?5:10})})
  assert.ok(over.y.every(y=>y===10))
})

test('a bus does not speed up halfway across a long bent junction',()=>{
  const lane=(x:number,z:number)=>({x:[x,x],z:[z-5,z],y:[2,2],v:[8,8],length:5})
  const turn=turnLine(lane(-142,-96),lane(-180,-115),8)!
  const step=turn.length/(turn.x.length-1)
  for(let i=1;i<turn.x.length;i++){
    const d=Math.hypot(turn.x[i]-turn.x[i-1],turn.z[i]-turn.z[i-1])
    assert.ok(d<=step+.01,'expected at most '+step+' m, drove '+d)
  }
})

test('both through lanes stay in use where an arterial widens to three lanes',()=>{
  const road=(a:number,b:number,forward:number)=>way([a,0,b,0],4,{oneway:true,forward,back:0,daily:36000})
  const flow=new Flow(build([road(-1500,0,2),road(0,1500,3)],bounds),flat)
  const before=new Set<number>(),lanes=new Map<number,Set<number>>()
  for(let i=0;i<1800;i++){
    flow.advance(at+i/10,0,20)
    for(const a of flow.visible(at+i/10,0,20)){
      if(a.x< -20)before.add(a.id)
      if(!before.has(a.id)||a.x<=20||a.x>=50)continue
      const z=Math.round(a.z),ids=lanes.get(z)??new Set<number>()
      ids.add(a.id);lanes.set(z,ids)
    }
  }
  assert.equal(lanes.size,3)
  for(const ids of lanes.values())assert.ok(ids.size>5)
})

test('both arterial lanes can merge past a side street without touching',()=>{
  const main={oneway:true,back:0,daily:30000}
  const roads=[way([-1500,0,0,0],4,{...main,forward:2}),way([0,0,1500,0],4,main),
    way([0,0,0,900],1,{oneway:true,back:0})]
  const flow=new Flow(build(roads,bounds),flat),before=new Map<number,number>(),passed=new Map<number,Set<number>>()
  for(let i=0;i<1800;i++){
    flow.advance(at+i/10,0,20)
    const cars=flow.visible(at+i/10,0,20).filter(a=>Math.abs(a.x)<90&&Math.abs(a.z)<12)
    for(const a of cars){
      if(a.x< -30)before.set(a.id,Math.round(a.z))
      const z=before.get(a.id)
      if(z===undefined||a.x<30)continue
      const ids=passed.get(z)??new Set<number>()
      ids.add(a.id);passed.set(z,ids)
    }
    const bodies=cars.map(box)
    bodies.forEach((a,j)=>{for(let k=0;k<j;k++)assert.ok(!overlaps(a,bodies[k],-.25),'touch at '+a.x+','+a.z)})
  }
  assert.equal(passed.size,2)
  for(const ids of passed.values())assert.ok(ids.size>5)
})

test('drivers keep clear of the nose of a tram that has just come round a bend',()=>{
  // A quarter of a circle of 20 m, then straight on along x. The lane runs beside the straight on the outside.
  const x:number[]=[],z:number[]=[],s:number[]=[]
  for(let a=-90;a<=0;a+=5){x.push(20*Math.sin(a*Math.PI/180));z.push(20-20*Math.cos(a*Math.PI/180))}
  for(let d=2;d<=80;d+=2){x.push(d);z.push(0)}
  for(let i=0;i<x.length;i++)s.push(i?s[i-1]+Math.hypot(x[i]-x[i-1],z[i]-z[i-1]):0)
  const tracks=new Tracks([{key:'1-0',x,z,y:x.map(()=>10),s}]),line=(from:number,to:number)=>{
    const n=Math.round(to-from),xs=Array.from({length:n+1},(_,i)=>from+i)
    return {x:xs,y:xs.map(()=>10),z:xs.map(()=>-3.1),length:n}
  }
  assert.ok(tracks.zones(line(4,9)).length,'just after the bend')
  assert.equal(tracks.zones(line(30,60)).length,0,'further along the straight')
})

test('kerbed track lookup stays exact across empty space, repeated hits and square borders',async ()=>{
  const {kerbed}=await import('../web/life/traffic/flow/tracks.js')
  const empty=kerbed([])
  assert.equal(empty(0,0),false)
  const hit=kerbed([[0,0,200,0]]) // segment (0,0) -> (20,0), spans 8m squares 0, 1, 2
  assert.equal(hit(-10,0),false)
  assert.equal(hit(10,5),false)
  // Repeated queries inside the same 8m square and crossing square borders at x=8 and x=16
  for(const [x,z,want] of [[0,0,true],[0,1.79,true],[0,1.81,false],[7.9,1.5,true],[8.1,1.5,true],[8.1,2.0,false],[15.9,-1.7,true],[16.1,-1.7,true],[21.7,0,true],[21.9,0,false]] as const){
    assert.equal(hit(x,z),want,`kerbed(${x},${z})`)
  }
})

test('Tracks zones, swings and settle reject distant lanes and match cell boundaries',async ()=>{
  const {Tracks}=await import('../web/life/traffic/flow/tracks.js')
  const track={key:'12-0',x:[0,12,24,36],y:[0,0,0,0],z:[0,0,0,0],s:[0,12,24,36]}
  const tracks=new Tracks([track])
  const farLine={x:[0,10,20],y:[0,0,0],z:[500,500,500],length:20}
  assert.deepEqual(tracks.zones(farLine),[])
  assert.deepEqual(tracks.swings(undefined,farLine,undefined),[])
  assert.equal(tracks.settle({...farLine,x:[...farLine.x],z:[...farLine.z]}),false)
  // Crossing at x=24 sits directly on a 24m cell boundary.
  const cross={x:[24,24,24],y:[0,0,0],z:[-10,0,10],length:20}
  const zones=tracks.zones(cross)
  assert.equal(zones.length,1)
  assert.ok(zones[0].hits.some(h=>h.key==='12-0'&&Math.abs(h.from-24)<1&&Math.abs(h.to-24)<1))
  const swings=tracks.swings(undefined,cross,undefined)
  assert.equal(swings.length,1)
})
