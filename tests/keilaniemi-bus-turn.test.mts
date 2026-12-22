import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {readRC} from '../qa/ajot.mjs'
import {load,LoopWatch} from '../qa/flow_sweep.mjs'
import {Session} from '../web/travel/session.js'
import {hydrate} from '../web/town/ground/spatial.js'

const city=process.env.RATIKKA_KEILANIEMI_FIXTURE
test('a bus and car both pass their Keilaniemi junction',{skip:!city},()=>{
  assert.ok(city)
  for(const [name,sha] of [['paths','baa222724f6d'],['traffic','fac36ca1c6cf'],['timetable','221cf918a4d1']]){
    assert.ok(createHash('sha256').update(readFileSync(join(city,name+'.rc'))).digest('hex').startsWith(sha),name+' fixture mismatch')
  }
  const {routes,table,ground,traffic}=load(city)
  ground.tiles.set('-33_-5',hydrate(readRC(city,'tiles/-33_-5')))
  const game=new Session(routes,table,ground)
  // Freeze the activation focus at the original sector-sweep coordinates.
  // Keep the normal road culling, timestep and all movement constraints.
  const activation={x:-6336,z:-960}
  game.roads={...traffic,advance:(dt,trams)=>traffic.advance(dt,trams,activation)}
  game.start({mode:'walk',key:'12-0',point:{x:-6336,z:-960},time:5*86400+7*3600})
  assert.ok(Math.hypot(game.pose.x+6334.31,game.pose.z+959.11)<.02)
  const focus={x:-6384,z:-756},watch=new LoopWatch()
  const entered=new Set<number>(),departed=new Set<number>()
  for(let i=0;i<7250;i++){
    game.advance(.1)
    if(i%10!==9)continue
    const roads=traffic.inspect(focus,130)
    const jam=watch.sample(roads,game.clock)
    assert.ok(!jam,'road cycle persists for 45 seconds: '+jam?.cycle.join(','))
    for(const road of roads){
      if((road.id!==12000023&&road.id!==12001805)||i<3000)continue
      const gap=Math.hypot(road.x-focus.x,road.z-focus.z)
      if(gap<22)entered.add(road.id)
      if(gap>32&&entered.has(road.id))departed.add(road.id)
    }
  }
  assert.equal(entered.size,2,'bus and car both reach the junction')
  assert.equal(departed.size,2,'both pass the junction rather than remaining blocked upstream')
})
