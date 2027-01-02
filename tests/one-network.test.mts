import test from 'node:test'
import assert from 'node:assert/strict'
import {playerId} from '../web/town/ground/solids.js'
import {Ground,type Platform} from '../web/town/ground/spatial.js'
import {createExchange,x54} from '../web/life/walkers/exchange.js'
import {Route,type Point} from '../web/core/route.js'
import {trainBody} from '../web/life/traffic/clearance.js'
import {Flow} from '../web/life/traffic/flow/index.js'
import type {Site} from '../web/life/traffic/flow/lanes.js'
import {flatWays,packRoads,packedWays,type Road} from '../web/life/traffic/flow/map.js'
import {build,exits,pass,TUNNEL} from '../web/life/traffic/flow/net.js'
import {covers,Streets,trackPace,tramTracks} from '../web/life/traffic/flow/streets.js'
import {canStart,clears,holdBehind,reaches,rears,Tracks} from '../web/life/traffic/flow/tracks.js'
import {createTraffic,overlaps} from '../web/life/traffic/index.js'

const flat:Site={surface:()=>({y:10}),deck:()=>undefined,relief:()=>10,paving:()=>7}
const bounds=[-1000,-1000,1000,1000] as const,at=16.5*3600
const [CARS,BUSES]=[0b1001<<4,0b10010<<4]
const road=(name:string,kind:string,flags:number,line:[number,number][],speed=40):Road=>[name,kind,flags,1,1,speed,line.map(([x,z])=>[x*10,z*10])]
/** A line through these corners, with a point every two metres. */
function line(key:string,corners:readonly [number,number][],stops:readonly number[]){
  const points:Point[]=[]
  let length=0
  for(let i=1;i<corners.length;i++){
    const [x,z]=corners[i-1],[u,v]=corners[i],d=Math.hypot(u-x,v-z),n=Math.round(d/2)
    for(let j=i>1?1:0;j<=n;j++)points.push([x+(u-x)*j/n,10,z+(v-z)*j/n])
    length+=d
  }
  return new Route(key,{length,first:0,last:length,points,speed:points.map(()=>30),stops:stops.map(s=>({s,side:1 as const})),serviceCount:stops.length})
}
// Trams share a street with the cars. In the middle of it the track bends off into a street of its own.
const bend=Array.from({length:9},(_,i):[number,number]=>{const a=i*Math.PI/16;return [100+25*Math.sin(a),1.75-25+25*Math.cos(a)]})
const routes={
  '1-0':line('1-0',[[-400,1.75],...bend,[125,-400]],[20,430,880]),
  '1-1':line('1-1',[[128.5,-400],...bend.map(([x,z]):[number,number]=>[100+(x-100)*28.5/25,1.75-25+(z-1.75+25)*28.5/25-3.5]).reverse(),[-400,-1.75]],[20,560,880])
}
const town=[road('Main','secondary',CARS|BUSES,[[-900,0],[0,0],[100,0],[300,0],[900,0]]),road('Side','tertiary',CARS|BUSES,[[0,-900],[0,0],[0,900]]),
  road('Back','tertiary',CARS|BUSES,[[300,900],[300,0],[300,-300],[125,-300],[0,-300]]),road('Lane','tertiary',CARS|BUSES,[[-200,0],[-200,900]])]
const net=(roads:readonly Road[])=>build(packedWays(flatWays({ways:packRoads(roads)},true)!),bounds)

interface Tram {key:'1-0'|'1-1';uid:string;s:number;speed:number;doors:number;stock:'x54';born:number;next:number;wait:number}
function drive(hz:number,seconds:number,every:number){
  const flow=new Flow(net(town),flat),streets=new Streets(flow,routes),trams:Tram[]=[],drivers=new Set<number>()
  let touches=0,deepest='',latest=0,through=0
  for(let i=0;i<seconds*hz;i++){
    const t=i/hz
    for(const [n,key] of (['1-0','1-1'] as const).entries())if(i%(every*hz)===Math.round((5+n*every/2)*hz))
      trams.push({key,uid:key+i,s:20,speed:0,doors:0,stock:'x54',born:t,next:1,wait:0})
    streets.advance(1/hz,trams,{x:20,z:0},at+t)
    for(const a of trams){
      const stop=routes[a.key].stops[a.next].s,room=Math.min(streets.room(a),stop-a.s+1,...trams.filter(b=>b!==a&&b.key===a.key&&b.s>a.s).map(b=>b.s-a.s-40))
      a.doors=stop-a.s<.6&&a.speed<.3&&a.wait<20?1:0
      if(a.doors){a.wait+=1/hz;a.speed=0;continue}
      if(a.wait>=20){a.wait=0;a.next++;continue}
      a.speed=Math.max(0,Math.min(a.speed+1.1/hz,8,Math.sqrt(2*Math.max(0,room-1))))
      a.s+=a.speed/hz
    }
    for(const a of trams.filter(a=>a.next>2)){latest=Math.max(latest,t-a.born);through++;trams.splice(trams.indexOf(a),1)}
    const cars=flow.visible(at+t,20,0)
    for(const car of cars)drivers.add(car.id)
    for(const a of trams){
      const {parts,spec}=trainBody(routes[a.key],a.s,a.stock)
      for(const car of cars)for(const box of covers(car))for(const [j,b] of parts.entries())
        if(overlaps(box,{x:b.x,y:b.y,z:b.z,tx:-Math.sin(b.yaw),tz:-Math.cos(b.yaw),h:spec.lengths[j]/2,w:spec.width/2},0)){touches++;deepest||=`${a.key} and ${car.type} at ${car.x.toFixed()},${car.z.toFixed()} after ${t.toFixed(1)} s`}
    }
  }
  return {touches,deepest,latest,through,drivers:drivers.size}
}

for(const hz of [15,60])test(`trams and cars share a street without a touch at ${hz} Hz`,()=>{
  const {touches,deepest,latest,through,drivers}=drive(hz,600,90)
  assert.equal(touches,0,deepest)
  assert.ok(through>=8,`${through} trams`)
  // It takes 164 s with nobody else on the road.
  assert.ok(latest<200,`a tram took ${latest.toFixed()} s`)
  assert.ok(drivers>70,`${drivers} drivers`)
})

test('a track spanning several cells crosses the lane even when both ends are far away',()=>{
  const tracks=new Tracks([{key:'across',x:[-30,30],y:[10,10],z:[0,0],s:[0,60]}])
  const lane={x:[0,0],y:[10,10],z:[-20,20],length:40}
  assert.deepEqual(tracks.zones(lane).map(z=>z.hits),[[{key:'across',from:30,to:30,same:false,in:18,out:22}]])
  assert.deepEqual(tracks.swings(undefined,lane,undefined).map(z=>z.hits),[[{key:'across',from:28,to:32,same:false,in:19,out:21}]])
  const bridge={...lane,y:[14,14]}
  assert.deepEqual(tracks.zones(bridge),[])
  assert.deepEqual(tracks.swings(undefined,bridge,undefined),[])
})

test('a tram section reaches across the straight before the bend in either direction',()=>{
  const lane={x:[-3,-2],y:[10,10],z:[-3,-3],length:1}
  for(const reverse of [false,true]){
    const x=[-8,-4,0,4],z=[0,0,0,4]
    if(reverse){x.reverse();z.reverse()}
    const tracks=new Tracks([{key:'bend',x,y:[10,10,10,10],z,s:reverse?[0,5.66,9.66,13.66]:[0,4,8,13.66]}])
    assert.equal(tracks.zones(lane).length,1)
    assert.deepEqual(tracks.zones({...lane,z:[-3.5,-3.5]}),[])
  }
})

test('a lane that scrapes the other track moves over to its own, and lies on that one alone',()=>{
  const tracks=new Tracks(tramTracks({'1-0':line('1-0',[[-100,1.7],[100,1.7]],[0,200]),'1-1':line('1-1',[[100,-1.7],[-100,-1.7]],[0,200])}))
  const path=(z:number)=>{const x=Array.from({length:41},(_,i)=>-100+5*i);return {x,y:x.map(()=>10),z:x.map(()=>z),length:200}}
  const lane=path(.4)
  assert.equal(new Set(tracks.zones(path(.4)).flatMap(z=>z.hits.map(h=>h.key))).size,2)
  assert.ok(tracks.settle(lane))
  assert.ok(lane.z.every(z=>z>.95&&z<1.75))
  assert.deepEqual([...new Set(tracks.zones(lane).flatMap(z=>z.hits.map(h=>h.key)))],['1-0'])
  assert.ok(!tracks.settle(path(1.7))&&!tracks.settle(path(4.6)))
})

test('where a lane shares its track and lies on the other one too, that part is a crossing',()=>{
  const tracks=new Tracks(tramTracks({'1-0':line('1-0',[[-100,0],[100,0]],[0,200]),'1-1':line('1-1',[[100,-20],[40,-1.5],[0,-1.5],[-100,-60]],[0,200])}))
  const x=Array.from({length:41},(_,i)=>-100+5*i),zones=tracks.zones({x,y:x.map(()=>10),z:x.map(()=>0),length:200})
  const along=zones.filter(z=>z.along),across=zones.filter(z=>!z.along)
  assert.deepEqual(along.flatMap(z=>z.hits.map(h=>h.key)),['1-0'])
  assert.ok(across.length>0&&across.every(z=>z.hits.every(h=>h.key==='1-1')&&z.from>85&&z.to<160))
})

test('a stretch of track is clear only of trams that cannot come in time',()=>{
  const hit={key:'1-0',from:100,to:106,same:false,in:0,out:6},tram=(s:number,more={})=>[{key:'1-0',s,speed:10,top:14,half:14,...more}]
  assert.ok(clears(hit,tram(-60),6)&&!clears(hit,tram(40),6))
  assert.ok(clears(hit,tram(122),6),'it has passed')
  assert.ok(!clears(hit,tram(110),6),'it is still on it')
  assert.ok(clears(hit,tram(40,{halt:70}),12),'it stops before it')
  assert.ok(clears(hit,tram(40,{halt:70,depart:50}),30),'the next stop keeps it until departure')
  assert.ok(!clears(hit,tram(40,{halt:90,depart:50}),30),'its nose reaches the crossing before the stop')
  assert.ok(clears(hit,[{...tram(40)[0],key:'1-1'}],60),'it is on another track')
})

test('a street for buses alone has no cars, and everybody else goes round it',()=>{
  const roads=[road('Main','secondary',CARS|BUSES,[[-900,0],[-100,0]]),road('Main','secondary',CARS|BUSES,[[100,0],[900,0]]),
    road('Gate','secondary',BUSES,[[-100,0],[100,0]]),road('Round','tertiary',CARS|BUSES,[[-100,0],[-100,200],[100,200],[100,0]])]
  const n=net(roads),there=new Map<string,number>()
  for(let e=0;e<n.from.length;e++)for(const bus of [false,true])for(const back of [false,true])if(n.open[e]&pass(back,bus)){
    const next=exits(n,e,back,bus)
    assert.ok(next.length||n.rim[back?n.from[e]:n.to[e]]===1,'no way on')
    for(let i=0;i<next.length;i+=2)assert.ok(n.open[next[i]]&pass(!!next[i+1],bus))
  }
  // Only a few buses an hour pass through such a small town.
  for(const begin of [8,11,14,at/3600]){
    const flow=new Flow(n,flat)
    for(let i=0;i<9000;i++){
      const t=begin*3600+i/10
      flow.advance(t,0,0)
      assert.deepEqual([...flow.astray()],[])
      if(i%10===0)for(const car of flow.visible(t,0,0))if(Math.abs(car.x)<80&&Math.abs(car.z)<8)there.set(car.kind,(there.get(car.kind)??0)+1)
    }
  }
  assert.deepEqual([...there.keys()],['bus'])
})

test('rows without rights are open to everybody, the way they run',()=>{
  const [both,one,buses]=packedWays(flatWays({ways:packRoads([road('A','tertiary',0,[[0,0],[9,0]]),road('B','tertiary',1,[[0,0],[9,0]])]),access:packRoads([road('C','tertiary',0b10000<<4,[[0,0],[9,0]])])},true)!)
  assert.deepEqual([both.open,one.open,buses.open],[15,15,8])
  assert.ok(one.oneway)
})

