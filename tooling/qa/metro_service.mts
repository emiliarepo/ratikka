import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readMetro,type MetroData} from '../web/metro/data.js'
import {metroService,week,type MetroFrame,type MetroRoute,type MetroRun} from '../web/metro/service.js'
import {MetroJourney,type DirectionId} from '../web/metro/journey.js'
import {createStations} from '../web/metro/stations/index.js'
import {createKalasatama} from '../web/metro/kalasatama/index.js'
import {createKulosaari} from '../web/metro/kulosaari/index.js'
import {stationFrame} from '../web/metro/stations/frame.js'
import {M300_LENGTH} from '../web/metro/m300/index.js'

const directions=[0,1] as const
const rates=[15,60]
const speeds=[1,4]

function stationObstacles({stations}:MetroData){
  const decks=stations.some(s=>s.platforms)?createKalasatama('high'):undefined
  const context={fillText(){},fillRect(){},beginPath(){},arc(){},fill(){},ellipse(){},drawImage(){},putImageData(){},
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  try{
    const halls=createStations(stations,'high')
    const east=stations.find(s=>s.id==='1000108')
    if(east){
      const island=createKulosaari(east,'high')
      halls.obstacles.push(...island.obstacles)
      island.dispose()
    }
    if(decks)halls.obstacles.push(...decks.obstacles)
    halls.dispose()
    for(const s of stations)assert.ok(halls.obstacles.some(o=>o.stationId===s.id),s.fi)
    return halls.obstacles
  }finally{
    decks?.dispose()
    Reflect.deleteProperty(globalThis,'document')
  }
}

function separation(rows:MetroFrame[]){
  let gap=Infinity
  for(const [i,a] of rows.entries())for(let k=0;k<i;k++){
    const b=rows[k]
    assert.notEqual(a.run.id,b.run.id)
    const metres=Math.abs(a.s-b.s)
    if(!(metres>=M300_LENGTH))assert.fail(`overlap ${a.run.id} and ${b.run.id} at ${metres} m`)
    gap=Math.min(gap,metres)
  }
  return gap
}

function platform(f:MetroFrame,route:MetroRoute,index:number,parked=route.stops[index].s){
  assert.equal(f.stop,index)
  assert.equal(f.s,parked)
  assert.ok(Math.abs(parked-route.stops[index].s)<=12)
  assert.equal(f.speed,0)
  assert.equal(f.doors,1)
}

function board(j:MetroJourney,run:MetroRun,index:number,parked?:number){
  assert.ok(j.walking)
  assert.ok(j.canBoard(),'no usable open door')
  assert.ok(j.board())
  assert.equal(j.mode,'ride')
  assert.equal(j.train!.run.id,run.id)
  platform(j.train!,j.route,index,parked)
  assert.equal(j.station.id,j.route.stops[index].station)
}

function timetable(j:MetroJourney,direction:DirectionId,data:MetroData){
  const route=j.service.routes[direction],{runs,stops}=route
  const trips=data.directions[direction].trips
  assert.equal(runs.length,trips.length)
  let departures=0,gaps=0,minSpacing=Infinity
  for(let second=0;second<week;second++)minSpacing=Math.min(minSpacing,separation(route.at(second)))
  for(const [n,run] of runs.entries()){
    const trip=trips[n],following=runs[(n+1)%runs.length],offset=n===runs.length-1?week:0
    assert.equal(run.id,trip.date+'/'+trip.id)
    assert.equal(run.calls.length,stops.length)
    const centre=stops.findIndex(s=>s.station==='1000103')
    const day=(Date.parse(trip.date)-Date.parse(data.week))/1000
    for(let i=centre-1;i<=centre+1;i++)assert.equal(run.calls[i].depart,trip.departures[i]+day)
    if(following.start+offset>run.end){
      const clock=(run.end+following.start+offset)/2
      assert.equal(route.at(clock).length,0)
      j.start({mode:'walk',direction,index:0,time:clock})
      assert.equal(j.board(),false)
      assert.ok(j.wait(direction))
      board(j,following,0)
      assert.equal(j.train!.offset,offset)
      gaps++
    }
    for(const [index,{arrive,depart}] of run.calls.entries()){
      const next=following.calls[index].depart+offset
      assert.ok(next>depart)
      for(const cycle of [-week,0,week]){
        const slot=route.next(index,depart+cycle)
        assert.equal(slot.id,run.id)
        assert.equal(slot.depart,depart+cycle)
        assert.equal(route.next(index,depart+cycle+.01).depart,next+cycle)
      }
      const time=(arrive+depart)/2
      const rows=route.at(time)
      minSpacing=Math.min(minSpacing,separation(rows))
      const here=rows.find(f=>f.run.id===run.id)
      assert.ok(here)
      platform(here,route,index)
      if(index===stops.length-1)continue
      j.start({mode:'walk',direction,index,time:arrive})
      assert.equal(j.board(),false)
      assert.ok(j.wait(direction))
      assert.equal(j.nearerTrack(),direction)
      board(j,run,index)
      assert.ok(j.alight())
      board(j,run,index)
      departures++
    }
  }
  assert.ok(gaps>=7)
  return {runs:runs.length,departures,gaps,minSpacing}
}

function ride(j:MetroJourney,direction:DirectionId,run:MetroRun,index:number,dt:number){
  j.start({direction,index,time:run.calls[index].arrive,mode:'ride'})
  const last=j.route.stops.length-1
  let next=index,moving=false
  for(let n=0;n<Math.ceil((run.end-run.start)/dt)&&!j.walking;n++){
    const f=j.train!
    assert.equal(f.run.id,run.id)
    if(f.speed>0){
      moving=true
      assert.equal(f.doors,0)
      assert.equal(j.takeOver(),false)
      assert.equal(j.alight(),false)
    }
    if(f.stop===next&&f.doors===1){
      platform(f,j.route,next)
      if(next===last){
        assert.equal(j.takeOver(),false)
      }else{
        assert.ok(j.alight())
        board(j,run,next)
      }
      next++
    }
    j.advance(dt,{})
  }
  assert.ok(moving&&j.walking&&j.arrived)
  assert.equal(next,last+1)
  assert.equal(j.station.id,j.route.stops[last].station)
  assert.equal(j.board(),false)
  const opposite=direction===0?1:0
  const connection=j.service.routes[opposite].next(0,j.clock+2)
  assert.ok(j.wait())
  board(j,connection.run,0)
  assert.equal(j.direction,opposite)
}

function sampleRuns(route:MetroRoute){
  const profiles=new Map<string,MetroRun>()
  let tightest=Infinity,busy=route.runs[0]
  for(const [i,run] of route.runs.entries()){
    const key=run.calls.map(c=>c.depart-run.calls[0].depart).join('/')
    if(!profiles.has(key))profiles.set(key,run)
    if(i){
      const previous=route.runs[i-1],gap=run.start-previous.start
      if(gap<tightest){tightest=gap;busy=previous}
    }
  }
  return {busy,runs:new Set([...profiles.values(),busy,route.runs.at(-1)!])}
}

function crossIsland(j:MetroJourney,dt:number){
  const frame=stationFrame(j.station),side=j.nearerTrack()
  const {x,y,z}=j.person,[u,,v]=frame.local([x,y,z])
  for(let n=0;n<frame.length*2;n++){
    const along=u+Math.ceil(n/2)*(n%2?-1:1)
    if(along<1||along>frame.length-1)continue
    const path=[frame.world([along,0,v]),frame.world([along,0,-Math.sign(v)*1.5])]
    const probe={...j.person}
    if(!path.every(([a,,b])=>{
      const steps=Math.max(1,Math.ceil(Math.hypot(a-probe.x,b-probe.z)/.1))
      const dx=(a-probe.x)/steps,dz=(b-probe.z)/steps
      for(let k=0;k<steps;k++)if(!j.move(probe,dx,dz))return false
      return true
    }))continue
    for(const [a,,b] of path){
      for(let k=0;k<frame.length/dt;k++){
        const dx=a-j.person.x,dz=b-j.person.z
        if(Math.hypot(dx,dz)<.12)break
        j.person.bearing=Math.atan2(dx,-dz)
        j.advance(dt,{forward:1})
      }
      j.advance(.25,{})
      assert.ok(Math.hypot(a-j.person.x,b-j.person.z)<.25,j.station.fi)
    }
    assert.notEqual(j.nearerTrack(),side)
    return
  }
  assert.fail('No clear crossing at '+j.station.fi)
}

function transfer(j:MetroJourney,dt:number){
  const opposite=j.direction===0?1:0
  if(j.station.platforms){
    const time=j.clock,id=j.nearestExit()!.id
    assert.ok(j.changePlatform())
    assert.equal(j.clock,time)
    assert.equal(j.nearestExit()!.id,id)
    assert.ok(j.exitDistance()<.1)
    assert.equal(j.nearerTrack(),opposite)
  }else crossIsland(j,dt)
  const index=j.index(opposite)
  const slot=j.service.routes[opposite].next(index,j.clock+2)
  assert.ok(j.wait())
  assert.equal(j.nearerTrack(),opposite)
  board(j,slot.run,index)
  assert.equal(j.direction,opposite)
}

function handoff(j:MetroJourney){
  const before=j.frames(j.direction).map(f=>({id:f.run.id,s:f.s}))
  assert.ok(j.alight())
  const rows=j.frames(j.direction)
  separation(rows)
  assert.equal(rows.length,before.length)
  for(const f of before){
    const same=rows.find(t=>t.run.id===f.id)
    assert.ok(same,'train disappeared after alighting')
    assert.equal(same.s,f.s,'train jumped after alighting '+f.id+' by '+(same.s-f.s)+' m')
  }
}

type Drive='early'|'start hold'|'tunnel hold'|'station hold'|'release'

function drive(j:MetroJourney,direction:DirectionId,run:MetroRun,index:number,dt:number,scenario:Drive,stats:{minDelayedSpacing:number}){
  const early=scenario==='early'
  j.start({direction,index,time:run.calls[index].arrive,mode:early?'drive':'ride'})
  if(!early)assert.ok(j.takeOver())
  assert.equal(j.mode,'drive')
  const last=j.route.stops.length-1
  function step(input:Parameters<MetroJourney['advance']>[1]){
    const before=j.train!.s,initial=j.train!.speed
    j.advance(dt,input)
    const f=j.train!
    assert.ok(f.s>=before&&f.speed>=0&&f.speed<=j.route.limit(f.s)+.01)
    // At 4x a single frame can cross the end of a speed restriction.
    // Enforce both the posted speed and the distance reachable under power.
    const limit=Math.max(j.route.limit(before),j.route.limit(f.s))
    const reach=dt*Math.min(limit,initial+.5*dt*(j.mode==='drive'?1.12:1.2))
    assert.ok(f.s-before<=reach+.01,'train jumped forward at '+before+' m')
    if(f.speed>0){
      assert.equal(f.doors,0)
      assert.equal(j.toggleDoors(),false)
      assert.equal(j.alight(),false)
    }
    const rows=j.frames(direction)
    assert.ok(rows.some(t=>t.run.id===run.id&&t.s===f.s))
    const gap=separation(rows)
    if(!early)stats.minDelayedSpacing=Math.min(stats.minDelayedSpacing,gap)
    return f
  }
  function hold(seconds:number,stop:number,parked=j.train!.s){
    for(let n=0;n<Math.ceil(seconds/dt);n++)platform(step({power:1}),j.route,stop,parked)
  }
  hold(scenario==='start hold'||scenario==='release'?300:1,index)
  if(scenario==='release'){
    assert.ok(j.frames(direction).some(f=>f.run.id!==run.id))
    handoff(j)
    board(j,run,index)
    return
  }
  for(let target=index+1;target<=last;target++){
    assert.ok(j.toggleDoors())
    let phase:'accelerate'|'brake'|'resume'='accelerate'
    const brake=!early&&target===index+1
    const deadline=j.clock+2*(run.calls[target].depart-run.calls[target-1].depart)+180
    const narrow=dt>.1&&stationFrame(j.route.stations[target]).length<91
    while(j.train!.stop!==target&&j.clock<deadline){
      const speed=j.train!.speed
      if(brake&&phase==='accelerate'&&speed>=10)phase='brake'
      // Only the terminal has automatic protection. Exercise the same
      // manual braking inputs as the player on intermediate platforms.
      const remaining=j.route.stops[target].s-j.train!.s
      // A 90 m berth allows much less error. In the 4×/15 Hz *stress*
      // replay, treating a powered .267 s as coasting leaves the doors
      // beyond Keilaniemi. Account for the next powered step instead.
      // Keep every original 8/10 case. The live cab is always 1×.
      const next=Math.min(j.route.limit(j.train!.s),speed+1.12*dt)
      const now=speed*speed/(2*1.25),later=(speed+next)*dt/2+next*next/(2*1.25)
      const braking=target!==last&&(narrow
        ? remaining<290&&speed>11||remaining<=(now+later)/2+1
        : remaining<=now+speed*dt/2+1)
      const f=step(phase==='brake'?(scenario==='tunnel hold'?{emergency:true,power:1}:{brake:1,power:1})
        :braking?{brake:1}:{power:1})
      if(phase!=='brake')continue
      assert.ok(f.speed<speed)
      if(f.speed>0)continue
      assert.equal(f.stop,undefined)
      assert.equal(j.toggleDoors(),false)
      const position=f.s
      if(scenario==='tunnel hold')for(let n=0;n<Math.ceil(120/dt);n++){
        assert.equal(step({brake:1}).s,position)
        assert.equal(j.alight(),false)
      }
      phase='resume'
    }
    if(brake)assert.equal(phase,'resume')
    assert.equal(j.train!.stop,target)
    assert.equal(j.station.id,j.route.stops[target].station)
    assert.equal(j.alight(),false)
    assert.ok(j.toggleDoors())
    for(let n=0;n<Math.ceil(2/dt);n++)step({})
    const parked=j.train!.s
    platform(j.train!,j.route,target,parked)
    if(early||scenario==='station hold'){
      if(!early)hold(240,target)
      handoff(j)
      const rows=j.frames(direction)
      const returned=rows.find(f=>f.run.id===run.id)
      assert.ok(returned,'train disappeared after alighting')
      platform(returned,j.route,target,parked)
      if(target===last){
        assert.equal(j.board(),false)
      }else{
        board(j,run,target,parked)
        for(let n=0;n<Math.ceil(2/dt);n++)platform(step({}),j.route,target,parked)
        if(early){
          const end=j.clock+run.end-run.start
          while(j.train!.stop===target&&j.clock<end)step({})
          assert.ok(j.train!.speed>0&&j.train!.doors===0,'reboarded train failed to depart')
          assert.equal(j.alight(),false)
          return
        }
        assert.ok(j.alight())
        transfer(j,Math.min(dt,1/15))
      }
      return
    }
    hold(12,target)
  }
  handoff(j)
  assert.ok(j.walking)
  assert.equal(j.board(),false)
}

function controls(j:MetroJourney){
  const route=j.service.routes[0],run=route.runs[0]
  assert.throws(()=>j.start({mode:'ride',direction:0,index:route.stops.length-1,time:run.start}))
  j.start({mode:'walk',direction:0,index:0,time:run.calls[0].arrive})
  assert.ok(j.wait(0))
  j.advance(run.calls[0].depart-j.clock+.1,{})
  assert.equal(j.board(),false)
  const f=route.sample(run,(run.calls[0].arrive+run.calls[0].depart)/2,0)
  platform(f,route,0)
  assert.throws(()=>separation([f,{...f,run:route.runs[1],s:f.s+M300_LENGTH-.01}]),/overlap/)
  assert.throws(()=>separation([f,f]),assert.AssertionError)
  assert.throws(()=>platform({...f,doors:0},route,0),assert.AssertionError)
}

function audit(file:string){
  const data=readMetro(JSON.parse(gunzipSync(readFileSync(file)).toString()))
  assert.ok(data.stations.length>=3)
  const service=metroService(data),obstacles=railOnly?[]:stationObstacles(data)
  const j=new MetroJourney(service,obstacles)
  controls(j)
  const weekly=directions.map(d=>timetable(j,d,data))
  assert.equal(weekly[0].runs+weekly[1].runs,3838)
  const failures=new Map<Drive,{count:number;first:string}>()
  let rides=0,drives=0
  const stats={minDelayedSpacing:Infinity}
  for(const direction of directions){
    const route=service.routes[direction],{runs,busy}=sampleRuns(route)
    const release=route.runs.find(r=>route.at(r.calls[0].arrive+300).some(t=>t.run.order<r.order&&t.speed>0))??
      route.runs.find(r=>route.at(r.calls[0].depart).some(t=>t.run.id!==r.id&&t.speed>0))
      ??route.runs.find(r=>route.at(r.calls[0].depart).length>1)
    assert.ok(release)
    for(const hz of rates)for(let index=1;index<route.stops.length-1;index++){
      j.start({mode:'ride',time:busy.calls[index].arrive,direction,index})
      assert.ok(j.alight())
      transfer(j,1/hz)
    }
    for(const hz of rates)for(const speed of speeds){
      const dt=speed/hz
      for(const run of runs)for(let index=0;index<route.stops.length-1;index++){
        ride(j,direction,run,index,dt)
        rides++
      }
      for(const scenario of ['start hold','tunnel hold','station hold','release','early'] as const){
        const samples=scenario==='early'?runs:[scenario==='release'?release:busy]
        for(const run of samples)for(let index=0;index<(scenario==='early'?route.stops.length-1:1);index++){
          try{
            drive(j,direction,run,index,dt,scenario,stats)
            drives++
          }catch(error){
            const previous=failures.get(scenario)
            if(previous)previous.count++
            else failures.set(scenario,{count:1,first:`${run.id} stop ${index} ${hz}Hz ${speed}x ${String(error)}`})
          }
        }
      }
    }
  }
  assert.ok(Number.isFinite(stats.minDelayedSpacing),'no concurrent delayed trains')
  console.log(JSON.stringify({file,mode:railOnly?'rail-only':'station-scene',stations:data.stations.length,obstacles:obstacles.length,weekly,rides,drives,
    ...stats,failures:Object.fromEntries(failures)}))
  if(failures.size)process.exitCode=1
}

// Rail-only previews deliberately omit the station obstacle meshes. They
// can exercise trains before artwork is ready, not certify a playable city.
const railOnly=process.argv[2]==='--rail-only'
const files=process.argv.slice(railOnly?3:2)
assert.ok(files.length,'node qa/metro_service.mjs [--rail-only] <metro.rc> [metro.rc ...]')
for(const file of files){
  try{audit(file)}
  catch(error){console.error(file,error);process.exitCode=1}
}
