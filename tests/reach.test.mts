import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Route,routesFrom,type Paths,type Point} from '../web/core/route.js'
import {surfaceRoutes,DutyTable} from '../web/travel/duties.js'
import {Session} from '../web/travel/session.js'
import {createWalkers} from '../web/life/walkers/index.js'
import {Ground} from '../web/town/ground/spatial.js'
import {alignment} from '../web/stations/tunnel/alignment.js'
import {read,skip} from './fixtures/baseline.mjs'

const ranges=[100,260,340,420,520]
/** `beyond` may be unsure, but what it leaves out must lie outside by the full pose too. */
function agrees(route:Route,s:number,x:number,z:number){
  const p=route.pose(s),far=Math.hypot(p.x-x,p.z-z)
  let left=0
  for(const reach of ranges){
    const out=route.beyond(s,x,z,reach)
    if(out)assert.ok(far>reach,`${route.key} at ${s} is ${far} m away, not beyond ${reach}`)
    if(out)left++
    else if(s>=0&&s<=route.last-26)assert.ok(far<=reach+1.01,`${route.key} at ${s} is ${far} m away and was kept within ${reach}`)
  }
  return left
}

test('a vehicle is left out by distance only where its full pose is out of range as well',()=>{
  const points=Array.from({length:801},(_,i):Point=>[300*Math.sin(i/90),i/100,300*Math.cos(i/70)])
  const route=new Route('1-0',{length:1600,first:20,last:1590,points,speed:Array(801).fill(30),stops:[]})
  let left=0
  for(let s=-40;s<1640;s+=1.7)for(const [x,z] of [[0,0],[290,40],[-500,310]])left+=agrees(route,s,x,z)
  assert.ok(left>500)
  assert.equal(route.beyond(-1,9000,9000,100),false,'before the first point')
  assert.equal(route.beyond(1601,9000,9000,100),false,'after the last point')
  assert.equal(route.beyond(NaN,9000,9000,100),false)
})

test('a Metro train stands at the same place with and without its heading',()=>{
  const points=Array.from({length:90},(_,i):[number,number,number,number]=>[i*20,900*Math.sin(i/45),-i/8,900*Math.cos(i/45)])
  const track=alignment({id:0,points,stops:[]} as unknown as Parameters<typeof alignment>[0],[])
  for(let s=0;s<=track.end;s+=3.3){
    const {x,y,z}=track.railPose(s)
    assert.deepEqual(track.pose(s),{x,y,z})
  }
})

test('people and vehicles in view are the same over a ride as when every pose is worked out',{skip},()=>{
  const paths=read('paths.rc') as Paths,routes=surfaceRoutes(routesFrom(paths),paths.turns)
  const table=new DutyTable(routes,read('timetable.rc') as ConstructorParameters<typeof DutyTable>[1],paths.turns)
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'walk',tile:'fixture'})
  const g=new Session(routes,table,ground)
  const make=()=>createWalkers(read('walkers.rc') as Parameters<typeof createWalkers>[0],ground,routes,paths as unknown as Parameters<typeof createWalkers>[3])
  // The second set of people sees routes that never leave a vehicle out, as before.
  const full:typeof routes=Object.fromEntries(Object.entries(routes).map(([key,route])=>[key,Object.assign(Object.create(route) as Route,{beyond:()=>false})]))
  const now=make(),before=createWalkers(read('walkers.rc') as Parameters<typeof createWalkers>[0],ground,full,paths as unknown as Parameters<typeof createWalkers>[3])
  let people=0,left=0
  for(const [key,index] of [['12-0',6],['12-1',9],['12-0',routes['12-0'].serviceCount-2]] as const){
    g.start({mode:'ride',key,index,time:61200})
    for(let i=0;i<60*15;i++){
      g.advance(1/15,{})
      const {x,y,z,tx,tz}=g.pose
      for(const t of g.traffic)left+=agrees(routes[t.key],t.s,x,z)
      const frame={clock:g.clock,focus:{x,y,z},forward:{x:tx,z:tz},trams:g.traffic as Parameters<typeof now.update>[0]['trams']}
      const seen=now.update(frame)
      people+=seen.length
      assert.deepEqual(seen,before.update(frame))
    }
  }
  assert.ok(people>1000&&left>10000,`${people} people, ${left} vehicles left out`)
})
