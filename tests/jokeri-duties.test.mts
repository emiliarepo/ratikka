import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createSharing} from '../web/travel/sharing/index.js'
import {assertPaths,wholeRoutes} from '../web/core/route.js'
import test from 'node:test'
import {dutyRoutes,DutyTable} from '../web/travel/duties.js'
import {routesFrom} from '../web/core/route.js'
import {spacing} from '../web/travel/separation.js'
import {Session} from '../web/travel/session.js'

// Isolate door and parked-cab logic from terrain, which needs a city bake.
test('a fresh cab owns the shared approach when the reciprocal car is arriving',t=>{
  const dir=new URL('../web/city/',import.meta.url)
  if(!existsSync(new URL('paths.rc',dir)))return t.skip('No city installed')
  const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',dir))).toString())
  const paths=wholeRoutes(read('paths'))
  assertPaths(paths)
  if(!paths.routes['15-0'])return t.skip('No line 15')
  const routes=dutyRoutes(routesFrom(paths),paths.turns)
  const table=new DutyTable(routes,read('timetable'),paths.turns)
  assert.ok('sharing' in paths)
  table.sharing=createSharing(paths.sharing)
  for(const [key,time] of [['15-0',8*3600+55*60],['15-1',11*3600+59]] as const){
    const from=table.turns[key].to,r=routes[from]
    const incoming=table.at(time).find(c=>c.key===from&&r.last-c.s<spacing)
    assert.ok(incoming,key+' fixture')
    for(const hz of [15,60]){
      const g=new Session(routes,table)
      g.start({mode:'drive',key,index:0,time})
      assert.equal(g.displaced,incoming.uid)
      for(let i=0;i<2*hz;i++)g.advance(1/hz)
      const here=g.pose
      assert.ok(g.traffic.every(e=>{
        const p=routes[e.key].pose(e.s)
        return Math.hypot(p.x-here.x,p.z-here.z)>2.5&&e.uid!==incoming.uid
      }))
      const reloaded=new Session(routes,table)
      const saved=g.save()
      assert.ok(saved)
      reloaded.start(saved)
      assert.equal(reloaded.displaced,incoming.uid)
    }
  }
})
