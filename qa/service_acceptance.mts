import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {join} from 'node:path'
import {isBeta,runningDays} from '../web/ui/lines/model.js'
import {readRC} from './ajot.mjs'
import {angle,routesFrom} from '../web/core/route.js'
import {valmetSections} from '../web/vehicles/valmet/spec.js'
import {lengths} from '../web/vehicles/saloon/layout.js'
import {DutyTable,dutyRoutes,bodySections,type DutyRun} from '../web/travel/duties.js'
import {Session} from '../web/travel/session.js'
import {Ground,cellKey,hydrate} from '../web/town/ground/spatial.js'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {cityCars,createTraffic} from '../web/life/traffic/index.js'
import {finite,list,record} from '../web/core/rc.js'
import {bridgeFittings} from './waychecks/paths.mjs'
import {reversedCall} from './flow_sweep.mjs'

type RoadData=Parameters<typeof createTraffic>[0]
type Edge=NonNullable<RoadData['modes']['car']>[number]
type XYZ=Edge['p'][number]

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
  assert.ok(Object.values(modes).some(edges=>edges.length),'empty road network')
  return {version:value.version,modes}
}

const {values,positionals:[dir='web/city',...lines]}=parseArgs({
  allowPositionals:true,options:{
    at:{type:'string',multiple:true},list:{type:'boolean'},transfer:{type:'boolean'},
    connector:{type:'boolean'},origin:{type:'boolean'},after:{type:'string',default:'40000'}
  }
})
const after=Number(values.after)
assert.ok(Number.isFinite(after)&&after>=0,'--after needs service-day seconds')
assert.ok([values.list,values.transfer,values.connector,values.origin,values.at].filter(Boolean).length<=1,'choose one mode')
const targets=new Map<string,number[]>()
for(const point of values.at??[]){
  const [key,distance,...extra]=point.split('=')
  assert.ok(key&&distance&&!extra.length&&Number.isFinite(Number(distance)),'expected --at direction=metres')
  targets.set(key,[...targets.get(key)??[],Number(distance)])
}
const paths=readRC(dir,'paths'),roads=trafficData(readRC(dir,'traffic'))
assert.ok(record(paths),'Invalid paths')
const raw=routesFrom(paths)
paths.bridges=fitBridges(bridgeFittings(paths.bridges),raw)
const routes=dutyRoutes(raw,paths.turns)
const timetable=readRC(dir,'timetable'),feed=readRC(dir,'service'),atlas=readRC(dir,'network')
assert.ok(record(timetable)&&record(timetable.routes)&&record(feed)&&record(feed.routes)&&record(atlas)&&record(atlas.routes))
const table=new DutyTable(routes,timetable,paths.turns)
assert.equal(table.week,feed.week)
assert.equal(table.week,atlas.week)
table.sharing=createSharing(paths.sharing)
const meta:unknown=JSON.parse(readFileSync(join(dir,'city.json'),'utf8'))
const ground=new Ground(meta,paths,section)
const surface=(x:number,z:number,y:number)=>{
  const key=cellKey(x,z)
  if(ground.keys.has(key)&&!ground.tiles.has(key))ground.tiles.set(key,hydrate(readRC(dir,'tiles/'+key)))
  return ground.surface(x,z,y)
}

function session(key:string){
  const game=new Session(routes,table,ground)
  game.roads=createTraffic(roads,{surface},routes,undefined,cityCars)
  for(const stop of routes[key].stops){
    const p=routes[key].pose(stop.s)
    for(const dx of [-20,0,20])for(const dz of [-20,0,20])surface(p.x+dx,p.z+dz,p.y)
  }
  return game
}

