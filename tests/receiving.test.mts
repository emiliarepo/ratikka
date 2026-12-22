import {test} from 'node:test'
import assert from 'node:assert/strict'
import {receivingPrefix} from '../web/life/traffic/receiving.js'
import {overlaps} from '../web/life/traffic/index.js'
import {load} from '../qa/flow_sweep.mjs'
import {Session} from '../web/travel/session.js'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'

const prefix={
  entrant:1,occupant:2,deniedBy:2,exitForecastFrom:1,neighbors:[1],
  distanceToTailClear:4.7,horizon:36,independentLimit:9,sameLevel:true,
  clearAt:(_d:number)=>true
}
test('a cycle leaving the ring gets only the receiving prefix and its stopping buffer',()=>{
  let furthest=0
  assert.equal(receivingPrefix({...prefix,clearAt(d){furthest=d;return true}}),7)
  assert.equal(furthest,7)
})
test('unrelated admission, third-party arrival, another deck, or tighter room keeps the normal grant',()=>{
  for(const unsafe of [
    {deniedBy:3},{exitForecastFrom:3},{neighbors:[1,3]},{neighbors:[3]},
    {sameLevel:false},{independentLimit:6},{horizon:6}
  ])assert.equal(receivingPrefix({...prefix,...unsafe}),undefined,JSON.stringify(unsafe))
})
test('the ring exit prefix cannot cross any rail or a stopped physical body',()=>{
  assert.equal(receivingPrefix({...prefix,clearAt:d=>d<1.25}),undefined,'track at a sub-metre sample')
  const body=(x:number)=>({x,y:0,z:0,tx:1,tz:0,h:1,w:.38})
  assert.equal(receivingPrefix({...prefix,clearAt:d=>!overlaps(body(d),body(5.5),.45)}),undefined)
  assert.equal(receivingPrefix({...prefix,clearAt:d=>d>0}),undefined,'already overlapping at the starting pose')
  assert.equal(receivingPrefix({...prefix,clearAt:d=>!overlaps(body(d),body(16),.45)}),7)
})

const dir=process.env.RATIKKA_PERKKAA_FIXTURE
test('both cyclists leave the Leppävaara ring after the outside approach stops', {skip:!dir},()=>{
  assert.ok(dir)
  for(const [name,sha] of [['paths','baa222724f6d'],['traffic','fac36ca1c6cf'],['timetable','221cf918a4d1']]){
    assert.ok(createHash('sha256').update(readFileSync(join(dir,name+'.rc'))).digest('hex').startsWith(sha),'Unexpected fixture '+name)
  }
  const {routes,table,ground,traffic}=load(dir)
  const game=new Session(routes,table,ground)
  const focus={x:-7312,z:-5269}
  let followRoads=true
  game.roads={...traffic,advance:(dt,trams,point)=>traffic.advance(dt,trams,followRoads?point:focus)}
  game.start({mode:'ride',key:'15-0',index:24,time:6*86400+14*3600+31*60})
  const start=game.clock, furthest=new Map<number,number>()
  for(let n=0;n<230*15;n++){
    const elapsed=game.clock-start
    game.advance(1/15)
    followRoads=elapsed<151
    if(n%15!==0||elapsed<151)continue
    for(const a of traffic.inspect(focus,Infinity)){
      if(a.id!==12002989&&a.id!==12002991||a.speed<1)continue
      // They must move along the downstream lanes, not merely vanish
      // when the moving tram's road activation area leaves the ring.
      const distance=a.z-focus.z
      if(a.way===30926900&&distance>30)
        furthest.set(a.id,Math.max(furthest.get(a.id)??0,distance))
    }
  }
  assert.ok((furthest.get(12002989)??0)>80&&(furthest.get(12002991)??0)>80,
    'both cyclists must physically clear the site: '+JSON.stringify([...furthest]))
})
