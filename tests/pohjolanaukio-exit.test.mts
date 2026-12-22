import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {readRC} from '../qa/ajot.mjs'
import {load} from '../qa/flow_sweep.mjs'
import {Session} from '../web/travel/session.js'
import {hydrate} from '../web/town/ground/spatial.js'

const city=process.env.RATIKKA_POHJOLA_FIXTURE
test('Line 1 reaches Pohjolanaukio rather than joining a closed road queue',{skip:!city},()=>{
  assert.ok(city)
  for(const [name,sha] of [['paths','baa222724f6d'],['traffic','fac36ca1c6cf'],['timetable','221cf918a4d1']]){
    assert.ok(createHash('sha256').update(readFileSync(join(city,name+'.rc'))).digest('hex').startsWith(sha),name+' fixture mismatch')
  }
  const {routes,table,ground,traffic}=load(city)
  ground.tiles.set('3_-27',hydrate(readRC(city,'tiles/3_-27')))
  const game=new Session(routes,table,ground)
  game.roads=traffic
  game.start({mode:'walk',key:'12-0',point:{x:576,z:-5184},time:20*3600})
  assert.equal(game.pose.x,576)
  assert.equal(game.pose.z,-5184)
  const service='2026-12-14/1-0/1001_20261211_Ma_1_0601'
  const route=routes['1-0']
  let observed=0,farthest=-Infinity,arrived=false
  for(let i=0;i<15000&&!arrived;i++){
    game.advance(.1)
    if(i%10!==9)continue
    for(const tram of game.traffic)if(tram.uid===service&&tram.key===route.key){
      observed++
      farthest=Math.max(farthest,tram.s)
      // Through service can change direction before the old key opens its doors.
      arrived=Math.abs(tram.s-route.stops[route.serviceCount-1].s)<.5
    }
  }
  assert.ok(observed>=10,'scheduled outbound service was observed')
  assert.ok(arrived,'service must reach the terminal berth rather than stop at '+farthest.toFixed(2))
})
