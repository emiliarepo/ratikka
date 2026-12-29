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
import {meeting,turning,type Junction} from './fixtures/turning-round.mjs'
import {rare,roads as circle,scenes} from './fixtures/full-roundabout.mjs'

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

for(const riders of [1,2])test(`one car, ${riders} cyclist${riders===1?'':'s'} and a tram can leave in either insertion order`,()=>{
  // Each route visits two different places out of three. All actors may
  // start at either place and take one or both steps. Repeated routes are
  // allowed. Reversing the array changes the order in which requests arrive.
  const paths=routes(3,2),track=[0,1,2]
  let checked=0,separate=0
  for(const car of paths)for(const first of paths)for(const next of riders===1?[undefined]:paths){
    for(const reverse of [false,true])for(const tail of [0,1]){
      const group=next?[car,first,next]:[car,first]
      if(reverse)group.reverse()
      const driver=reverse?riders:0
      const admits=(split:boolean)=>({was,at,mover}:Move,k:number)=>{
        const on=blockers(group,at),now=ahead(group,at,track,k,tail)
        const waits=(i:number)=>split?on(i).filter(j=>(j===driver)===(i===driver)):on(i)
        if(stranded(mover,waits,[now]))return false
        const from=ahead(group,was,track,k,tail).stands.get(mover)
        if(from===undefined||from===now.stands.get(mover))return true
        // Moving the first blocker also moves the end of the tram's free track.
        return at.every((n,i)=>i===mover||n===outside||n===group[i].length||!stranded(i,waits,[now]))
      }
      const lock=withTram(group,track,tail,admits(false))
      assert.equal(lock,undefined,JSON.stringify({group,driver,tail,lock}))
      if(withTram(group,track,tail,admits(true)))separate++
      checked++
    }
  }
  assert.equal(checked,4*paths.length**(riders+1))
  assert.ok(separate>0,'splitting the waits by vehicle kind must leave a counterexample')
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
/** The same way with a point every metre. */
function even(p:readonly Point[]):Point[]{
  const out:Point[]=[]
  let left=0
  for(let i=1;i<p.length;i++){
    const [x,y,z]=p[i-1],b=p[i],length=Math.hypot(b[0]-x,b[2]-z)
    for(;left<length;left++)out.push([x+(b[0]-x)*left/length,y+(b[1]-y)*left/length,z+(b[2]-z)*left/length])
    left-=length
  }
  return out
}
/** A tram drives along the track at 6 m/s from `s` and is gone at its end. Everybody has to get away within 90 s. */
function afterTram({roads,drivers,track}:Junction,s:number,hz:number){
  const here={x:0,z:0},lanes=extended(roads),points=even(track),length=points.length-1
  const line=new Route('line',{length,first:0,last:length,points,speed:Array<number>(length+1).fill(45),stops:[]})
  const sim=createTraffic({version:1,modes:{car:lanes,bus:lanes,cycle:lanes}},{surface:(_x,_z,y)=>({y})},{line},drivers),tram={key:'line',uid:'a',s,speed:6}
  sim.advance(0,[tram],here)
  for(let i=0;i<90*hz;i++){
    const there=tram.s<length-1
    if(there){
      sim.room.claim(tram,1)
      tram.speed=Math.min(6,tram.speed+1.2/hz,Math.sqrt(2*Math.max(0,sim.room(tram,1)-.5)))
      tram.s=Math.min(length-1,tram.s+tram.speed/hz)
    }
    sim.advance(1/hz,there?[tram]:[],here)
  }
  assert.deepEqual(sim.inspect(here,60).map(a=>a.id+' waits for '+a.blockedBy),[],JSON.stringify({s,drivers}))
}
for(const hz of [10,15,60])test('a car that turns round and one that turns off get away after a tram, '+hz+' Hz',()=>{
  // The cars used to stop for good, each across the way of the other.
  for(const ahead of [-1,0,1,2])afterTram({...turning,drivers:turning.drivers.map((d,i)=>i?d:{...d,s:d.s-ahead})},75,hz)
})
for(const hz of [10,15,60])test('two cyclists and a bus get out of the way of a tram, '+hz+' Hz',()=>{
  for(const s of [20,60,90])afterTram(meeting,s,hz)
})
type Start=readonly [id:number,edge:number,s:number,kind?:'car'|'bus',speed?:number]
function empties(hz:number,scene:readonly Start[]){
  const here={x:0,z:0},ring=extended(circle)
  const sim=createTraffic({version:1,modes:{car:ring,bus:ring}},{surface:()=>({y:10})},{},
    scene.map(([id,edge,s,kind='car',speed=0])=>({id,kind,edge,s,speed})))
  sim.advance(1/hz,[],here)
  assert.equal(sim.inspect(here,150).length,scene.length)
  for(let i=1;i<180*hz&&(i%hz||sim.inspect(here,50).length);i++)sim.advance(1/hz,[],here)
  const left=sim.inspect(here,50).filter(a=>a.speed<.05)
  assert.deepEqual(left.map(a=>a.id+' waits for '+a.blockedBy),[],'after three minutes')
}
test('drivers at that junction get away from the hardest places found by a random search',()=>{
  // They would not if each only looked at where the others stand now and stop.
  const found:[number,number,number][]=[[2,1.43,0.4],[7,0.02,6.4],[4,22.44,0.4],[0,16.94,7.6],[1,39.31,4],[4,40.59,6.7],[4,52.41,0.2],[8,33.26,3.4]]
  const here={x:194,z:-1255},ids=[8866283300,4540555201,4613165902,9579590003,1810339804,312318505,8468688206,1163503607]
  const sim=createTraffic({version:1,modes:{car:edges}},{surface:()=>({y:10})},{},found.map(([edge,s,speed],i)=>({id:ids[i],kind:'car',edge,s,speed})))
  for(let i=0;i<600;i++)sim.advance(i&&1/10,[],here)
  assert.deepEqual(sim.inspect(here,40).filter(a=>a.speed<.05).map(a=>a.id+' waits for '+a.blockedBy),[])
})
for(const hz of [15,60])test('a full roundabout always empties, '+hz+' Hz',()=>{
  for(const scene of hz===15?scenes:scenes.slice(0,3))empties(hz,scene)
})
test('a roundabout empties from the hardest places found by a random search',()=>{
  for(const [hz,scene] of rare)empties(hz,scene)
})

/** A track along z, for trams that drive north or south. */
const track=(x:number,way:number)=>new Route('track',{length:400,first:0,last:400,
  points:Array.from({length:401},(_,i):Point=>[x,10,way*(i-200)]),speed:Array<number>(401).fill(45),stops:[]})
const across=(from:number,z:number,w:number):Lane=>({p:[[from,10,z],[-from,10,z]],v:8,w,
  next:[[w,[[-from,10,z],[-from,10,500],[from,10,500],[from,10,z]]]]})
interface Meeting {hz:number;gap:number;lanes:readonly number[];trams:readonly number[];drivers:readonly (readonly [id:number,edge:number,s:number,speed:number,bus?:'bus'])[]}
/** Roads cross two tracks, by turns from either side. Everybody and both trams must get away. */
function crossing({hz,gap,lanes,trams:from,drivers}:Meeting){
  const lines={first:track(0,-1),second:track(gap,1)},roads=lanes.map((z,i)=>across(i%2?300:-300,z,i))
  const sim=createTraffic({version:1,modes:{car:roads,bus:roads}},{surface:()=>({y:10})},lines,
    drivers.map(([id,edge,s,speed,bus])=>({id,kind:bus??'car' as const,edge,s,speed})))
  const trams=from.map((s,i)=>({key:i?'second':'first',uid:'ab'[i],s,speed:0}))
  const here={x:0,z:0},scene=JSON.stringify({hz,gap,lanes,from,drivers})
  for(let i=0;i<60*hz&&(i%hz||sim.inspect(here,30).length||trams.some(t=>t.s<=250));i++){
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
for(const hz of [15,60])test('two trams and the cars between them never wait in a circle, '+hz+' Hz',()=>{
  // One car stands on the first track and drives over the second one, the other car the other way.
  // Each tram stands just short of its car.
  for(const gap of hz===15?[5,7,9,12,16]:[5,12])for(const lane of [3.5,5,7,10])for(const shift of [-1.5,0,1.5])
    crossing({hz,gap,lanes:[0,-lane],trams:[181.5,181.5-lane],drivers:[[1,0,300+shift,0],[2,1,300-gap+shift,0]]})
})
for(const hz of [10,15,60])test('a car turns out of the way of a tram while others drive on ahead, '+hz+' Hz',()=>{
  // It used to wait until the car ahead was out of sight, and the tram behind it too.
  for(const ahead of [10,30,60]){
    const lanes=extended([
      {p:[[0,10,150],[0,10,20]],v:8,w:0,next:[[1,[[0,10,20],[1,10,16],[5,10,12],[9,10,11]]]]},
      {p:[[9,10,11],[80,10,11]],v:8,w:1,next:[]},
      {p:[[0,10,20],[0,10,-180]],v:8,w:2,next:[]}
    ]),here={x:0,z:0}
    const sim=createTraffic({version:1,modes:{car:lanes}},{surface:()=>({y:10})},{track:track(0,-1)},
      [{id:1,kind:'car',edge:0,s:127,speed:0},{id:2,kind:'car',edge:2,s:ahead,speed:8}])
    const tram={key:'track',uid:'a',s:157,speed:0}
    for(let i=0;i<10*hz;i++){
      sim.room.claim(tram,1)
      sim.advance(1/hz,[tram],here)
    }
    const car=sim.inspect(here,Infinity).find(a=>a.id===1)
    assert.ok(car&&car.x>8,JSON.stringify({ahead,car}))
  }
})
test('trams and cars get away from the hardest places found by a random search',()=>{
  // Each of these gets stuck without a rule that the scenes above do not need.
  const found:[number,number,number[],number[],Meeting['drivers']][]=[
    [15,9,[0,5],[168.5,180.3],[[9993420,0,301.96,0],[5632601,0,294.86,0],[2912322,1,288.85,4]]],
    [60,9,[0,7,10],[167.9,177.6],[[5835570,0,299.02,0],[1843681,1,293.92,0],[6231902,2,300.06,4]]],
    [10,9,[0,7,14],[161.3,181.3],[[1560830,0,300,0],[9029611,1,289.27,4],[4791052,1,294.84,4],[2085513,2,302.99,4]]],
    [15,7,[0,7,10],[166.5,185.2],[[16330,0,299.56,4],[8432261,1,294.68,4],[9668992,2,302.83,0],[9833603,2,280.21,0]]],
    [15,7,[0,5,10],[167.5,167.7],[[605570,0,300.67,0],[9161181,1,299.45,0],[6648922,1,289.28,0],[1229663,2,296.51,0]]],
    [15,7,[0,3.5,10],[166.3,167.1],[[2144690,0,298.92,0],[5738101,1,289.17,0],[3348282,1,282.16,4],[297563,2,302.69,4]]],
    [15,9,[0,3.5,10],[161.3,179.6],[[5119640,0,297.8,0],[2633631,1,296.68,0],[1410562,1,288.37,0],[4019193,2,296.19,0]]],
    [15,9,[0,7,14],[161.2,170.7],[[7470490,0,296.27,0],[1868591,1,290.88,4],[911242,1,298.29,0],[8704833,2,305.01,4],[2558884,2,296.93,0]]],
    [15,9,[0,3.5,10],[165.4,163],[[4092190,0,297.73,0],[4165391,0,282.1,0],[3914462,1,292.87,0],[1770693,1,277.61,0],[3766374,2,299.78,0]]]
  ]
  for(const [hz,gap,lanes,trams,drivers] of found)crossing({hz,gap,lanes,trams,drivers})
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