test('a car waits outside the next 14 m of a moving tram and crosses after its tail',()=>{
  const side=road('Side','secondary',CARS,[[0,-900],[0,900]])
  const route=line('1-0',[[-300,0],[300,0]],[0,600])
  const flow=new Flow(net([side]),flat,undefined,0),streets=new Streets(flow,{'1-0':route})
  const tram={uid:'one',key:'1-0',s:249,speed:8,stock:'x54' as const}
  const focus={x:0,z:0}
  streets.advance(.1,[tram],focus,at)
  assert.ok(flow.accept(0,123,'car',855,8))
  let passed=false
  for(let i=1;i<=180;i++){
    tram.s+=.8
    streets.advance(.1,[tram],focus,at+i/10)
    const [car]=flow.visible(at+i/10,0,0)
    if(car.z>10)passed=true
    for(let d=0;d<=14;d+=.5){
      const {parts,spec}=trainBody(route,tram.s+d,tram.stock)
      for(const [j,b] of parts.entries()){
        const box={x:b.x,y:b.y,z:b.z,tx:-Math.sin(b.yaw),tz:-Math.cos(b.yaw),h:spec.lengths[j]/2,w:spec.width/2}
        assert.ok(!overlaps(covers(car)[0],box),`car in the tram's way at ${i/10} s, ${d} m ahead`)
      }
    }
  }
  assert.ok(passed)
})

test('the rear of a tram limits the space after a crossing until the tram leaves',()=>{
  const hit={key:'1-0',from:100,to:150,same:true,in:4,out:54}
  const zone={id:1,from:4,to:54,along:true,hits:[hit]}
  const tram={key:'1-0',s:116,speed:0,top:14,half:14,halt:140}
  assert.equal(rears([zone],[tram]),6)
  assert.equal(rears([zone],[{...tram,speed:6}]),30)
  assert.equal(rears([zone],[{...tram,s:165}]),Infinity)
  assert.equal(rears([zone],[tram],25),Infinity)
  assert.equal(rears([{...zone,along:false}],[tram]),Infinity)
})

test('a tram gives a car room to cross back and goes as soon as the rear is clear',()=>{
  const roads=[road('Main','secondary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','tertiary',CARS,[[0,-900],[0,0],[0,900]])]
  const route=line('1-0',[[-300,1.675],[-1,1.675],[4,9],[10,1.675],[20,-10],[100,-10]],[0,390])
  const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'1-0':route})
  const tram={uid:'one',key:'1-0',s:235,speed:5,stock:'x54' as const}
  const focus={x:0,z:0}
  streets.advance(.1,[tram],focus,at)
  assert.ok(flow.accept(0,2,'car',866,5))
  for(let i=1;i<=70;i++){
    streets.advance(.1,[tram],focus,at+i/10)
    const [car]=flow.visible(at+i/10,0,0)
    if(i===40){
      assert.ok(car.x>0&&car.x<10)
      assert.ok(Number.isFinite(flow.limit(tram.key,tram.s)))
    }
    if(i===70){
      assert.ok(car.x>25)
      assert.equal(flow.limit(tram.key,tram.s),Infinity)
    }
  }
})

for(const [layout,offsets] of [
  ['before the junction',[-15,-18]],
  ['on the exit lane without counting the turn',[12,17]]
] as const)test('a driver allows for the standing gap '+layout,()=>{
  const roads=[road('Main','secondary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','tertiary',CARS,[[0,-900],[0,0],[0,900]])]
  const crossing=(key:string,x:number)=>line(key,[[x,-300],[x,300]],[0,600])
  for(const x of offsets){
    const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'1-0':crossing('1-0',x),'2-0':crossing('2-0',0)})
    const tram={uid:'one',key:x<0?'2-0':'1-0',s:300,speed:0,stock:'x54' as const,doors:1}
    const focus={x:0,z:0}
    streets.advance(.1,[tram],focus,at)
    assert.ok(flow.accept(0,2,'car',830,5))
    for(let i=1;i<=180;i++)streets.advance(.1,[tram],focus,at+i/10)
    const [car]=flow.visible(at+18,0,0)
    assert.ok(car.speed<.1)
    const clearance=covers(car)[0].h+1.35
    const first=Math.min(0,x),last=Math.max(0,x)
    assert.ok(x===offsets[0]?car.x<first-clearance:car.x>first+clearance&&car.x<last-clearance,`car at ${car.x} beside track at ${x}`)
  }
})

for(const flip of [false,true])test('a car following a stopped tram waits behind its rear and moves when it leaves, flip='+flip,()=>{
  const main=road('Main','secondary',CARS,[[-900,0],[900,0]])
  const route=line('1-0',[[-300,1.675],[300,1.675]],[0,600])
  const flow=new Flow(net([main]),flat,undefined,0),streets=new Streets(flow,{'1-0':route})
  const tram={uid:'one',key:'1-0',s:300,speed:0,stock:'x54' as const,doors:1,flip}
  const focus={x:0,z:0}
  streets.advance(.1,[tram],focus,at)
  assert.ok(flow.accept(0,123,'car',840,8))
  for(let i=1;i<=200;i++){
    if(i>100){tram.doors=0;tram.speed=5;tram.s+=tram.speed/10}
    streets.advance(.1,[tram],focus,at+i/10)
    const [car]=flow.visible(at+i/10,0,0)
    if(i===100)assert.ok(car.x < -16 && car.speed<.1)
    if(i===150)assert.ok(car.speed>=tram.speed,'the driver catches up when the tram pulls away')
    if(i===200)assert.ok(car.x>10)
  }
})

test('a cyclist crossing the track protects the same tram and releases it after passing',()=>{
  const p:Point[]=[[-60,10,-100],[-60,10,100]],next:[number,Point[]][]=[[0,[p[1],[390,10,105],[390,10,-110],p[0]]]]
  const cycles=createTraffic({version:1,modes:{cycle:[{p,next,v:4,w:1}]}},flat,routes,[{kind:'cycle',id:10,edge:0,s:101.75,speed:4}])
  const streets=new Streets(new Flow(net(town),flat,undefined,0),routes,cycles)
  const focus={x:-60,z:0},tram={key:'1-0',uid:'a',s:315,speed:0,stock:'x54' as const}
  streets.advance(.1,[tram],focus,at)
  assert.ok(streets.room(tram,1)<12)
  for(let i=1;i<=80;i++)streets.advance(.1,[tram],focus,at+i/10)
  assert.ok(streets.room(tram,1)>20)
  assert.ok(cycles.update({dt:0,focus})[0].z>10)
})

// A tram stops for a cyclist who cannot leave because of a car, whose driver waits for a cyclist further on.
// That one used to wait for the tram, and all four stood there for good.
test('a stopped tram lets a cyclist pass whom the queue in front of it waits for',()=>{
  const route=line('1-0',[[-300,0],[300,0]],[0,600]),lane=(x:number,z:number,e:number)=>{
    const p:Point[]=[[x,10,-100],[x,10,100]]
    return {p,next:[[e,[p[1],[x+400,10,z],[x+400,10,-z],p[0]]]] as [number,Point[]][],v:4,w:1}
  }
  for(const queue of [1,2])for(const ahead of [5,8,12,20,28])for(const waits of [1,2,15,0]){
    const x=-20,cycles=createTraffic({version:1,modes:{cycle:[lane(x,110,0),lane(x+ahead,120,1)]}},flat,{'1-0':route},[
      ...Array.from({length:queue},(_,i)=>({kind:'cycle' as const,id:10+i,edge:0,s:99.5-3*i,speed:0})),{kind:'cycle',id:20,edge:1,s:85,speed:3}])
    const tram={key:'1-0',uid:'a',s:300+x-18,speed:0,stock:'x54' as const},focus={x:0,z:0}
    const at=(id:number)=>cycles.inspect(focus,200).find(a=>a.id===id)!
    const car={x:x+.5,y:10,z:3.4,tx:1,tz:0,h:2.25,w:.9,id:14,speed:0,rider:()=>waits&&step%waits===0?20:waits===2?10:undefined}
    let passed=false,step=0
    for(let i=0;i<400;i++){
      // A driver who creeps after the cyclist only waits now and then, or for another one.
      step=i
      cycles.around(passed?[]:[car])
      cycles.room.claim(tram,1)
      cycles.advance(.1,[tram],focus,3600*12)
      passed||=at(20).z>3
      if(i===120)assert.equal(passed,waits>0,'only the cyclist whom the driver waits for goes ahead of the tram')
    }
    if(waits)assert.ok(cycles.room(tram,1)>20,'the tram can go on')
  }
})

test('a main road in the distance cannot hold a tram beyond the area where drivers see it',()=>{
  const main=road('Main','primary',CARS,[[-900,0],[900,0]])
  const route=line('1-0',[[-300,1.675],[300,1.675]],[0,600])
  const flow=new Flow(net([main]),flat,undefined,0),streets=new Streets(flow,{'1-0':route})
  const tram={uid:'one',key:'1-0',s:300,speed:5,stock:'x54' as const}
  const far={x:0,z:470},near={x:0,z:370}
  streets.advance(.1,[],far,at)
  assert.ok(flow.accept(0,123,'car',923,0))
  streets.advance(.1,[tram],far,at+.1)
  assert.equal(streets.room(tram,1),Infinity)
  streets.advance(.1,[tram],near,at+.2)
  assert.ok(streets.room(tram,1)<10)
})

test('the front corner of a waiting bus leaves room for a tram as their paths draw together',()=>{
  // A parallel approach inside the 30 cm reserve also needs a grant.
  const straight=new Tracks([{key:'straight',x:[-30,130],z:[0,0],y:[10,10],s:[0,160]}])
  const approach=(z:number)=>straight.swings(undefined,{x:[0,100],y:[10,10],z:[z,z],length:100},undefined)
  assert.ok(approach(1.28+1.35+.2).length)
  assert.equal(approach(1.28+1.35+.4).length,0)
  const length=200*Math.hypot(1,.08)
  const points=Array.from({length:101},(_,i):Point=>{
    const x=i*2-50
    return [x,10,.08*x-5.19+.08*Math.sin(x/3)]
  })
  const route=new Route('1-0',{length,first:0,last:length,points,speed:points.map(()=>30),stops:[{s:0,side:1},{s:length,side:1}]})
  const tracks=new Tracks(tramTracks({'1-0':route}))
  const [zone]=tracks.swings(undefined,{x:[0,100],y:[10,10],z:[0,0],length:100},undefined)
  const bus={x:zone.from-6-.6,z:0,y:10,h:6,w:1.28,tx:1,tz:0}
  assert.ok(bus.x>0)
  for(let s=0;s<length;s+=.25){
    const {parts,spec}=trainBody(route,s,'x54')
    for(const [j,b] of parts.entries())
      assert.ok(!overlaps(bus,{x:b.x,y:b.y,z:b.z,h:spec.lengths[j]/2,w:spec.width/2,tx:-Math.sin(b.yaw),tz:-Math.cos(b.yaw)},.13))
  }
})

test('a small cycle fleet only plans moves near the player',()=>{
  const p:Point[]=[[0,10,0],[0,10,300]],next:[number,Point[]][]=[[0,[p[1],[50,10,300],[50,10,0],p[0]]]]
  const data={version:1,modes:{cycle:[{p,next,v:4,w:10}]}}
  const demand=(x:number)=>{
    const cycles=createTraffic(data,flat,{})
    cycles.advance(.1,[],{x,z:100},at)
    return cycles.profile().requests
  }
  assert.ok(demand(0)>0)
  assert.equal(demand(2000),0)
})

