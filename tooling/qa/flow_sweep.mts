import {readFileSync,mkdirSync,existsSync,renameSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import assert from 'node:assert/strict'
import {readRC} from './ajot.mjs'
import {routesFrom,type Section} from '../web/core/route.js'
import {DutyTable,dutyRoutes,bodySections} from '../web/core/duties.js'
import {spacing,type RoadRoom,type Car} from '../web/core/separation.js'
import {Session} from '../web/core/session.js'
import {Ground,cellKey,hydrate} from '../web/core/spatial.js'
import {fitBridges,section} from '../web/bridges/index.js'
import {createSharing} from '../web/sharing/index.js'
import {lengths} from '../web/interior/layout.js'
import {x34Sections,x34Spec} from '../web/x34/spec.js'
import {valmetSections,valmetSpec} from '../web/valmet/spec.js'
import {createTraffic,overlaps} from '../web/traffic/index.js'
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
export function trafficData(value:unknown):RoadData{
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

function load(dir:string){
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
  const traffic=createTraffic(roads,{surface},routes)
  const sizes={bus:[6,1.28],car:[2.4,.97],cycle:[1,.38]}
  return {routes,table,ground,traffic,sizes}
}
type World=ReturnType<typeof load>
interface Scenario {key:string;day:number;seconds:number;index:number;last:number;mid:boolean;board?:boolean}
export function reversedCall(run:{reverses?:boolean;next?:{uid:string}}|undefined,active:string|undefined,
  final:boolean,stop:number|undefined){
  return final&&stop===0&&run?.reverses===true&&active!==undefined&&run.next?.uid===active
}

export function parseCase(value:string):Scenario{
  const match=/^([\w-]+),([0-6]),([012]\d):([0-5]\d)(?::([0-5]\d))?,(\d+),(\d+)(,mid|,board)?$/.exec(value)
  assert.ok(match,'Expected route,day,HH:MM[:SS],first,last[,mid|board]')
  const [,key,d,h,m,s='0',i,l,mode]=match
  assert.ok(+i<+l&&Number.isSafeInteger(+l))
  return {key,day:+d,seconds:Number(h)*3600+Number(m)*60+Number(s),index:+i,last:+l,mid:mode===',mid',
    ...(mode===',board'?{board:true}:{})}
}
export function label({key,day,seconds,index,last,mid,board}:Scenario){
  const time=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(v=>String(v).padStart(2,'0')).join(':')
  return [key,day,time,index,last].join(',')+(mid?',mid':board?',board':'')
}

type Link=number|string
type Road=Pick<ReturnType<World['traffic']['inspect']>[number],'id'|'wait'|'blockedBy'>
export function trace(start:Link,links:ReadonlyMap<Link,Link>){
  const chain:Link[]=[],seen=new Set<Link>()
  let at:Link|undefined=start
  while(at!==undefined&&!seen.has(at)){
    seen.add(at)
    chain.push(at)
    at=links.get(at)
  }
  return {chain,repeat:at}
}

// Require the same directed cycle at successive samples. A queue whose
// members have each waited a long time can still have a moving head.
export class LoopWatch{
  since=new Map<string,number>()
  sample(roads:Road[],clock:number){
    const links=new Map<Link,Link>()
    for(const a of roads)if(a.wait>=1&&typeof a.blockedBy==='number')links.set(a.id,a.blockedBy)
    const active=new Map<string,number>(),visited=new Set<Link>()
    for(const id of links.keys()){
      if(visited.has(id))continue
      const {chain,repeat}=trace(id,links)
      for(const member of chain)visited.add(member)
      if(repeat===undefined)continue
      const cycle=chain.slice(chain.indexOf(repeat))
      const first=cycle.reduce((a,b)=>a<b?a:b)
      const split=cycle.indexOf(first)
      const key=cycle.slice(split).concat(cycle.slice(0,split)).join(',')
      const since=this.since.get(key)??clock
      active.set(key,since)
      if(clock-since>=45-1e-6)return {cycle,since,clock}
    }
    this.since=active
  }
}

function runCase(world:World,c:Scenario,hz:number,suppress:boolean,starts:boolean){
  const {routes,ground,table,traffic,sizes}=world
  const {key,index,last,day,seconds,mid}=c,route=routes[key]
  const cpu=process.cpuUsage()
  const game=new Session(routes,table,ground)
  game.roads=traffic
  const room:RoadRoom=traffic.room
  const loops=new LoopWatch()
  let roadStall:unknown,stalledLoop:unknown
  function evidence(car:Car){
    const focus=routes[car.key].pose(car.s)
    const roads=traffic.inspect(focus,Infinity)
    const vehicles=game.traffic.filter(e=>{
      const p=routes[e.key].pose(e.s)
      return Math.hypot(p.x-focus.x,p.z-focus.z)<200
    }).map(e=>({uid:e.uid,key:e.key,s:e.s,speed:e.speed,road:traffic.blocker(e),
      gap:game.separation.project(car,e,1)}))
    const links=new Map<Link,Link>()
    for(const a of roads)if(a.blockedBy!==undefined)links.set(a.id,a.blockedBy)
    for(const e of game.traffic){
      if(!vehicles.some(v=>v.uid===e.uid))continue
      const road=traffic.blocker(e)
      if(road!==undefined&&room(e)<=.1)links.set(e.uid,road)
      else{
        const leader=game.traffic.find(other=>{
          const gap=game.separation.project(e,other,1)
          return other.uid!==e.uid&&gap>=0&&gap<=spacing+.1
        })
        if(leader)links.set(e.uid,leader.uid)
      }
    }
    const chains=vehicles.map(v=>trace(v.uid,links)).filter(t=>t.chain.length>1)
    return {chains,clock:game.clock,car:{key:car.key,uid:car.uid,s:car.s},road:traffic.blocker(car),
      vehicles,roads:roads.filter(a=>a.blockedBy!==undefined||a.id===traffic.blocker(car))}
  }
  room.onStall=suppress?undefined:car=>{roadStall??=evidence(car)}
  const time=day*86400+seconds
  const {run,offset}=table.ride(key,index,time)
  if(c.board){
    game.start({mode:'walk',key,index,time:offset+run.depart[index]-8})
    assert.equal(game.boardable()?.uid,run.vehicle,'origin vehicle')
    assert.ok(game.board(),'origin boarding')
  }else game.start({mode:'ride',key,index,time,...(mid?{rideId:run.uid,offset,
    time:offset+(run.depart[index]+run.arrive[index+1])/2}:{})})
  const uid=game.controlled,started=game.clock
  assert.ok(uid)
  let previous=new Map<number,ViewActor & RoadBox>(),local=started-offset,frames=0,next=index+Number(mid)
  let frozen=0,longest=0,dwell=0,roadWait=0,railWait=0,yieldWait=0,observations=0
  let firstWait:unknown
  try{
    while(next<=last){
      const focus=game.pose,t=game.train
      if(frames%hz===0&&!stalledLoop){
        const roads=traffic.inspect(focus,Infinity)
        const loop=loops.sample(roads,game.clock)
        if(loop)stalledLoop={...loop,roads:roads.filter(a=>loop.cycle.includes(a.id))}
      }
      assert.ok(game.ride&&game.controlled===uid,'changed vehicle')
      assert.ok(!game.separation.staged.has(uid),'controlled vehicle staged')
      assert.equal(game.traffic.filter(e=>e.uid===uid).length,1,'controlled vehicle count')
      assert.ok(!roadStall,'road blocked for 30 seconds')
      if(starts)return stats()
      const chart=game.separation.held.get(uid)?.local??game.clock-game.ride.offset
      const train={uid,key:game.key,s:t.s,speed:t.speed,flip:t.flip}
      if(frames&&chart<=local+1e-8){
        frozen++
        longest=Math.max(longest,frozen)
        if(room(train)<.1){
          if(traffic.room.yielding(train))yieldWait++
          else roadWait++
        }else if(game.traffic.some(e=>{
          const gap=game.separation.project(train,e,1)
          return e.uid!==uid&&gap>=0&&gap<=spacing+.1
        }))railWait++
        if(frozen===8*hz)firstWait=evidence(train)
        assert.ok(frozen<45*hz,'duty clock frozen')
      }else{
        frozen=0
        if(t.doors)dwell++
      }
      local=chart
      assert.ok(game.clock<run.arrive[last]+offset+300,'arrival deadline')
      // Check both the road planner's reserved envelope and the Valmet's
      // actual cab and tail swing on lines with short platforms.
      const bodies:RoadBox[]=[{...focus,h:17,w:1.35}]
      const add=(parts:readonly Section[],sizes:readonly number[],w:number)=>parts.forEach((b,j)=>bodies.push({...b,
        tx:-Math.sin(b.yaw),tz:-Math.cos(b.yaw),h:sizes[j]/2,w}))
      add(bodySections(game.route,t.s,lengths,t.flip),lengths,1.35)
      if(game.stock==='x34')add(x34Sections(game.route,t.s),x34Spec.lengths,x34Spec.width/2)
      if(game.stock==='valmet')add(valmetSections(game.route,t.s),valmetSpec.lengths,valmetSpec.width/2)
      const current=new Map<number,ViewActor & RoadBox>()
      for(const a of traffic.update({dt:0,focus,limit:Infinity})){
        const [h,w]=sizes[a.kind],p={...a,h,w,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw)}
        const prev=previous.get(p.id)
        if(prev)assert.ok(Math.hypot(p.x-prev.x,p.z-prev.z)<=12/hz+.001,'jump '+p.id)
        assert.ok(!bodies.some(b=>overlaps(b,p)),'tram contact '+p.id)
        for(const q of current.values())if(overlaps(p,q))assert.fail('road contact '+p.id+'/'+q.id)
        current.set(p.id,p)
        observations++
      }
      for(const p of previous.values())if(p.d<85**2)assert.ok(current.has(p.id),'lost '+p.id)
      previous=current
      const stop=route.stops[next]
      const reversed=reversedCall(run,game.ride?.run.uid,next===route.serviceCount-1,t.stop)
      if(t.doors>.9&&t.stop!==undefined&&(game.route.stops[t.stop]?.code===stop.code||reversed)){
        assert.ok(game.key===key?t.stop===next:next===route.serviceCount-1&&t.stop===0,'skipped stop')
        assert.ok(Math.abs(t.speed)<.1&&Math.hypot(focus.x-route.pose(stop.s).x,focus.z-route.pose(stop.s).z)<6.5,'wrong berth')
        if(c.board){
          assert.ok(game.alight(),'alight '+next)
          if(next!==route.serviceCount-1||route.serviceCount===route.stops.length){
            assert.equal(game.boardable()?.uid,uid,'lost vehicle at '+next)
            assert.ok(game.board(),'reboard '+next)
          }
        }
        next++
      }
      frames++
      if(next>last)break
      game.advance(1/hz)
    }
    assert.ok(!stalledLoop,'stalled road loop')
    assert.ok(observations,'empty street replay')
  }catch(error){
    return {...stats(),failure:error instanceof Error?error.message:String(error),firstWait,roadStall,stalledLoop,
      staged:[...game.separation.staged.keys()],...evidence({uid,key:game.key,s:game.train.s,speed:game.train.speed})}
  }
  return stats()
  function stats(){
    const elapsed=process.cpuUsage(cpu)
    return {trip:run.uid,uid,started,next,frames,observations,longest:longest/hz,dwell:dwell/hz,
      roadWait:roadWait/hz,railWait:railWait/hz,yieldWait:yieldWait/hz,cpuMs:(elapsed.user+elapsed.system)/1000}
  }
}

export function shard<T>(cases:T[],value:string){
  const parts=/^([1-9]\d*)\/([1-9]\d*)$/.exec(value)
  assert.ok(parts&&+parts[1]<=+parts[2]&&Number.isSafeInteger(+parts[2]),'Expected shard i/n (1-based)')
  return cases.filter((_,i)=>i%+parts[2]===+parts[1]-1)
}
// One departure per active service hour. Rotate starting points independently
// of the route order so that sharding never changes the selected trip.
interface Schedule {
  routes:Record<string,{line?:string;serviceCount:number;stops:{code?:string}[]}>
  table:{
    platforms:ReadonlyMap<string,readonly unknown[]>
    runs:Record<string,{depart:number[];previousId?:string}[][]>
  }
}
export function matrix({routes,table}:Schedule,network:boolean,starts:boolean){
  const cases:Scenario[]=[]
  const keys=Object.keys(table.runs).sort()
  for(const [k,key] of keys.entries()){
    const route=routes[key],end=route.serviceCount-1
    const conflict=(i:number)=>table.platforms.get(route.stops[i].code??'')?.length??0
    const hot=Array.from({length:end},(_,i)=>i).sort((a,b)=>
      conflict(b)+conflict(b+1)-conflict(a)-conflict(a+1)||a-b)
    const days=table.runs[key].map((runs,day)=>({runs,day})).filter(d=>d.runs.length)
    for(const {runs,day} of days){
      const hours=new Map<number,typeof runs>()
      for(const run of runs){
        if(starts){
          if(!run.previousId)cases.push({key,day,seconds:Math.floor(run.depart[0]),index:0,last:1,mid:false})
          continue
        }
        const h=Math.floor(run.depart[0]/3600)
        if(!hours.has(h))hours.set(h,[])
        hours.get(h)!.push(run)
      }
      for(const [hour,group] of hours){
        const seed=k+day+hour
        const run=group[seed%group.length]
        const mode=seed%4
        const index=mode===0?0:mode===1?Math.max(0,hot[seed%Math.min(end,3)]-1):
          Math.floor(seed/4)%end
        const last=Math.min(end,index+(mode===1?3:1))
        const seconds=Math.floor(run.depart[index])
        cases.push({key,day,seconds,index,last,mid:mode===3})
        if(hour===[7,11,17,21][(day+k)%4])
          cases.push({key,day,seconds:Math.floor(run.depart[0]),index:0,last:end,mid:false})
      }
    }
  }
  if(network||starts)return [...new Map(cases.map(c=>[label(c),c])).values()]
  // Six short legs, spread over three lines and both directions.
  const lines=[...new Set(keys.map(key=>routes[key].line))]
  return [0,1,2].flatMap(i=>{
    const line=lines[Math.floor(i*lines.length/3)]
    return keys.filter(key=>routes[key].line===line).flatMap(key=>{
      const pool=cases.filter(c=>c.key===key&&c.last===c.index+1&&
        (i===0?c.index===0&&!c.mid:i===1?c.index>0&&!c.mid:c.mid))
      const target=[7,12,18][i]*3600
      return pool.sort((a,b)=>Math.abs(a.seconds-target)-Math.abs(b.seconds-target)).slice(0,1)
    })
  })
}


if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {values:v}=parseArgs({options:{
    case:{type:'string',multiple:true},hz:{type:'string',default:'15'},shard:{type:'string',default:'1/1'},
    starts:{type:'boolean'},network:{type:'boolean'},list:{type:'boolean'},resume:{type:'string'},'no-recovery':{type:'boolean'}
  }})
  assert.ok(v.hz==='15'||v.hz==='60')
  const hz=Number(v.hz),suppress=!!v['no-recovery']
  const starts=!!v.starts
  assert.ok(!(starts&&v.network),'Choose --starts or --network')
  const world=load('web/city')
  const cases=shard(v.case?.map(parseCase)??matrix(world,!!v.network,starts),v.shard)
  for(const c of cases)assert.ok(Object.hasOwn(world.routes,c.key)&&c.last<world.routes[c.key].serviceCount,
    'Invalid direction or stop range '+label(c))
  if(v.resume!==undefined)assert.match(v.resume,/^[a-zA-Z0-9_-]+$/)
  const dir=v.resume&&join('.local','flow-sweep',v.resume)
  if(dir&&!v.list)mkdirSync(dir,{recursive:true})
  for(const c of cases){
    const id=label(c),command='node qa/flow_sweep.mjs --case='+id+' --hz='+hz+(suppress?' --no-recovery':'')+(starts?' --starts':'')
    const file=dir&&join(dir,(starts?'start-':'')+id.replaceAll(':','-')+'-'+hz+'-'+Number(suppress)+'.json')
    if(v.list){console.log(JSON.stringify({id,command}));continue}
    if(file&&existsSync(file)){
      const saved:unknown=JSON.parse(readFileSync(file,'utf8'))
      assert.ok(record(saved)&&saved.command===command)
      if(saved.failure)process.exitCode=1
      console.log(JSON.stringify(saved))
      continue
    }
    let result:ReturnType<typeof runCase>|{failure:string}
    try{result=runCase(world,c,hz,suppress,starts)}
    catch(error){result={failure:error instanceof Error?error.message:String(error)}}
    const json=JSON.stringify({id,command,hz,...result})
    if(file){
      const temp=file+'.'+process.pid
      writeFileSync(temp,json+'\n')
      renameSync(temp,file)
    }
    console.log(json)
    if('failure' in result)process.exitCode=1
  }
}
