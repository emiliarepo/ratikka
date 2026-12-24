// node qa/road-ride.mjs web/city [direction|all] [10|15|60] [--full|--first-leg] [--time=17:32] [--no-recovery] [--drive] [--region]
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readRC} from './ajot.mjs'
import {routesFrom} from '../web/core/route.js'
import {DutyTable,dutyRoutes} from '../web/travel/duties.js'
import {reversedCall} from './flow_sweep.mjs'
import {Cab} from '../web/travel/drive.js'
import {spacing,type RoadRoom} from '../web/travel/separation.js'
import {Session} from '../web/travel/session.js'
import {Ground,cellKey,hydrate} from '../web/town/ground/spatial.js'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {trainBody} from '../web/life/traffic/clearance.js'
import {cityCars,createTraffic,overlaps} from '../web/life/traffic/index.js'
import {RegionTraffic,roadRequest} from '../web/life/traffic/flow/region.js'
import {readRoads} from '../web/life/traffic/flow/roads.js'
import {decodeHorizon} from '../web/town/ground/horizon.js'
import {Priority,validData} from '../web/travel/signals.js'
import {finite,list,record} from '../web/core/rc.js'
import {bridgeFittings} from './waychecks/paths.mjs'

type RoadData=Parameters<typeof createTraffic>[0]
type Edge=NonNullable<RoadData['modes']['car']>[number]
type XYZ=Edge['p'][number]
type RoadBox=Parameters<typeof overlaps>[0]
type ViewActor=ReturnType<ReturnType<typeof createTraffic>['update']>[number]

const xyz=(value:unknown):value is XYZ=>list(value)&&value.length===3&&value.every(finite)
const edge=(value:unknown):value is Edge=>record(value)&&list(value.p)&&value.p.every(xyz)&&finite(value.v)&&finite(value.w)&&
  list(value.next)&&value.next.every(next=>list(next)&&next.length===2&&Number.isInteger(next[0])&&list(next[1])&&next[1].every(xyz))
function trafficData(value:unknown):RoadData{
  assert.ok(record(value)&&finite(value.version)&&record(value.modes),'Invalid road traffic')
  const modes:RoadData['modes']={}
  for(const kind of ['car','bus','cycle'] as const){
    const edges=value.modes[kind]
    if(edges===undefined)continue
    assert.ok(list(edges)&&edges.every(edge),'Invalid '+kind+' edges')
    modes[kind]=edges
  }
  return {version:value.version,modes}
}

