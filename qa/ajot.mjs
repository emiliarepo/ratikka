import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {routesFrom} from '../web/core/route.js'
import {DutyTable,dutyRoutes,bodySections} from '../web/core/duties.js'
import {Session,stopPoint} from '../web/core/session.js'
import {Ground,cellKey,hydrate} from '../web/core/spatial.js'
import {section} from '../web/bridges/index.js'
import {lengths} from '../web/interior/layout.js'
import {fleetFor} from '../web/tram/livery.js'

export const readRC=(dir,name)=>JSON.parse(gunzipSync(readFileSync(join(dir,name+'.rc'))))
const gap=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)

function checkBerths(table){
  const boards=new Map(),loops=new Map()
  for(const run of table.byId.values()){
    const route=table.routes[run.key],offset=run.day*86400
    for(const [i,t] of run.arrive.entries()){
      if(!i&&run.previousId)continue
      const code=route.stops[i].code
      if(!boards.has(code))boards.set(code,[])
      boards.get(code).push({start:t+offset,end:run.depart[i]+offset,id:run.uid})
    }
    const code=route.stops.at(-1).code
    if(code!=='H0606'&&code!=='H0870')continue
    if(!loops.has(code))loops.set(code,[])
    loops.get(code).push(run)
    for(const [i,step] of (run.layover??[]).entries()){
      if(!i)continue
      const prior=run.layover[i-1]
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
  const spacing={}
  for(const [code,runs] of loops){
    runs.sort((a,b)=>a.day-b.day||a.depart.at(-2)-b.depart.at(-2))
    let min=Infinity
    for(let i=1;i<runs.length;i++){
      const a=runs[i-1],b=runs[i]
      if(a.day!==b.day)continue
      for(let t=b.depart.at(-2);t<a.arrive.at(-1);t+=2){
        const distance=r=>table.routes[r.key].last-table.charts[r.key].sample(r,t).s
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
export function checkService(paths,source,feed,lines=['12','13','11']){
  const routes=dutyRoutes(routesFrom(paths),paths.turns)
  const table=new DutyTable(routes,source,paths.turns)
  assert.equal(source.week,feed.week)
  let count=0,links=0
  for(const line of lines)for(const d of [0,1]){
    const key=line+'-'+d,route=routes[key]
    assert.equal(route?.line,line,key)
    assert.equal(fleetFor(line),'city')
    assert.ok(route.destination)
    const expected=feed.routes[key]
    assert.ok(expected.length)
    assert.deepEqual(source.routes[key],expected,key+' service differs from HSL')
    count+=expected.length
    const turn=paths.turns[key],out=routes[turn.to]
    if(key==='13-1'){
      assert.ok(turn.connector&&!turn.reverse)
      assert.equal(route.stops[route.serviceCount-1].code,'H0871')
      assert.equal(route.stops.at(-1).code,'H0870')
      assert.ok(route.last-route.stops.at(-2).s>300)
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
      assert.equal(run.next.key,out.key)
      assert.equal(run.next.vehicle,run.vehicle)
      assert.equal(run.next.arrive[0],run.arrive.at(-1))
      assert.equal(run.depart.at(-1),run.next.start)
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
      g.start({mode:'ride',key,rideId:run.uid,time:run.day*86400+run.arrive.at(-1)-3,offset:run.day*86400,seat:32})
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
      assert.equal(g.key,out.key)
      assert.equal(g.train.doors,1)
      assert.ok(g.takeOver())
      assert.ok(!g.traffic.some(e=>e.uid===id))
    }
  }
  assert.equal(table.byId.size,count)
  return {table,count,links,spacing:checkBerths(table)}
}

export function checkBoarding(dir,paths,table){
  const ground=new Ground(JSON.parse(readFileSync(join(dir,'city.json'))),paths,section)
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
  const lines=process.argv.includes('--13-only')?['12','13']:[...new Set(Object.values(paths.routes).map(r=>r.line))]
  const {table,count,links,spacing}=checkService(paths,readRC(dir,'timetable'),readRC(dir,'service'),lines)
  if(!process.argv.includes('--paths-only'))console.log(checkBoarding(dir,paths,table)+' platform visits checked')
  console.log('Minimum queued centre spacing sampled every two seconds (m)',spacing)
  console.log(count+' weekly trips, '+links+' handoffs, driving and riding at 15 and 60 Hz')
}