test('a stopped tram held by the same queue lets its head clear the crossing',()=>{
  function cross(speed:number,queuedBehind?:number,gap=6.5){
    const flow=new Flow(net([road('Main','primary',CARS,[[-900,0],[900,0]])]),flat,undefined,0)
    flow.tracks=new Tracks([{key:'9-1',x:[0,0],y:[10,10],z:[-100,100],s:[0,200]}])
    const tram={key:'9-1',s:83,speed,top:14,half:13,queuedBehind}
    flow.advance(at,0,0,[],[tram])
    for(let i=0;i<7;i++)assert.ok(flow.accept(0,i+1,'car',884-i*gap,0))
    for(let i=1;i<=30;i++)flow.advance(at+i/10,0,0,[],[tram])
    const x=flow.visible(at+3,0,0).find(a=>a.id===1)!.x
    if(x>-3)assert.ok(flow.limit('9-1',96)<102,'tram waits for the rear to clear')
    return x
  }
  assert.ok(cross(0,1)>-3,'the tram waits directly behind the lead car')
  assert.ok(cross(0,7)>-3)
  assert.ok(cross(1,7)<-5,'moving tram')
  assert.ok(cross(0)<-5,'tram free to start')
  assert.ok(cross(0,7,11)<-5,'gap in the queue')
  assert.ok(cross(0,99)<-5,'another queue')
})

test('drivers plan a crossing beyond street view before they commit to it',()=>{
  const roadAcross=road('Through road','primary',CARS,[[0,-900],[0,900]])
  const route=line('1-0',[[-300,0],[300,0]],[0,600])
  const flow=new Flow(net([roadAcross]),flat,undefined,0),streets=new Streets(flow,{'1-0':route})
  const tram={uid:'one',key:'1-0',s:300,speed:0,stock:'x54' as const,doors:1}
  const focus={x:490,z:0}
  streets.advance(.1,[tram],focus,at)
  assert.ok(flow.accept(0,123,'car',855,8))
  for(let i=1;i<=100;i++)streets.advance(.1,[tram],focus,at+i/10)
  const [car]=flow.visible(at+10,focus.x,focus.z)
  assert.ok(car.z<-4&&car.speed<.1,'stopped before the crossing')
  for(let i=101;i<=200;i++)streets.advance(.1,[],focus,at+i/10)
  assert.ok(flow.visible(at+20,focus.x,focus.z)[0].z>10)
})

test('a cyclist waiting behind a car leaves a crossing free for another cyclist',()=>{
  const edge=(p:Point[],via:Point[],n:number)=>({p,v:5,w:1,next:[[n,[p[1],...via,p[0]]]] as [number,Point[]][]})
  const cycle=[edge([[-100,10,0],[100,10,0]],[[100,10,100],[-100,10,100]],0),
    edge([[0,10,-100],[0,10,100]],[[100,10,100],[100,10,-100]],1)]
  const sim=createTraffic({version:1,modes:{cycle}},flat,{},[
    {kind:'cycle',id:1,edge:0,s:95,speed:2},{kind:'cycle',id:2,edge:1,s:93,speed:2}])
  const focus={x:0,z:0}
  sim.around([{id:444,x:3,y:10,z:0,tx:1,tz:0,h:2.25,w:.95,speed:0}])
  const cyclist=(id:number)=>sim.inspect(focus,200).find(a=>a.id===id)!
  for(let i=0;i<80;i++){
    sim.advance(.1,[],focus,at+i/10)
    assert.ok(cyclist(1).x<-2)
  }
  assert.equal(cyclist(1).blockedBy,444)
  assert.ok(cyclist(2).z>10)
  sim.around([])
  for(let i=80;i<160;i++)sim.advance(.1,[],focus,at+i/10)
  assert.ok(cyclist(1).x>10)
})

test('a cyclist queued behind another rider cannot start into a turn',()=>{
  const p:Point[]=[[-100,10,0],[100,10,0]],next:[number,Point[]][]=[[0,[p[1],[100,10,100],[-100,10,100],p[0]]]]
  const sim=createTraffic({version:1,modes:{cycle:[{p,next,v:4,w:1}]}},flat,{},[
    {kind:'cycle',id:1,edge:0,s:95,speed:2},{kind:'cycle',id:2,edge:0,s:88,speed:2}])
  const focus={x:0,z:0}
  sim.around([{id:444,x:3,y:10,z:0,tx:1,tz:0,h:2.25,w:.95,speed:0}])
  for(let i=0;i<80;i++)sim.advance(.1,[],focus,at+i/10)
  const rear=sim.inspect(focus,200).find(a=>a.id===2)!
  assert.equal(rear.blockedBy,1)
  let projected:number|undefined
  sim.cyclists(bike=>{if(bike.id===2)projected=bike.ahead(4,true).x})
  assert.equal(projected,rear.x)
})

test('fitting new paving moves an occupied lane only if it stays clear of the track',()=>{
  for(const z of [5,8]){
    let loaded=false
    const site:Site={...flat,paving:(_x,z)=>loaded?Math.abs(z-3)<3.5?7:0:undefined}
    const main=road('Through road','primary',CARS,[[-900,0],[900,0]])
    const route=line('1-0',[[-300,z],[300,z]],[0,600])
    const flow=new Flow(net([main]),site,undefined,0),streets=new Streets(flow,{'1-0':route})
    const focus={x:0,z:0}
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,123,'car',855,1))
    for(let i=1;i<=80;i++){
      if(i===5)loaded=true
      streets.advance(.1,[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0)
      assert.ok(z-car.z>1.35+.95)
      if(i===80&&z===8)assert.ok(car.z>4,'the unobstructed lane followed the new paving')
    }
  }
})

test('a lorry still turning into a short lane takes up space beyond the crossing',()=>{
  const crossing=(key:string,x:number)=>line(key,[[x,-300],[x,300]],[0,600])
  for(const end of [32,34]){
    const roads=[road('Main','tertiary',CARS,[[-900,0],[0,0],[end,0],[900,0]]),
      ...[0,end].map(x=>road('Side','residential',CARS,[[x,-900],[x,0],[x,900]]))]
    const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'1-0':crossing('1-0',6),'2-0':crossing('2-0',end)})
    const tram={uid:'one',key:'2-0',s:300,speed:0,stock:'x54' as const,doors:1}
    const focus={x:0,z:0}
    streets.advance(.1,[tram],focus,at)
    assert.ok(flow.accept(0,2,'lorry',860,5))
    assert.ok(flow.accept(0,34,'car',850,5))
    for(let i=1;i<=180;i++)streets.advance(.1,[tram],focus,at+i/10)
    const cars=flow.visible(at+18,0,0),car=cars.find(c=>c.id===34)!
    assert.ok(cars.find(c=>c.id===2)!.x>15)
    assert.ok(car.speed<.1)
    assert.ok(end===32?car.x<0:car.x>6+2.25+1.35)
  }
})

test('after a merge a driver waits for a cyclist ahead but can pull away from one behind',()=>{
  const main=road('Through road','primary',CARS,[[-900,0],[900,0]])
  for(const [gap,z,angle] of [[-.7,.3,0],[.5,-.15,.35],[1.75,-.1,.3],[9,.3,0]]){
    const flow=new Flow(net([main]),flat,undefined,0),streets=new Streets(flow,{})
    const focus={x:0,z:0}
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,123,'car',860,0))
    const start=flow.visible(at,0,0)[0].x
    const cycle={id:12,x:start+gap,y:10,z,tx:Math.cos(angle),tz:Math.sin(angle),h:1,w:.38,speed:0,cycle:true}
    streets.others=[cycle]
    for(let i=1;i<=80;i++){
      streets.advance(.1,[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0)
      assert.ok(!overlaps(covers(car)[0],cycle))
      if(i===80)assert.ok(gap<2?car.x>start+20:car.speed<.1&&car.x<cycle.x-3)
    }
  }
})

test('both passes of the same tram route count when a road crosses a return loop',()=>{
  const loop=line('8-1',[[-100,0],[100,0],[100,40],[130,40],[130,3],[-100,3]],[0,537])
  const tracks=new Tracks(tramTracks({'8-1':loop}))
  const hits=tracks.zones({x:[-30,30],y:[10,10],z:[1.5,1.5],length:60}).flatMap(z=>z.hits)
  assert.ok(hits.some(h=>h.same&&h.from<100&&h.to>100))
  assert.ok(hits.some(h=>!h.same&&h.from<437&&h.to>437))
})

test('a driver joining a shared street needs room to stop before the rails',()=>{
  const zone={id:1,from:15,to:166,along:true,hits:[]}
  assert.equal(canStart([zone],9,2.25,7),false)
  assert.equal(canStart([zone],9,2.25,1),true)
  assert.equal(canStart([zone],30,2.25,7),true)
  assert.equal(canStart([{...zone,along:false}],30,2.25,7),false)
})

test('a bus takes a free exit instead of reserving a second lap across the tracks',()=>{
  const flags=CARS|BUSES,ring=1|4
  const corners:[number,number][]=[[0,0],[16,0],[16,16],[0,16]]
  const roads=[road('Main','primary',flags,[[-900,0],[0,0]]),
    ...corners.map((p,i)=>road('Ring '+i,'primary',flags|ring,[p,corners[(i+1)%4]])),
    road('Exit','residential',flags,[[16,0],[900,0]]),
    road('Other','residential',flags,[[16,16],[16,900]]),
    road('West','residential',flags,[[0,16],[-900,16]])]
  const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'1-0':line('1-0',[[3,-300],[3,300]],[0,600])})
  const focus={x:0,z:0}
  streets.advance(.1,[],focus,at)
  assert.ok(flow.accept(0,1,'bus',855,8))
  for(let i=1;i<=180;i++)streets.advance(.1,[],focus,at+i/10)
  assert.ok(flow.visible(at+18,0,0)[0].x>30)
})

test('a bus waits off a roundabout crossing until its exit loads',()=>{
  const flags=CARS|BUSES,ring=1|4 // one-way roundabout
  const roads=[road('Main','primary',flags,[[-900,0],[0,0]]),
    road('Ring','primary',flags|ring,[[0,0],[18,0]]),
    road('Exit','residential',flags,[[18,0],[900,0]]),
    road('Side','primary',flags,[[0,900],[0,0]])]
  const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'1-0':line('1-0',[[8,-300],[8,300]],[0,600])})
  // The main roads are visible before the local exit comes into range.
  const focus={x:-450,z:0}
  streets.advance(.1,[],focus,at)
  assert.ok(flow.accept(0,123,'bus',855,8))
  for(let i=1;i<=60;i++)streets.advance(.1,[],focus,at+i/10)
  const [bus]=flow.visible(at+6,0,0)
  assert.ok(bus&&bus.x+6<8,JSON.stringify(bus))
  focus.x=-360
  for(let i=61;i<=260;i++)streets.advance(.1,[],focus,at+i/10)
  assert.ok(flow.visible(at+26,0,0)[0].x>30)
})

for(const shared of [false,true])for(const waiting of [false,true])
test('a car stays before the rails when '+(shared?'shared track':'a crossing')+' runs to an unloaded exit'+
  (waiting?' until a tram needs that exit loaded':''),()=>{
  const flags=CARS|BUSES
  const roads=[road('Main','primary',flags,[[-900,0],[0,0]]),
    road('Crossing','primary',flags|1,[[0,0],[60,0]]),
    road('Exit','residential',flags,[[60,0],[900,0]]),
    road('Side','primary',flags,[[0,900],[0,0]])]
  const path:[number,number][]=shared?[[5,-300],[5,1.7],[64,1.7]]:[[53,4],[5,4],[5,-300]]
  const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'1-0':line('1-0',path,[0,600])})
  // The main roads are visible before the local exit comes into range.
  const focus={x:waiting?-400:-450,z:0}
  streets.advance(.1,[],focus,at)
  assert.ok(flow.accept(0,126,'car',855,8))
  for(let i=1;i<=100;i++)streets.advance(.1,[],focus,at+i/10)
  const [car]=flow.visible(at+10,0,0)
  assert.ok(car&&car.x+2.25<5,JSON.stringify(car))
  const behind={key:'2-0',s:55,speed:0,top:14,half:13,queuedBehind:126}
  if(!waiting)focus.x=-360
  for(let i=101;i<=260;i++)flow.advance(at+i/10,focus.x,0,[],waiting?[behind]:[])
  assert.ok(flow.visible(at+26,0,0)[0].x>65)
})