function approach(run:DutyRun,hz:number,s:number){
  const key=run.key,route=routes[key],chart=table.charts[key],offset=run.day*86400
  assert.ok(s>route.stops[0].s&&s<route.stops[route.serviceCount-1].s,'outside service '+key+' '+s)
  const from=Math.max(route.stops[0].s,s-60),to=Math.min(route.stops[route.serviceCount-1].s-.1,s+60)
  let lo=run.start,hi=run.arrive[route.serviceCount-1]
  for(let i=0;i<36;i++){
    const t=(lo+hi)/2
    if(chart.sample(run,t).s<from)lo=t
    else hi=t
  }
  assert.ok(from<to,'approach too close to terminus')
  const game=session(key)
  game.start({mode:'ride',key,rideId:run.uid,time:offset+lo,offset})
  const bodies=()=>game.stock==='valmet'?valmetSections(route,game.train.s):
    bodySections(route,game.train.s,lengths,game.train.flip)
  assert.ok(Math.abs(game.train.s-from)<.01,'approach start')
  game.advance(0)
  const snapshotCorrection=game.train.s-from
  assert.ok(snapshotCorrection<.01,'snapshot skipped approach')
  let before=bodies(),frames=0,maxStep=0,maxYaw=0,peakS=from,peakFrame=0
  while(game.train.s<to){
    game.advance(1/hz)
    assert.ok(++frames<=hz*300&&game.key===key&&game.controlled===run.vehicle,'approach stalled or lost duty')
    const after=bodies()
    for(const [i,p] of after.entries()){
      const q=before[i]
      const step=Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)
      assert.ok(Number.isFinite(step),'non-finite body')
      if(step>maxStep){maxStep=step;peakS=game.train.s;peakFrame=frames}
      maxYaw=Math.max(maxYaw,Math.abs(angle(p.yaw,q.yaw)))
    }
    before=after
  }
  const error=maxStep<25/hz&&Number.isFinite(maxYaw)?undefined:'section jump'
  if(error)process.exitCode=1
  const {x,y,z}=route.pose(s)
  return {key,hz,s,x,y,z,trip:run.uid,from,to,snapshotCorrection,frames,maxStep,maxYaw,peakS,peakFrame,stock:game.stock,error}
}

function transfer(run:DutyRun,hz:number){
  const {key}=run,route=routes[key],offset=run.day*86400
  const options=route.stops.slice(0,route.serviceCount-1).flatMap(({code},index)=>{
    if(!index||!code)return []
    const departure=offset+run.depart[index]
    const next=table.nextAt(code,departure+1,12).find(e=>e.line!==route.line)
    return next?[{code,index,departure,to:next.key,wait:next.departure-departure}]:[]
  })
  const best=options.sort((a,b)=>a.wait-b.wait)[0]
  if(!best||best.wait>600)return {key,hz,skipped:'no shared platform within ten minutes'}
  const {code,index,departure}=best,game=session(key)
  const time=departure-Math.min(8,(run.depart[index]-run.arrive[index])/2)
  game.start({mode:'walk',key,index,time})
  // A shared berth can delay door opening into the scheduled dwell.
  while(game.clock+1/hz<=departure&&game.boardable()?.uid!==run.vehicle)game.advance(1/hz)
  assert.equal(game.boardable()?.uid,run.vehicle,'transfer origin '+code)
  assert.ok(game.board()&&game.alight(),'cannot reach platform '+code)
  while(game.clock<departure+600){
    game.advance(1/hz)
    const entry=game.boardable()
    if(!entry||entry.uid===run.vehicle||entry.key!==best.to)continue
    assert.equal(routes[entry.key].stops[entry.stop].code,code)
    assert.ok(game.board()&&game.controlled===entry.uid,'cannot transfer '+code)
    return {key,hz,trip:run.uid,code,planned:best.to,plannedWait:best.wait,to:entry.key,elapsed:game.clock-time}
  }
  throw Error('No transfer at '+code+' in ten minutes')
}

