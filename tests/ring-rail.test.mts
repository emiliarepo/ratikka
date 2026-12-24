import {doorCentres,floorAt,lane,sm5} from '../web/vehicles/commuter/interior.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {berth,Route,routesFrom,type Point} from '../web/core/route.js'
import {DutyTable,surfaceRoutes} from '../web/travel/duties.js'
import {isSessionSave,Session} from '../web/travel/session.js'
import {displayService} from '../web/travel/depot.js'
import {Cab} from '../web/travel/drive.js'
import {drive} from '../web/travel/separation.js'
import {RunSection} from '../web/travel/service.js'

const key='I-0'
const route=new Route(key,{vehicle:'sm5',line:'I',first:42,last:3042,length:3084,
  points:Array.from({length:1543},(_,i):Point=>[0,0,-2*i]),speed:Array(1543).fill(120),
  stops:[{s:42,side:-1,code:'H0070'},{s:3042,side:1,code:'H0086'}]})
const routes={[key]:route}
const week='2026-12-14'
const table=new DutyTable(routes,{week,routes:{[key]:[
  {date:week,trip_id:'airport',arrivals:[28800,29040],departures:[28800,29040]}]}},{})

test('Sm5 keeps its platform side, cab interlock and passenger position across saves',()=>{
  const game=new Session(routes,table)
  game.start({mode:'drive',key,time:28786})
  assert.equal(game.stock,'sm5')
  assert(game.train instanceof Cab)
  assert.equal(game.train.toggleDoors(),'opening')
  for(let i=0;i<120;i++)game.advance(1/60,{power:1})
  assert.equal(game.train.doors,1)
  assert.equal(game.train.s,42)
  for(const mode of ['drive','ride'] as const){
    if(mode==='ride')game.start({mode,key,time:28786,view:'aisle'})
    const saved=game.save()
    assert(isSessionSave(saved,routes))
    assert(!isSessionSave({...saved,stock:'x54'},routes))
    const restored=new Session(routes,table)
    restored.start(saved)
    assert.equal(restored.stock,'sm5')
    assert.equal(restored.train.doorSide,-1)
    assert.deepEqual(restored.rider,game.rider)
    const doors=sm5.portals(route,restored.train),train={...restored.train,stop:restored.train.stop??-1}
    assert.equal(doors.length,6)
    for(const door of doors){
      assert.equal(sm5.entrance(route,train,{...door.point(2.4),y:.55})?.d.z,door.z)
      assert.equal(sm5.entrance(route,train,{...door.point(-2.4),y:.55}),null)
    }
  }
})

test('the Sm5 clears a stopped unit with both rates of driver input',()=>{
  for(const hz of [15,60]){
    const cab=new Cab(route,42,{},'sm5')
    for(let i=0;i<35*hz;i++)drive(cab,1/hz,{power:1},[{key,s:300}],undefined,undefined,'sm5')
    assert(cab.s>200&&cab.s<=220)
  }
})

test('a train slows for a bend but not for a kink between surveyed points',()=>{
  // Straight for 1 km, then a bend of 400 m radius, with the line drawn as chords of 30 m.
  const line=(vehicle:'sm5'|undefined,radius:number)=>{
    const corners:[number,number][]=[[0,0]]
    for(let i=0,heading=0;i<100;i++){
      if(i>33)heading+=30/radius
      const [x,z]=corners[i]
      corners.push([x+30*Math.sin(heading),z-30*Math.cos(heading)])
    }
    const points=Array.from({length:1501},(_,i):Point=>{
      const at=Math.min(i*2/30,99.999),j=Math.floor(at),u=at-j,a=corners[j],b=corners[j+1]
      return [a[0]+(b[0]-a[0])*u,0,a[1]+(b[1]-a[1])*u]
    })
    return new RunSection(new Route(key,{vehicle,first:0,last:3000,length:3000,points,speed:Array<number>(1501).fill(120),
      stops:[{s:0,side:1},{s:3000,side:1}]}),0,3000)
  }
  const slowest=(section:RunSection)=>Math.min(...section.v.slice(900,1500))*3.6
  assert(slowest(line('sm5',1200))>118)
  const bend=slowest(line('sm5',400))
  assert(bend>72&&bend<84,String(bend))
  // Trams keep their own rule.
  assert(slowest(line(undefined,1200))<85)
})

