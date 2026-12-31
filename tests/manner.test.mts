import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Route,routesFrom,type Point,type Routes} from '../web/core/route.js'
import {Cab} from '../web/travel/drive.js'
import {DutyTable,surfaceRoutes,type DutyRun} from '../web/travel/duties.js'
import {Manners,drivenBy,mannersFrom,timing,type Manner} from '../web/travel/manner.js'
import {Separation,spacing,type Car} from '../web/travel/separation.js'
import {Session,type JourneyGround} from '../web/travel/session.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {Priority} from '../web/travel/signals.js'

// A straight line of nine stops, 400 m apart. A tram leaves every five minutes.
const key='12-0',back='12-1',week='2026-12-07',STOPS=9,LONG=400
const ground=({spawn:(x:number,z:number)=>({x,z,y:0}),surface:(x:number,z:number,y:number)=>({x,y,z,kind:'platform',blocked:false})}) as unknown as JourneyGround
function world(){
  const routes:Routes={},source:{week:string;routes:Record<string,unknown[]>}={week,routes:{}}
  for(const [i,name] of [key,back].entries()){
    routes[name]=new Route(name,{line:'12',length:LONG*STOPS,first:25,last:25+LONG*(STOPS-1),
      points:Array.from({length:LONG*STOPS+1},(_,x):Point=>[i?LONG*STOPS+50-x:x,0,i*400]),speed:Array(LONG*STOPS+1).fill(40),
      stops:Array.from({length:STOPS},(_,n)=>({s:25+LONG*n,side:1 as const,code:name+n}))})
    source.routes[name]=Array.from({length:6},(_,n)=>1000+i*1500+300*n).map(start=>({date:week,trip_id:name+'/'+start,
      arrivals:Array.from({length:STOPS},(_,n)=>start+90*n),departures:Array.from({length:STOPS},(_,n)=>start+90*n)}))
  }
  const table=new DutyTable(routes,source,{[key]:{to:back,reverse:false},[back]:{to:key,reverse:false}})
  return {routes,table,session:()=>new Session(routes,table,ground)}
}
type World=ReturnType<typeof world>
function shelf(saved:unknown=null){
  const box={saved,read:()=>box.saved,write(rides:readonly Manner[]){box.saved=JSON.parse(JSON.stringify(rides))}}
  return box
}
/** Drives like somebody in a hurry who forgets the doors: full power, then the brake at the last moment. */
function roughRide(w:World,hz=30){
  const g=w.session(),box=shelf(),manners=new Manners(box)
  g.start({mode:'drive',key,index:0,time:40000,number:641})
  const cab=g.train
  assert(cab instanceof Cab)
  let stood=0,brakes=false
  for(let i=0,to=1;i<1200*hz&&to<STOPS-1;i++){
    const left=w.routes[key].stops[to].s-cab.s,v=cab.speed
    let input={}
    if(v<.02&&(to===1&&cab.s<26||brakes)&&stood<40){
      if(!cab.open&&!cab.doors)cab.toggleDoors()
      stood+=1/hz
      if(stood>=40){cab.toggleDoors();if(brakes)to++;brakes=false}
    }else if(!cab.open&&!cab.doors){
      brakes||=v*v/2/1.35+v*.8>=left
      if(!g.lastBellTime&&left<60)g.lastBellTime=1
      if(v>1)stood=0
      input=brakes?{brake:Math.min(1,v*v/2/Math.max(left-.5,.2)/1.2)}:{power:1}
    }
    g.advance(1/hz,input)
    manners.update(1/hz,g)
  }
  return box
}
const noted=roughRide(world())
const [manner]=mannersFrom(noted.saved)

/** The player waits at a stop while the first tram comes with this manner. */
function waiting(index=5){
  const w=world(),g=w.session()
  g.start({mode:'walk',key,index,time:1010})
  const run=w.table.runs[key][0][0]
  return {...w,g,run,index}
}

