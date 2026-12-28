import {Errand} from '../web/travel/errands.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {routesFrom} from '../web/core/route.js'
import {dutyRoutes,DutyTable} from '../web/travel/duties.js'
import {Cab} from '../web/travel/drive.js'
import {Session,helsinkiTime,stopPoint} from '../web/travel/session.js'
import {Ground,hydrate,cellKey} from '../web/town/ground/spatial.js'
import {fitBridges,section} from '../web/town/bridges/index.js'

test('Helsinki service weekday and DST do not depend on host time zone',()=>{
  assert.equal(helsinkiTime(new Date('2026-07-12T21:15:36Z')),936)
  assert.equal(helsinkiTime(new Date('2026-12-13T21:15:36Z')),6*86400+23*3600+936)
})
test('Helsinki switches service day at local midnight and respects both DST changes',()=>{
  const seconds=(iso:string)=>helsinkiTime(new Date(iso))
  assert.equal(seconds('2026-12-13T21:59:59Z'),7*86400-1)
  assert.equal(seconds('2026-12-13T22:00:00Z'),0)
  assert.equal(seconds('2026-03-29T00:59:59Z'),6*86400+2*3600+3599)
  assert.equal(seconds('2026-03-29T01:00:00Z'),6*86400+4*3600)
  assert.equal(seconds('2026-10-25T00:59:59Z'),6*86400+3*3600+3599)
  assert.equal(seconds('2026-10-25T01:00:00Z'),6*86400+3*3600)
})
const folder=new URL('../web/city/',import.meta.url)
if(existsSync(new URL('paths.rc',folder))){
  const rc=(name: string)=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',folder))).toString())
  const model=JSON.parse(readFileSync(new URL('city.json',folder),'utf8'))
  const data=rc('paths')
  data.bridges=fitBridges(data.bridges,data.routes)
  const routes=dutyRoutes(routesFrom(data),data.turns),table=new DutyTable(routes,rc('timetable'),data.turns)
  const ground=new Ground(model,data,section)
  const game=()=>new Session(routes,table,ground)
  test('a bell from a previous drive does not mask a ring at the same time',()=>{
    const g=game()
    g.lastBellTime=46800
    g.start({mode:'drive',key:'12-0',time:46800})
    assert.equal(g.lastBellTime,undefined)
  })
  for(const [key,route] of Object.entries(routes)){
    route.stops.forEach((s,i)=>{
      const p=stopPoint(route,i),key=cellKey(p.x,p.z)
      if(!ground.tiles.has(key))ground.tiles.set(key,hydrate(rc('tiles/'+key)))
    })
    test(key+' • walk, wait, board, take over, step off and return at every departure',()=>{
      const g=game()
      for(let index=0;index<route.serviceCount-1;index++){
        const station=route.stops[index].name
        g.start({mode:'walk',key,index,time:44362})
        assert.equal(g.nearby(11)?.key,key,station)
        assert.equal(g.nearby(11)?.index,index,station)
        const first=table.nextAt(route.stops[index].code!,g.clock+10,1,key)[0]
        assert.ok(first)
        assert.ok(g.wait(),station)
        assert.ok(g.board(),station)
        assert.equal(g.mode,'ride')
        assert.equal(g.key,first.key)
        assert.equal(g.train.stop,first.index)
        const id=g.controlled
        const seen=g.save()
        const g2=game()
        g2.start(JSON.parse(JSON.stringify(seen)))
        assert.equal(g2.controlled,id)
        assert.equal(g2.train.s,g.train.s)
        assert.ok(g.takeOver())
        assert.equal(g.train.open,true)
        assert.equal(g.mode,'drive')
        assert.equal(g.displaced,id)
        assert.ok(g.alight())
        assert.equal(g.mode,'walk')
        assert.ok(g.boardable()?.parked)
        g2.start(JSON.parse(JSON.stringify(g.save())))
        assert.ok(g2.board())
        assert.equal(g2.mode,'drive')
        assert.equal(g2.train.s,g.train.s)
        assert.equal(g2.number,g.number)
        assert(g2.train instanceof Cab)
        g2.train.toggleDoors()
        for(let i=0;i<8*30;i++)g2.advance(1/30,{power:.9})
        assert.ok(g2.train.speed>2,station)
        assert.ok(!g2.alight())
      }
    })
    test(key+' • full scheduled journey including every dwell, then walk away',()=>{
      for(const dt of [1/15,1/60]){
        const session=game(),seen=new Set()
        session.start({mode:'ride',key,index:0,time:45000})
        const onward=session.ride?.run.next?.key
        session.rate=4
        let n=0
        while(!session.finished&&n++<100000){
          const a=session.train
          if(a.doors>.93){
            seen.add(a.stop)
            // Stop at this arrival. A linked duty can immediately take the
            // same car onto a different line with its own local distances.
            if(a.stop===route.stops.length-1)break
          }
          session.advance(dt)
          if(session.key!==key){
            assert.equal(session.key,onward)
            assert.ok(session.key===data.turns[key].to||table.sharedTurns.get(key)?.has(session.key))
            if(route.turn.reverse&&routes[session.key].turn.reverse)
              assert.equal(route.stops.at(-1)?.code,data.routes[key].stops.at(-1).code)
            else assert.equal(session.route.stops[0].code,route.stops.at(-1)?.code)
            assert.equal(session.train.s,session.route.first)
            // Door motors start at the incoming arrival, after the handoff.
            for(let wait=0;wait<4&&session.train.doors<=.93;wait+=dt){
              session.advance(dt)
              assert.equal(session.train.s,session.route.first)
            }
            assert.ok(session.train.doors>.93)
            seen.add(route.stops.length-1)
            break
          }
          assert.ok(session.train.s>=a.s-1e-6)
        }
        assert.equal(seen.size,route.stops.length)
        assert.equal(session.train.s,session.key===key?route.last:session.route.first)
        assert.ok(session.alight())
      }
    })
  }
}

test('errands need a handover on foot at street level before the deadline',()=>{
  const target={x:22,z:14,y:5,bearing:0,tx:0,tz:1,grade:0,curvature:0,limit:0}
  const job=new Errand({target,key:'8-0',from:'Ooppera',item:'Spare keys',to:'Sörnäinen (M)',index:1,minutes:20,
    thanks:'Right on time. There’s already a queue of one.',late:'I had to call a locksmith.'})
  job.check(job.deadline)
  job.check(job.deadline,{...target,y:-7})
  job.check(job.deadline,{...target,x:0})
  assert.equal(job.report,'')
  job.check(job.deadline,target)
  assert.match(job.report,/Delivered/)
  job.check(job.deadline+1)
  assert.match(job.report,/Delivered/)
  const late=new Errand(job.task)
  late.check(job.deadline+1)
  assert.match(late.report,/Late/)
})
