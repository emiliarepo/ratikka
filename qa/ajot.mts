import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {assertPaths,routesFrom,wholeRoutes} from '../web/core/route.js'
import {DutyTable,dutyRoutes,bodySections,type DutyRun} from '../web/travel/duties.js'
import {Session,stopPoint} from '../web/travel/session.js'
import {Ground,cellKey,hydrate} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {lengths} from '../web/vehicles/saloon/layout.js'
import {fleetFor} from '../web/vehicles/artic/livery.js'
import {record} from '../web/core/rc.js'

export function readRC(dir:string,name:string):unknown {
  const data:unknown=JSON.parse(gunzipSync(readFileSync(join(dir,name+'.rc'))).toString())
  return name==='paths'?wholeRoutes(data):data
}
const last=<T,>(values:readonly T[])=>values[values.length-1]
const penultimate=<T,>(values:readonly T[])=>values[values.length-2]
type Point={x:number;y:number;z:number}
const gap=(p:Point,q:Point)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)

function checkBerths(table:DutyTable){
  const boards=new Map<string|undefined,{start:number;end:number;id:string}[]>(),loops=new Map<string,DutyRun[]>()
  for(const run of table.byId.values()){
    const route=table.routes[run.key],offset=run.day*86400
    for(const [i,t] of run.arrive.entries()){
      if(!i&&run.previousId)continue
      const code=route.stops[i].code
      if(!boards.has(code))boards.set(code,[])
      boards.get(code)?.push({start:t+offset,end:run.depart[i]+offset,id:run.uid})
    }
    const code=last(route.stops).code
    if(code!=='H0606'&&code!=='H0870')continue
    if(!loops.has(code))loops.set(code,[])
    loops.get(code)?.push(run)
    for(const [i,step] of (run.layover??[]).entries()){
      if(!i)continue
      const prior=run.layover?.[i-1]
      assert.ok(prior)
      const end=prior.start+prior.leg.minimum
      assert.ok(step.start>=end)
      if(step.start-end<1)continue
      const hold=table.charts[run.key].sample(run,(step.start+end)/2)
      assert.equal(hold.speed,0)
      assert.equal(hold.doors,0)
      assert.equal(hold.stop,-1)
    }
  }
  for(const [code,events] of boards){
    events.sort((a,b)=>a.start-b.start)
    for(let i=1;i<events.length;i++)assert.ok(events[i].start>=events[i-1].end,
      code+' berth conflict '+events[i-1].id+' '+events[i].id)
  }
  const spacing:Record<string,number>={}
  for(const [code,runs] of loops){
    runs.sort((a,b)=>a.day-b.day||penultimate(a.depart)-penultimate(b.depart))
    let min=Infinity
    for(let i=1;i<runs.length;i++){
      const a=runs[i-1],b=runs[i]
      if(a.day!==b.day)continue
      for(let t=penultimate(b.depart);t<last(a.arrive);t+=2){
        const distance=(r:DutyRun)=>table.routes[r.key].last-table.charts[r.key].sample(r,t).s
        const gap=distance(b)-distance(a)
        assert.ok(gap>=34,code+' queue conflict '+a.uid+' '+b.uid+' at '+t)
        min=Math.min(min,gap)
      }
    }
    if(Number.isFinite(min))spacing[code]=min
  }
  return spacing
}