test('a ride is noted from stop to stop and stays small',()=>{
  assert.ok(manner,'nothing was noted')
  assert.equal(manner.key,key)
  assert.equal(manner.number,641)
  const legs=manner.calls.filter(c=>c.way)
  assert.ok(legs.length>=5,legs.length+' legs')
  assert.ok(legs.slice(1).every(c=>c.stand>=38&&c.stand<=50),legs.map(c=>c.stand).join())
  assert.equal(manner.calls.flatMap(c=>c.bells).length,1)
  assert.ok(JSON.stringify(noted.saved).length<4000)
})

test('what is no ride is left out',()=>{
  for(const bad of [null,{},[{}],[{...manner,stock:'sparakoff'}],[{...manner,calls:[{...manner.calls[0],way:'\n'}]}]])assert.deepEqual(mannersFrom(bad),[])
  assert.deepEqual(mannersFrom(JSON.parse(JSON.stringify([manner]))),[manner])
})

test('times stay inside the timetable and the limits of the track',()=>{
  const {table,run}=waiting(),chart=table.charts[key],end=chart.legs.length-1,rough={...manner,calls:manner.calls.map(c=>({...c,late:120}))}
  const t=timing(chart,run,rough,1)
  assert.ok(t.driven.filter(Boolean).length>=4)
  assert.equal(t.depart[end],run.depart[end])
  assert.deepEqual(t.arrive.slice(end+1),run.arrive.slice(end+1))
  for(let i=1;i<=end;i++){
    assert.ok(t.depart[i]>=run.depart[i]-1e-6,'early at '+i)
    assert.ok(t.depart[i]-t.arrive[i]>=14-1e-6,'short stop at '+i)
    assert.ok(t.arrive[i]>=t.depart[i-1]+(t.driven[i-1]??chart.legs[i-1]).minimum-1e-6,'too fast to '+i)
  }
  for(const leg of t.driven)if(leg)assert.ok(Math.max(...leg.v)<=40/3.6)
})

for(const hz of [15,60])test('the same notes give the same ride twice at '+hz+' Hz, rougher than the timetable',()=>{
  const ride=(how?:Manner)=>{
    const {g,run,index}=waiting(),rows:[number,number,number][]=[]
    if(how)assert.ok(drivenBy(g,how,run,0,index))
    let worst=0
    for(let i=0;i<720*hz;i++){
      g.advance(1/hz)
      const t=g.traffic.find(t=>t.uid===(run.vehicle??run.uid))
      if(!t)continue
      rows.push([t.s,t.speed,t.doors])
      worst=Math.min(worst,t.acceleration)
      if(how)assert.equal(t.number,641)
    }
    return {rows,worst}
  }
  const a=ride(manner),b=ride(manner),plain=ride()
  assert.deepEqual(a.rows,b.rows)
  assert.notDeepEqual(a.rows,plain.rows)
  assert.ok(a.worst<-1.12,'brakes at '+a.worst)
  assert.ok(plain.worst>-1.12,'the timetable brakes at '+plain.worst)
})

test('it stops at a red signal and behind a tram on its track',()=>{
  const {g,run,index}=waiting(),head=25+LONG*3-130,uid=run.vehicle??run.uid
  let open=false
  g.signals={update(){},room:(car:{s:number})=>open||car.s>head?Infinity:Math.max(0,head-car.s-2),passed:()=>false} as unknown as Priority
  assert.ok(drivenBy(g,manner,run,0,index))
  const at=()=>g.traffic.find(t=>t.uid===uid)!
  let most=0
  for(let i=0;i<500*30;i++){g.advance(1/30);most=Math.max(most,at().s)}
  assert.ok(most<=head&&most>head-6,'stood at '+most+' for '+head)
  open=true
  const parked=25+LONG*3+200
  g.parked={key,number:650,cab:new Cab(g.routes[key],parked)}
  for(let i=0;i<300*30;i++){g.advance(1/30);most=Math.max(most,at().s)}
  assert.ok(most<=parked-spacing+1e-6&&most>parked-spacing-2,'stood at '+most)
})