function streamingJunction(direct=false){
  const approach=direct?road('Main','secondary',CARS,[[-900,0],[0,0]]):
    road('Main','tertiary',CARS,[[-900,0],[0,0],[260,0],[900,0]])
  const roads=[approach,...(direct?[0]:[0,260]).map(x=>road('Side','residential',CARS,[[x,-900],[x,0],[x,900]])),
    road('Other','residential',CARS,[[-515,-900],[-515,90],[-515,900]]),
    road('Other','residential',CARS,[[-900,90],[-515,90],[-450,90]])]
  return new Flow(net(roads),flat,undefined,0)
}

test('unloading a reserved turn and loading another junction leaves a driver a way off the tracks',()=>{
  const route=line('1-0',[[0,-300],[0,1.675],[280,1.675]],[0,580])
  for(const start of [0,5,10,15,20,25,30]){
    const flow=streamingJunction(),focus={x:0,z:0}
    const streets=new Streets(flow,{'1-0':route,'2-0':line('2-0',[[-1.5,-300],[-1.5,300]],[])})
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,34,'car',866,5))
    for(let i=1;i<=480;i++){
      // Unload the far exit before or during the turn. On the approach
      // the driver still has to check a tram that comes into range.
      focus.x=-28*Math.max(0,Math.min(i-start,start+45-i,10))
      const tram={key:'2-0',uid:'two',speed:8,stock:'x54' as const,s:300-8*(6.4-i/10)}
      streets.advance(.1,start<=20&&i>start+10?[tram]:[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0)
      if(start<=20&&i<=85)assert.ok(car.x < -5.1,JSON.stringify({start,i,x:car.x}))
    }
    const [car]=flow.visible(at+48,260,0)
    assert.ok(car.z < -50)
  }
})

test('reusing the granted turn itself cannot debit the new junction',()=>{
  const flow=streamingJunction(true),streets=new Streets(flow,{'1-0':line('1-0',[[-1.5,-300],[-1.5,300]],[])})
  streets.advance(.1,[],{x:0,z:0},at)
  assert.ok(flow.accept(0,34,'car',866,5))
  for(let i=1;i<=10;i++)streets.advance(.1,[],{x:-55*i,z:0},at+i/10)
  const users:Int32Array=flow['users']
  assert.ok(users.every(count=>count>=0))
  assert.equal(flow['plans'].size,0)
})

// The regional controller treats a lane on the opposing track as one long crossing.
test('a queue stays off an oncoming tram’s track until the whole vehicle can leave',()=>{
  const roads=[road('Main','secondary',CARS|BUSES,[[-900,0],[900,0]])],focus={x:0,z:0}
  for(const length of [10,16,39]){
    const x=length/2,z=1.675
    const route=line('1-0',[[300,32],[x+36,32],[x,z],[-x,z],[-x-36,32],[-300,32]],[])
    const entry=300-(x+36)+Math.hypot(36,32-z)
    for(const type of ['car','bus'] as const)for(const speed of [3,8])for(const arrival of [4,8,12,23])for(const second of [false,true]){
      const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'1-0':route})
      const tram={key:'1-0',uid:'one',stock:'x54' as const,s:entry-8*arrival,speed:8}
      streets.advance(.1,[tram],focus,at)
      assert.ok(flow.accept(0,1,type,820,speed))
      if(second)assert.ok(flow.accept(0,2,'car',800,speed))
      for(let i=1;i<=600;i++){
        tram.s+=.8
        streets.advance(.1,[tram],focus,at+i/10)
        const cars=flow.visible(at+i/10,0,0),{parts,spec}=trainBody(route,tram.s,tram.stock)
        assert.equal(cars.length,second?2:1)
        assert.ok(streets.room(tram)>=1+tram.speed**2/2,'the tram keeps its speed')
        if(second)assert.ok(!overlaps(covers(cars[0])[0],covers(cars[1])[0]))
        for(const car of cars){
          const box=covers(car)[0]
          if(Math.abs(car.x)<x+box.h)assert.ok(car.speed>=.05,'no queue on the track')
          for(const [j,p] of parts.entries())assert.ok(!overlaps(box,{...p,tx:-Math.sin(p.yaw),tz:-Math.cos(p.yaw),h:spec.lengths[j]/2,w:spec.width/2}))
        }
        if(cars.every(car=>car.x>x+15))break
        assert.ok(i<600,JSON.stringify({length,type,speed,arrival,second}))
      }
    }
  }
})

test('a bus can clear the tracks while the opposite tram waits for departure',()=>{
  const side=road('Side','secondary',BUSES,[[0,-900],[0,900]])
  const route=line('1-0',[[-300,0],[300,0]],[270,600])
  function crossing(depart:number,own=false,s=270){
    const flow=new Flow(net([side]),flat,undefined,0),streets=new Streets(flow,{'1-0':route})
    const tram={uid:'one',key:'1-0',s,speed:0,stock:'x54' as const,doors:0,stop:0,own,service:{run:{depart:[depart,at+150]},offset:3600}}
    const focus={x:0,z:0}
    streets.advance(.1,[tram],focus,at)
    assert.ok(flow.accept(0,123,'bus',855,8))
    for(let i=1;i<=140;i++)streets.advance(.1,[tram],focus,at+i/10)
    return flow.visible(at+14,0,0)[0].z
  }
  const now=at-3600
  assert.ok(crossing(now+90)>10,'bus passed before the scheduled departure')
  assert.ok(crossing(now+1)<-5,'tram can leave now')
  assert.ok(crossing(now+90,true)<-5,'the player can drive away early')
  assert.ok(crossing(now+90,false,300)<-5,'the tram already covers the crossing')
})

test('local journeys start on side streets, away from the tram lane',()=>{
  function moving(z:number,flags=CARS|BUSES,kind='residential',speed=40,name='Lane'){
    const lane=road(name,kind,flags,[[-900,0],[900,0]],speed)
    const flow=new Flow(net([lane]),flat)
    flow.tracks=new Tracks(tramTracks({'1-0':line('1-0',[[-900,z],[900,z]],[0,1800])}))
    const seen=new Set<number>()
    for(let i=0;i<1200;i++){
      flow.advance(at+i/10,0,0)
      for(const car of flow.visible(at+i/10,0,0))if(car.speed>1&&Math.abs(car.x)<100)seen.add(car.id)
    }
    return seen.size
  }
  const away=moving(900)
  assert.ok(away>0)
  assert.ok(moving(50)>away)
  assert.equal(moving(50,BUSES),moving(900,BUSES))
  assert.ok(moving(0)<=away)
  const main=(z:number,speed:number,name?:string)=>moving(z,CARS|BUSES,'primary',speed,name)
  assert.ok(main(50,30)<main(900,30))
  assert.ok(main(50,40)>main(900,40))
  assert.equal(main(50,40,'Mannerheimintie'),main(900,40,'Mannerheimintie'))
})

test('a stopped tram just short of a turn lets the car in front clear the rails',()=>{
  const hit={key:'1-1',from:100,to:120,same:false,in:0,out:6}
  const tram={key:'1-1',s:85.25,speed:0,top:14,half:14}
  assert.equal(holdBehind(hit,[tram]),99.25)
  assert.equal(holdBehind(hit,[{...tram,speed:.1}]),undefined,'still rolling')
  assert.equal(holdBehind(hit,[{...tram,s:86}]),undefined,'already inside')
  assert.equal(holdBehind(hit,[{...tram,s:70,speed:3}]),98.5,'can brake before the turn')
  assert.equal(clears(hit,[tram],5),false,'a driver outside the shared lane still waits')
})

test('a driver waiting for a crossing takes the side street when a tram catches up',()=>{
  function leave(follow:boolean){
    const roads=[road('Main','primary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','residential',CARS,[[0,0],[0,900]])]
    const routes={'1-0':line('1-0',[[-300,1.75],[300,1.75]],[0,600]),'2-0':line('2-0',[[40,-300],[40,300]],[0,600])}
    const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,routes)
    const trams=[{uid:'across',key:'2-0',s:300,speed:0,stock:'x54' as const,doors:1}]
    if(follow)trams.push({uid:'behind',key:'1-0',s:240,speed:0,stock:'x54' as const,doors:0})
    const focus={x:0,z:0}
    streets.advance(.1,trams,focus,at)
    assert.ok(flow.accept(0,34,'car',866,5))
    for(let i=1;i<=150;i++)streets.advance(.1,trams,focus,at+i/10)
    const [car]=flow.visible(at+15,0,0)
    return car
  }
  assert.ok(leave(false).x<0,'waits for the tram across the main road')
  assert.ok(leave(true).z>10,'clears the track before the following tram has waited fifteen seconds')
})

test('a driver brakes for a cyclist about to cross and both get through',()=>{
  const main=road('Through road','primary',CARS,[[-900,0],[900,0]])
  const focus={x:0,z:0}
  for(const path of ['across','into','out'])for(const distance of [3,5,7,9,12])for(const speed of [4,5,6,7,8]){
    const flow=new Flow(net([main]),flat,undefined,0)
    flow.advance(at,0,0)
    assert.ok(flow.accept(0,123,'car',860,speed))
    const {x,z}=flow.visible(at,0,0)[0]
    // The car's nose reaches the crossing just after the cyclist.
    const turn=path==='into',cross=x+speed*distance/4+(turn?4:3)
    const p:Point[]=turn?[[cross-100,10,z-2],[cross,10,z-2],[cross+1,10,z-1],[cross+1,10,100]]:
      path==='out'?[[cross,10,-100],[cross,10,z+2],[cross+100,10,z+2]]:[[cross,10,-100],[cross,10,100]]
    const next:[number,Point[]][]=[[0,[p[p.length-1],[cross+100,10,-100],p[0]]]]
    const cycles=createTraffic({version:1,modes:{cycle:[{p,next,v:4,w:1}]}},flat,{},
      [{kind:'cycle',id:10,edge:0,s:100+(turn?0:z)-distance,speed:4}])
    const streets=new Streets(flow,{},cycles)
    for(let i=1;i<=120;i++){
      streets.advance(.1,[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0),[bike]=cycles.inspect(focus,200)
      assert.ok(!overlaps(covers(car)[0],{...bike,h:.9,w:.4,y:10}),`contact at ${distance} m and ${speed} m/s`)
      if(i===120)assert.ok(car.x>cross+5&&(path==='out'?bike.x>cross+5:bike.z>z+5))
    }
  }
})

test('cars settling behind a tram stop before its tail even when it reports speed',()=>{
  const main=road('Through road','primary',CARS,[[-900,0],[900,0]])
  const flow=new Flow(net([main]),flat)
  const tram={x:0,y:10,z:1.75,tx:1,tz:0,h:5,w:1.35,speed:12,tram:true}
  let followers=0
  for(let i=0;i<60;i++){
    const clock=at+i*10
    flow.advance(clock,0,0,[tram])
    for(const car of flow.visible(clock,0,0)){
      if(car.x<0&&car.x>-20&&car.z>0)followers++
      assert.ok(!covers(car).some(box=>overlaps(box,tram)),`contact at ${clock}`)
    }
  }
  assert.ok(followers>0)
})

test('a driver clears a stopped tram on a bend only if its end leaves room',()=>{
  const main=road('Through road','primary',CARS,[[-900,0],[900,0]])
  for(const separation of [3.38,3]){
    const flow=new Flow(net([main]),flat,undefined,0),focus={x:0,z:0}
    const tram={x:.27,y:10,z:1.675+separation,tx:-Math.sqrt(1-.216**2),tz:.216,h:5.03,w:1.15,speed:0,tram:true,waitingFor:34}
    flow.advance(at,0,0,[tram])
    assert.ok(flow.accept(0,34,'car',890,2))
    for(let i=1;i<=100;i++){
      flow.advance(at+i/10,0,0,[tram])
      const [car]=flow.visible(at+i/10,focus.x,focus.z)
      assert.ok(!overlaps(covers(car)[0],tram,.13))
      if(i===100)assert.equal(car.x>10,separation>3)
    }
  }
})

test('a car already on a short shared track leaves before the tram behind it',()=>{
  const roads=[road('Main','primary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','residential',CARS,[[0,0],[0,900]])]
  function leave(start:number,s:number,second=false){
    const route=line('7-0',[[start-300,-120],[start,1.675],[300,1.675]],[0,600])
    const crossing=line('5-1',[[-17,-300],[-17,300]],[0,600])
    const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'7-0':route,...second&&{'5-1':crossing}})
    const behind={uid:'behind',key:'7-0',s:305,speed:0,stock:'x54' as const,doors:0}
    const trams=second?[behind,{...behind,uid:'far',key:'5-1',s:20}]:[behind]
    const focus={x:0,z:0}
    streets.advance(.1,trams,focus,at)
    assert.ok(flow.accept(0,34,'car',s,0))
    for(let i=1;i<=150;i++)streets.advance(.1,trams,focus,at+i/10)
    return flow.visible(at+15,0,0)[0].x
  }
  assert.ok(leave(-18,880)>10,'the long shared approach clears')
  assert.ok(leave(-15,860)<-20,'a driver outside the merge waits')
  assert.ok(leave(-15,880,true)>10,'a distant tram on the crossing behind the car does not hold it')
  assert.ok(leave(-15,880)>10,'the last fourteen metres are already shared')
  assert.ok(leave(-14,880,true)>10,'the rear has cleared the crossing on the shorter merge too')
})

