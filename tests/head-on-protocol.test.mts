// A lane can lie on the track of the trams that come the other way. A driver and a tram that meet
// there must not both wait for good.
//
// The model takes every route of a driver over up to four places past a tram of one or two places.
// A driver first accepts a stop and then drives there, while the tram goes on whenever it can. That
// is where the two used to lock: the stop lay beyond the tram, and the driver met it on the way.
// Two drivers can still lock with a tram. The model counts those maps, so that the number only falls.
// Left out are routes that turn round on the track and come back, and those that skip a part of it.
//
// The scenes play two places like those in the city with the whole controller, over a grid of starts.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createTraffic} from '../web/life/traffic/index.js'
import {headOn,stranded,type Track} from '../web/life/traffic/order.js'
import {Route} from '../web/core/route.js'

type Course=readonly number[]
const outside=-1
function routes(places:number,length:number):Course[]{
  if(!length)return [[]]
  return routes(places,length-1).flatMap(r=>Array.from({length:places},(_,p)=>p).filter(p=>!r.includes(p)).map(p=>[...r,p]))
}
/** Whether a route goes along the track, away from the tram, and then comes back, or skips a part of it. */
const odd=(route:Course,rail:Course)=>{
  const all=route.map(p=>rail.indexOf(p)),on=all.filter(p=>p>=0)
  return on.some((a,i)=>on.some((b,j)=>j>i&&b>a&&on.some((c,k)=>k>j&&c<b)))||
    all.some((p,i)=>p>=0&&all[i+1]>=0&&Math.abs(all[i+1]-p)>1)
}
const blockers=(drivers:readonly Course[],at:readonly number[])=>(i:number)=>
  at.flatMap((k,j)=>j!==i&&k!==outside&&drivers[i].indexOf(drivers[j][k],at[i]+1)>=0?[j]:[])