function origin(run:DutyRun,hz:number){
  const key=run.key,offset=run.day*86400,game=session(key)
  assert.ok(run.vehicle)
  const code=routes[key].stops[0].code
  const prior=Array.from(table.byId.values()).filter(r=>r.day===run.day&&r.start<=run.arrive[0]&&
    routes[r.key].stops[0].code===code).sort((a,b)=>b.start-a.start)[0]
  game.start({mode:'walk',key,index:0,time:offset+run.start-8})
  const entry=game.traffic.find(e=>e.uid===run.vehicle)
  const report={key,hz,trip:run.uid,vehicle:run.vehicle,incoming:run.previousId,code,
    published:run.trip.departures[0],arrive:run.arrive[0],start:run.start,
    prior:prior&&{trip:prior.uid,arrive:prior.arrive[0],depart:prior.start},
    snapshot:entry&&{key:entry.key,s:entry.s,speed:entry.speed,doors:entry.doors}}
  if(game.boardable()?.uid!==run.vehicle){
    process.exitCode=1
    let frames=0
    while(frames<60*hz&&game.boardable()?.uid!==run.vehicle){
      game.advance(1/hz)
      frames++
    }
    const firstBoardable=game.boardable()?.uid===run.vehicle?game.clock-offset:null
    return {...report,error:'origin vehicle',firstBoardable}
  }
  assert.ok(game.board()&&game.alight()&&game.board()&&game.controlled===run.vehicle,'origin reboarding')
  return report
}

function connector(run:DutyRun,hz:number){
  const key=run.key,route=routes[key],offset=run.day*86400
  const last=route.serviceCount-1,game=session(key)
  assert.ok(run.vehicle&&run.next&&route.stops.length===last+2)
  game.start({mode:'ride',key,rideId:run.uid,time:offset+run.arrive[last]-8,offset})
  game.advance(0)
  let visited=false,frames=0,local=-Infinity,held=0,longest=0
  while(game.key===key||game.train.doors<=.9){
    const p=game.pose
    if(game.train.stop===last&&game.train.doors>.9)visited=true
    game.advance(1/hz)
    frames++
    const q=game.pose
    assert.ok(Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)<25/hz,'connector jump')
    assert.equal(game.controlled,run.vehicle,'vehicle changed')
    assert.equal(game.traffic.filter(e=>e.uid===run.vehicle).length,1,'vehicle count')
    const chart=game.separation.held.get(game.controlled)?.local??game.clock-offset
    held=chart>local+1e-8?0:held+1/hz
    local=chart
    longest=Math.max(longest,held)
    assert.ok(longest<45&&game.clock-offset<run.arrive[last+1]+300,'connector hold or delay')
  }
  assert.ok(visited,'missed last passenger call')
  assert.equal(game.key,run.next.key,'connector handoff')
  assert.equal(game.train.stop,0)
  assert.equal(game.route.stops[0].code,route.stops[last+1].code)
  assert.ok(game.alight()&&game.boardable()?.uid===run.vehicle&&game.board(),'connector reboarding')
  return {key,hz,trip:run.uid,turn:game.key,frames,longest,delay:game.clock-offset-run.arrive[last+1]}
}

function replay(run:DutyRun,hz:number){
  const key=run.key,route=routes[key],offset=run.day*86400
  const game=session(key)
  const stops:{code?:string;time:number;planned:number;x:number;z:number;stock:string}[]=[]
  let maxDelay=0,frames=0,longest=0,held=0,local=-Infinity
  const report={key,hz,trip:run.uid,start:run.start,published:run.trip.departures[0],
    turn:run.next?.key,connector:route.serviceCount<route.stops.length,stops}
  try{
    game.start({mode:'walk',key,index:0,time:offset+run.start-8})
    assert.equal(game.boardable()?.uid,run.vehicle,'origin vehicle')
    assert.ok(game.board(),'origin boarding')
    const last=route.serviceCount-1
    for(let i=0;i<=last;){
      const t=game.train,p=game.pose
      assert.equal(game.controlled,run.vehicle,'vehicle changed')
      assert.equal(game.traffic.filter(e=>e.uid===run.vehicle).length,1,'vehicle count')
      const chart=game.separation.held.get(game.controlled)?.local??game.clock-offset
      held=chart>local+1e-8?0:held+1/hz
      local=chart
      longest=Math.max(longest,held)
      assert.ok(held<180&&game.clock-offset<run.arrive[last]+900,'stalled or overdue')
      const stop=route.stops[i]
      const reversed=reversedCall(run,game.ride?.run.uid,i===last,t.stop)
      if(t.doors>.9&&t.stop!==undefined&&(game.route.stops[t.stop]?.code===stop.code||reversed)){
        const time=game.clock-offset
        if(reversed){
          const end=route.pose(stop.s)
          assert.ok(Math.hypot(p.x-end.x,p.z-end.z)<6.5&&Math.abs(t.speed)<.1,'wrong turnback berth')
        }
        if(i===last&&route.serviceCount===route.stops.length)assert.equal(game.key,run.next?.key,'terminal handoff')
        else assert.equal(t.stop,i,'stop order')
        assert.ok(game.alight(),'alight '+stop.code)
        if(i!==last||route.serviceCount===route.stops.length){
          assert.equal(game.boardable()?.uid,run.vehicle,'door '+stop.code)
          assert.ok(game.board(),'reboard '+stop.code)
        }
        const planned=i===0?run.start:run.arrive[i]
        maxDelay=Math.max(maxDelay,time-planned)
        stops.push({code:stop.code,time,planned,x:p.x,z:p.z,stock:game.stock})
        console.error(key,hz,stop.code,Math.round(time-planned))
        i++
        if(i>last)break
      }
      game.advance(1/hz)
      frames++
      const q=game.pose
      assert.ok(Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)<25/hz,'position jump')
    }
    assert.ok(longest<45&&maxDelay<300,'hold or delay exceeds road-ride budget')
    return {...report,frames,longest,maxDelay}
  }catch(error){
    process.exitCode=1
    const {x,y,z}=game.pose
    return {...report,frames,longest,maxDelay,x,y,z,s:game.train.s,time:game.clock-offset,error:String(error)}
  }
}

