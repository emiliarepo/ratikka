import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {readRC} from '../qa/ajot.mjs'
import {assertPaths,wholeRoutes,routesFrom,type Point} from '../web/core/route.js'
import {DutyTable,dutyRoutes} from '../web/travel/duties.js'
import {Separation,dutyDistance,spacing,type TrafficEntry} from '../web/travel/separation.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {createTraffic} from '../web/life/traffic/index.js'

// More than 320 actors. Each street returns independently, so the set
// and order of local neighbours must agree with the all-city simulation.
function grid(){
  const car=Array.from({length:420},(_,i):NonNullable<Parameters<typeof createTraffic>[0]['modes']['car']>[number]=>{
    const z=i*65,p=(x:number,d=0):Point=>[x,0,z+d]
    return {v:8,w:1,p:[p(0),p(640)],next:[[i,[p(640),p(650,8),p(650,22),p(0,22),p(-5,8),p(0)]]]}
  })
  return createTraffic({version:1,modes:{car}},{surface:(x,z,y)=>({y})},{})
}

test('near street traffic matches the full model, including its initial random stream',()=>{
  const local=grid(),full=grid()
  const focus={x:304,z:1170}
  const look=(sim:ReturnType<typeof grid>)=>sim.update({dt:0,focus,limit:Infinity})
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
  function visit(focus:{x:number;z:number}){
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
    const paths=wholeRoutes(readRC(dir,'paths'))
    assertPaths(paths)
    const sharing=createSharing('sharing' in paths?paths.sharing:undefined)
    const routes=dutyRoutes(routesFrom(paths),paths.turns)
    const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)
    table.sharing=sharing
    const snapshot=(cars:readonly TrafficEntry[])=>cars.map(({uid,s,speed,key,stop,doors,local})=>[uid,s,speed,key,stop,doors,local])
    const scan=(t:number)=>Object.values(table.runs).flatMap(days=>{
      const current=Math.floor(t/86400)
      return [current-1,current,current+1].flatMap(d=>{
        const local=t-d*86400
        if(local< -60||local>108000)return []
        return days[(d%7+7)%7].filter(r=>local>=r.arrive[0]&&local<=r.depart[r.depart.length-1]&&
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

type Approach={group:object;min:number;max:number}
function isApproach(value:unknown):value is Approach{
  return !!value&&typeof value==='object'&&'group' in value&&!!value.group&&typeof value.group==='object'&&
    'min' in value&&typeof value.min==='number'&&'max' in value&&typeof value.max==='number'
}
// Production caches the stable bucket for each route. Relate a span to
// its route by identity even when all of the buckets are currently empty.
function cachedApproaches(separation:Separation,key:string,s:number){
  const approach:unknown=Reflect.get(separation,'approaches')
  const bucket:unknown=Reflect.get(separation,'group')
  if(typeof approach!=='function'||typeof bucket!=='function')throw Error('Missing approach cache')
  const own:unknown=Reflect.apply(bucket,separation,[key])
  assert.ok(!!own&&typeof own==='object'&&'approaches' in own&&own.approaches instanceof Map)
  const spans:unknown=Reflect.apply(approach,separation,[key,own.approaches,s])
  assert.ok(Array.isArray(spans)&&spans.every(isApproach))
  const keys=new Map<object,string>()
  const buckets:unknown=Reflect.get(separation,'groups')
  assert.ok(buckets instanceof Map)
  for(const [route,group] of buckets as Map<unknown,unknown>){
    assert.ok(typeof route==='string'&&!!group&&typeof group==='object')
    keys.set(group,route)
  }
  assert.equal(keys.size,buckets.size)
  return spans.map(({group,min,max})=>{
    const route=keys.get(group)
    assert.ok(route,'the leader bucket must belong to a route')
    return {key:route,min,max}
  })
}

// Compare the cached bounds with a direct calculation on either side of
// each boundary. An omitted leader inside braking range can change a ride.
test('approach pruning keeps leaders at merges, diamonds and linked departures',
  {skip:!existsSync(dir+'/timetable.rc')},()=>{
    const paths=wholeRoutes(readRC(dir,'paths'))
    assertPaths(paths)
    const sharing=createSharing('sharing' in paths?paths.sharing:undefined)
    const routes=dutyRoutes(routesFrom(paths),paths.turns)
    const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)
    table.sharing=sharing
    const sep=new Separation(table,0)
    let excluded=0
    for(const [key,r] of Object.entries(routes)){
      for(let low=0;low<r.last;low+=150){
        const spans=new Map(cachedApproaches(sep,key,low).map(x=>[x.key,x]))
        for(const other of Object.keys(routes)){
          const links=sharing.ranges(key,other)
          const diamonds=sharing.diamonds?.get(key)?.get(other)??[]
          const turn=table.turns?.[key]?.to===other||table.sharedTurns?.get(key)?.has(other)
          if(!links.length&&!diamonds.length&&!turn&&other!==key)continue
          const span=spans.get(other)
          for(const s of [low,low+.02,low+75,low+149.999999]){
            const a={s,key},b={s:0,key:other,speed:5}
            const tests=[0,routes[other].first,routes[other].last]
            if(other===key)tests.push(s,s+spacing,s+spacing+256)
            if(turn)tests.push(routes[other].first+70)
            for(const knots of links){
              const [entry,join]=knots[0],split=knots[knots.length-1][1]
              tests.push(join,join-(entry-s),split,split+spacing)
            }
            for(const [at,join] of diamonds)tests.push(join-(at-s),join+29)
            for(const edge of tests)for(const d of [-1e-5,-1e-6,0,1e-6,1e-5]){
              b.s=edge+d
              if(span&&b.s>=span.min&&b.s<=span.max)continue
              excluded++
              const gap=dutyDistance(table,a,b)
              if(gap>=0&&gap<spacing+256)assert.fail(JSON.stringify({a,b,span,gap}))
            }
          }
        }
      }
    }
    assert.ok(excluded>0)
  })
