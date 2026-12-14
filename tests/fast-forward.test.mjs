import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {readRC} from '../qa/ajot.mjs'
import {routesFrom} from '../web/core/route.js'
import {DutyTable,dutyRoutes} from '../web/core/duties.js'
import {Separation,dutyDistance} from '../web/core/separation.js'
import {createSharing} from '../web/sharing/index.js'
import {createTraffic} from '../web/traffic/index.js'

// More than 320 actors. Each street returns independently, so the set
// and order of local neighbours must agree with the all-city simulation.
function grid(){
  const car=Array.from({length:420},(_,i)=>{
    const z=i*65,p=(x,d=0)=>[x,0,z+d]
    return {v:8,w:1,p:[p(0),p(640)],next:[[i,[p(640),p(650,8),p(650,22),p(0,22),p(-5,8),p(0)]]]}
  })
  return createTraffic({version:1,modes:{car}},{surface:(x,z,y)=>({y})},{})
}

test('near street traffic matches the full model, including its initial random stream',()=>{
  const local=grid(),full=grid()
  const focus={x:304,z:1170}
  const look=sim=>sim.update({dt:0,focus,limit:Infinity})
  for(let i=0;i<32;i++){
    local.advance(.1,[],focus)
    full.advance(.1,[])
    const visible=look(local)
    assert.ok(visible.length>4)
    assert.deepEqual(visible,look(full))
  }
})

test('map jumps rejoin a distant street immediately and preserve vehicle identities',()=>{
  const sim=grid()
  const west={x:300,z:1170},east={x:300,z:16900}
  function visit(focus){
    sim.advance(0,[],focus)
    const vehicles=sim.update({dt:0,focus,limit:Infinity})
    const ids=vehicles.map(a=>a.id)
    assert.ok(ids.length>4)
    assert.equal(new Set(ids).size,ids.length)
    return vehicles
  }
  const before=visit(west)
  const there=visit(east)
  for(let i=0;i<12;i++)sim.advance(.1,[],east)
  assert.deepEqual(visit(west),before)
  assert.ok(there.every(a=>!before.some(b=>a.id===b.id)))
  sim.begin()
  assert.deepEqual(visit(west),before)
})

const dir=process.env.CITY??'web/city'
test('indexed departures and shared track match full scans through clock and service day boundaries',
  {skip:!existsSync(dir+'/timetable.rc')},()=>{
    const paths=readRC(dir,'paths')
    const routes=dutyRoutes(routesFrom(paths),paths.turns)
    const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)
    table.sharing=createSharing(paths.sharing)
    const snapshot=cars=>cars.map(({uid,s,speed,key,stop,doors,local})=>[uid,s,speed,key,stop,doors,local])
    const scan=t=>Object.values(table.runs).flatMap(days=>{
      const current=Math.floor(t/86400)
      return [current-1,current,current+1].flatMap(d=>{
        const local=t-d*86400
        if(local< -60||local>108000)return []
        return days[(d%7+7)%7].filter(r=>local>=r.arrive[0]&&local<=r.depart.at(-1)&&
          (!r.next||table.current(r,local)===r)).map(r=>r.uid)
      })
    })
    for(const t of [-1,0,1,5400,63120,63299.99,63300,86399,86400,86410,5*86400+62000,7*86400])
      assert.deepEqual(table.at(t).map(e=>e.run.uid),scan(t))
    const fast=new Separation(table,63295)
    const slow=new Separation(table,63295,[],(a,b,dir)=>dutyDistance(table,a,b,dir))
    for(let i=0;i<23;i++){
      const now=63295+i*.5
      assert.deepEqual(snapshot(fast.at(now)),snapshot(slow.at(now)))
    }
  })
