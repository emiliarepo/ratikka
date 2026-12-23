// Nobody may stop where the drivers at a junction could no longer leave one after the other.
//
// The first tests try every order of moves on a small map, with the function the game uses. A route
// is a row of places and each place holds one driver. A driver can join anywhere, as somebody does
// who wakes up, and can drive past several free places at once. They cover up to three drivers on
// every route over four places, and four on every route over two of four or three of three places.
//
// They also follow who waits for whom. Bodies and the order alone never make a circle, so in every
// circle somebody waits only out of courtesy, and the controller can let them go.
//
// Then a tram joins. It is one or two places long and goes on whenever the next place is free, since
// nobody can hold it back. Two drivers take every pair of routes over two or three of four places, and
// three drivers every route over two of them. Who moves up lets the tram follow, so it is not enough to
// look at the mover. The search also shows that.
//
// The last tests play real places with the whole controller. At a junction three drivers used to stop
// in each other's way for good. It starts from many places a little apart. At a roundabout
// 17 drivers used to fill the circle while one of them stood across its only free exit. On two tracks
// two cars used to stand in front of a tram each and wait for the other tram.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createTraffic,overlaps} from '../web/life/traffic/index.js'
import {stranded,type Track} from '../web/life/traffic/order.js'
import {Route} from '../web/core/route.js'
import {junction} from './fixtures/three-way-wait.mjs'
import {roads as circle,scenes} from './fixtures/full-roundabout.mjs'

type Course=readonly number[]
const outside=-1
/** Every way to visit `length` different places out of `places`. */
function routes(places:number,length:number):Course[]{
  if(!length)return [[]]
  return routes(places,length-1).flatMap(r=>Array.from({length:places},(_,p)=>p).filter(p=>!r.includes(p)).map(p=>[...r,p]))
}
/** Every choice of `count` routes, whatever their order. */
function* groups(all:readonly Course[],count:number,from=0):Generator<Course[]>{
  if(!count)yield []
  else for(let i=from;i<all.length;i++)for(const rest of groups(all,count-1,i))yield [all[i],...rest]
}
/**
 * Try every order of moves. `at[i]` is how far driver i has got: outside, a place on the route, or
 * the end of it. Returns a state from which nobody can move although somebody has not left.
 */
function standstill(drivers:readonly Course[],keeps:(at:readonly number[],mover:number)=>boolean){
  const start=drivers.map(()=>outside),seen=new Set([start.join()]),queue=[start]
  for(const at of queue){
    const taken=new Set(at.flatMap((k,i)=>drivers[i][k]??[]))
    let moves=0
    for(let i=0;i<at.length;i++)for(let k=at[i]+1;k<=drivers[i].length;k++){
      if(taken.has(drivers[i][k])){
        // Somebody outside can still join further on. Everybody else has to stay behind.
        if(at[i]===outside)continue
        break
      }
      const next=at.map((v,j)=>j===i?k:v)
      // Leaving without ever joining is not a move.
      if(at[i]===outside&&k===drivers[i].length||!keeps(next,i))continue
      moves++
      const id=next.join()
      if(!seen.has(id)){seen.add(id);queue.push(next)}
    }
    if(!moves&&at.some((k,i)=>k<drivers[i].length))return at
  }
}
const blockers=(drivers:readonly Course[],at:readonly number[])=>(i:number)=>
  at.flatMap((k,j)=>j!==i&&k!==outside&&drivers[i].indexOf(drivers[j][k],at[i]+1)>=0?[j]:[])
/** Whether there is an order in which all can leave, found by trying all of them. */
function canLeave(drivers:readonly Course[],at:readonly number[]):boolean{
  const here=at.map((_,i)=>i).filter(i=>at[i]!==outside&&at[i]<drivers[i].length)
  return !here.length||here.some(i=>!blockers(drivers,at)(i).length&&canLeave(drivers,at.map((k,j)=>j===i?drivers[i].length:k)))
}
/**
 * Everybody who can neither go on nor wait for somebody nearer to leaving. A driver behind a body
 * waits for it. One who may not move up waits for somebody who could leave before.
 */
