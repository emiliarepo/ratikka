// Nobody may stop where the drivers at a junction could no longer leave one after the other.
//
// The first tests try every order of moves on a small map, with the function the game uses. A route
// is a row of places and each place holds one driver. A driver can join anywhere, as somebody does
// who wakes up, and can drive past several free places at once. They cover up to three drivers on
// every route over four places, and four on every route over two of four or three of three places.
//
// The last test plays a real junction with the whole controller, where three drivers used to stop
// in each other's way for good. It starts from many places a little apart.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createTraffic,overlaps} from '../web/life/traffic/index.js'
import {stranded} from '../web/life/traffic/order.js'
import {junction} from './fixtures/three-way-wait.mjs'

type Route=readonly number[]
const outside=-1
/** Every way to visit `length` different places out of `places`. */
function routes(places:number,length:number):Route[]{
  if(!length)return [[]]
  return routes(places,length-1).flatMap(r=>Array.from({length:places},(_,p)=>p).filter(p=>!r.includes(p)).map(p=>[...r,p]))
}
/** Every choice of `count` routes, whatever their order. */
function* groups(all:readonly Route[],count:number,from=0):Generator<Route[]>{
  if(!count)yield []
  else for(let i=from;i<all.length;i++)for(const rest of groups(all,count-1,i))yield [all[i],...rest]
}
/**
 * Try every order of moves. `at[i]` is how far driver i has got: outside, a place on the route, or
 * the end of it. Returns a state from which nobody can move although somebody has not left.
 */
function standstill(drivers:readonly Route[],keeps:(at:readonly number[],mover:number)=>boolean){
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
const blockers=(drivers:readonly Route[],at:readonly number[])=>(i:number)=>
  at.flatMap((k,j)=>j!==i&&k!==outside&&drivers[i].indexOf(drivers[j][k],at[i]+1)>=0?[j]:[])
/** Whether there is an order in which all can leave, found by trying all of them. */
function canLeave(drivers:readonly Route[],at:readonly number[]):boolean{
  const here=at.map((_,i)=>i).filter(i=>at[i]!==outside&&at[i]<drivers[i].length)
  return !here.length||here.some(i=>!blockers(drivers,at)(i).length&&canLeave(drivers,at.map((k,j)=>j===i?drivers[i].length:k)))
}
const maps:[string,number,()=>Generator<Route[]>][]=[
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
      return !held
    })
    assert.equal(lock,undefined,'standstill '+JSON.stringify({drivers,at:lock}))
    if(standstill(drivers,()=>true))locks++
  }
  // Without the rule the same drivers do lock, so the search can find it.
  assert.ok(locks>0,ran+' maps, none locks without the rule')
  assert.equal(count,[...all()][0].length)
})

const {roads,drivers}=junction
const far=roads.length,away:[number,number,number][]=[[90000,10,90000],[99000,10,90000]]
const edges=[...roads.map(r=>({...r,next:r.next.length?r.next:[[far,[r.p[r.p.length-1],away[0]]] as [number,[number,number,number][]]]})),
  {p:away,v:8,w:-1,next:[[far,[away[1],[95000,10,95000],away[0]]] as [number,[number,number,number][]]]}]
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