test('a van waits for the overhang of an oncoming tram on a bend',()=>{
  const main=road('Through road','primary',CARS,[[-900,0],[900,0]])
  for(const tilt of [0,.45]){
    const flow=new Flow(net([main]),flat,undefined,0)
    const section={x:0,y:10,z:4.675,tx:-Math.cos(tilt),tz:-Math.sin(tilt),h:4.65,w:1.2,speed:0,tram:true}
    flow.advance(at,0,0,[section])
    assert.ok(flow.accept(0,34,'van',860,7))
    for(let i=1;i<=110;i++){
      flow.advance(at+i/10,0,0,[section])
      const [van]=flow.visible(at+i/10,0,0)
      assert.ok(!overlaps(covers(van)[0],section))
      if(i===110)assert.ok(tilt?van.x<0:van.x>10,'a straight section leaves room to pass')
    }
    for(let i=111;i<=180;i++)flow.advance(at+i/10,0,0)
    assert.ok(flow.visible(at+18,0,0)[0].x>10,'the van leaves once the tram clears')
  }
})

for(const queue of ['the car on the track','the car beyond the stopping point','the head of a queue','the rider behind another cyclist'])
test('a stopped tram lets the cyclist clear '+queue,()=>{
  const queued=queue==='the head of a queue',pair=queue==='the rider behind another cyclist'
  const main=road('Through road','primary',CARS,[[-900,0],[900,0]])
  const routes={'1-0':line('1-0',queued?[[-300,1.675],[-8,1.675],[0,4.7],[300,4.7]]:[[0,-300],[0,300]],[0,600])}
  const p:Point[]=[[3.8,10,-100],[3.8,10,3.6],[-100,10,3.6]]
  const next:[number,Point[]][]=[[0,[p[2],[100,10,-100],p[0]]]]
  const bikes=createTraffic({version:1,modes:{cycle:[{w:1,p,v:4,next}]}},flat,routes,
    [{kind:'cycle',id:10,edge:0,s:101.675,speed:0},...pair?[{kind:'cycle' as const,id:11,edge:0,s:104.75,speed:0}]:[]])
  const flow=new Flow(net([main]),flat,undefined,0),streets=new Streets(flow,routes,bikes),focus={x:0,z:0}
  const tram={uid:'behind',key:'1-0',s:queued?266:queue==='the car beyond the stopping point'?278:281.675,speed:0,stock:'x54' as const,doors:0}
  streets.advance(.1,[tram],focus,at)
  assert.ok(flow.accept(0,34,'car',892,0))
  if(queued)for(let n=1;n<=2;n++)assert.ok(flow.accept(0,34+n,'car',892-6.5*n,0))
  const ticks=pair?130:100
  for(let i=1;i<=ticks;i++){
    streets.room.claim!(tram,1)
    streets.advance(.1,[tram],focus,at+i/10)
    const cars=flow.visible(at+i/10,0,0),riders=bikes.inspect(focus,200)
    for(const car of cars)for(const bike of riders)assert.ok(!overlaps(covers(car)[0],{...bike,h:1,w:.38,y:10}))
    if(i===2)assert.equal(streets.blocker(tram),queued?36:34)
    if(i===ticks)assert.ok(cars.every(car=>car.x>5)&&riders.every(bike=>bike.z>3),'the cyclist leaves the lane and the car clears the tracks')
  }
})

test('a driver stays off the rails until the crossing car has cleared the junction',()=>{
  const roads=[road('Main','secondary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','tertiary',CARS,[[0,-900],[0,0],[0,900]])]
  const route=line('1-0',[[-4.7,-300],[-4.7,300]],[0,600])
  const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'1-0':route})
  const focus={x:0,z:0}
  streets.advance(.1,[],focus,at)
  assert.ok(flow.accept(32,7,'car',881,3))
  for(let i=1;i<=180;i++){
    if(i===30)assert.ok(flow.accept(0,2,'car',880,0))
    // The crossing driver brakes just after the second car reaches the stop line.
    if(i===33)streets.others=[{x:-1.675,y:10,z:8,tx:0,tz:1,speed:0,h:1,w:.4}]
    if(i===100)streets.others=[]
    streets.advance(.1,[],focus,at+i/10)
    if(i<30)continue
    const car=flow.visible(at+i/10,0,0).find(a=>a.id===2)!
    if(i<100)assert.ok(car.x+covers(car)[0].h < -4.7-1.35,'the track stays clear')
    if(i===180)assert.ok(car.x>10,'the driver leaves when the junction clears')
  }
})

test('drivers follow an active cyclist even at the edge of the street simulation',()=>{
  const main=road('Through road','primary',CARS,[[-900,0],[900,0]])
  const p:Point[]=[[-100,10,1.675],[100,10,1.675]]
  const next:[number,Point[]][]=[[0,[p[1],[100,10,-100],p[0]]]]
  for(const z of [0,346,380]){
    const flow=new Flow(net([main]),flat,undefined,0),focus={x:0,z}
    const bikes=createTraffic({version:1,modes:{cycle:[{w:1,p,v:4,next}]}},flat,{},
      [{kind:'cycle',id:10,edge:0,s:100,speed:2}])
    const streets=new Streets(flow,{},bikes)
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,34,'car',872,9))
    for(let i=1;i<=80;i++){
      streets.advance(.1,[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0),[bike]=bikes.inspect({x:0,z:0},120)
      assert.ok(bike.x-car.x>3.25,'the car must stay behind the cyclist')
      if(i===80)assert.ok(car.x>0&&bike.x>5,'both keep moving')
    }
  }
})

test('a rider clears the bonnet of the car that stopped for that rider',()=>{
  const flow=new Flow(net([road('Main','primary',CARS,[[-900,0],[900,0]])]),flat,undefined,0)
  const focus={x:0,z:0},tx=-.53,tz=Math.sqrt(1-tx*tx),x=3.6
  const p:Point[]=[[x-100*tx,10,1.675-100*tz],[x+100*tx,10,1.675+100*tz]]
  const next:[number,Point[]][]=[[0,[p[1],[100,10,-100],p[0]]]]
  const cycles=createTraffic({version:1,modes:{cycle:[{w:1,p,v:4.6,next}]}},flat,{},
    [{kind:'cycle',id:10,edge:0,s:99.1,speed:0}])
  const streets=new Streets(flow,{},cycles)
  streets.advance(.1,[],focus,at)
  assert.ok(flow.accept(0,34,'car',892,0))
  for(let i=1;i<=100;i++){
    streets.advance(.1,[],focus,at+i/10)
    const [car]=flow.visible(at+i/10,0,0),[bike]=cycles.inspect(focus,210)
    assert.ok(!overlaps(covers(car)[0],{...bike,h:1,w:.38,y:10},.05))
    if(i===100)assert.ok(car.x>10&&bike.z>5)
  }
})

test('a cyclist stops short of an angled crossing and both road users get through',()=>{
  const main=road('Through road','primary',CARS,[[-900,0],[900,0]])
  const focus={x:0,z:0}
  for(const tx of [-.68,-.5,-.35,0])for(const speed of [5,7,9])for(const distance of [8,11,14]){
    const flow=new Flow(net([main]),flat,undefined,0),tz=Math.sqrt(1-tx*tx)
    // The driver reaches the intersection first. The front wheel must stay out of the lane.
    const x=-32+speed+1
    const p:Point[]=[[x-100*tx,10,1.675-100*tz],[x+100*tx,10,1.675+100*tz]]
    const next:[number,Point[]][]=[[0,[p[1],[100,10,-100],p[0]]]]
    const cycles=createTraffic({version:1,modes:{cycle:[{w:1,p,v:4.6,next}]}},flat,{},
      [{kind:'cycle',id:10,edge:0,s:100-distance,speed:4.6}])
    const streets=new Streets(flow,{},cycles)
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,34,'car',860,speed))
    for(let i=1;i<=120;i++){
      streets.advance(.1,[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0),[bike]=cycles.inspect(focus,210)
      assert.ok(!overlaps(covers(car)[0],{...bike,h:1,w:.38,y:10}))
      if(i===120)assert.ok(bike.z>4&&car.x>x+5,'neither waits for the other')
    }
  }
})

test('a driver brakes for a cyclist turning in from beyond the passing margin',()=>{
  const main=road('Through road','primary',CARS,[[-900,0],[900,0]])
  for(const direction of [1,-1]){
    const flow=new Flow(net([main]),flat,undefined,0),streets=new Streets(flow,{}),focus={x:0,z:0}
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,34,'car',860,7))
    const {x,z}=flow.visible(at,0,0)[0]
    streets.others=[{x:x+7,y:10,z:z-3,tx:1,tz:0,h:1,w:.38,speed:4,cycle:true,
      ahead:()=>({x:x+11,z:z-3+direction*6,tx:0,tz:direction})}]
    streets.advance(.1,[],focus,at+.1)
    assert.equal(flow.visible(at+.1,0,0)[0].speed<7,direction===1)
  }
})

test('a driver brakes for a cyclist crossing before turning parallel to the street',()=>{
  const main=road('Through road','primary',CARS,[[-900,0],[900,0]])
  for(const direction of [1,-1]){
    const flow=new Flow(net([main]),flat,undefined,0),streets=new Streets(flow,{})
    const focus={x:0,z:0}
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,34,'car',860,6))
    const {x,z}=flow.visible(at,0,0)[0]
    // Both routes end parallel. Only the rider heading towards the car crosses its lane.
    streets.others=[{x:x+9,y:10,z:z-4,tx:0,tz:direction,h:1,w:.38,speed:4,cycle:true,
      ahead:()=>({x:x+13,z:z-4+direction*6,tx:1,tz:0})}]
    streets.advance(.1,[],focus,at+.1)
    assert.equal(flow.visible(at+.1,0,0)[0].speed<6,direction===1)
  }
})

