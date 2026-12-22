import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {readRC} from '../qa/ajot.mjs'
import {load,LoopWatch} from '../qa/flow_sweep.mjs'
import {Session} from '../web/travel/session.js'
import {hydrate} from '../web/town/ground/spatial.js'

const city=process.env.RATIKKA_TERMINAL_FIXTURE
test('Länsiterminaali circulation carries traffic without filling its exit',{skip:!city},()=>{
  assert.ok(city)
  for(const [name,sha] of [['paths','baa222724f6d'],['traffic','fac36ca1c6cf'],['timetable','221cf918a4d1']]){
    assert.ok(createHash('sha256').update(readFileSync(join(city,name+'.rc'))).digest('hex').startsWith(sha),name+' fixture mismatch')
  }
  const {routes,table,ground,traffic}=load(city)
  ground.tiles.set('-9_11',hydrate(readRC(city,'tiles/-9_11')))
  const game=new Session(routes,table,ground)
  game.roads=traffic
  game.start({mode:'walk',key:'12-0',point:{x:-1728,z:2112},time:5*86400+7*3600})
  assert.equal(game.pose.x,-1728)
  assert.equal(game.pose.z,2112)
  const focus={x:-1721,z:2142},watch=new LoopWatch()
  const entered=new Set<number>(),departed=new Set<number>()
  for(let i=0;i<18000;i++){
    game.advance(.1)
    if(i%10!==9)continue
    const roads=traffic.inspect(focus,105)
    const jam=watch.sample(roads,game.clock)
    assert.ok(!jam,'road cycle persists for 45 seconds: '+jam?.cycle.join(','))
    for(const road of roads){
      if(road.way===943313199)entered.add(road.id)
      else if(entered.has(road.id))departed.add(road.id)
    }
  }
  assert.ok(entered.size>=6,'at least the original six drivers use the loop')
  assert.ok(departed.size>=4,'the loop lets drivers out, rather than only refusing arrivals')
})