// CPU gate. Use the actual compiled city and the independent full HSL feed.
export function checkService(paths:unknown,source:unknown,feed:unknown,lines=['12','13','11']){
  assertPaths(paths)
  assert.ok(record(source)&&record(source.routes)&&record(feed)&&record(feed.routes))
  const routes=dutyRoutes(routesFrom(paths),paths.turns)
  const table=new DutyTable(routes,source,paths.turns)
  assert.equal(source.week,feed.week)
  let count=0,links=0
  for(const line of lines)for(const d of [0,1]){
    const key=line+'-'+d,route=routes[key]
    assert.equal(route?.line,line,key)
    assert.equal(fleetFor(line),line==='15'?'jokeri':'city')
    assert.ok(route.destination)
    const expected:unknown=feed.routes[key]
    assert.ok(Array.isArray(expected)&&expected.length)
    assert.deepEqual(source.routes[key],expected,key+' service differs from HSL')
    count+=expected.length
    const turn=table.turns[key],out=routes[turn.to]
    if(key==='13-1'){
      assert.ok(turn.connector&&!turn.reverse)
      assert.equal(route.stops[route.serviceCount-1].code,'H0871')
      assert.equal(last(route.stops).code,'H0870')
      assert.ok(route.last-penultimate(route.stops).s>300)
    }
    const runs=table.runs[key].flat()
    assert.equal(runs.length,expected.length)
    for(const run of runs){
      assert.ok(run.vehicle)
      assert.equal(run.trip.departures.length,route.serviceCount)
      assert.ok(run.start>=run.trip.departures[0])
      for(const [i,t] of run.arrive.entries()){
        assert.ok(Number.isFinite(t)&&run.depart[i]>t)
        if(i)assert.ok(t>=run.depart[i-1]+table.charts[key].legs[i-1].minimum-1e-6)
      }
      if(!run.next)continue
      links++
      if(run.next.key!==out.key){
        const next=routes[run.next.key]
        assert.ok(!turn.reverse&&!turn.connector&&table.sharedTurns.get(key)?.has(next.key))
        assert.equal(next.stops[0].code,last(route.stops).code)
        assert.equal(next.stops[0].side,last(route.stops).side)
        for(let d=-23;d<=23;d++)
          assert.ok(gap(route.pose(route.last+d),next.pose(next.first+d))<=.02,key+' shared berth')
      }
      assert.equal(run.next.vehicle,run.vehicle)
      assert.equal(run.next.arrive[0],last(run.arrive))
      assert.equal(last(run.depart),run.next.start)
    }
    for(const hz of [15,60]){
      const g=new Session(routes,table)
      g.start({mode:'drive',key,s:route.last-5.8,time:40000})
      const pose=()=>bodySections(g.route,g.train.s,lengths,g.train.flip)
      const before=pose()
      assert.ok(g.turnBack())
      g.advance(1/hz)
      pose().forEach((p,i)=>assert.ok(gap(p,before[i])<.0001,key+' cab jump'))
      const run=table.runs[key].flat().find(r=>r.next&&r.start>38000)
      assert.ok(run,key+' has no afternoon handoff')
      g.start({mode:'ride',key,rideId:run.uid,time:run.day*86400+last(run.arrive)-3,offset:run.day*86400,seat:32})
      const id=g.controlled,seat=g.seat
      for(let i=0;i<6*hz;i++){
        const p=g.pose
        g.advance(1/hz)
        assert.ok(gap(g.pose,p)<15/hz,key+' rider jump')
        const cars=g.traffic.filter(e=>e.uid===id)
        assert.equal(cars.length,1)
        assert.equal(cars[0].key,g.key)
        assert.equal(g.controlled,id)
        assert.equal(g.seat,seat)
      }
      assert.equal(g.key,run.next?.key)
      assert.equal(g.train.doors,1)
      assert.ok(g.takeOver())
      assert.ok(!g.traffic.some(e=>e.uid===id))
    }
  }
  assert.equal([...table.byId.values()].filter(run=>lines.includes(table.routes[run.key].line!)).length,count)
  return {table,count,links,spacing:checkBerths(table)}
}

export function checkBoarding(dir:string,paths:unknown,table:DutyTable){
  const meta:unknown=JSON.parse(readFileSync(join(dir,'city.json'),'utf8'))
  const ground=new Ground(meta,paths,section)
  const game=new Session(table.routes,table,ground)
  let visits=0
  for(const [key,route] of Object.entries(table.routes)){
    for(let index=0;index<route.serviceCount-1;index++){
      const label=key+' '+route.stops[index].code
      const p=stopPoint(route,index),k=cellKey(p.x,p.z)
      if(!ground.tiles.has(k))ground.tiles.set(k,hydrate(readRC(dir,'tiles/'+k)))
      const trip=table.ride(key,index,(table.runs[key].findIndex(day=>day.length>0))*86400+41800)
      game.start({mode:'walk',key,index,time:trip.time})
      assert.equal(game.nearby(11)?.key,key,label+' platform')
      assert.equal(game.boardable()?.uid,trip.uid,label+' vehicle')
      assert.ok(game.board(),label+' boarding')
      assert.equal(game.train.stop,index,label+' stop index')
      assert.ok(game.alight(),label+' exit')
      assert.ok(game.board(),label+' reboarding')
      assert.equal(game.controlled,trip.uid,label+' vehicle after exit')
      visits++
    }
  }
  return visits
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const dir=process.argv.slice(2).find(arg=>!arg.startsWith('--'))??'web/city'
  const paths=readRC(dir,'paths')
  assertPaths(paths)
  const lines=process.argv.includes('--13-only')?['12','13']:[...new Set(Object.values(paths.routes)
    .filter(r=>r.vehicle!=='sm5').map(r=>r.line))]
  assert.ok(lines.every((line):line is string=>typeof line==='string'),'Missing route line')
  const {table,count,links,spacing}=checkService(paths,readRC(dir,'timetable'),readRC(dir,'service'),lines)
  if(!process.argv.includes('--paths-only'))console.log(checkBoarding(dir,paths,table)+' platform visits checked')
  console.log('Minimum queued centre spacing sampled every two seconds (m)',spacing)
  console.log(count+' weekly trips, '+links+' handoffs, driving and riding at 15 and 60 Hz')
}