const full=process.argv.includes('--full')
const firstLeg=process.argv.includes('--first-leg')
assert.ok(!(full&&firstLeg))
const drive=process.argv.includes('--drive')
const suppress=process.argv.includes('--no-recovery')
const args=process.argv.slice(2)
const times=args.filter(arg=>arg.startsWith('--time=')).map(arg=>{
  assert.match(arg,/^--time=([01]\d|2[0-3]):[0-5]\d$/)
  const [h,m]=arg.slice(7).split(':').map(Number)
  return 3600*h+60*m
})
const [dir='web/city',direction,rate]=args.filter(arg=>!arg.startsWith('--'))
assert.ok(args.every(a=>!a.startsWith('--')||['--full','--first-leg','--drive','--no-recovery','--region'].includes(a)||a.startsWith('--time=')))
const paths=readRC(dir,'paths'),roads=trafficData(readRC(dir,'traffic'))
assert.ok(record(paths),'Invalid paths')
const raw=routesFrom(paths)
paths.bridges=fitBridges(bridgeFittings(paths.bridges),raw)
const routes=dutyRoutes(raw,paths.turns)
const table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)
table.sharing=createSharing(paths.sharing)
const meta:unknown=JSON.parse(readFileSync(join(dir,'city.json'),'utf8'))
const ground=new Ground(meta,paths,section)
// Load only the surface cells requested by the uncapped road view.
const surface=(x:number,z:number,y:number)=>{
  const key=cellKey(x,z)
  if(ground.keys.has(key)&&!ground.tiles.has(key))ground.tiles.set(key,hydrate(readRC(dir,'tiles/'+key)))
  return ground.surface(x,z,y)
}
const signalled=(()=>{
  if(!existsSync(join(dir,'signals.rc')))return
  const data:unknown=readRC(dir,'signals')
  assert.ok(validData(data),'Invalid signals')
  return data
})()
const traffic=createTraffic(roads,{surface},routes,undefined,cityCars)
// The flow layer on every other road, joined to this controller as in the game.
async function regionTraffic(){
  const bytes=readFileSync(join(dir,'horizon.rc')),{step,h}=await decodeHorizon(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),true)
  assert.ok(record(meta)&&list(meta.bounds)&&meta.bounds.length===4&&meta.bounds.every(finite)&&record(paths))
  const [a,b,c,d]=meta.bounds,lines=paths.routes as Parameters<typeof roadRequest>[1]['routes']
  const city={ground,horizon:{step,h},bounds:[a,b,c,d] as const,routes:lines}
  const net=await readRoads(roadRequest(roads,city,true),()=>Promise.resolve(new Blob([gunzipSync(readFileSync(join(dir,'kartta.rc')))]).stream()))
  return new RegionTraffic(net,city)
}
const region=process.argv.includes('--region')?await regionTraffic():undefined
function around(focus:{x:number;y:number;z:number},clock:number,trams:Parameters<RegionTraffic['advance']>[0]['trams']){
  if(!region)return
  for(let x=focus.x-340;x<=focus.x+340;x+=170)for(let z=focus.z-340;z<=focus.z+340;z+=170)surface(x,z,focus.y)
  region.advance({clock,night:0,detail:2,mobile:false,eye:focus,forward:{x:0,z:0},trams,people:[],
    actors:traffic.update({dt:0,focus,limit:Infinity,range:320})})
  traffic.around(region.boxes)
}
const sizes={bus:[6,1.28],car:[2.4,.97],cycle:[1,.38]}
function ride(key:string,hz:number,period:number){
  assert.ok(Object.hasOwn(table.runs,key)&&[10,15,60].includes(hz))
  const day=table.runs[key].findIndex(runs=>runs.length>0)
  assert.ok(day>=0)
  const time=day*86400+period
  const game=new Session(routes,table,ground)
  let roadStalls=0
  const room:RoadRoom=traffic.room
  room.onStall=suppress?undefined:car=>{
    roadStalls++
    console.error('road stall',game.clock,car.uid??'cab',car.key,car.s,traffic.blocker(car),traffic.inspect(routes[car.key].pose(car.s),55))
  }
  game.roads=traffic
  const signals=game.signals=signalled?new Priority(signalled.movements):undefined
  game.roadUsers=()=>traffic.inspect(game.pose,320).map(a=>({kind:a.kind,x:a.x,z:a.z,yaw:Math.atan2(-a.tx,-a.tz),speed:a.speed}))
  let before=new Map<string,{key:string;s:number}>(),obeyed=0
  // From Kuusitie, keep the full approach to Karhupuisto. Starting at the
  // park itself would seed a fresh fleet without the preceding queues.
  const route=routes[key]
  const index=!full&&!firstLeg&&key==='13-1'?route.stops.findIndex(s=>s.code==='H0860'):0
  const destination=key==='2-1'?'H0432':key==='3-1'?'H0254':null
  const position=(code:string)=>{
    const stop=route.stops.find(s=>s.code===code)
    assert.ok(stop,'Missing road replay stop '+code)
    return stop.s
  }
  const from=key==='2-1'?position('H0430'):Infinity
  const to=key==='2-1'?position('H0432'):Infinity
  const last=firstLeg?1:full?route.serviceCount-1:destination?route.stops.findIndex(s=>s.code===destination):Math.min(index+2,route.serviceCount-1)
  assert.ok(index>=0&&last>index&&last<route.serviceCount)
  game.start({mode:drive?'drive':'ride',key,index,time})
  const uid=game.controlled,run=game.ride?.run,seen=new Set<number>()
  const started=game.clock,cpu=process.cpuUsage()
  const deadline=game.ride?game.ride.run.arrive[last]+game.ride.offset+300:started+300+(route.stops[last].s-route.stops[index].s)/3
  const trip=run?.uid??'cab'
  console.log({key,hz,time,trip,uid,started,last,suppress})
  let previous=new Map<number,ViewActor & RoadBox>(),local=game.clock,held=0,longest=0,frames=0,next=index,observations=0
  let prior=game.train.s,roadWait=0,otherWait=0,dwell=0,braking=0
  let railWait=0,yieldWait=0,yielding=0
  while(next<=last){
    const focus=game.pose,t=game.train
    const here=key+' '+hz+' Hz at '+t.s.toFixed(2)+' m, clock '+game.clock.toFixed(2)
    if(!drive){
      assert.ok(game.ride&&uid)
      assert.equal(game.controlled,uid,here)
      assert.equal(game.traffic.filter(e=>e.uid===uid).length,1,here)
    }
    const chart=game.ride&&uid?(game.separation.held.get(uid)?.local??game.clock-game.ride.offset):game.clock
    const waiting=drive?Math.abs(t.s-prior)<1e-6&&!t.doors&&!t.interlock&&!t.open:chart<=local+1e-8
    if(frames&&waiting){
      held+=1/hz
      const train={key:game.key,s:t.s,speed:t.speed,flip:t.flip,stock:game.stock}
      const road=room(train)
      if(road<.1&&traffic.room.yielding(train)){
        yieldWait+=1/hz
        yielding+=1/hz
      }else if(road<.1)roadWait+=1/hz
      else if(game.traffic.some(e=>{
        if(e.uid===uid)return false
        const d=game.separation.project(train,e,1)
        return d>=0&&d<=spacing+.1
      }))railWait+=1/hz
      else otherWait+=1/hz
      if(held>=8&&held-1/hz<8)console.error('wait',here,uid,
        {chart,road,next,actor:traffic.blocker(train),yielding},traffic.inspect(focus,55),
        game.traffic.filter(e=>e.uid!==uid&&Math.abs(game.separation.project({key:game.key,s:t.s},e,1))<40)
          .map(e=>[e.uid,e.key,e.s,e.speed]))
    }else held=yielding=0
    // Nobody passes a signal at stop, neither this tram nor the others.
    if(signals){
      const now=new Map(game.traffic.map(e=>[e.uid,{key:e.key,s:e.s}]))
      now.set('own',{key:game.key,s:t.s})
      for(const [id,at] of now){
        const was=before.get(id)
        if(!was||was.key!==at.key||signals.ahead(was)===undefined||signals.ahead(at)!==undefined)continue
        assert.ok(!signals.passed(was,at),here+' '+id+' passed a signal at stop')
        obeyed++
      }
      before=now
    }
    if(t.doors)dwell+=1/hz
    if(t.brake>0&&t.speed>.1)braking+=1/hz
    longest=Math.max(longest,held)
    const havis=game.route.key===key&&t.s>from&&t.s<to
    // A scheduled inbound tram takes over a minute through the bend at
    // Arabianranta. Charge only a confirmed dependency to this allowance.
    const arabia=(key==='6-1'||key==='8-1')&&next===1
    const budget=havis?15:45+(arabia?Math.min(55,yielding):0)
    assert.ok(held<budget&&game.clock<deadline,here+' duty stalled at '+chart.toFixed(2))
    local=chart
    prior=t.s
    // Test the exact articulated body at this frame, independently of
    // the controller's sampled and padded sweep and its coarse rejection.
    const {parts,spec}=trainBody(game.route,t.s,game.stock,t.flip)
    const bodies:RoadBox[]=parts.map((b,j)=>({...b,tx:-Math.sin(b.yaw),tz:-Math.cos(b.yaw),
      h:spec.lengths[j]/2,w:spec.width/2}))
    const current=new Map<number,ViewActor & RoadBox>()
    for(const a of traffic.update({dt:0,focus,limit:Infinity})){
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
    const stop=route.stops[next]
    const reversed=reversedCall(run,game.ride?.run.uid,next===route.serviceCount-1,t.stop)
    if(t.doors>.9&&t.stop!==undefined&&(game.route.stops[t.stop]?.code===stop.code||reversed)){
      assert.ok(game.key===key?t.stop===next:next===route.serviceCount-1&&t.stop===0,here+' skipped stop')
      assert.ok(Math.abs(t.speed)<.1&&Math.hypot(focus.x-route.pose(stop.s).x,focus.z-route.pose(stop.s).z)<6.5,here+' wrong berth')
      console.log(here,stop.name)
      next++
    }
    frames++
    if(next>last)break
    around(focus,game.clock,[{...focus,speed:t.speed}])
    if(t instanceof Cab){
      const gap=Math.min(route.stops[next].s-t.s,signals?.room({key:game.key,s:t.s})??Infinity)
      if((t.open&&t.doors===1)||(!t.open&&Math.abs(gap)<5&&t.speed<.05))t.toggleDoors()
      const target=Math.min(9,Math.sqrt(Math.max(0,1.35*(gap-1))))
      game.advance(1/hz,t.speed>target+.1||gap<2?{brake:1}:{power:t.speed<target-.2?1:0})
    }else game.advance(1/hz)
  }
  if(region)console.log('region vehicles',region.flow.population)
  const elapsed=process.cpuUsage(cpu)
  assert.ok(seen.size>0,'empty street replay')
  console.log(JSON.stringify({key,hz,trip,frames,observations,actors:seen.size,longestHold:longest,roadWait,yieldWait,railWait,otherWait,dwell,braking,
    signals:obeyed,roadStalls,suppress,seconds:game.clock-started,cpuMs:(elapsed.user+elapsed.system)/1000}))
  assert.equal(roadStalls,0,'road blocked for 30 seconds')
}

const keys=direction==='all'?Object.keys(table.runs):direction?[direction]:['13-0','13-1']
for(const key of keys)for(const period of times.length?times:[17*3600+32*60]){
  for(const hz of rate?[Number(rate)]:[15,60]){
    try{ride(key,hz,period)}
    catch(error){
      console.error({key,hz,period},error)
      process.exitCode=1
    }
  }
}