test('local city resolves every scheduled Sm5 berth without a crossover',t=>{
  const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync('web/city/'+name+'.rc')).toString())
  if(!existsSync('web/city/paths.rc'))return t.skip('No local city')
  const paths=read('paths')
  assert(paths&&typeof paths==='object'&&'turns' in paths)
  const rails=routesFrom(paths)
  if(!rails[key])return t.skip('No Ring Rail overlay')
  const routes=surfaceRoutes(rails,paths.turns)
  const table=new DutyTable(routes,read('timetable'),paths.turns)
  const keys=rails['I-1']?['I-0','P-0','I-1','P-1']:['I-0','P-0']
  for(const key of keys){
    if(keys.length===2)assert.equal(routes[key].stops.length,26)
    const run=table.next(key,0,28800)[0].run
    for(let i=1;i<run.arrive.length;i++){
      assert(run.depart[i]>=run.trip.departures[i])
      assert(run.arrive[i]>=run.depart[i-1]+table.charts[key].legs[i-1].minimum-.001)
      if(i<run.arrive.length-1)assert(run.depart[i]-run.arrive[i]>=14)
    }
    assert(run.arrive.at(-1)!>=run.trip.arrivals.at(-1)!)
    if(keys.length===2){
      const chart=table.charts[key],r=routes[key]
      // Drive every metre with the shared cab integrator. A conservative
      // speed target exercises docking independently of the timetable.
      const cab=new Cab(r,r.first,{},'sm5')
      for(const [index,stop] of r.stops.entries()){
        let ticks=0
        while(stop.s-cab.s>1||cab.speed>.05){
          const goal=Math.min(12,Math.sqrt(Math.max(0,stop.s-cab.s-1)*1.3))
          const delta=goal-cab.speed
          cab.step(1/120,{power:Math.max(0,delta*1.35),brake:Math.max(0,-delta*1.6)})
          assert(++ticks<110000,key+' stalled before '+stop.name)
        }
        assert(Math.abs(stop.s-cab.s)<1)
        assert.equal(cab.toggleDoors(),'opening')
        assert.equal(cab.stop,index)
        assert.equal(cab.doorSide,stop.side)
        for(let n=0;n<200;n++)cab.step(1/120)
        assert.equal(cab.doors,1)
        assert.equal(cab.toggleDoors(),'closing')
        for(let n=0;n<280;n++)cab.step(1/120)
      }
      for(const hz of [15,60]){
        let previous=r.first
        const seen=new Set<number>()
        for(let frame=0;frame<(run.depart.at(-1)!-run.arrive[0])*hz;frame++){
          const train=chart.sample(run,run.arrive[0]+frame/hz)
          assert(train.s>=previous-.001&&train.s-previous<=45/hz+.001)
          if(train.doors===1){
            assert.equal(train.s,r.stops[train.stop].s)
            assert.equal(train.doorSide,r.stops[train.stop].side)
            seen.add(train.stop)
          }
          previous=train.s
        }
        assert.equal(previous,r.last)
        assert.equal(seen.size,26)
      }
    }
    assert.equal(table.turns[key],undefined)
    assert.equal(displayService(routes[key],run).line,key[0])
    for(const [index,stop] of routes[key].stops.slice(0,-1).entries()){
      const departures=table.nextAt(berth(routes[key],stop),28800,4)
      assert.equal(departures.length,4)
      // Other lines and the variants of this one share the platform.
      assert(departures.some(d=>routes[d.key].line===routes[key].line&&d.index===index),stop.name)
      for(const d of departures){
        const there=routes[d.key],call=there.stops[d.index]
        assert.equal(berth(there,call),berth(routes[key],stop))
        assert.equal(call.side,stop.side)
        const at=routes[key].pose(stop.s)
        assert(there.nearest(at.x,at.z).distance<.3,d.key+' leaves from another track at '+stop.name)
      }
    }
    const session=new Session(routes,table)
    session.start({mode:'ride',key,time:run.start-10})
    assert.equal(session.stock,'sm5')
    // The next train can be the variant of the line that leaves from the platform beside.
    assert.equal(routes[session.key].line,routes[key].line)
    assert.equal(session.train.doorSide,routes[session.key].stops[0].side)
  }
})