test('without notes nothing changes, and it happens once at most',()=>{
  const plain=waiting(),other=waiting(),manners=new Manners(shelf(),()=>0)
  for(let i=0;i<900*10;i++){
    plain.g.advance(.1)
    other.g.advance(.1)
    manners.update(.1,other.g)
    assert.deepEqual(other.g.traffic,plain.g.traffic)
  }
  for(const [luck,times] of [[.9,0],[.1,1]] as const){
    const {g,table}=waiting(),some=new Manners(shelf([manner]),()=>luck),seen=new Set<string>()
    for(let i=0;i<1700*10;i++){
      g.advance(.1)
      some.update(.1,g)
      for(const run of table.runs[key][0])if(run.driven){
        assert.ok(i>=3000,'too early')
        seen.add(run.uid)
      }
    }
    assert.equal(seen.size,times)
    assert.ok(table.runs[key][0].every(run=>!run.driven),'its times stay changed')
  }
})

const folder=new URL('../web/city/',import.meta.url)
if(existsSync(new URL('paths.rc',folder)))test('all over the city such trams keep behind others and obey signals, and their next trips are on time',()=>{
  const rc=(name:string)=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',folder))).toString())
  const data=rc('paths'),routes=surfaceRoutes(routesFrom(data),data.turns),table=new DutyTable(routes,rc('timetable'),data.turns,data.sharing?.meets,data.sharing?.opposed)
  table.sharing=createSharing(data.sharing,routes)
  const signals=existsSync(new URL('signals.rc',folder))?new Priority(rc('signals').movements):undefined,start=2*86400+15*3600
  // Full speed, then a hard brake, and a minute with open doors at every third stop.
  const hurry=(key:string):Manner=>({key,stock:'x54',number:641,calls:routes[key].stops.slice(0,-1).map(({s},stop)=>{
    const way:string[]=[],long=routes[key].stops[stop+1].s-s
    for(let d=0,v=0;d<long&&way.length<2000;){
      v=Math.max(.3,Math.min(v+.6,14,Math.sqrt(2.7*(long-d))))
      way.push(String.fromCharCode(40+Math.round(v*10)))
      d+=v*.5
    }
    return {stop,stand:stop%3?14:60,late:stop===1?60:0,way:way.join(''),bells:[]}
  })})
  const rough:DutyRun[]=[]
  for(const [key,route] of Object.entries(routes)){
    if(route.vehicle==='sm5'||route.far||route.serviceCount<8)continue
    const run=table.runs[key][2].find(r=>r.arrive[0]>start-2*86400+200)
    if(!run||run.arrive[0]>start-2*86400+1500)continue
    Object.assign(run,timing(table.charts[key],run,hurry(key),1))
    table.changed(run)
    rough.push(run)
  }
  assert.ok(rough.length>=8,rough.length+' lines')
  assert.ok(rough.filter(r=>r.driven!.filter(Boolean).length>=3).length>=rough.length/2,'hardly anybody drives differently')
  const q=new Separation(table,start),room=signals&&Object.assign((car:Car,dir=1)=>signals.room(car,dir),{yielding:(car:Car,dir=1)=>signals.room(car,dir)<=2})
  let before=q.at(start,null,null,room),late=0,close=0
  for(let clock=start+.25;clock<start+4500;clock+=.25){
    signals?.update(clock,{mode:'walk',key:'',train:null,traffic:before},[])
    const old=new Map(before.map(t=>[t.uid,t])),now=q.at(clock,null,null,room)
    for(const run of rough){
      const uid=run.vehicle??run.uid,t=now.find(t=>t.uid===uid),o=old.get(uid)
      if(!t||!o||o.key!==t.key)continue
      if(t.run===run){
        assert.ok(!signals?.passed(o,t),t.key+' passed a signal at stop')
        assert.ok(t.speed<=80/3.6)
        if(t.doors)assert.ok(Math.abs(t.s-routes[t.key].stops[t.stop].s)<1e-6,'open doors between stops')
        for(const other of now)if(other!==t&&other.key===t.key&&other.s>=t.s){
          close=Math.max(close,spacing-(other.s-t.s))
        }
      }else if(t.run===run.next&&o.run===run)late=Math.max(late,clock-t.offset-run.arrive.at(-1)!)
    }
    before=now
  }
  assert.ok(close<=1e-6,'came '+close+' m too close')
  assert.ok(late<240,'a next trip began '+late+' s late')
})
