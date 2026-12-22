import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {readRC} from '../qa/ajot.mjs'
import {createSharing} from '../web/travel/sharing/index.js'
import {DutyTable,dutyRoutes} from '../web/travel/duties.js'
import {routesFrom} from '../web/core/route.js'
import {Separation,dutyDistance,spacing,type TrafficEntry,type SavedCar} from '../web/travel/separation.js'
import {finite,list,record} from '../web/core/rc.js'

function example(){
  const sharing=createSharing({version:1,spans:[],crossings:[['A','B',70,130]]})
  return {sharing}
}

test('perpendicular tracks share a protected section, with a deterministic tie',()=>{
  const table=example(),a={key:'A',s:40,speed:5},b={key:'B',s:100,speed:6}
  assert.equal(dutyDistance(table,a,b),Infinity)
  assert.equal(dutyDistance(table,b,a),spacing)
  b.s+=2
  assert.equal(dutyDistance(table,a,b),spacing)
  assert.equal(dutyDistance(table,b,a),Infinity)
  a.s=103
  assert.equal(dutyDistance(table,b,a),Infinity)
  assert.equal(dutyDistance(table,a,b),Infinity)
  a.s=13
  b.s=96
  b.speed=0
  assert.equal(dutyDistance(table,a,b),Infinity)
  b.s=128
  assert.equal(dutyDistance(table,a,b),spacing+25)
})

test('crossing stations reject nonfinite data and self pairs',()=>{
  for(const record of [['a','a',0,12],['a','b',NaN,6],['a','b',12,-3]]){
    assert.throws(()=>createSharing({version:1,spans:[],crossings:[record]}),/crossing/)
  }
})

const dir=fileURLToPath(new URL('../web/city/',import.meta.url))
const paths=existsSync(dir+'paths.rc')?readRC(dir,'paths'):undefined
if(record(paths)&&record(paths.routes)&&paths.routes['13-0']){
  const routes=dutyRoutes(routesFrom(paths),paths.turns)
  const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)
  const shared=paths.sharing,sharing=createSharing(shared)
  table.sharing=sharing
  test('the Nihti junctions have physical crossings at matching rail heights',()=>{
    assert.ok(sharing.diamonds.get('13-0')?.get('12-1')?.length)
    assert.ok(record(shared)&&list(shared.crossings))
    for(const crossing of shared.crossings){
      assert.ok(list(crossing))
      const [a,b,s,t]=crossing
      assert.ok(typeof a==='string'&&typeof b==='string'&&finite(s)&&finite(t))
      const p=routes[a].pose(s),q=routes[b].pose(t)
      assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<.002,JSON.stringify([a,b,s,t]))
      assert.ok(Math.abs(p.y-q.y)<.05,JSON.stringify([a,b,s,t,p.y,q.y]))
    }
  })
  test('a parked driver defers a first-of-day admission until the whole berth is clear',()=>{
    const r=routes['13-0']
    const run=table.runs['13-0'].flat().find(e=>!e.previousId)
    assert.ok(run?.vehicle)
    const vehicle=run.vehicle
    const t=run.day*86400+run.arrive[0]
    const cab={key:r.key,s:r.first,speed:0},q=new Separation(table,t-3)
    const same=(e:TrafficEntry)=>e.uid===vehicle
    assert.ok(!q.at(t-3,cab).some(same))
    assert.ok(!q.at(t+15,cab).some(same))
    assert.ok(q.staged.has(vehicle))
    const expected:SavedCar[]=q.save()
    const saved:unknown=JSON.parse(JSON.stringify(expected))
    assert.deepStrictEqual(saved,expected)
    const back=new Separation(table,t+15,saved)
    assert.ok(!back.at(t+17,cab).some(same))
    const live=back.at(t+17.1,{...cab,s:r.first+spacing+1}).find(same)
    assert.ok(live)
    assert.equal(live.stop,0)
    assert.equal(live.s,r.first)
    assert.equal(live.speed,0)
    assert.ok(!back.staged.has(vehicle))
  })
}
