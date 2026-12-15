import {readFileSync} from 'node:fs'
import {Ground,cellKey,hydrate} from '../web/core/spatial.js'
import {fitBridges,section} from '../web/bridges/index.js'
import {bridgeFittings} from './waychecks/paths.mjs'
import assert from 'node:assert/strict'
import {readRC} from './ajot.mjs'
import {routesFrom} from '../web/core/route.js'
import {record} from '../web/core/rc.js'
import {DutyTable,dutyRoutes,type DutyRun} from '../web/core/duties.js'
import {Cab,FixedClock} from '../web/core/drive.js'
import {Session} from '../web/core/session.js'
import {createSharing} from '../web/sharing/index.js'

const dir=process.argv[2]??'web/city'
const paths=readRC(dir,'paths'),schedule=readRC(dir,'timetable')
assert.ok(record(paths))
const raw=routesFrom(paths)
paths.bridges=fitBridges(bridgeFittings(paths.bridges),raw)
const routes=dutyRoutes(raw,paths.turns)
const meta:unknown=JSON.parse(readFileSync(dir+'/city.json','utf8'))
const ground=new Ground(meta,paths,section)
const table=new DutyTable(routes,schedule)
table.sharing=createSharing(paths.sharing)
const keys=['15-0','15-1']
// No other line shares these berths. Replay the two real duties without
// updating unrelated city traffic on every frame. Audit handoffs citywide.
const pair=Object.fromEntries(keys.map(k=>[k,routes[k]]))
const local=new DutyTable(pair,schedule,paths.turns)
local.sharing=table.sharing

function ride(run:DutyRun,hz:number){
  const game=new Session(pair,local,ground)
  for(const stop of pair[run.key].stops){
    const p=pair[run.key].pose(stop.s)
    for(const dx of [-20,0,20])for(const dz of [-20,0,20]){
      const cell=cellKey(p.x+dx,p.z+dz)
      if(ground.keys.has(cell)&&!ground.tiles.has(cell))ground.tiles.set(cell,hydrate(readRC(dir,'tiles/'+cell)))
    }
  }
  const offset=run.day*86400
  assert.ok(run.next)
  game.start({mode:'walk',key:run.key,index:0,time:offset+run.start-8})
  assert.equal(game.boardable()?.uid,run.vehicle)
  assert.ok(game.board())
  let peak=0,overspeed=0,delay=0
  for(let i=0;i<=34;i++){
    const outbound=i>=33,index=outbound?i-33:i
    const leg=outbound?run.next:run
    const due=leg.arrive[index]+offset
    while(!(game.key===leg.key&&game.train.stop===index&&game.train.doors>.9)){
      assert.ok(game.clock<due+300,'missed '+leg.key+' '+index)
      const before=game.pose
      game.advance(1/hz)
      const p=game.pose,t=game.train
      assert.equal(game.controlled,run.vehicle)
      assert.ok(Math.hypot(p.x-before.x,p.z-before.z,p.y-before.y)<25/hz,'jump')
      peak=Math.max(peak,t.speed*3.6)
      overspeed=Math.max(overspeed,t.speed*3.6-game.route.pose(t.s).limit)
    }
    assert.equal(game.traffic.filter(e=>e.uid===run.vehicle).length,1)
    if(i)delay=Math.max(delay,game.clock-due)
    if(i!==33){
      assert.ok(game.alight(),'exit '+index)
      assert.equal(game.boardable()?.uid,run.vehicle)
      assert.ok(game.board(),'reboard '+index)
    }
  }
  // Change to the following vehicle at the first platform after reversal.
  assert.ok(game.alight())
  const following=table.next(run.next.key,1,offset+run.next.depart[1]+2,1)[0]
  assert.ok(following)
  while(game.boardable()?.uid===run.vehicle||!game.boardable()){
    assert.ok(game.clock<following.departure+30,'missed transfer')
    game.advance(1/hz)
  }
  assert.ok(game.board())
  assert.equal(game.controlled,table.byId.get(following.run.uid)?.vehicle)
  console.log({key:run.key,hz,trip:run.uid,next:run.next.uid,peak,overspeed,delay})
}

