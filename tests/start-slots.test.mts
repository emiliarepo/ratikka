import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {readRC} from '../qa/ajot.mjs'
import {Route,routesFrom,type Point} from '../web/core/route.js'
import {DutyTable,dutyRoutes} from '../web/travel/duties.js'
import {Session,stopPoint} from '../web/travel/session.js'
import {Ground,hydrate,cellKey} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {record} from '../web/core/rc.js'
import {dutyDistance,spacing} from '../web/travel/separation.js'
import {Timetable} from '../web/travel/service.js'
import {protectStarts} from '../web/travel/start-slots.js'

test('only a conflicting final approach spends its slack away from the berth',()=>{
  const week='2026-12-14'
  const route=(key:string,from:string,to:string)=>new Route(key,{length:440,first:20,last:420,
    points:Array.from({length:441},(_,x):Point=>[x,0,0]),speed:Array(441).fill(40),
    stops:[{s:20,side:1,code:from},{s:420,side:1,code:to}]})
  const trip=(key:string,t:number)=>[{date:week,trip_id:key,departures:[t,t+60],arrivals:[t,t+60]}]
  const table=new Timetable({a:route('a','X','Y'),b:route('b','Y','Z')},
    {week,routes:{a:trip('a',100),b:trip('b',500)}})
  const inbound=table.runs.a[0][0],launch=table.runs.b[0][0]
  inbound.arrive[1]=522
  inbound.depart[1]=560
  const chart=table.charts.a
  assert.ok(chart.route.last-chart.sample(inbound,launch.arrive[0]).s<spacing)
  const clear={...inbound,arrive:[71,800],depart:[100,838]}
  protectStarts(table,[inbound,launch,clear])
  assert.ok(!('layover' in clear))
  assert.equal(inbound.depart[0],100)
  assert.equal(inbound.arrive[1],522)
  const waiting=chart.sample(inbound,launch.arrive[0])
  assert.ok(chart.route.last-waiting.s>=spacing)
  assert.equal(waiting.speed,0)
  assert.equal(waiting.doors,0)
  assert.equal(chart.sample(inbound,522).stop,1)
  assert.ok(chart.sample(inbound,521).speed>0)
})

test('a tram waits at the stop before with its doors open, unless another tram needs that stop',()=>{
  const week='2026-12-14'
  const route=(key:string,codes:string[])=>new Route(key,{length:840,first:20,last:820,
    points:Array.from({length:841},(_,x):Point=>[x,0,0]),speed:Array(841).fill(40),
    stops:codes.map((code,i)=>({s:20+800*i/(codes.length-1),side:1,code}))})
  const trip=(key:string,times:number[])=>[{date:week,trip_id:key,departures:times,arrivals:times}]
  const build=()=>{
    const table=new Timetable({a:route('a',['X','M','Y']),b:route('b',['Y','Z']),c:route('c',['V','M','W'])},
      {week,routes:{a:trip('a',[100,200,280]),b:trip('b',[500,600]),c:trip('c',[250,350,450])}})
    const inbound=table.runs.a[0][0]
    inbound.arrive[2]=522
    inbound.depart[2]=560
    return {table,inbound,launch:table.runs.b[0][0],crossing:table.runs.c[0][0]}
  }
  const {table,inbound,launch}=build(),arrived=inbound.arrive[1]
  protectStarts(table,[inbound,launch])
  assert.equal(inbound.layover,undefined)
  assert.equal(inbound.arrive[1],arrived)
  assert.equal(inbound.arrive[2],522)
  const waiting=table.charts.a.sample(inbound,launch.arrive[0])
  assert.deepEqual([waiting.stop,waiting.doors,waiting.speed],[1,1,0])
  const last=table.charts.a.sample(inbound,521)
  assert.ok(last.stop<0&&last.speed>0)

  const busy=build(),left=busy.inbound.depart[1]
  protectStarts(busy.table,[busy.inbound,busy.launch,busy.crossing])
  assert.ok(busy.inbound.layover)
  assert.equal(busy.inbound.depart[1],left)
})

const dir=fileURLToPath(new URL('../web/city/',import.meta.url))
const paths=existsSync(dir+'paths.rc')?readRC(dir,'paths'):undefined
const full=record(paths)&&record(paths.routes)&&!!paths.routes['5T-0']

test('first passengers board a live car while the following arrival waits at the stop before',{skip:!full},()=>{
  assert.ok(record(paths))
  const routes=dutyRoutes(routesFrom(paths),paths.turns)
  const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)
  table.sharing=createSharing(paths.sharing)
  const ground=new Ground(JSON.parse(readFileSync(dir+'city.json','utf8')),paths,section)
  const cases:[string,number,number][]=[
    ...[411,426,441,450].map((minute):[string,number,number]=>['5T-0',5,minute]),
    ['7-0',5,380],['7-0',5,395],['1T-0',6,650],['9-0',6,656]
  ]
  for(const hz of [15,60])for(const [key,day,minute] of cases){
    const {uid,time,run}=table.ride(key,0,day*86400+minute*60)
    assert.equal(run.previousId,undefined,uid)
    const p=stopPoint(routes[key],0),cell=cellKey(p.x,p.z)
    ground.tiles.set(cell,hydrate(readRC(dir,'tiles/'+cell)))
    const game=new Session(routes,table,ground)
    game.start({mode:'walk',key,index:0,time})
    assert.equal(game.boardable()?.uid,uid,uid)
    assert.ok(game.board(),uid)
    assert.equal(game.controlled,uid)
    assert.equal(game.train.doors,1)
    assert.equal(game.train.stop,0)
    const code=routes[key].stops[0].code
    const inbound=game.traffic.filter(e=>e.uid!==uid&&routes[e.key].stops.at(-1)?.code===code)
      .sort((a,b)=>routes[a.key].last-a.s-routes[b.key].last+b.s)[0]
    assert.ok(inbound&&!inbound.parked,uid)
    assert.ok(routes[inbound.key].last-inbound.s>=spacing,uid)
    assert.equal(inbound.run.layover,undefined,uid)
    const feeder=inbound.run,next=feeder.next
    assert.ok(next,uid)
    if(hz===15){
      const start=feeder.arrive.at(-2)
      assert.ok(start!==undefined)
      for(let t=start;t<next.arrive[0];t+=.5){
        const car={key:feeder.key,...table.charts[feeder.key].sample(feeder,t)}
        for(const other of table.at(day*86400+t)){
          if(other.uid===inbound.uid)continue
          for(const gap of [dutyDistance(table,other,car),dutyDistance(table,car,other)])
            assert.ok(gap<0||gap>=spacing,feeder.uid+' near '+other.uid+' at '+t)
        }
      }
    }
    while(game.clock<day*86400+next.arrive[0]+3){
      game.advance(1/hz)
      assert.ok(!game.separation.staged.has(uid),uid)
      const live=game.traffic.find(e=>e.uid===uid)
      assert.ok(live,uid)
      assert.equal(live.s,game.train.s,uid)
    }
    assert.ok(game.train.s>routes[key].first+spacing,uid)
    const arrived=game.traffic.find(e=>e.uid===inbound.uid)
    assert.equal(arrived?.key,next.key,uid)
    assert.equal(arrived?.doors,1,uid)
  }
})