function circling(drivers:readonly Course[],at:readonly number[]){
  const on=new Map<number,number>()
  for(const [i,route] of drivers.entries()){
    if(at[i]===outside||at[i]===route.length)continue
    let body:number|undefined,free=false,next:number|undefined
    for(let k=at[i]+1;k<=route.length&&body===undefined&&!free;k++){
      const there=at.findIndex((v,j)=>j!==i&&v!==outside&&drivers[j][v]===route[k])
      if(k<route.length&&there>=0){body=there;break}
      const stuck=stranded(i,blockers(drivers,at.map((v,j)=>j===i?k:v)))
      free=!stuck
      next??=[...stuck??[]].find(b=>!blockers(drivers,at)(b).some(c=>stuck!.has(c)))
    }
    if(!free)on.set(i,next!==undefined&&next!==i?next:body!)
  }
  return [...on.keys()].filter(i=>{
    let b:number|undefined=i
    for(let n=0;n<=drivers.length&&b!==undefined;n++)b=on.get(b)
    return b!==undefined
  })
}
const maps:[string,number,()=>Generator<Course[]>][]=[
  ['two drivers',2,()=>groups([1,2,3,4].flatMap(n=>routes(4,n)),2)],
  ['three drivers',3,()=>groups([2,3].flatMap(n=>routes(4,n)),3)],
  ['four drivers over two of four places',4,()=>groups(routes(4,2),4)],
  ['four drivers over three places',4,()=>groups(routes(3,3),4)]
]
for(const [name,count,all] of maps)test(name+' always have somebody who can go on',()=>{
  let ran=0,locks=0
  for(const drivers of all()){
    ran++
    const lock=standstill(drivers,(at,i)=>{
      const held=stranded(i,blockers(drivers,at))!==undefined
      // The mover alone tells whether the order still holds, because it held before.
      assert.equal(!held,canLeave(drivers,at),JSON.stringify({drivers,at}))
      if(!held)assert.deepEqual(circling(drivers,at),[],'nobody to let go '+JSON.stringify({drivers,at}))
      return !held
    })
    assert.equal(lock,undefined,'standstill '+JSON.stringify({drivers,at:lock}))
    if(standstill(drivers,()=>true))locks++
  }
  // Without the rule the same drivers do lock, so the search can find it.
  assert.ok(locks>0,ran+' maps, none locks without the rule')
  assert.equal(count,[...all()][0].length)
})

/** The track in front of a tram that has got to place `k` of its route. It still covers `tail` places behind. */
function ahead(drivers:readonly Course[],at:readonly number[],rail:Course,k:number,tail:number):Track<number>{
  const stands=new Map<number,number>()
  for(const [i,route] of drivers.entries()){
    const place=rail.indexOf(route[at[i]]??outside)
    if(place>k)stands.set(i,place)
  }
  return {stands,meets:b=>{
    const place=rail.findIndex((p,i)=>i>=k-tail&&drivers[b].indexOf(p,at[b]+1)>=0)
    return place<0?Infinity:place
  }}
}
interface Move {was:readonly number[];at:readonly number[];mover:number}
/** The same search with a tram, which is the last number of each state. */
function withTram(drivers:readonly Course[],rail:Course,tail:number,keeps:(move:Move,k:number)=>boolean){
  const start=[...drivers.map(()=>outside),outside],seen=new Set([start.join()]),queue=[start],end=rail.length+tail
  for(const state of queue){
    const at=state.slice(0,-1),k=state[state.length-1]
    const taken=new Set(at.flatMap((v,i)=>drivers[i][v]??[]))
    for(let i=k-tail;i<=k;i++)if(rail[i]!==undefined)taken.add(rail[i])
    let moves=0
    const go=(next:number[])=>{
      moves++
      const id=next.join()
      if(!seen.has(id)){seen.add(id);queue.push(next)}
    }
    if(k<end&&!taken.has(rail[k+1]))go([...at,k+1])
    for(let i=0;i<at.length;i++)for(let n=at[i]+1;n<=drivers[i].length;n++){
      if(taken.has(drivers[i][n])){
        if(at[i]===outside)continue
        break
      }
      const next=at.map((v,j)=>j===i?n:v)
      if(at[i]===outside&&n===drivers[i].length||!keeps({was:at,at:next,mover:i},k))continue
      go([...next,k])
    }
    if(!moves&&(k<end||at.some((v,i)=>v!==outside&&v<drivers[i].length)))return state
  }
}
for(const tail of [0,1])test(`drivers and a tram of length ${tail+1} always have somebody who can go on`,()=>{
  let alone=0,none=0
  const some=[2,3].flatMap(n=>routes(4,n))
  for(const rail of [[0,1],[0,1,2],[0,1,2,3]])for(const all of [groups(some,2),groups(routes(4,2),3)])for(const drivers of all){
    const mover=({at,mover}:Move,k:number)=>at[mover]===drivers[mover].length||
      !stranded(mover,blockers(drivers,at),[ahead(drivers,at,rail,k,tail)])
    const rule=(move:Move,k:number)=>{
      const {was,at,mover:i}=move
      if(!mover(move,k))return false
      const now=ahead(drivers,at,rail,k,tail),from=ahead(drivers,was,rail,k,tail).stands.get(i)
      if(from===undefined||now.stands.get(i)===from)return true
      // The tram can come further now. Look at everybody who still crosses beyond that place.
      return at.every((v,j)=>j===i||v===outside||v===drivers[j].length||now.meets(j)<from||now.meets(j)===Infinity||
        !stranded(j,blockers(drivers,at),[now]))
    }
    const lock=withTram(drivers,rail,tail,rule)
    assert.equal(lock,undefined,'standstill '+JSON.stringify({drivers,rail,at:lock}))
    if(withTram(drivers,rail,tail,mover))alone++
    if(withTram(drivers,rail,tail,()=>true))none++
  }
  assert.ok(none>alone&&alone>0,`${none} maps lock without the rule, ${alone} if only the mover is checked`)
})

