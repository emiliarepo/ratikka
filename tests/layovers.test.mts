import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {readRC} from '../qa/ajot.mjs'
import {routesFrom} from '../web/core/route.js'
import {DutyTable,dutyRoutes} from '../web/travel/duties.js'
import {Session,stopPoint} from '../web/travel/session.js'
import {Ground,hydrate,cellKey} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {record} from '../web/core/rc.js'

const dir=fileURLToPath(new URL('../web/city/',import.meta.url))
const paths=existsSync(dir+'paths.rc')?readRC(dir,'paths'):undefined
if(record(paths)&&record(paths.routes)&&paths.routes['11-0']&&paths.routes['13-1']){
  const routes=dutyRoutes(routesFrom(paths),paths.turns)
  const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)

  if(table.week==='2026-12-14'){
    test('the first compatible departures stay reachable after a short early turn',()=>{
      for(const [key,depart,turn] of [['8-0',351,368],['11-0',372,397]] as const){
        const run=table.runs[key][5].find(r=>r.trip.departures[0]===depart*60)
        assert.ok(run?.next)
        assert.equal(run.next.key,key[0]==='8'?'8-1':'11-1')
        assert.equal(run.next.start,turn*60)
        assert.ok(run.next.start-run.next.arrive[0]>=25)
        assert.equal(run.next.arrive[0],run.arrive.at(-1))
      }
    })

    test('a rider arriving at Maistraatintori can step off during the interline layover',()=>{
      const arrival=table.runs['11-0'][0].find(r=>r.trip.departures[0]===17*3600+46*60)
      const leader=table.runs['13-0'][0].find(r=>r.trip.departures[0]===17*3600+47*60)
      assert.ok(arrival?.next&&leader?.next)
      assert.equal(leader.next.key,'11-1')
      assert.equal(leader.next.start,18*3600+11*60)
      assert.equal(arrival.next.key,'13-1')
      assert.equal(arrival.next.start,18*3600+18*60)
      assert.equal(arrival.next.arrive[0],arrival.trip.arrivals.at(-1))
      assert.equal(arrival.layover,undefined)
      assert.equal(leader.layover,undefined)
      const time=18*3600+16*60
      for(const hz of [15,60]){
        const session=new Session(routes,table)
        session.start({mode:'ride',key:arrival.key,rideId:arrival.uid,time,offset:0})
        session.advance(1/hz)
        assert.equal(session.controlled,arrival.vehicle)
        assert.equal(session.key,'13-1')
        assert.equal(session.stop,0)
        assert.equal(session.train.doors,1)
        assert.equal(session.route.stops[session.stop].code,'H0606')
        assert.equal(session.traffic.filter(e=>e.uid===arrival.vehicle).length,1)
        assert.ok(!session.traffic.some(e=>(e.key==='11-0'||e.key==='13-0')&&
          routes[e.key].last-e.s<230&&e.speed<.1))
      }
    })

    test('weekday and weekend Arabianranta pickups both have open doors eight seconds before departure',()=>{
      for(const [day,start] of [[0,39840],[5,40320]]){
        const run=table.runs['8-1'][day].find(r=>r.trip.departures[0]===start)
        assert.ok(run?.previousId)
        const arrival=table.byId.get(run.previousId)
        assert.equal(arrival?.key,'6-0')
        assert.equal(run.start,start)
        const game=new Session(routes,table)
        game.start({mode:'ride',key:run.key,rideId:run.uid,time:day*86400+run.start-8,offset:day*86400})
        assert.equal(game.key,'8-1')
        assert.equal(game.train.doors,1)
        assert.equal(game.route.stops[game.stop].code,'H0327')
        assert.ok(game.traffic.some(e=>e.uid===run.vehicle&&e.doors===1))
      }
    })
  }

  test('delayed terminal departures propagate through the entire next service',()=>{
    for(const run of table.byId.values()){
      const chart=table.charts[run.key]
      for(const [i,leg] of chart.legs.entries()){
        assert.ok(run.arrive[i+1]>=run.depart[i]+leg.minimum-1e-6,run.uid+' leg '+i)
      }
      if(!run.layover)continue
      const end=chart.legs.at(-1),depart=run.depart.at(-2)
      assert.ok(end&&depart!==undefined)
      let time=depart,s=end.start
      for(const {start,leg} of run.layover){
        assert.ok(start>=time)
        assert.ok(Math.abs(leg.start-s)<1e-6)
        if(start>time){
          const hold=chart.sample(run,(start+time)/2)
          assert.equal(hold.speed,0)
          assert.equal(hold.doors,0)
          assert.ok(Math.abs(hold.s-s)<1e-6)
        }
        time=start+leg.minimum
        s=leg.start+leg.length
      }
      assert.equal(time,run.arrive.at(-1))
      assert.ok(Math.abs(s-chart.route.last)<1e-6)
    }
  })

  for(const hz of [15,60])test('board arriving cars and ride away at '+hz+' Hz',()=>{
    const ground=new Ground(JSON.parse(readFileSync(dir+'city.json','utf8')),paths,section)
    for(const [key,route] of Object.entries(routes)){
      const index=1,p=stopPoint(route,index),k=cellKey(p.x,p.z)
      ground.tiles.set(k,hydrate(readRC(dir,'tiles/'+k)))
      const {run,uid,offset}=table.ride(key,index,41800)
      const g=new Session(routes,table,ground)
      g.start({mode:'walk',key,index,time:offset+run.arrive[index]-1})
      assert.equal(g.boardable(),null,key)
      for(let i=0;i<3*hz;i++)g.advance(1/hz)
      assert.equal(g.boardable()?.uid,uid,key)
      assert.ok(g.board())
      while(g.clock<offset+run.depart[index]+2)g.advance(1/hz)
      assert.equal(g.controlled,uid)
      assert.ok(g.train.speed>0,key)
      assert.equal(g.alight(),false)
    }
  })
}
