// Ride the planner's 17:32 booking with the real duty and road clocks.
// node qa/road-ride.mjs [city directory] [13-0|13-1] [15|60] [--full]
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {readRC} from './ajot.mjs'
import {routesFrom} from '../web/core/route.js'
import {DutyTable,dutyRoutes,bodySections} from '../web/core/duties.js'
import {Session} from '../web/core/session.js'
import {Ground,cellKey,hydrate} from '../web/core/spatial.js'
import {fitBridges,section} from '../web/bridges/index.js'
import {createSharing} from '../web/sharing/index.js'
import {lengths} from '../web/interior/layout.js'
import {createTraffic,overlaps} from '../web/traffic/index.js'

const full=process.argv.includes('--full')
const [dir='web/city',direction,rate]=process.argv.slice(2).filter(arg=>arg!=='--full')
const paths=readRC(dir,'paths'),roads=readRC(dir,'traffic')
paths.bridges=fitBridges(paths.bridges,paths.routes)
const routes=dutyRoutes(routesFrom(paths),paths.turns)
const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)
table.sharing=createSharing(paths.sharing)
const ground=new Ground(JSON.parse(readFileSync(join(dir,'city.json'))),paths,section)
// Load only the surface cells requested by the uncapped road view.
const surface=(x,z,y)=>{
  const key=cellKey(x,z)
  if(ground.keys.has(key)&&!ground.tiles.has(key))ground.tiles.set(key,hydrate(readRC(dir,'tiles/'+key)))
  return ground.surface(x,z,y)
}
const sizes={bus:[6,1.28],car:[2.4,.97],cycle:[1,.38]}
function ride(key,hz){
  assert.ok(['13-0','13-1'].includes(key)&&[15,60].includes(hz))
  const game=new Session(routes,table,ground)
  game.roads=createTraffic(roads,{surface},routes)
  // Approach the same crossing from Kalasatama on the return trip.
  const route=routes[key],index=full||key==='13-0'?0:route.stops.findIndex(s=>s.code==='H0860')
  const last=full?route.serviceCount-1:index+2
  assert.ok(index>=0&&last<route.serviceCount)
  game.start({mode:'ride',key,index,time:17*3600+32*60})
  const uid=game.controlled,run=game.ride.run,seen=new Set()
  let previous=new Map(),local=game.clock,held=0,longest=0,frames=0,next=index,observations=0
  while(next<=last){
    const focus=game.pose,t=game.train
    const here=key+' '+hz+' Hz at '+t.s.toFixed(2)+' m, clock '+game.clock.toFixed(2)
    assert.equal(game.controlled,uid,here)
    assert.equal(game.traffic.filter(e=>e.uid===uid).length,1,here)
    const chart=game.separation.held.get(uid)?.local??game.clock-game.ride.offset
    held=!frames||chart>local+1e-8?0:held+1/hz
    longest=Math.max(longest,held)
    assert.ok(held<45&&frames<2400*hz,here+' duty stalled at '+chart.toFixed(2))
    local=chart
    const bodies=bodySections(game.route,t.s,lengths,t.flip).map((b,j)=>({...b,
      tx:-Math.sin(b.yaw),tz:-Math.cos(b.yaw),h:lengths[j]/2,w:1.35}))
    bodies.push({...focus,h:17,w:1.35})
    const current=new Map()
    for(const a of game.roads.update({dt:0,focus,limit:Infinity})){
      const [h,w]=sizes[a.kind],p={...a,h,w,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw)}
      const prev=previous.get(p.id)
      if(prev)assert.ok(Math.hypot(p.x-prev.x,p.z-prev.z)<=12/hz+.001,here+' jump '+p.id)
      assert.ok(!bodies.some(b=>overlaps(b,p)),here+' tram contact '+p.id)
      for(const q of current.values())if(overlaps(p,q))assert.fail(here+' road contact '+p.id+'/'+q.id)
      current.set(p.id,p)
      seen.add(p.id)
      observations++
    }
    for(const p of previous.values())if(p.d<85**2)assert.ok(current.has(p.id),here+' lost '+p.id)
    previous=current
    if(t.doors>.9&&game.route.stops[t.stop]?.code===route.stops[next].code){
      console.log(here,route.stops[next].name)
      next++
    }
    frames++
    if(next<=last)game.advance(1/hz)
  }
  assert.ok(seen.size>0,'empty street replay')
  console.log({key,hz,trip:run.uid,frames,observations,actors:seen.size,longestHold:longest.toFixed(2)})
}

for(const key of direction?[direction]:['13-0','13-1']){
  for(const hz of rate?[Number(rate)]:[15,60])ride(key,hz)
}