test('a driver goes through a tunnel without stopping for the tram above it',()=>{
  const ways=packedWays(flatWays({ways:packRoads([
    road('West','secondary',CARS,[[-120,0],[-45,0]]),
    road('Tunnel','secondary',CARS|8,[[45,0],[-45,0]]),
    road('East','secondary',CARS,[[45,0],[120,0]]),
    road('Other','secondary',CARS,[[-120,90],[120,90]]),
  ])},true)!)
  assert.equal(ways[1].tunnel,true)
  const short=build([ways[0],{...ways[1],p:[-45,0,-42,0]},{...ways[2],p:[-42,0,120,0]}],[-125,-125,125,125])
  assert.ok(short.open.every(rights=>rights===3),'a short covered stretch does not close either approach')
  const network=build(ways,[-125,-125,125,125])
  assert.equal(network.points[network.first[1]*2+1],90,'unrelated road keeps its number')
  assert.deepEqual([...network.flags],[0,0,TUNNEL,0])
  const flow=new Flow(network,{...flat,paving:(x,z)=>Math.abs(x)<40&&z<10?0:7},undefined,0)
  flow.tracks=new Tracks([{key:'1-0',x:[0,0],y:[10,10],z:[-100,100],s:[0,200]}])
  const tram={key:'1-0',s:100,speed:0,top:14,half:13}
  const body={x:0,y:10,z:0,tx:0,tz:1,h:13,w:1.3,speed:0,tram:true}
  flow.advance(at,0,0,[body],[tram])
  assert.ok(flow.accept(0,34,'car',35,8))
  let hidden=false,emerged=false,last=flow.visible(at,0,0)[0].x
  for(let i=1;i<=200;i++){
    flow.advance(at+i/10,0,0,[body],[tram])
    const [car]=flow.visible(at+i/10,0,0)
    const underground=new Set<number>()
    const [tracked]=flow.visible(at+i/10,0,0,0,Infinity,underground)
    assert.equal(tracked.id,34)
    assert.ok(Math.abs(tracked.x-last)<2)
    last=tracked.x
    assert.equal(underground.has(34),!car)
    if(!car){assert.ok(flow.holds(34));hidden=true;continue}
    assert.ok(Math.abs(car.x)>39)
    if(car.x>55){emerged=true;break}
  }
  assert.ok(hidden&&emerged)
})

test('a car takes the height of a newly loaded bridge over a trench',()=>{
  let loaded=false
  const site:Site={...flat,paving:()=>loaded?7:undefined,relief:x=>Math.abs(x)<60?0:10,deck:()=>loaded?10:undefined}
  const bridge=road('Bridge','primary',CARS|2,[[-900,0],[900,0]])
  const flow=new Flow(net([bridge]),site,undefined,0),streets=new Streets(flow,{})
  const focus={x:0,z:0}
  streets.advance(.1,[],focus,at)
  assert.ok(flow.accept(0,123,'car',855,1))
  assert.equal(flow.visible(at,0,0).length,0)
  loaded=true
  for(let i=1;i<=20;i++)streets.advance(.1,[],focus,at+i/10)
  const [car]=flow.visible(at+2,0,0)
  assert.equal(car.y,10)
  assert.ok(!overlaps(covers(car)[0],{...covers(car)[0],y:0}))
})

test('drivers follow a bicycle until there is room to pass both handlebars',()=>{
  const main=road('Through road','primary',CARS|BUSES,[[-900,0],[900,0]])
  for(const hz of [15,60])for(const kind of ['car','bus'] as const)for(const speed of [0,.55,4]){
    const margin=speed?1:.5,width=kind==='car'?.95:1.28
    for(const clearance of [.17,margin-.03,margin+.03]){
      const flow=new Flow(net([main]),flat,undefined,0),streets=new Streets(flow,{}),focus={x:0,z:0}
      streets.advance(.1,[],focus,at)
      assert.ok(flow.accept(0,34,kind,872,9))
      const rider={x:0,y:10,z:1.675+width+.38+clearance,id:playerId,cycle:true,tx:1,tz:0,h:.93,w:.38,speed}
      streets.others=[rider]
      let passed=false
      for(let i=1;i<=hz*12;i++){
        rider.x=speed*i/hz
        streets.advance(1/hz,[],focus,at+i/hz)
        const [car]=flow.visible(at+i/hz,0,0),box=covers(car)[0]
        if(Math.abs(box.x-rider.x)<=box.h+rider.h)assert.ok(Math.abs(box.z-rider.z)-box.w-rider.w>=margin)
        if(box.x-rider.x>box.h+rider.h)passed=true
        if(i===hz*12&&clearance<margin)assert.ok(Math.abs(car.speed-speed)<.5)
      }
      assert.equal(passed,clearance>=margin)
      assert.equal(streets.waitingFor(playerId),speed!==4&&!passed)
      if(!speed&&!passed){
        assert.ok(!streets.clearForBike(rider))
        rider.z+=3
        assert.ok(streets.clearForBike(rider))
        for(let i=1;i<=hz*6;i++)streets.advance(1/hz,[],focus,at+12+i/hz)
        assert.ok(flow.visible(at+18,0,0)[0].x>rider.x)
      }
    }
  }
})

test('a driver follows the rider where the cycle path gradually merges into the lane',()=>{
  const main=road('Through road','primary',CARS,[[-900,0],[900,0]])
  for(const [slope,x,offset,speed] of [[.05,-20,1.8,9],[.15,-23,2.5,7],[0,-20,2,9],[0,-20,2.4,9]]){
    const flow=new Flow(net([main]),flat,undefined,0),focus={x:0,z:0}
    const z=1.675+offset,run=Math.sqrt(1-slope*slope)
    const p:Point[]=[[x-100*run,10,z+100*slope],[x+100*run,10,z-100*slope]]
    const next:[number,Point[]][]=[[0,[p[1],[100,10,-100],p[0]]]]
    const bikes=createTraffic({version:1,modes:{cycle:[{w:1,p,v:4,next}]}},flat,{},
      [{kind:'cycle',id:10,edge:0,s:100,speed:4}])
    const streets=new Streets(flow,{},bikes)
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,34,'car',860,speed))
    for(let i=1;i<=120;i++){
      streets.advance(.1,[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0),[bike]=bikes.inspect(focus,200)
      assert.ok(!overlaps(covers(car)[0],{...bike,h:1,w:.38,y:10}))
      if(i===120){
        assert.ok(car.x>0&&bike.x>0)
        if(!slope)assert.equal(car.x>bike.x,offset===2.4)
      }
    }
  }
})

test('an oncoming cyclist allows a car to pass before turning across its lane',()=>{
  const main=road('Through road','primary',CARS,[[-900,0],[900,0]])
  for(const turn of ['straight','sharp','gradual']){
    const flow=new Flow(net([main]),flat,undefined,0),focus={x:0,z:0}
    const p:Point[]=[[78,10,3.675],[-22,10,3.675]]
    if(turn==='gradual')p.push([-26,10,.875])
    p.push(turn==='straight'?[-122,10,3.675]:[-72,10,-96.325])
    const next:[number,Point[]][]=[[0,[p[p.length-1],[100,10,-100],p[0]]]]
    const bikes=createTraffic({version:1,modes:{cycle:[{w:1,p,v:4,next}]}},flat,{},
      [{kind:'cycle',id:10,edge:0,s:92,speed:4}])
    const streets=new Streets(flow,{},bikes)
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,34,'car',860,turn==='gradual'?5:9))
    for(let i=1;i<=120;i++){
      streets.advance(.1,[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0),[bike]=bikes.inspect(focus,200)
      assert.ok(!overlaps(covers(car)[0],{...bike,h:1,w:.38,y:10}))
      if(turn==='straight')assert.ok(bike.speed>3)
      if(i===120)assert.ok(car.x>0&&bike.x< -25)
    }
  }
})

test('a cyclist who rides against the traffic gets past a lorry that waits for them',()=>{
  const focus={x:0,z:0}
  for(const [gap,waits,passes] of [[1.55,true,true],[1.55,false,false],[1.3,true,false]] as const){
    const bikes=createTraffic({version:1,modes:{cycle:[{w:1,p:[[40,10,0],[-60,10,0]],v:4,next:[[0,[[-60,10,0],[0,10,90],[40,10,0]]]]}]}},flat,{},
      [{kind:'cycle',id:10,edge:0,s:10,speed:4}])
    const lorry={x:0,y:10,z:gap,tx:1,tz:0,h:4.7,w:1.25,id:90,speed:0,rider:()=>waits?10:undefined,
      // Its own way on leads across the cycle path.
      through:()=>[{x:12,y:10,z:0,tx:1,tz:0,h:4.7,w:1.25}]}
    let x=40
    for(let i=1;i<=250;i++){
      bikes.around([lorry])
      bikes.advance(.1,[],focus,at+i/10)
      x=Math.min(x,bikes.inspect(focus,200)[0]?.x??x)
    }
    assert.equal(x<-8,passes,`${gap} ${waits}: ${x}`)
  }
})

const pair=(x:number)=>[{z:1.675,id:22,waitingFor:90},{z:8,id:90}].map(b=>({x,y:10,h:1,w:.38,speed:0,tx:0,tz:1,cycle:true,...b}))
test('the queue in front of a tram leads to a cyclist through drivers who let others cross first',()=>{
  const roads=[road('Main','secondary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','tertiary',CARS,[[0,-900],[0,0],[0,900]])]
  for(const stands of [true,false]){
    const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{}),focus={x:0,z:0}
    // The second cyclist holds up the first.
    if(stands)streets.others=pair(6)
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,2,'car',880,6))
    assert.ok(flow.accept(32,3,'car',870,4))
    assert.ok(flow.accept(32,4,'car',860,4))
    let found:(number|undefined)[]=[]
    for(let i=1;i<=150;i++){
      streets.advance(.1,[],focus,at+i/10)
      if(i===120)found=[2,3,4].map(id=>flow.cyclistAhead(id))
    }
    assert.deepEqual(found,stands?[22,22,22]:[undefined,undefined,undefined])
  }
})

test('nobody lets a driver go first who stands there for a cyclist',()=>{
  const roads=[road('Main','secondary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','tertiary',CARS,[[0,-900],[0,0],[0,900]])]
  for(const alone of [true,false]){
    const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{}),focus={x:0,z:0}
    streets.others=pair(6).slice(0,alone?1:2).map(b=>({...b,waitingFor:alone?undefined:b.waitingFor}))
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,2,'car',880,6))
    assert.ok(flow.accept(32,4,'car',870,4))
    for(let i=1;i<=200;i++)streets.advance(.1,[],focus,at+i/10)
    const side=flow.visible(at+20,0,0).find(a=>a.id===4)!
    // If the cyclist waits for somebody in turn, that one could need the room.
    assert.equal(side.z>10,alone)
  }
})

test('the first driver of a queue in front of a tram gets to go first long before the junction',()=>{
  const roads=[road('Main','secondary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','tertiary',CARS,[[0,-900],[0,0],[0,900]])]
  const route=line('1-0',[[-600,1.675],[300,1.675]],[0,900])
  const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'1-0':route}),focus={x:0,z:0}
  streets.others=[{x:-60,y:10,z:1.675,h:.3,w:.3,speed:0,tx:0,tz:1,crossing:true}]
  streets.advance(.1,[],focus,at)
  assert.ok(flow.accept(0,2,'car',826,0))
  assert.ok(flow.accept(0,3,'car',818,0))
  const tram={uid:'one',key:'1-0',s:0,speed:0,stock:'x54' as const}
  for(const stands of [true,false]){
    tram.s=stands?480:300
    for(let i=1;i<=100;i++){
      streets.advance(.1,[tram],focus,at+i/10+(stands?0:20))
      if(stands)tram.s+=Math.max(0,Math.min(.5,streets.room(tram,1)))
    }
    assert.deepEqual([2,3].map(id=>flow['urgent'](flow['id'].indexOf(id))),[stands,false])
  }
})

test('a tram on slow points gives drivers the time it really takes, and a fast one the room to brake',()=>{
  const way=(slow:boolean)=>trackPace({length:600,run:(s:number)=>({limit:slow&&s>200&&s<380?10:50,curvature:0}),bends:[]} as unknown as Parameters<typeof trackPace>[0])
  // At walking pace over a hundred metres of points it needs half a minute.
  assert.ok(way(true)(260,370)>30,'slow: '+way(true)(260,370))
  // At 50 km/h a hundred metres are what it needs to brake.
  assert.ok(way(false)(260,370)<2,'fast: '+way(false)(260,370))
  assert.ok(way(false)(100,370)>9)
})