/** How far along the track somebody stands who has got to `k` of their route. */
const place=(rail:Course,route:Course,k:number)=>rail.indexOf(route[k]??outside)
function ahead(drivers:readonly Course[],at:readonly number[],rail:Course,tram:number,tail:number):Track<number>{
  const stands=new Map<number,number>()
  for(const [i,route] of drivers.entries()){
    const p=place(rail,route,at[i])
    if(p>tram)stands.set(i,p)
  }
  return {stands,meets:b=>{
    const p=rail.findIndex((q,i)=>i>=tram-tail&&drivers[b].indexOf(q,at[b]+1)>=0)
    return p<0?Infinity:p
  }}
}
/** The way on the track from `k` of a route on, three metres to a place. */
function onTrack(rail:Course,route:Course,k:number){
  const way:number[]=[]
  for(;k<route.length;k++){
    const p=place(rail,route,k)
    if(p<0)break
    way.push(3*p)
  }
  return way
}
interface Rules {gate:boolean;hold:boolean}
/** Every order of moves. Each state is the places of the drivers, their accepted stops and the tram. */
function locks(drivers:readonly Course[],rail:Course,tail:number,rules:Rules){
  const n=drivers.length,start=[...drivers.map(()=>outside),...drivers.map(()=>outside),outside]
  const seen=new Set([start.join()]),queue=[start],end=rail.length+tail
  for(const state of queue){
    const at=state.slice(0,n),stop=state.slice(n,2*n),tram=state[2*n]
    const bodies=new Set(at.flatMap((k,i)=>drivers[i][k]??[])),under=new Set(rail.filter((_,i)=>i>=tram-tail&&i<=tram))
    let moves=0
    const go=(places:readonly number[],stops:readonly number[],k:number)=>{
      moves++
      const next=[...places,...stops,k],id=next.join()
      if(!seen.has(id)){seen.add(id);queue.push(next)}
    }
    const set=(list:readonly number[],i:number,v:number)=>list.map((w,j)=>j===i?v:w)
    // The tram drives on to the first driver, and waits for one who comes towards it.
    const standing=[...drivers.keys()].filter(i=>place(rail,drivers[i],at[i])>tram).sort((a,b)=>place(rail,drivers[a],at[a])-place(rail,drivers[b],at[b]))
    const near=rules.hold&&standing.length?headOn(onTrack(rail,drivers[standing[0]],at[standing[0]])):undefined
    const held=near!==undefined&&near>3*tram&&3*(tram+1)>=near
    if(tram<end&&!bodies.has(rail[tram+1])&&!held)go(at,stop,tram+1)
    for(const [i,route] of drivers.entries()){
      const taken=new Set(drivers.flatMap((r,j)=>j===i||at[j]===outside?[]:r.slice(at[j],stop[j]+1)))
      const next=at[i]+1,enters=place(rail,route,next)>tram&&place(rail,route,at[i])<=tram
      const nearest=rules.gate&&enters?headOn(onTrack(rail,route,next)):undefined
      if(at[i]!==outside&&at[i]<stop[i]&&!bodies.has(route[next])&&!under.has(route[next])&&!(nearest!==undefined&&nearest<=3*tram))
        go(set(at,i,next),stop,tram)
      for(let k=stop[i]+1;k<=route.length;k++){
        if(at[i]===outside&&(k===route.length||taken.has(route[k])||under.has(route[k])))continue
        if(taken.has(route[k]))break
        const stops=set(stop,i,k)
        if(!keeps(drivers,stop,stops,i,rail,tram,tail))continue
        go(at[i]===outside?set(at,i,k):at,stops,tram)
      }
    }
    if(!moves&&(tram<end||at.some((k,i)=>k!==outside&&k<drivers[i].length)))return true
  }
  return false
}
/** The rule for another stop, as `tests/order-protocol.test.mts` proves it for drivers who jump there. */
function keeps(drivers:readonly Course[],was:readonly number[],at:readonly number[],i:number,rail:Course,tram:number,tail:number){
  if(at[i]===drivers[i].length)return true
  const now=ahead(drivers,at,rail,tram,tail),stuck=(b:number)=>stranded(b,blockers(drivers,at),[now])!==undefined
  if(stuck(i))return false
  const from=ahead(drivers,was,rail,tram,tail).stands.get(i)
  if(from===undefined||now.stands.get(i)===from)return true
  return at.every((k,j)=>j===i||k===outside||k===drivers[j].length||now.meets(j)<from||now.meets(j)===Infinity||!stuck(j))
}
const rails:Course[]=[[0,1],[0,1,2],[0,1,2,3]],all:Rules={gate:true,hold:true}
test('one driver and a tram never wait for each other for good',()=>{
  let ran=0,without=0
  for(const tail of [0,1])for(const rail of rails)for(const route of [1,2,3,4].flatMap(n=>routes(4,n))){
    if(odd(route,rail))continue
    ran++
    assert.equal(locks([route],rail,tail,all),false,JSON.stringify({route,rail,tail}))
    if(locks([route],rail,tail,{gate:false,hold:false}))without++
  }
  assert.deepEqual([ran,without],[240,20],'maps, and those that lock without the rule')
})
test('two drivers and a tram lock on fewer maps with the rule and on no new ones',()=>{
  const some=[2,3].flatMap(n=>routes(4,n))
  let left=0,without=0
  for(const tail of [0,1])for(const rail of rails)for(let i=0;i<some.length;i++)for(let j=i;j<some.length;j++){
    const drivers=[some[i],some[j]]
    if(drivers.some(r=>odd(r,rail)))continue
    const before=locks(drivers,rail,tail,{gate:false,hold:false}),after=locks(drivers,rail,tail,all)
    assert.ok(before||!after,'a new lock '+JSON.stringify({drivers,rail,tail}))
    without+=Number(before)
    left+=Number(after)
  }
  assert.ok(without>450&&left<=183,`${without} maps lock without the rule and ${left} with it`)
})

type Point=[number,number,number]
interface Lane {p:Point[];v:number;w:number;next:[number,Point[]][]}
const straight=(length:number)=>new Route('track',{length,first:0,last:length,
  points:Array.from({length:length+1},(_,i):Point=>[0,10,-i]),speed:Array<number>(length+1).fill(45),stops:[]})
