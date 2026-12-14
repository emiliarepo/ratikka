import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {readRC} from '../qa/ajot.mjs'
import {routesFrom} from '../web/core/route.js'
import {DutyTable,dutyRoutes} from '../web/core/duties.js'
import {Session,stopPoint} from '../web/core/session.js'
import {Ground,hydrate,cellKey} from '../web/core/spatial.js'
import {section} from '../web/bridges/index.js'
import {record} from '../web/core/rc.js'

const dir=fileURLToPath(new URL('../web/city/',import.meta.url))
const paths=existsSync(dir+'paths.rc')?readRC(dir,'paths'):undefined
if(record(paths)&&record(paths.routes)&&paths.routes['11-0']&&paths.routes['13-1']){
  const routes=dutyRoutes(routesFrom(paths),paths.turns)
  const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)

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