test('drivers know how long a tram that is early for its next stop takes',()=>{
  const points=Array.from({length:401},(_,i):[number,number,number]=>[i*2-400,10,1.675])
  const route=new Route('1-0',{length:800,first:0,last:800,points,speed:points.map(()=>40),stops:[{s:50,side:1},{s:700,side:1}]})
  const waits=(duration:number,own=false,ride=false)=>{
    const flow=new Flow(net([road('Main','secondary',CARS,[[-900,0],[0,0],[900,0]])]),flat,undefined,0),streets=new Streets(flow,{'1-0':route})
    const run={depart:[at,at+duration+20],arrive:[at-20,at+duration]}
    for(const more of [0,.1])streets.advance(.1,[{uid:'one',key:'1-0',s:100,speed:3,stock:'x54' as const,own,...ride?{service:{run,offset:0}}:{offset:0,run}} as never],{x:0,z:0},at+duration*.1+more)
    const [tram]=flow['trams']
    return reaches(tram,500)
  }
  const fast=waits(80),slow=waits(200)
  assert.ok(slow>fast+50,JSON.stringify({fast,slow}))
  // Two thirds of the way in 200 s, less the room to brake.
  assert.ok(slow>75&&slow<130,'slow: '+slow)
  // The tram that the player rides in keeps to its timetable too, unless the player drives it as they like.
  assert.equal(waits(200,false,true),slow)
  assert.ok(waits(200,true)<fast&&waits(200,true,true)<fast)
})

test('others keep a way free for the driver in front of a tram, but not for long for anybody else',()=>{
  const roads=[road('Main','secondary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','tertiary',CARS,[[0,-900],[0,0],[0,900]])]
  const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{}),focus={x:0,z:0}
  streets.advance(.1,[],focus,at)
  assert.ok(flow.accept(0,2,'car',870,0))
  assert.ok(flow.accept(32,3,'car',870,0))
  const slot=(id:number)=>flow['id'].indexOf(id),first=slot(2),other=slot(3)
  const turn=flow['goalOf'](first),cross=flow['goalOf'](other),now=flow['now']
  assert.ok(flow['clash'][cross].includes(turn))
  flow['cars'].v[first]=0
  const gives=(ago:number,urgent:boolean,barred=3,next=false)=>{
    flow['heads'].clear();flow['next'].clear();flow['wanted'].clear()
    if(urgent)flow['heads'].add(first)
    if(next)flow['next'].set(first,now)
    flow['barred'][first]=barred
    flow['wanted'].set(turn,{i:first,at:now-ago,by:[turn]})
    flow['wait'][first]=30
    return flow['yields'](other,cross)
  }
  // They need several short roads at once and are refused for one of them at a time.
  assert.deepEqual([gives(0,true),gives(40,true),gives(80,true)],[true,true,false])
  assert.deepEqual([gives(0,false),gives(40,false)],[true,false])
  // Behind a passing tram they go next. A tram that stands may be waiting for the others.
  assert.deepEqual([gives(0,true,2,true),gives(0,true,2,false)],[true,false])
})

test('whoever holds up a tram drives on along its tracks as far as the next junction',()=>{
  const roads=[road('Main','secondary',CARS,[[-900,0],[0,0],[300,0],[900,0]]),road('Side','tertiary',CARS,[[0,-900],[0,0],[0,900]]),road('Far','tertiary',CARS,[[300,-900],[300,0],[300,900]])]
  const route=line('1-0',[[-600,1.675],[800,1.675]],[0,1400])
  const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'1-0':route}),focus={x:0,z:0}
  streets.advance(.1,[],focus,at)
  // The lane from the south to the first junction.
  const side=([...flow['lanes']] as [number,number][]).find(([,k])=>{const p=flow['links'].first[k];return Math.abs(flow['links'].x[p])<9&&flow['links'].z[p]< -300&&flow['links'].z[p+flow['links'].count[k]]> -30})!
  assert.ok(flow.accept(side[0]*2,2,'car',flow['links'].length[side[1]]-20,0))
  const i=flow['id'].indexOf(2),k=flow['cars'].link[i]
  // The turn into the street with the tracks, where somebody stands beyond the next junction.
  const turn=flow['turns'][k].find((t:number)=>{const b=flow['goal'][t],p=flow['links'].first[b];return flow['zones'][b].some((z:{along:boolean})=>z.along)&&flow['links'].x[p+flow['links'].count[b]]>200})!
  assert.ok(turn>=0)
  const next=flow['goal'][turn],after=flow['turns'][next].map((t:number)=>flow['goal'][t]).filter((b:number)=>flow['zones'][b].some((z:{along:boolean})=>z.along))
  assert.equal(after.length,1)
  assert.ok(flow.accept(flow['owner'][after[0]]*2,3,'car',300,0))
  const passes=(holds:boolean)=>{
    flow['heads'].clear();flow['drop'](i)
    if(holds)flow['heads'].add(i)
    return flow['crosses'](i,0,flow['links'].length[k],turn)
  }
  assert.deepEqual([passes(false),passes(true)],[false,true])
})

test('cars that wait count twice, and no car starts on a street that somebody needs to be empty',()=>{
  const roads=[road('Main','secondary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','tertiary',CARS,[[0,-900],[0,0],[0,900]])]
  const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{}),focus={x:0,z:0}
  streets.advance(.1,[],focus,at)
  assert.ok(flow.accept(0,2,'car',870,0))
  assert.ok(flow.accept(0,3,'car',850,0))
  const first=flow['id'].indexOf(2),second=flow['id'].indexOf(3),lane=flow['cars'].link[first],turn=flow['goalOf'](first)
  flow['wait'][first]=flow['wait'][second]=0
  assert.equal(flow['load'](lane),2)
  flow['wait'][first]=5
  assert.equal(flow['load'](lane),3)
  const beyond=flow['goal'][turn]
  assert.equal(flow['needsEmpty'](beyond),false)
  flow['wanted'].set(turn,{i:first,at:flow['now'],by:[turn]})
  assert.equal(flow['needsEmpty'](beyond),true)
})

test('nobody lets a driver go first who can only leave after them',()=>{
  const roads=[road('Main','secondary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','tertiary',CARS,[[0,-900],[0,0],[0,900]])]
  for(const ring of [true,false]){
    const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{}),focus={x:0,z:0}
    streets.others=pair(6)
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,2,'car',880,6))
    assert.ok(flow.accept(32,4,'car',870,4))
    const slot=(id:number)=>flow['id'].indexOf(id)
    for(let i=1;i<=200;i++){
      // At another junction the way out of the first car leads back to the second.
      if(ring)flow['refuse'](slot(2),slot(4))
      streets.advance(.1,[],focus,at+i/10)
    }
    assert.equal(flow.visible(at+20,0,0).find(a=>a.id===4)!.z>10,ring)
  }
})

test('a driver checks the rail crossing again if a cyclist stops after the turn was granted',()=>{
  const roads=[road('Main','secondary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','tertiary',CARS,[[0,-900],[0,0],[0,900]])]
  const route=line('1-0',[[-4.7,-300],[-4.7,300]],[0,600])
  for(const z of [1.675,7]){
    const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'1-0':route})
    const focus={x:0,z:0}
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,2,'car',860,6))
    for(let i=1;i<=200;i++){
      if(i===3)streets.others=[{x:2,z,y:10,h:1,w:.38,speed:0,tx:-1,tz:0,cycle:true,id:22}]
      if(i===120)streets.others=[]
      streets.advance(.1,[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0)
      if(i<120&&z<2)assert.ok(car.x+2.25< -4.7-1.35)
      if(i===119){
        assert.equal(flow.cyclistAhead(2),z<2?22:undefined)
        if(z===7)assert.ok(car.x>10)
      }
      if(i===200)assert.ok(car.x>10)
    }
  }
})

for(const [make,x] of [['car',50],['lorry',60]] as const)
test('a '+make+' already crossing a wide junction sees a rider turning across the exit',()=>{
  const roads=[road('West','primary',CARS,[[-900,0],[0,0]]),
    road('First','secondary',CARS,[[0,0],[40,0]]),road('Second','primary',CARS,[[40,0],[80,0]]),
    road('East','secondary',CARS,[[80,0],[900,0]]),
    ...[0,40,80].map(x=>road('Side','residential',CARS,[[x,0],[x,900]]))]
  const flow=new Flow(net(roads),flat,undefined,0)
  flow.advance(at,0,0)
  assert.ok(flow.accept(0,10,make,875,7))
  let previous=7
  for(let i=1;i<=180;i++){
    const t=i/10
    // The rider turns eight metres before the crossing and reaches it at nine seconds.
    const ahead=(dt:number)=>{
      const left=(9-t-dt)*4
      return left>8?{x:x+.8*(left-8),z:1.675-8-.6*(left-8),tx:-.8,tz:.6}:{x,z:1.675-left,tx:0,tz:1}
    }
    const bike={...ahead(0),ahead,y:10,h:1,w:.38,speed:4,cycle:true,id:22}
    flow.advance(at+t,0,0,t>=4?[bike]:[])
    const [car]=flow.visible(at+t,0,0)
    if(t>=4)assert.ok(!overlaps(covers(car)[0],bike))
    if(t>4)assert.ok(previous-car.speed<.5,'no emergency stop')
    previous=car.speed
    if(i===180)assert.ok(car.x>x+5)
  }
})

test('a turning car leaves room for an oncoming bicycle on the inside of a bend',()=>{
  // Include a rider starting from rest while a driver approaches the bend.
  for(const [rise,offset,s,speed=4,start=870] of [
    [720,2,80],[720,5,80],[1170,7,80],[720,7,58],[720,4,64],
    [720,2,80,0,875],[720,7,70,0,875],
  ]){
    const roads=[road('Main','primary',CARS,[[-900,0],[0,0],[900,-rise]]),road('Side','residential',CARS,[[0,0],[0,900]])]
    const flow=new Flow(net(roads),flat,undefined,0),focus={x:0,z:0}
    const p:Point[]=[[100,10,1.675-offset],[-100,10,1.675-offset]]
    const next:[number,Point[]][]=[[0,[p[1],[100,10,-100],p[0]]]]
    const bikes=createTraffic({version:1,modes:{cycle:[{w:1,p,v:4,next}]}},flat,{},
      [{kind:'cycle',id:10,edge:0,s,speed}])
    const streets=new Streets(flow,{},bikes)
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,34,'car',start,4))
    let previous=4
    for(let i=1;i<=180;i++){
      streets.advance(.1,[],focus,at+i/10)
      const [car]=flow.visible(at+i/10,0,0),[bike]=bikes.inspect(focus,210)
      assert.ok(!overlaps(covers(car)[0],{...bike,h:1,w:.38,y:10}))
      // On the sharp bend the rider is visible early enough to avoid
      // emergency braking. At 10 Hz a drop of 0.6 m/s is full braking.
      if(rise===1170)assert.ok(previous-car.speed<.5,'driver slows before the bend')
      previous=car.speed
      if(i===180)assert.ok(car.x>0&&bike.x<100-s-(speed?65:60))
    }
  }
})

test('a turning car leaves room for an oncoming bicycle that comes into view during the turn',()=>{
  const roads=[road('Main','primary',CARS,[[-900,0],[0,0],[900,-720]]),road('Side','residential',CARS,[[0,0],[0,900]])]
  const flow=new Flow(net(roads),flat,undefined,0)
  flow.advance(at,0,0)
  assert.ok(flow.accept(0,34,'car',870,4))
  for(let i=1;i<=120;i++){
    const bike={x:32-.4*i,y:10,z:1.675-6,h:1,w:.38,speed:4,cycle:true,tx:-1,tz:0}
    const time=at+i/10
    flow.advance(time,0,0,i>=38?[bike]:[])
    const [car]=flow.visible(time,0,0)
    if(i>=38)assert.ok(!overlaps(covers(car)[0],bike))
    if(i===120)assert.ok(car.x>0)
  }
})

test('a crossing inside braking distance still needs a permit before the car enters',()=>{
  const roads=[road('Main','secondary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','tertiary',CARS,[[0,-900],[0,0],[0,900]])]
  const route=line('1-0',[[0,-300],[0,300]],[0,600])
  const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'1-0':route})
  const focus={x:0,z:0},tram={uid:'crossing',key:'1-0',s:258,speed:9,stock:'x54' as const,doors:0}
  streets.advance(.1,[tram],focus,at)
  // The connecting road becomes available with four metres left at 9 m/s.
  assert.ok(flow.accept(0,2,'car',881,9))
  for(let i=1;i<=100;i++){
    streets.advance(.1,i<40?[tram]:[],focus,at+i/10)
    const [car]=flow.visible(at+i/10,0,0)
    if(i<40)assert.ok(car.x+covers(car)[0].h < -1.35)
    if(i===100)assert.ok(car.x>10)
  }
})