const {roads,drivers}=junction
type Point=[number,number,number]
interface Lane {p:Point[];v:number;w:number;next:[number,Point[]][]}
/** Let lanes that end here go straight on for 2 km, so that whoever leaves is gone. */
function extended(lanes:readonly Lane[]):Lane[]{
  const far=lanes.length,a:Point=[90000,10,90000],b:Point=[99000,10,90000]
  return [...lanes.map(r=>{
    if(r.next.length)return r
    const [q,p]=r.p.slice(-2),d=Math.hypot(p[0]-q[0],p[2]-q[2])/2000
    const end:Point=[p[0]+(p[0]-q[0])/d,p[1],p[2]+(p[2]-q[2])/d]
    return {...r,p:[...r.p,end],next:[[far,[end,a]]] as [number,Point[]][]}
  }),{p:[a,b],v:8,w:-1,next:[[far,[b,[95000,10,95000],a]]]}]
}
const edges=extended(roads)
function* starts(count:number){
  let n=11
  const next=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}
  for(let i=0;i<count;i++)yield drivers.map(d=>({...d,s:Math.max(0,Math.min(d.length-.01,d.s+(next()-.5)*4))}))
}
for(const hz of [15,60])test('drivers at a real junction never wait for each other in a circle, '+hz+' Hz',()=>{
  const here={x:194,z:-1255}
  let ran=0
  for(const scene of starts(hz===15?120:40)){
    const sim=createTraffic({version:1,modes:{car:edges,cycle:edges}},{surface:()=>({y:10})},{},scene.map(({length:_,...d})=>d))
    // Leave out shifts that put two drivers closer than anybody may stop.
    try{sim.advance(0,[],here)}catch{continue}
    const size={bus:[6,1.28],car:[2.4,.97],cycle:[1,.38]},boxes=sim.inspect(here,Infinity).map(a=>({...a,y:10,h:size[a.kind][0],w:size[a.kind][1]}))
    if(boxes.some((a,i)=>boxes.some((b,j)=>j<i&&overlaps(a,b,.45))))continue
    ran++
    for(let i=0;i<45*hz;i++)sim.advance(1/hz,[],here)
    const left=sim.inspect(here,40)
    assert.deepEqual(left.map(a=>a.id+' waits for '+a.blockedBy),[],'after 45 s')
  }
  assert.ok(ran>=30,ran+' scenes ran')
})
for(const hz of [15,60])test('a full roundabout always empties, '+hz+' Hz',()=>{
  const here={x:0,z:0}
  for(const scene of hz===15?scenes:scenes.slice(0,3)){
    const sim=createTraffic({version:1,modes:{car:extended(circle)}},{surface:()=>({y:10})},{},
      scene.map(([id,edge,s])=>({id,kind:'car',edge,s,speed:0})))
    sim.advance(1/hz,[],here)
    assert.equal(sim.inspect(here,150).length,scene.length)
    for(let i=1;i<180*hz&&(i%hz||sim.inspect(here,50).length);i++)sim.advance(1/hz,[],here)
    const left=sim.inspect(here,50).filter(a=>a.speed<.05)
    assert.deepEqual(left.map(a=>a.id+' waits for '+a.blockedBy),[],'after three minutes')
  }
})

