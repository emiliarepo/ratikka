import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {bridgeFittings} from '../qa/waychecks/paths.mjs'
import {readRC} from '../qa/ajot.mjs'
import {trafficData} from '../qa/flow_sweep.mjs'
import {fitBridges,section} from '../web/bridges/index.js'
import {routesFrom} from '../web/core/route.js'
import {record} from '../web/core/rc.js'
import {DutyTable,dutyRoutes} from '../web/core/duties.js'
import {Session} from '../web/core/session.js'
import {Ground,hydrate} from '../web/core/spatial.js'
import {createSharing} from '../web/sharing/index.js'
import {cityCars,createTraffic} from '../web/traffic/index.js'

const dir=process.env.RATIKKA_TOVE_FIXTURE
test('Katajanokka terminal circulation does not strand scheduled 5T service', {skip:!dir},()=>{
  assert.ok(dir)
  for(const [name,sha] of [['paths','baa222724f6d'],['traffic','fac36ca1c6cf'],['timetable','221cf918a4d1']]){
    assert.ok(createHash('sha256').update(readFileSync(join(dir,name+'.rc'))).digest('hex').startsWith(sha),'Unexpected fixture '+name)
  }
  assert.ok(existsSync(join(dir,'tiles/5_1.rc')))
  const paths=readRC(dir,'paths')
  assert.ok(record(paths))
  const raw=routesFrom(paths)
  paths.bridges=fitBridges(bridgeFittings(paths.bridges),raw)
  const routes=dutyRoutes(raw,paths.turns)
  const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)
  table.sharing=createSharing(paths.sharing)
  const meta:unknown=JSON.parse(readFileSync(join(dir,'city.json'),'utf8'))
  const ground=new Ground(meta,paths,section)
  ground.tiles.set('5_1',hydrate(readRC(dir,'tiles/5_1')))
  // This headless test never requests rendered roads or unhydrated tiles.
  const traffic=createTraffic(trafficData(readRC(dir,'traffic')),ground,routes,undefined,cityCars)
  const game=new Session(routes,table,ground)
  game.roads=traffic
  const key=Object.keys(table.runs).find(k=>table.runs[k][6]?.length)
  assert.ok(key)
  game.start({mode:'walk',key,index:0,point:{x:960,z:192},time:6*86400+14*3600})
  assert.ok(Math.hypot(game.pose.x-967.93,game.pose.z-196.12)<.02)
  const uid='2026-12-20/1T-0/1001T_20261211_R7_1_1209'
  let observed=false,furthest=-Infinity
  for(let i=0;i<8200;i++){
    game.advance(.1)
    if(i%10!==9)continue
    for(const tram of game.traffic)if(tram.uid===uid&&tram.key==='5T-0'){
      observed=true
      furthest=Math.max(furthest,tram.s)
    }
  }
  assert.ok(observed&&furthest>5400,'5T did not clear approach: '+furthest)
})