test('a lorry at the end of the track it shares drives on when the tram beside it waits for it',()=>{
  function leave(queuedBehind?:number){
    const roads=[road('Main','primary',CARS,[[-900,0],[0,0],[900,0]]),road('Side','primary',CARS,[[0,-900],[0,0],[0,900]])]
    const flow=new Flow(net(roads),flat,undefined,0)
    flow.tracks=new Tracks([{key:'7-0',x:[-900,0,900],z:[2,2,2],y:[10,10,10],s:[0,900,1800]}])
    const tram={key:'7-0',s:886,speed:0,top:14,half:13,queuedBehind}
    flow.advance(at,0,0)
    assert.ok(flow.accept(0,1,'lorry',880,0))
    for(let i=1;i<=120;i++)flow.advance(at+i/10,0,0,[],[tram])
    const {x,z}=flow.visible(at+12,0,0).find(a=>a.id===1)!
    return x<0&&Math.abs(z)<3?0:Math.hypot(x,z)
  }
  assert.ok(leave(1)>20,'the tram cannot pass before the lorry has gone')
  assert.equal(leave(),0,'a tram that is free to go goes first')
})

for(const hz of [15,60])test('a merge queue leaves room for the car holding its tram at '+hz+' Hz',()=>{
  const flags=CARS|1
  const roads=[road('Main','primary',flags,[[-900,0],[0,0]]),
    road('Join','primary',flags,[[-900,300],[0,0]]),
    road('Exit','primary',flags,[[0,0],[900,0]])]
  const flow=new Flow(net(roads),flat,undefined,0)
  flow.tracks=new Tracks([{key:'1-0',x:[-10,-10],z:[-100,100],y:[10,10],s:[0,200]}])
  const tram={key:'1-0',s:82,speed:0,top:14,half:13,queuedBehind:123}
  flow.advance(at,0,0)
  assert.ok(flow.accept(0,123,'car',872,4))
  for(let i=1;i<=hz*16;i++){
    const time=i/hz
    if(i===hz/5){
      const end=Math.hypot(900,300)
      assert.ok(flow.accept(16,321,'car',end-20,0))
      assert.ok(flow.accept(16,322,'car',end-27,0))
    }
    flow.advance(at+time,0,0,[],time>=.2&&time<=6?[tram]:[])
    if(time<.2)continue
    const cars=flow.visible(at+time,0,0)
    assert.equal(cars.length,3)
    const bodies=cars.map(car=>covers(car)[0])
    for(const [j,a] of bodies.entries())for(const b of bodies.slice(j+1))assert.ok(!overlaps(a,b))
    if(time===6){
      assert.ok(cars.find(c=>c.id===123)!.x>15)
      assert.ok(cars.filter(c=>c.id!==123).every(c=>c.x<0))
    }
    if(time===16)assert.ok(cars.every(c=>c.x>15))
  }
})

for(const hz of [15,60])test('a reserved crossing takes its turn at a merge at '+hz+' Hz',()=>{
  const flags=CARS|1
  const roads=[road('Main','primary',flags,[[-900,0],[0,0]]),
    road('Join','primary',flags,[[-900,300],[0,0]]),
    road('Side','secondary',flags,[[0,-900],[0,0]]),
    road('Exit','primary',flags,[[0,0],[900,0]])]
  const flow=new Flow(net(roads),flat,undefined,0),streets=new Streets(flow,{'1-0':line('1-0',[[-17,-300],[-17,300]],[0,600])})
  const focus={x:0,z:0}
  streets.advance(.1,[],focus,at)
  assert.ok(flow.accept(0,123,'car',855,3))
  // The main road has to reserve its exit before crossing the rails.
  // The side road reaches the merge first but must honour that reservation.
  for(let i=1;i<=18*hz;i++){
    if(i===hz)assert.ok(flow.accept(32,321,'car',881,0))
    streets.advance(1/hz,[],focus,at+i/hz)
    if(i>=hz){
      const [a,b]=flow.visible(at+i/hz,0,0)
      assert.ok(!overlaps(covers(a)[0],covers(b)[0]),'cars overlap at the merge')
    }
  }
  assert.ok(flow.visible(at+18,0,0).every(car=>car.x>30))
})

test('a bus that has cleared a merge can leave before the tram behind it',()=>{
  const z=1.675
  const main=road('Main','secondary',BUSES,[[-900,0],[0,0],[900,0]])
  const cross=road('Side','secondary',CARS,[[0,-900],[0,0],[0,900]])
  const joining=line('1-0',[[-300,z+25],[-65,z+25],[-55,z+2],[-40,z],[300,z]],[0,600])
  const straight=line('2-0',[[-300,z],[300,z]],[0,600])
  function position(x:number){
    const flow=new Flow(net([main,cross]),flat,undefined,0),streets=new Streets(flow,{'1-0':joining,'2-0':straight})
    const focus={x:0,z:0},tram={uid:'one',key:'1-0',s:joining.length-300+x,speed:0,stock:'x54' as const,doors:0}
    streets.advance(.1,[tram],focus,at)
    assert.ok(flow.accept(0,123,'bus',872,2))
    for(let i=1;i<=130;i++)streets.advance(.1,[tram],focus,at+i/10)
    return flow.visible(at+13,0,0)[0].x
  }
  assert.ok(position(-43)>10,'the bus clears the junction before the following tram')
  assert.ok(position(2)<-10,'the bus stays behind a tram at the junction')
})

test('a platform splits a junction without changing driver seeds on other streets',()=>{
  const roads=[road('Main','secondary',CARS,[[-300,0],[0,0],[20,0],[300,0]]),
    ...[0,20,600].map(x=>road('Side','secondary',CARS,[[x,-300],[x,0],[x,300]]))]
  const ways=packedWays(flatWays({ways:packRoads(roads)},true)!)
  const before=build(ways,bounds),after=build(ways,bounds,true,[{track:'9-1',code:'stop',side:1,width:3,start:0,end:20,s:10,
    points:[[0,10,2,1,0],[20,10,2,1,0]]}])
  const beside=build(ways,bounds,true,[{track:'9-1',code:'near',side:1,width:3,start:0,end:20,s:10,
    points:[[0,10,22,1,0],[20,10,22,1,0]]}])
  assert.deepEqual(beside.points,before.points,'a nearby platform leaves an unrelated junction alone')
  assert.equal(after.length.length,before.length.length+1)
  assert.deepEqual(after.points.slice(0,before.points.length),before.points)
  assert.deepEqual(after.first.slice(0,before.first.length),before.first)
})

test('a queue on a shared street leaves the car ahead of the tram room to pass, even when lanes load late',()=>{
  const platform:Platform={track:'4-0',code:'stop',side:1,width:3,start:45,end:95,s:70,
    points:Array.from({length:17},(_,i)=>[45+i*50/16,10,0,1,0])}
  const ground=new Ground({cells:[]},{bridges:[],platforms:[platform]})
  const route=new Route('4-0',{length:140,first:0,last:140,line:'4',stops:[{s:70,side:1,code:'stop'}],
    points:Array.from({length:141},(_,x)=>[x,10,0]),speed:Array(141).fill(25)})
  const routes={'4-0':route},exchange=createExchange(routes,[platform],ground,()=>.5)
  const flow=new Flow(net([road('Main','secondary',CARS,[[-900,0],[900,0]])]),flat,undefined,0)
  const streets=new Streets(flow,routes),focus=route.pose(40)
  function queue(){
    exchange.begin(focus,1,x54,flow)
    const people:Point[]=[]
    exchange.platform((_,p)=>people.push([p.x,p.y,p.z]),0)
    return people
  }
  const before=queue()
  streets.advance(.1,[],focus,at)
  const after=queue()
  assert.ok(before.some(p=>p[2]<3))
  assert.ok(after.length>0)
  assert.ok(after.every(p=>p[2]>3.4))
  assert.ok(flow.waitingRoom(focus,60)({x:70,y:14,z:1.75}),'a different level is clear')
  assert.ok(flow.accept(0,123,'car',930,8))
  streets.others=after.map(([x,y,z])=>({x,y,z,h:.4,w:.4,speed:0,tx:0,tz:-1}))
  for(let i=1;i<=120;i++)streets.advance(.1,[],focus,at+i/10)
  assert.ok(flow.visible(at+12,70,0)[0].x>100,'the car passes the platform')
})

test('a driver passes a standing player slowly only with clearance, and gives a crossing priority',()=>{
  function passBy(offset:number,crossing:boolean){
    const flow=new Flow(net([road('Main','secondary',CARS,[[-900,0],[900,0]])]),flat,undefined,0)
    const streets=new Streets(flow,{}),focus={x:0,z:0}
    streets.advance(.1,[],focus,at)
    assert.ok(flow.accept(0,123,'car',870,6))
    const z=flow.visible(at,0,0)[0].z+offset
    streets.others=[{x:0,y:10,z,h:.5,w:.5,tx:1,tz:0,speed:0,crossing}]
    let speed=0,x=0
    for(let i=1;i<=200;i++){
      streets.advance(.1,[],focus,at+i/10)
      const car=flow.visible(at+i/10,0,0)[0]
      x=car.x
      if(x>=-2.25&&x<=0)speed=Math.max(speed,car.speed)
      if(x>5)break
    }
    return {x,speed}
  }
  const beside=passBy(1.7,false)
  assert.ok(beside.x>5&&beside.speed>0&&beside.speed<1.6,JSON.stringify(beside))
  assert.ok(passBy(1,false).x< -2.25,'part of the player would be in the lane')
  assert.ok(passBy(1.7,true).x< -2.25,'a person at the crossing goes first')
})

import {gooseFamily,familySite} from '../web/life/wildlife/family.js'
import type {Tile} from '../web/town/ground/spatial.js'
import type {Habitat} from '../web/life/wildlife/habitat.js'

test('a car yields to the last gosling and its parent on a coastal zebra, then continues',()=>{
  const zebra:Tile['props'][number]=['zebra',0,2,0,0,7,'test']
  const ground:Habitat={tiles:new Map([['0_0',{props:[zebra]} as Tile]]),surface(x,z){
    const road=Math.abs(z)<3.5,sea=z>35
    return {x,z,y:sea?0:2,kind:road?'road':sea?'water':'meadow',blocked:false,tile:'0_0',id:road?7:1}
  }}
  assert(!familySite({...ground,tracks:()=>true},zebra))
  const eye={x:0,z:0,y:2},t=43200
  for(const hz of [15,60])for(const from of [866,854,849,839]){
    const flow=new Flow(net([road('Main','secondary',CARS,[[-900,0],[900,0]])]),{surface:()=>({y:2}),deck:()=>undefined,relief:()=>2,paving:()=>7},undefined,0)
    const streets=new Streets(flow,{}),family=gooseFamily(ground)
    streets.advance(.1,[],eye,t)
    assert(flow.accept(0,123,'car',from,6))
    family.update(t-240,'summer',eye,[],[],eye)
    assert.equal(family.birds.length,0)
    family.update(t-240+1,'summer',eye,[],[],undefined,[eye])
    assert.equal(family.birds.length,0)
    family.update(t-240+2,'summer',eye,[eye],[])
    assert.equal(family.birds.length,0)
    let waited=false,passed=false
    for(let i=0;i<22*hz;i++){
      const now=t+i/hz,others:Streets['others'][number][]=[]
      family.update(now,'summer',eye,[],others)
      if(!i){
        assert(family.wait({...eye,z:4.2}))
        assert(!family.wait({...eye,x:2}))
        assert.equal(family.birds.length,6)
        assert.equal(family.birds.filter(a=>a.scale<.6).length,4)
      }
      streets.others=others
      streets.advance(1/hz,[],eye,now)
      const car=flow.visible(now,0,0)[0]
      if(car.speed<.2)waited=true
      for(const b of family.birds)assert(Math.abs(car.x)>2.6||Math.abs(car.z-b.z)>1.25)
      if(car.x>5){passed=true;break}
    }
    assert(waited&&passed)
  }
})