/** A tram drives north from `s`, and stands still for `rest` seconds at `halt`. Everybody must get away. */
function meet(name:string,lane:readonly [number,number][],kind:'car'|'bus',driver:{s:number;speed:number},tram:{s:number;speed:number;halt?:number;rest?:number},hz:number){
  const line=straight(400),way=lane.map(([x,z]):Point=>[x,10,z]),end=way[way.length-1],far:Point=[end[0]-900,10,end[2]]
  const lanes:Lane[]=[{p:way,v:8,w:0,next:[[1,[end,far]]]},{p:[far,[far[0]-900,10,far[2]]],v:8,w:1,next:[]}]
  const sim=createTraffic({version:1,modes:{[kind]:lanes}},{surface:()=>({y:10})},{track:line},[{id:1,kind,edge:0,...driver}])
  const here={x:0,z:-150},train={key:'track',uid:'a',s:tram.s,speed:tram.speed},halt=tram.halt??Infinity
  let rest=tram.rest??0
  sim.advance(0,[train],here)
  for(let i=0;i<120*hz;i++){
    const waits=rest>0&&train.s>=halt-.2
    if(waits)rest-=1/hz
    else sim.room.claim(train,1)
    const room=Math.min(sim.room(train,1)-.5,rest>0?halt-train.s:Infinity)
    train.speed=train.s>390||waits?0:Math.min(8,train.speed+1/hz,Math.sqrt(2*Math.max(0,room)))
    train.s+=train.speed/hz
    sim.advance(1/hz,[train],here)
    if(train.s>390&&!sim.inspect(here,170).length)return
  }
  const left=sim.inspect(here,170).map(a=>`${a.kind} at ${a.x.toFixed(1)},${a.z.toFixed(1)} waits for ${a.blockerTramUid??a.blockedBy}`)
  assert.fail(`${name}: tram at ${train.s.toFixed(1)}, ${left} ${JSON.stringify({driver,tram,hz})}`)
}
// The track runs along x = 0 to the north, which is towards smaller z.
const turnIn:readonly [number,number][]=[[60,-205],[12,-205],[3,-203],[-1.5,-196],[-1.5,-150],[-6,-140],[-30,-130]]
const besideIt:readonly [number,number][]=[[60,-260],[12,-258],[-2.4,-245],[-2.4,-165],[1,-155],[4,-140],[9,-125],[40,-120]]
for(const hz of [10,15,60])test('a car does not turn into the way of a tram that stands in its lane, '+hz+' Hz',()=>{
  for(const s of hz===60?[30,50]:[20,30,40,50])for(const speed of [0,8])for(const halt of [120,150,165,180])for(const rest of hz===60?[8]:[0,8,30])
    meet('turning in',turnIn,'car',{s,speed},{s:halt-(hz===60?40:60),speed:6,halt,rest},hz)
})
for(const hz of [10,15,60])test('a bus beside an oncoming track gets past a tram that waits for it, '+hz+' Hz',()=>{
  for(const s of hz===60?[30,80]:[30,50,70,90,110])for(const speed of [0,8])for(const from of hz===60?[20]:[20,60,90])for(const rest of [5,15])
    meet('beside the track',besideIt,'bus',{s,speed},{s:from,speed:0,halt:from,rest},hz)
})
// Lanes that lie on the track for 70 to 90 m. The driver can only leave it at the end, so the tram has to stop before that.
// No scene here needs the rule for who may drive onto the track. Only the model does.
const along:readonly [readonly [number,number][],'car'|'bus',{s:number;speed:number},{s:number;speed:number;halt:number;rest:number}][]=[
  [[[60,-254],[12,-254],[4,-252],[0,-245],[0,-175],[-4.5,-165],[-28,-155]],'bus',{s:60,speed:0},{s:125,speed:6,halt:155,rest:5}],
  [[[60,-245],[12,-243],[-1.5,-230],[-1.5,-140],[3,-130],[26.5,-120]],'car',{s:40,speed:0},{s:105,speed:0,halt:105,rest:5}],
  [[[60,-260],[12,-258],[-.8,-245],[-.8,-175],[3.7,-165],[27.2,-155]],'car',{s:30,speed:0},{s:140,speed:0,halt:140,rest:5}]]
for(const hz of [10,15,60])test('a tram stops before the place where a driver leaves its track, '+hz+' Hz',()=>{
  for(const [lane,kind,driver,tram] of along)meet('along the track',lane,kind,driver,tram,hz)
})
test('a tram brakes gently for a bus that comes towards it',()=>{
  const line=straight(400),lane=[...besideIt.map(([x,z]):Point=>[x,10,z]),[900,10,-120] as Point],here={x:0,z:-150},hz=60
  let ran=0,hardest=0
  // Its way off the track begins 126 m along it. The bus is still far away, so only the wait for it counts, not its body. One metre after
  // another, the tram is first held where it can only just stop, or has room to spare.
  for(const speed of [2,4,6,8])for(let s=60;s+speed*speed/1.8+1<=126;s++){
    const lanes:Lane[]=[{p:lane,v:8,w:0,next:[]}]
    const sim=createTraffic({version:1,modes:{bus:lanes}},{surface:()=>({y:10})},{track:line},[{id:1,kind:'bus',edge:0,s:75,speed:0}])
    const train={key:'track',uid:'a',s,speed},speeds=[speed]
    sim.advance(0,[train],here)
    for(let i=0;i<3*hz&&train.speed>0;i++){
      sim.advance(1/hz,[train],here)
      // A tram in the game follows its limit like this.
      const next=Math.min(train.speed,Math.sqrt(2*Math.max(0,sim.room(train,1)-train.speed/hz)))
      if(next<train.speed)ran++
      // What a rider feels is the change over half a second.
      const brakes=2*(speeds[Math.max(0,speeds.length-hz/2)]-next)
      hardest=Math.max(hardest,brakes)
      assert.ok(brakes<1.5,JSON.stringify({speed,from:s,at:train.s,brakes}))
      speeds.push(next)
      train.speed=next
      train.s+=next/hz
    }
  }
  assert.ok(ran>1000&&hardest>.5,`${ran} times slower, ${hardest} m/s² at most`)
})