if(values.connector)assert.ok(Object.values(routes).some(route=>route.serviceCount<route.stops.length&&
  (!lines.length||lines.includes(route.line??''))),'no connectors on selected lines')
for(const key of targets.keys())assert.ok(routes[key]&&(!lines.length||lines.includes(routes[key].line??'')),'unknown or excluded '+key)
for(const line of lines.length?lines:[...new Set(Object.values(routes).map(r=>r.line))]){
  for(const direction of [0,1]){
    const key=line+'-'+direction,week=table.runs[key]
    if(targets.size&&!targets.has(key))continue
    assert.ok(week?.flat().length,'missing service '+key)
    assert.ok(line)
    const map:unknown=atlas.routes[key],route=routes[key]
    if(values.connector&&route.serviceCount===route.stops.length)continue
    assert.ok(record(map)&&list(map.stops),key+' map')
    assert.equal(map.line,line)
    assert.equal(map.headsign,route.destination,key+' destination')
    assert.deepEqual(map.stops.map(s=>list(s)?s.slice(0,2):null),
      raw[key].stops.slice(0,route.serviceCount).map(s=>[s.code,s.name]),key+' stop labels')
    assert.deepEqual(timetable.routes[key],feed.routes[key],key+' feed')
    const counts=week.map(d=>d.length)
    const label=runningDays(line)
    if(label)assert.ok(counts.every((count,i)=>Boolean(count)===(label==='Sat–Sun'?i>=5:i<5)),key+' calendar')
    for(const days of [week.slice(0,5),week.slice(5)]){
      const day=days.find(d=>d.length)
      if(!day)continue
      const run=day.find(r=>r.next&&r.start>=after)??day.find(r=>r.next)
      assert.ok(run,'no linked duty '+key)
      if(values.list){
        const slip=(r:DutyRun)=>r.start-r.trip.departures[0]
        const latest=days.flat().reduce((a,b)=>slip(a)>=slip(b)?a:b)
        console.log(JSON.stringify({key,beta:isBeta({line,ride:true}),counts,trip:run.uid,start:run.start,
          published:run.trip.departures[0],turn:run.next?.key,stops:route.serviceCount,
          maxStartSlip:slip(latest),worstTrip:latest.uid}))
        continue
      }
      for(const hz of [15,60]){
        try{
          const distances=targets.get(key)
          if(values.origin)console.log(JSON.stringify(origin(run,hz)))
          else if(values.connector)console.log(JSON.stringify(connector(run,hz)))
          else if(distances){
            for(const s of distances)console.log(JSON.stringify(approach(run,hz,s)))
          }else console.log(JSON.stringify(values.transfer?transfer(run,hz):replay(run,hz)))
        }catch(error){
          console.log(JSON.stringify({key,hz,trip:run.uid,error:String(error)}))
          process.exitCode=1
        }
      }
    }
  }
}