/** A track along z, for trams that drive north or south. */
const track=(x:number,way:number)=>new Route('track',{length:400,first:0,last:400,
  points:Array.from({length:401},(_,i):Point=>[x,10,way*(i-200)]),speed:Array<number>(401).fill(45),stops:[]})
for(const hz of [15,60])test('two trams and the cars between them never wait in a circle, '+hz+' Hz',()=>{
  const across=(from:number,z:number,w:number):Lane=>({p:[[from,10,z],[-from,10,z]],v:8,w,
    next:[[w,[[-from,10,z],[-from,10,500],[from,10,500],[from,10,z]]]]})
  // One car stands on the first track and drives over the second one, the other car the other way.
  for(const gap of hz===15?[5,7,9,12,16]:[5,12])for(const lane of [3.5,5,7,10])for(const shift of [-1.5,0,1.5]){
    const first=track(0,-1),second=track(gap,1)
    const sim=createTraffic({version:1,modes:{car:[across(-300,0,0),across(300,-lane,1)]}},{surface:()=>({y:10})},{first,second},
      [{id:1,kind:'car',edge:0,s:300+shift,speed:0},{id:2,kind:'car',edge:1,s:300-gap+shift,speed:0}])
    // Each tram stands just short of its car.
    const trams=[{key:'first',uid:'a',s:181.5,speed:0},{key:'second',uid:'b',s:181.5-lane,speed:0}]
    const here={x:0,z:0},scene=JSON.stringify({gap,lane,shift})
    for(let i=0;i<45*hz;i++){
      for(const t of trams){
        sim.room.claim(t,1)
        t.speed=t.s<380?Math.min(6,t.speed+1.2/hz,Math.sqrt(2*Math.max(0,sim.room(t,1)-.5))):0
        t.s+=t.speed/hz
      }
      sim.advance(1/hz,trams,here)
    }
    assert.deepEqual(sim.inspect(here,30).map(a=>a.id),[],scene)
    assert.ok(trams.every(t=>t.s>250),scene+' trams at '+trams.map(t=>t.s.toFixed(0)))
  }
})

test('nobody wakes up where four drivers would wait for each other in a circle',()=>{
  const turned=([x,z]:readonly [number,number],quarter:number):[number,number]=>{
    let p:[number,number]=[x,z]
    for(let i=0;i<quarter;i++)p=[-p[1],p[0]]
    return p
  }
  // Four ways cross, and each driver stands in front of the next one. The fourth is not awake yet.
  for(const side of [1.9,2.1,2.3,2.6])for(const back of [0,1,2])for(const fourth of [0,1,2,3]){
    if(side+back<2)continue // They would touch.
    const lanes=[0,1,2,3].map((quarter):Lane=>{
      const [a,b]=[60,-60].map(z=>turned([side,z],quarter)).map(([x,z]):Point=>[x,10,z])
      return {p:[a,b],v:8.3,w:quarter,next:[[quarter,[b,[b[0]*9,10,b[2]*9],[a[0]*9,10,a[2]*9],a]]]}
    })
    const a:Point=[5000,10,6000],b:Point=[56000,10,6000]
    lanes.push({p:[a,b],v:8.3,w:9,next:[[4,[b,[56000,10,9000],[5000,10,9000],a]]]})
    const starts=[0,1,2,3].map(i=>({id:i+1,kind:'car' as const,edge:i,s:60-side-back,speed:0}))
    // The map only sorts drivers into near and far ones when there are many.
    for(let i=0;i<318;i++)starts.push({id:1000+i,kind:'car',edge:4,s:10+9*i,speed:0})
    const sim=createTraffic({version:1,modes:{car:lanes}},{surface:()=>({y:10})},{},starts)
    const [x,z]=turned([side,side+back],fourth),d=Math.hypot(x,z),here={x:0,z:0},scene=JSON.stringify({side,back,fourth})
    sim.advance(0,[],{x:x-x/d*391,z:z-z/d*391})
    assert.equal(sim.inspect(here,60).length,3,scene)
    for(let i=0;i<300;i++)sim.advance(i&&.1,[],here)
    assert.deepEqual(sim.inspect(here,20).map(a=>a.id),[],scene)
  }
})