test('Sm5 steps, offset aisle and door access stay aligned through all four sections',()=>{
  for(const {z,side} of sm5.doors){
    assert.equal(floorAt(z),.6)
    const p=sm5.aisle(z),v={x:0,z:0}
    for(let i=0;i<60;i++)sm5.stride(p,v,{right:side},1/60)
    assert.equal(p.x,1.27*side)
    for(let i=0;i<120;i++)sm5.stride(p,v,{forward:1},1/60)
    assert(p.z<z-.5)
    assert(Math.abs(p.x-lane)<.11)
  }
  for(const z of [-32,-17.55,0,17.55,32])assert(Math.abs(floorAt(z)-1.12)<.001)
  for(const hz of [15,60]){
    const p=sm5.aisle(33),v={x:0,z:0}
    for(let i=0;i<32*hz;i++){
      sm5.stride(p,v,{forward:1},1/hz)
      assert.equal(p.x,lane)
      assert(sm5.seats.every(s=>Math.abs(p.x-s.x)>.48))
    }
    assert.equal(p.z,-33)
  }
  for(const s of sm5.seats){
    assert(doorCentres.every(z=>Math.abs(s.z-z)>1))
    assert(Math.abs(floorAt(s.z)-floorAt(s.z-.22*s.facing))<.001)
  }
})

test('a passenger steps into an Sm5 from a platform that curves away from its door',()=>{
  const train={s:42,speed:0,doors:1,doorSide:1,stop:0}
  for(const door of sm5.portals(route,train)){
    const at=(out:number)=>{
      const entry=sm5.entrance(route,train,{...door.point(out),y:door.y})
      assert(entry)
      return entry
    }
    const side=door.point(3),near=door.point(2),towards={x:near.x-side.x,z:near.z-side.z},away={x:-towards.x,z:-towards.z}
    // The edge stands 1.8 m from the track on a straight and up to 2 m in a bend.
    for(const out of [1.82,1.92,2.02]){
      assert(sm5.walkingIn(at(out),towards),`${out} m from the track`)
      assert(!sm5.walkingIn(at(out),away))
    }
    // Where a passenger lands after getting off, nobody is drawn back in.
    assert(!sm5.walkingIn(at(2.1),towards))
  }
})

test('opposing trains at Käpylä keep independent H0072 platform times',()=>{
  const journey=(key:string,platform:string,other:string)=>{
    const reverse=key==='P-1'
    const a={s:42,side:-1 as const,code:reverse?'H0072':other,platform}
    const b={s:3042,side:-1 as const,code:reverse?other:'H0072',platform}
    return new Route(key,{vehicle:'sm5',line:key[0],first:42,last:3042,length:3084,
      points:Array.from({length:1543},(_,i):Point=>[0,0,-2*i]),speed:Array(1543).fill(120),stops:[a,b]})
  }
  const trip=(id:string,t:number)=>({date:week,trip_id:id,arrivals:[t,t+240],departures:[t,t+240]})
  const timetable=new DutyTable({'I-0':journey('I-0','3','H0086'),'P-1':journey('P-1','4','H0085')},
    {week,routes:{'I-0':[trip('i',28800)],'P-1':[trip('p',29040)]}},{})
  const inbound=timetable.next('I-0',0,28790)[0].run
  assert.equal(inbound.arrive[1],29040)
  assert.equal(inbound.layover,undefined)
  assert.equal(timetable.next('P-1',0,28790)[0].run.start,29040)
})