function cab(key:string,hz:number){
  const route=routes[key],train=new Cab(route,route.first),clock=new FixedClock()
  assert.equal(train.toggleDoors(),'opening')
  function advance(frames:number,brake=0){
    for(let i=0;i<frames;i++)clock.add(1/hz,dt=>train.step(dt,{power:1,brake}))
  }
  advance(hz*2)
  assert.equal(train.doors,1)
  assert.equal(train.toggleDoors(),'closing')
  advance(hz*2)
  assert.equal(train.s,route.first)
  advance(hz*3)
  assert.ok(train.speed>0&&train.speed*3.6<route.pose(train.s).limit)
  assert.equal(train.toggleDoors(),'moving')
  advance(hz*6,1)
  assert.equal(train.speed,0)
  return train.save()
}

for(const key of keys){
  const runs=table.runs[key].flat(),route=routes[key],chart=table.charts[key]
  assert.equal(route.serviceCount,34)
  for(const stop of route.stops.slice(0,-1)){
    assert.ok(stop.code)
    assert.ok(table.platforms.get(stop.code)?.every(p=>p.key===key))
  }
  for(const leg of chart.legs){
    for(let i=1;i<leg.v.length;i++){
      const a=(leg.v[i]**2-leg.v[i-1]**2)/(2*leg.ds)
      assert.ok(a>=-1.04-1e-6&&a<=1.2+1e-6,'chart acceleration')
      assert.ok(leg.v[i]*3.6<=route.pose(leg.start+i*leg.ds).limit+1e-6,'chart limit')
    }
  }
  const next=routes[route.turn.to]
  assert.notEqual(route.stops[33].code,next.stops[0].code)
  assert.equal(table.next(key,33,0).length,0)
  assert.deepEqual(cab(key,15),cab(key,60))
  const minimum=chart.legs.reduce((n,leg)=>n+leg.minimum,0)+32*14
  const bands=[0,0,0].map(()=>({count:0,minSlack:Infinity,maxLate:0,maxStartDelay:0}))
  const late:number[]=[],unpaired=runs.filter(r=>!r.next).length
  let berthHolds=0,maxUnpairedLateness=0
  for(const run of runs){
    const independent=chart.bind(run.trip)
    maxUnpairedLateness=Math.max(maxUnpairedLateness,independent.arrive[33]-run.trip.arrivals[33])
    if(run.arrive[33]>independent.arrive[33]+1e-6)berthHolds++
    for(const [j,leg] of chart.legs.entries()){
      assert.ok(run.arrive[j+1]-run.depart[j]>=leg.minimum-1e-6)
      assert.ok(run.depart[j]-run.arrive[j]>=14-1e-6)
    }
    late.push(run.arrive[33]-run.trip.arrivals[33])
    const start=run.trip.departures[0],band=bands[start<36000?0:start<64800?1:2]
    band.count++
    band.minSlack=Math.min(band.minSlack,run.trip.arrivals[33]-start-minimum)
    band.maxLate=Math.max(band.maxLate,run.arrive[33]-run.trip.arrivals[33])
    band.maxStartDelay=Math.max(band.maxStartDelay,run.start-start)
    assert.ok(band.minSlack>=0,'infeasible published running time')
    assert.ok(run.start>=start)
    if(run.next){
      const handoff=table.at(run.day*86400+run.arrive[33]+.01).filter(e=>e.uid===run.vehicle)
      assert.equal(handoff.length,1)
      assert.equal(handoff[0].run.uid,run.next.uid)
      assert.equal(table.current(run,run.arrive[33]),run.next)
      assert.equal(run.depart[33],run.next.start)
      assert.equal(run.next.vehicle,run.vehicle)
      assert.notEqual(run.next.flip,run.flip)
      assert.equal(run.next.arrive[0],run.arrive[33])
      assert.ok(run.next.start-run.arrive[33]>=25-1e-6)
    }
  }
  console.log({key,count:runs.length,unpaired,minimum,bands,berthHolds,maxUnpairedLateness,late:late.filter(t=>t>60).length,max:Math.max(...late)})
  assert.ok(bands.every(b=>b.count>0))
  const sample=local.runs[key][0].find(r=>r.next&&r.start>40000)
  assert.ok(sample)
  if(!process.argv.includes('--numbers'))for(const hz of [15,60])ride(sample,hz)
}
assert.equal(keys.reduce((n,k)=>n+table.runs[k].flat().length,0),1840)
