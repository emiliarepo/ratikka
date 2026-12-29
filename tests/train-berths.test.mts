import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,routesFrom,wholeRoutes,type Point,type Routes} from '../web/core/route.js'
import {DutyTable} from '../web/travel/duties.js'
import {crossingDistance,dutyDistance,Separation,spacingTo} from '../web/travel/separation.js'
import {Session} from '../web/travel/session.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {reverse} from '../web/ui/trip/lines.js'
import {signedBerths,terminalPlatforms,terminals,trackSign,type Platform} from '../web/stations/rail/berths.js'
import {timetabled} from '../web/stations/rail/departures.js'
import {onwardTowns} from '../web/stations/rail/live-departures.js'

const date='2026-12-14',count=2001
const straight=(x:number,from:number,step:number,n=count)=>Array.from({length:n},(_,i):Point=>[x,0,from+i*step])
const stop=(name:string,platform:string,s:number,side:1|-1,code='H1')=>({name,platform,s,side,code})
// I leaves from track 3, and I-0b from track 4, which joins 600 m out. K comes in to either and goes on as I.
const paths={version:1,routes:{
  'I-0':{vehicle:'sm5',line:'I',destination:'Lentoasema',length:4000,first:42,last:3900,points:straight(0,0,-2),speed:Array(count).fill(80),
    stops:[stop('Helsinki','3',42,1),stop('Pasila','1',3000,1,'H2'),stop('Malmi','1',3900,1,'H3')]},
  'I-0b':{of:'I-0',length:4000,first:42,last:3900,start:{at:300,points:straight(6,0,-2,300),speed:Array(300).fill(80)},
    stops:[stop('Helsinki','4',42,1),stop('Pasila','1',3000,1,'H2'),stop('Malmi','1',3900,1,'H3')]},
  'K-1':{vehicle:'sm5',line:'K',destination:'Helsinki',passing:true,length:4000,first:42,last:3958,points:straight(0,-4000,2),speed:Array(count).fill(80),
    stops:[{...stop('Kerava','',42,1,''),edge:true},stop('Helsinki','3',3958,-1)]},
  'K-1b':{of:'K-1',length:4000,first:42,last:3958,end:{at:1700,points:straight(6,-598,2,300),speed:Array(300).fill(80)},
    stops:[{...stop('Kerava','',42,1,''),edge:true},stop('Helsinki','4',3958,-1)]}
}}
const row=(trip_id:string,times:number[],more={})=>({date,trip_id,arrivals:times,departures:times,...more})
const service={week:date,routes:{
  'I-0':[row('1',[30000,30240,30600],{ready:300}),row('3',[31200,31440,31560])],
  'I-0b':[row('2',[30600,30840,30960])],
  'K-1':[row('c',[30500,30800],{next:date+'/I-0/3'})],
  'K-1b':[row('b',[29900,30200],{next:date+'/I-0b/2'})]
}}
// Everything within 600 m of the buffers is shared by the way out from 3 and the way in to 4.
const meets=[['I-0','K-1b',0,600,3400,4000]]
const table=(crossed:unknown=[],first=30000)=>{
  const routes=routesFrom(structuredClone(paths)),result=new DutyTable(routes,{week:date,routes:{...service.routes,
    'I-0':[row('1',[first,30240,30600],{ready:300}),service.routes['I-0'][1]]}},{},crossed)
  result.sharing=createSharing({version:1,spans:[]},routes)
  return result
}

test('a route that only stores another track at Helsinki becomes whole, once',()=>{
  const whole=wholeRoutes(paths)
  assert.equal(wholeRoutes(whole),whole)
  const route=routesFrom(paths)['I-0b']
  assert.equal(route.points.length,count)
  assert.deepEqual([route.pose(100).x,route.pose(1000).x,route.pose(1000).z],[6,0,-1000])
  assert.deepEqual(route.common,{from:600,to:4000,shift:0})
})

test('lists and platforms see one line, and the platform at Helsinki only its own trains',()=>{
  const t=table(),ids=(rows:{run:{trip:{trip_id:string}}}[])=>rows.map(d=>d.run.trip.trip_id)
  for(const key of ['I-0','I-0b']){
    assert.deepEqual(ids(t.next(key,0,29000)),['1','2','3'])
    assert.deepEqual(ids(t.next(key,1,29000)),['1','2','3'])
  }
  assert.deepEqual(ids(t.nextAt('H1/4',29000,1)),['2'])
  assert.deepEqual(ids(t.nextAt('H1/3',29000,2)),['1','3'])
  assert.deepEqual(ids(t.nextAt('H2/1',29000)),['1','2','3'])
  assert.equal(t.ride('I-0',0,30300).key,'I-0b')
})

test('one train stays at the platform between its two runs',()=>{
  const t=table(),at=(time:number)=>t.at(time).find(e=>e.run.vehicle===date+'/K-1b/b')
  const before=at(30199),after=at(30300)
  assert.equal(before?.key,'K-1b')
  assert.equal(after?.key,'I-0b')
  assert.equal(after?.doors,1)
  assert.equal(after?.flip,true)
  const p=t.routes['K-1b'].pose(3958),q=t.routes['I-0b'].pose(42)
  assert(Math.hypot(p.x-q.x,p.z-q.z)<.01)
  // The first train of the day comes five minutes early.
  assert.equal(t.at(29710).filter(e=>e.key==='I-0').length,1)
  assert.equal(t.at(29690).filter(e=>e.key==='I-0').length,0)
})

test('a train waits until one that comes in over its way is past',()=>{
  const [free,held]=[[],meets].map(m=>table(m,30160).byId.get(date+'/I-0/1'))
  assert(free)
  assert.equal(free.start,30160)
  assert(held&&held.start>30200&&held.start<30240,String(held?.start))
  // The time comes back at the stops where it stood longer.
  assert.equal(held.arrive[0],29860)
  assert.equal(held.arrive[2],free.arrive[2])
})

test('routes share track wherever the ones they come from do, and only there',()=>{
  const {sharing}=table()
  assert.equal(sharing?.map('I-0','I-0b',300),null)
  assert.equal(sharing?.map('I-0','I-0b',1500),1500)
  assert.equal(sharing?.map('I-0b','I-0b',1500),1500)
})

test('a train stops outside when another one stays in its berth',()=>{
  const t=table(),time=30700,own={key:'I-0',s:42,speed:0},traffic=new Separation(t,time)
  for(let now=time;now<31100;now+=.5)traffic.at(now,own,date+'/I-0/3')
  const waiting=traffic.at(31100,own,date+'/I-0/3').find(e=>e.key==='K-1')
  assert(waiting)
  assert(Math.abs(t.routes['K-1'].last-waiting.s-80)<1,String(waiting.s))
  assert.equal(waiting.speed,0)
})

test('a trip ends at Helsinki when the train goes on without passengers',()=>{
  const routes=routesFrom({...paths,routes:{...paths.routes,
    'P-1':{...paths.routes['K-1'],line:'P',passing:undefined,stops:[stop('Malmi','2',42,1,'H4'),stop('Helsinki','3',3958,-1)]},
    'K-0':{...paths.routes['I-0'],line:'K',passing:true}}})
  const t=new DutyTable(routes,{week:date,routes:{...service.routes,
    'P-1':[row('p',[40000,40300],{next:date+'/K-0/k'})],'K-0':[row('k',[40800,41040,41160])]}},{})
  const game=new Session(routes,t)
  game.start({mode:'ride',key:'P-1',time:39990})
  while(game.clock<40500)game.advance(.1)
  assert.equal(game.key,'P-1')
  assert(game.atEnd)
  assert.equal(game.train.doors,1)
})

test('the way back is the other letter on the Ring Rail and the same letter elsewhere',()=>{
  const rows=[['I-0','I','Helsinki','Helsinki'],['P-0','P','Helsinki','Helsinki'],['A-0','A','Helsinki','Leppävaara'],['A-1','A','Leppävaara','Helsinki']]
    .map(([key,line,from,destination])=>({key,line,destination,ride:true,vehicle:'sm5' as const,stops:[{code:'x',name:from}]}))
  assert.deepEqual(rows.map(r=>reverse(rows,r)?.key),['P-0','I-0','A-1','A-0'])
})

test('a train goes on past the map in the same direction, and riders get off before that',()=>{
  const line={vehicle:'sm5',line:'U',destination:'Kirkkonummi'},step=2
  const part=(from:number,n:number,stops:object[],more={})=>({...line,length:(n-1)*step,first:42,last:(n-1)*step-42,
    points:straight(0,-from,-step,n),speed:Array(n).fill(80),stops,...more})
  const routes=routesFrom({version:1,routes:{
    'U-0':part(0,1001,[stop('Helsinki','14',42,1),stop('Kauklahti','1',1958,1,'H9')]),
    'U-0x':part(1916,501,[stop('Kauklahti','1',42,1,'H9'),{...stop('Masala','',958,1,''),edge:true}],{passing:true})
  }})
  const t=new DutyTable(routes,{week:date,routes:{
    'U-0':[row('1',[30000,30180],{next:date+'/U-0x/1',through:true})],
    'U-0x':[row('1',[30200,30300])]
  }},{})
  const [run]=t.runs['U-0'][0],[onward]=t.runs['U-0x'][0]
  assert.equal(run.next,onward)
  assert.equal(run.ends,true)
  assert(!run.reverses)
  // No longer than at any station, and nobody can wait for the rest of the way.
  assert(onward.start-run.arrive[1]<=30)
  assert.equal(t.at(onward.start-5).length,1)
  assert.equal(t.at(onward.start+30)[0].key,'U-0x')
  const at=(time:number)=>{const [e]=t.at(time);return t.routes[e.key].pose(e.s).z}
  assert(Math.abs(at(onward.start-1)-at(onward.start+.5))<1)
  assert.deepEqual(t.nextAt('H9/1',29000),[])
})

test('a train does not start where one that goes the other way stands at the same platform',()=>{
  const track=(from:number,dir:number)=>({vehicle:'sm5',length:4000,first:42,last:3958,points:straight(0,from,2*dir),speed:Array(count).fill(80)})
  const routes=routesFrom({version:1,routes:{
    'A-1':{...track(-4000,1),line:'A',destination:'Helsinki',stops:[stop('Leppävaara','4',42,1),stop('Helsinki','16',3958,1)]},
    'L-0':{...track(-1000,-1),line:'L',destination:'Kauklahti',
      stops:[stop('Huopalahti','4',42,1),stop('Leppävaara','4',2958,1),stop('Kilo','3',3958,1)]}
  }})
  const table=new DutyTable(routes,{week:date,routes:{'A-1':[row('a',[30000,30300])],'L-0':[]}},{},[['A-1','L-0',0,600,2400,3000]])
  for(const run of table.byId.values())run.live=true
  const trains=new Separation(table,29000),appears=table.runs['A-1'][0][0].arrive[0]
  trains.at(appears-2,null,null)
  const seen=(s:number)=>trains.at(trains.time+1,{key:'L-0',s,uid:'own',speed:0},null).some(e=>e.key==='A-1')
  assert.deepEqual([2958,2958,2958,3200].map(seen),[false,false,false,true])
})

test('starting on a through track takes over a waiting train facing the other way only on that track',()=>{
  for(const x of [0,5]){
    const track=(x:number,from:number,dir:number)=>({vehicle:'sm5',length:4000,first:42,last:3958,points:straight(x,from,2*dir),speed:Array(count).fill(80)})
    const routes=routesFrom({version:1,routes:{
      'A-1':{...track(x,-4000,1),line:'A',stops:[stop('Leppävaara','3-4',42,1,'E1060'),stop('Helsinki','16',3958,1)]},
      'L-0':{...track(0,-1000,-1),line:'L',stops:[
        stop('Huopalahti','4',42,1),stop('Leppävaara','4',2944,-1,'E1059'),stop('Kilo','3',3958,1)]}
    }})
    const table=new DutyTable(routes,{week:date,routes:{'A-1':[row('a',[30000,30300])],'L-0':[]}},{})
    const game=new Session(routes,table),time=table.runs['A-1'][0][0].arrive[0]+1
    const [waiting]=table.at(time)
    assert.equal(waiting.key,'A-1')
    game.start({mode:'drive',key:'L-0',time,index:1})
    game.advance(1/15,{})
    assert.equal(game.displaced,x===0?waiting.uid:null)
    assert.equal(game.traffic.some(e=>e.uid===waiting.uid),x!==0)
  }
})

test('a train that turns on the way waits for one that calls there over the same switches',()=>{
  const track=(from:number,dir:number)=>({vehicle:'sm5',length:4000,first:42,last:3958,points:straight(dir<0?0:6,from,2*dir),speed:Array(count).fill(80)})
  const routes=routesFrom({version:1,routes:{
    'A-1':{...track(-4000,1),line:'A',destination:'Helsinki',stops:[stop('Leppävaara','3',42,1),stop('Helsinki','16',3958,1)]},
    'L-0':{...track(-1000,-1),line:'L',destination:'Kauklahti',
      stops:[stop('Huopalahti','4',42,1),stop('Leppävaara','4',3000,1),stop('Kilo','3',3958,1)]}
  }})
  const service=(arrives:number)=>({week:date,routes:{'A-1':[row('a',[30000,30300])],
    'L-0':[row('l',[arrives-170,arrives,arrives+200])]}})
  const start=(meets:unknown,arrives=30060)=>new DutyTable(routes,service(arrives),{},meets).runs['A-1'][0][0].start
  const crossing=[['A-1','L-0',200,260,2740,2800]]
  assert.equal(start([]),30000)
  const late=start(crossing)-30000
  assert(late>5&&late<60,`${late} s`)
  // A train that already stands at the platform is out of the way.
  assert.equal(start(crossing,29950),30000)
})

// I leaves from one track and K comes in to the next one. Their ways cross 300 to 360 m from the buffers.
const swap=(from:number,to:number)=>(z:number)=>from+(to-from)*Math.min(1,Math.max(0,(-z-300)/60))
const crossed=(leaves:number,meets:unknown)=>{
  const way=(x:(z:number)=>number,from:number,step:number)=>straight(0,from,step).map(([,y,z]):Point=>[x(z),y,z])
  const line={vehicle:'sm5',length:4000,first:42,last:3958,speed:Array(count).fill(60)}
  const routes=routesFrom({version:1,routes:{
    'I-0':{...line,line:'I',destination:'Malmi',points:way(swap(0,12),0,-2),stops:[stop('Helsinki','3',42,1),stop('Malmi','1',3958,1,'H3')]},
    'K-1':{...line,line:'K',destination:'Helsinki',points:way(swap(12,0),-4000,2),stops:[stop('Malmi','2',42,1,'H4'),stop('Helsinki','4',3958,1)]}
  }})
  const table=new DutyTable(routes,{week:date,routes:{'I-0':[row('i',[29900,30200])],'K-1':[row('k',[29800,30100])]}},{},meets)
  table.sharing=createSharing({version:1,spans:[]},routes)
  const game=new Session(routes,table)
  game.start({mode:'drive',key:'I-0',time:30030})
  let near=Infinity,arrived=0
  const ends=(key:string,s:number)=>[-38,-19,0,19,38].map(d=>routes[key].pose(s+d))
  for(let t=0;t<240;t+=1/15){
    game.advance(1/15,t<leaves?{brake:1}:{power:1})
    const k=game.traffic.find(e=>e.key==='K-1')
    if(!k)continue
    for(const p of ends('I-0',game.train.s))for(const q of ends('K-1',k.s))near=Math.min(near,Math.hypot(p.x-q.x,p.z-q.z))
    if(k.stop===1)arrived=30030+t
  }
  return {near,arrived,left:game.train.s}
}

test('a player who leaves Helsinki late and a train that comes in keep clear of each other in the switches',()=>{
  const meets=[['I-0','K-1',300,360,3640,3700]]
  const times=Array.from({length:14},(_,i)=>i*4)
  assert(times.some(leaves=>crossed(leaves,[]).near<3))
  for(const leaves of times){
    const {near,arrived,left}=crossed(leaves,meets)
    assert(near>4,`${near} m apart after ${leaves} s`)
    // Both get where they are going.
    assert(arrived>0&&left>1500)
  }
})

// A long-distance train that leaves late, and one that comes in over the same track north of Pasila.
test('late trains that run towards each other on one track wait for each other well before the switches',()=>{
  const line={vehicle:'sm5',far:true,passing:true,length:8000,first:42,last:7958,speed:Array<number>(4001).fill(120)}
  const aside=(z:number)=>12*Math.min(1,Math.max(0,Math.abs(z+4000)-200)/60)
  const way=(x:(z:number)=>number,from:number,step:number)=>straight(0,from,step,4001).map(([,y,z]):Point=>[x(z),y,z])
  const routes=routesFrom({version:1,routes:{
    'M62-0':{...line,line:'P',points:way(()=>0,0,-2),stops:[stop('Helsinki','6',42,1),stop('Tikkurila','2',7958,1)]},
    'N51-1':{...line,line:'IC',points:way(aside,-8000,2),stops:[stop('Tikkurila','1',42,1),stop('Helsinki','10',7958,1)]}
  }})
  const opposed=[['N51-1','M62-0',3780,4220,3780,4220]]
  for(let late=0;late<=200;late+=20)for(const rows of [opposed,[]]){
    const table=new DutyTable(routes,{week:date,routes:{'M62-0':[row('m',[30000,30400])],'N51-1':[row('n',[30000,30400])]}},{},[],rows)
    table.sharing=createSharing({version:1,spans:[]},routes)
    const [out]=table.runs['M62-0'][0],[into]=table.runs['N51-1'][0]
    into.arrive=into.arrive.map(t=>t+late)
    into.depart=into.depart.map(t=>t+late)
    into.live=out.live=true
    table.changed(into)
    const trains=new Separation(table,29990),ends=(key:string,s:number)=>Array.from({length:30},(_,i)=>routes[key].pose(s+(i-14.5)*5))
    let near=Infinity
    const there=new Set<string>()
    for(let t=29990;t<31000;t+=.5){
      const on=trains.at(t,null,null),[a,b]=['M62-0','N51-1'].map(key=>on.find(e=>e.key===key))
      for(const e of on)if(e.stop===1)there.add(e.key)
      if(a&&b)for(const p of ends('M62-0',a.s))for(const q of ends('N51-1',b.s))near=Math.min(near,Math.hypot(p.x-q.x,p.z-q.z))
    }
    if(!rows.length){
      if(!late)assert.ok(near<3)
      continue
    }
    assert.ok(near>3.3,`${near} m apart when ${late} s late`)
    assert.equal(there.size,2)
  }
})

// The last 300 m to track 4 at Helsinki, over different switches: K straight, and R from the side.
for(const leaves of [true,false])test('a player waits for a late train on their track at Helsinki and then gets there, when it '+(leaves?'leaves again':'goes to the depot'),()=>{
  const line={vehicle:'sm5',length:4000,first:42,last:3958,speed:Array<number>(count).fill(80)}
  const aside=(z:number)=>12*Math.min(1,Math.max(0,(-z-300)/60))
  const routes=routesFrom({version:1,routes:{
    'R-1':{...line,line:'R',destination:'Helsinki',points:straight(0,-4000,2).map(([,y,z]):Point=>[aside(z),y,z]),stops:[stop('Malmi','1',42,1,'H4'),stop('Helsinki','4',3958,1)]},
    'K-1':{...line,line:'K',destination:'Helsinki',points:straight(0,-4000,2),stops:[stop('Malmi','2',42,1,'H5'),stop('Helsinki','4',3958,1)]},
    'K-0':{...line,line:'K',destination:'Malmi',points:straight(0,0,-2),stops:[stop('Helsinki','4',42,1),stop('Malmi','2',3958,1,'H5')]}
  }})
  const table=new DutyTable(routes,{week:date,routes:{'R-1':[row('r',[30000,30300])],
    'K-1':[row('k',[29600,29900],leaves?{next:date+'/K-0/l'}:{stay:120})],'K-0':leaves?[row('l',[30020,30320])]:[]}},{},[['K-0','R-1',0,360,3640,4000]])
  table.sharing=createSharing({version:1,spans:[{owner:'R-1',other:'K-1',knots:[[3700,3700],[4000,4000]]}]},routes)
  // The train that should be gone by now is so late that it stands there when the player comes.
  const by=150
  const [late]=table.runs['K-1'][0],[next]=table.runs['K-0'][0]
  for(const run of next?[late,next]:[late]){
    run.arrive=run.arrive.map(t=>t+by)
    run.depart=run.depart.map(t=>t+by)
    run.live=true
    table.changed(run)
  }
  const game=new Session(routes,table)
  game.start({mode:'drive',key:'R-1',time:29990})
  const ends=(key:string,s:number)=>[-39,-20,0,20,39].map(d=>routes[key].pose(s+d))
  let near=Infinity,held=0
  for(let t=0;t<1200&&game.train.s<3940;t+=1/15){
    game.advance(1/15,{power:game.train.s<3700?1:.2})
    if(game.train.s>3000&&Math.abs(game.train.speed)<.01)held+=1/15
    for(const e of game.traffic)if(e.key!=='R-1')
      for(const p of ends('R-1',game.train.s))for(const q of ends(e.key,e.s))near=Math.min(near,Math.hypot(p.x-q.x,p.z-q.z))
  }
  assert.ok(held>10,`waited ${held} s`)
  assert.ok(near>4,`${near} m apart`)
  assert.ok(game.train.s>=3940,`stands at ${game.train.s} m`)
})

test('a train waits before the point where two lines part until the other one is clear of it',()=>{
  // P goes on straight and A turns away slowly, so there is room for both only 60 m on.
  const line=(key:string,x:(z:number)=>number)=>new Route(key,{length:3000,first:42,last:2958,line:key[0],vehicle:'sm5',
    points:straight(0,0,2,1501).map(([,y,z]):Point=>[x(z),y,z]),speed:Array<number>(1501).fill(80),stops:[]})
  const routes:Routes={'P-0':line('P-0',()=>0),'A-0':line('A-0',z=>Math.max(0,z-1000)*3.4/60)}
  const sharing=createSharing({version:1,spans:[{owner:'P-0',other:'A-0',knots:[[0,0],[1000,1000]]}]},routes)
  const table={routes,sharing},room=(s:number,ahead:number)=>{
    const a={key:'P-0',s,speed:9},b={key:'A-0',s:ahead,speed:0}
    return dutyDistance(table,a,b)-spacingTo(routes,a,b)
  }
  // It may close up to the train that stands there, but not run into its side.
  for(const ahead of [1010,1050,1090])for(const s of [900,ahead-80])assert.ok(Math.abs(s+room(s,ahead)-(ahead-80))<1,`${s} ${ahead}`)
  assert.equal(room(900,1145),Infinity)
  // Two that are both past it go on.
  assert.equal(room(1070,1100),Infinity)
})

test('a train whose platform is taken waits outside the switches that the other one needs to leave',()=>{
  const line=(key:string,more:object)=>new Route(key,{length:3000,first:42,last:2958,line:key[0],vehicle:'sm5',
    points:straight(0,0,2,1501),speed:Array<number>(1501).fill(80),stops:[stop('Malmi','1',42,1,'H4'),stop('Helsinki','4',2958,1)],...more})
  const out={points:straight(0,3000,-2,1501),stops:[stop('Helsinki','4',42,1),stop('Malmi','2',2958,1,'H5')]}
  const routes:Routes={'K-1':line('K-1',{}),'P-1':line('P-1',{}),'K-0':line('K-0',out)}
  // The way out and the way in use one track for the last 500 m.
  const table=new DutyTable(routes,{week:date,routes:{'K-1':[],'P-1':[],'K-0':[row('k',[30000,30300])]}},{},
    [['K-0','K-1',0,500,2500,3000],['K-0','P-1',0,500,2500,3000]])
  const standing={key:'K-1',s:2958,run:{live:true}}
  for(const key of ['P-1','K-1']){
    const s=2000,room=dutyDistance(table,{key,s},standing)-spacingTo(routes,{key,s},standing)
    assert.ok(s+room+54<=2490&&s+room+54>2470,`${key} stops at ${s+room}`)
  }
  // One that is already past them comes as near as it can.
  assert.equal(dutyDistance(table,{key:'P-1',s:2700},standing),258)
  // A train from the depot does not appear before one that is in the switches.
  const trains=new Separation(table,29000)
  const seen=(own?:{key:string,s:number})=>{
    const at=trains.at(trains.time+1,own&&{...own,uid:'own',speed:5},null)
    return at.some(e=>e.key==='K-0')
  }
  const appears=table.runs['K-0'][0][0].arrive[0]
  trains.at(appears-2,null,null)
  assert.equal(seen({key:'P-1',s:2700}),false)
  assert.equal(seen({key:'P-1',s:2700}),false)
  assert.equal(seen({key:'P-1',s:2750}),false)
  assert.equal(seen(),true)
})

test('two trains at real times check the switches, and two at stored times need not',()=>{
  const t=table(meets),out={key:'I-0',s:200,speed:9},into={key:'K-1b',s:3000,speed:9}
  assert.equal(crossingDistance(t,into,out),Infinity)
  assert.ok(crossingDistance(t,into,{...out,run:{live:true}})<500)
})

test('trains keep apart by their own lengths',()=>{
  const track=(line:string)=>({vehicle:'sm5',line,length:4000,first:42,last:3958,points:straight(0,0,2),speed:Array(count).fill(80)})
  const line={stops:[stop('Helsinki','1',42,1),stop('Pasila','1',3958,1,'H2')]}
  const routes=routesFrom({version:1,routes:{'I-0':{...track('I'),...line},'R-0':{...track('R'),...line},'2-0':{...track('2'),...line,vehicle:undefined}}})
  const car=(key:string,stock?:string)=>({key,s:0,...(stock?{run:{stock}}:{})})
  const gap=(a:ReturnType<typeof car>,b=a)=>Math.round(spacingTo(routes,a,b)*10)/10
  const sm5=car('I-0'),sm7=car('R-0','sm7'),sm4=car('R-0','sm4')
  // Two of the same type, then one of each, and two trams.
  assert.deepEqual([gap(sm5),gap(sm7),gap(sm4)],[80,111.2,59.2])
  assert.deepEqual([gap(sm5,sm7),gap(sm7,sm5),gap(sm4,sm7),gap(sm7,sm4)],[95.6,95.6,85.2,85.2])
  assert.equal(gap(car('2-0')),39)
})

test('signs show every train from their track, with the name and town of a long-distance train',()=>{
  const far=(more:object)=>({vehicle:'sm5',line:'IC',far:true,passing:true,length:4000,first:42,last:3900,speed:Array<number>(count).fill(80),...more})
  const all={...paths,routes:{...paths.routes,
    'N-0':far({destination:'Oulu',destinationSV:'Uleåborg',points:straight(20,0,-2),stops:[stop('Helsinki','8',42,1),stop('Pasila','3',3000,1,'H2'),{...stop('Oulu','',3900,1,''),edge:true}]}),
    'N-1':far({destination:'Helsinki',destinationSV:'Helsingfors',points:straight(30,-4000,2),stops:[{...stop('Oulu','',42,1,''),edge:true},stop('Pasila','5',1000,1,'H2'),stop('Helsinki','9',3900,1)]}),
    'R-0':{vehicle:'sm5',line:'R',destination:'Riihimäki',passing:true,length:4000,first:42,last:3900,points:straight(20,0,-2),speed:Array<number>(count).fill(80),
      stops:[stop('Helsinki','8',42,1),stop('Pasila','3-4',3000,1,'H2'),{...stop('Kerava','',3900,1,''),edge:true}]}}}
  const routes=routesFrom(structuredClone(all)),away={name:'IC 47',town:['Vaasa','Vasa']}
  const table=new DutyTable(routes,{week:date,routes:{...service.routes,
    'N-0':[row('n',[30000,30300,30600],away)],'N-1':[row('s',[30000,30300,30600],{name:'IC 48',town:['Vaasa','Vasa']})],
    'R-0':[row('r',[30100,30200,30600])]}},{},[])
  const shown=(name:string,track:string,platforms:readonly Platform[])=>{
    const platform=platforms.find(p=>p.name===name&&p.track===track)
    assert.ok(platform)
    return timetabled(table)(platform,29000,3).filter(d=>d.scheduled<86400).map(({line,to:[fi]})=>line+' '+fi)
  }
  const berths=signedBerths(all),terminal=terminalPlatforms(routes)
  assert.deepEqual(berths.filter(b=>b.name==='Pasila').map(b=>b.track).sort(),['1','3','5'])
  assert.deepEqual(shown('Pasila','3',berths),['R Riihimäki','IC 47 Vaasa'])
  assert.deepEqual(shown('Pasila','5',berths),['IC 48 Helsinki'])
  assert.deepEqual(shown('Helsinki','8',terminal),['IC 47 Vaasa','R Riihimäki'])
  // No track lists the same train twice.
  assert.deepEqual(shown('Pasila','1',berths),['I Helsinki','I Helsinki','I Helsinki'])
  assert.deepEqual(shown('Helsinki','4',terminal),['I Lentoasema'])
  // A city without long-distance trains keeps its signs.
  assert.deepEqual(signedBerths(paths).map(b=>b.name),['Pasila','Malmi'])
  assert.deepEqual(onwardTowns(table).get('IC 47'),['Vaasa','Vasa'])
})

test('every coast line platform has a sign with the number of its own track',()=>{
  const line=(line:string,x:number,step:1|-1,more={})=>({vehicle:'sm5',line,length:4000,first:42,last:3958,speed:Array<number>(count).fill(80),
    points:straight(0,0,step*2).map(([,y,z]):Point=>[-z,y,x]),...more})
  const named=(name:string,platform:string,s:number)=>stop(name,platform,s,1)
  // North to south at Kauklahti: track 1, then 2 and 3, which are both called "2-3".
  const all={version:1,routes:{
    'U-0':line('U',0,-1,{destination:'Kirkkonummi',stops:[named('Helsinki','14',42),named('Leppävaara','1',2000),named('Kauklahti','1',3958)]}),
    'U-0x':line('U',0,-1,{destination:'Kirkkonummi',passing:true,points:straight(0,0,-2).map(([,y,z]):Point=>[3916-z,y,0]),
      stops:[named('Kauklahti','1',42),{...named('Masala','',3958),edge:true}]}),
    'U-1':line('U',5,1,{destination:'Helsinki',stops:[named('Kauklahti','2-3',42),named('Leppävaara','2',2000),named('Helsinki','14',3958)]}),
    'E-1':line('E',16,1,{destination:'Helsinki',stops:[named('Kauklahti','2-3',42),named('Leppävaara','2',2000),named('Helsinki','14',3958)]}),
    'A-0':line('A',30,-1,{destination:'Leppävaara',stops:[named('Helsinki','17',42),named('Mäkkylä','4',1000),named('Leppävaara','3-4',2000)]}),
    'A-1':line('A',30,-1,{destination:'Helsinki',stops:[named('Leppävaara','3-4',2000),named('Helsinki','17',3958)]}),
    'L-0':line('L',30,-1,{destination:'Kirkkonummi',stops:[named('Helsinki','17',42),named('Leppävaara','4',2010),named('Kauklahti','1',3958)]}),
    // A tram stop is no platform, and a line that only passes needs no sign of its own.
    '13-0':line('13',50,-1,{vehicle:undefined,stops:[named('Pasilan asema','34',42),named('Leppävaaran asema','21',2000),named('Kulosaari','1',3958)]}),
    'K-0':line('K',60,-1,{passing:true,stops:[named('Helsinki','2',42),named('Käpylä','3',2000),{...named('Kerava','',3958),edge:true}]})
  }}
  const before=structuredClone(all),signs=signedBerths(all),of=(name:string)=>signs.filter(b=>b.name===name).map(b=>[b.track,b.calls.map(c=>c.key+' '+c.to[0]).join(),b.whole]).sort()
  assert.deepEqual([...new Set(signs.map(b=>b.name))].sort(),['Kauklahti','Leppävaara','Mäkkylä'])
  // Trains go on from track 1, although the line ends there for riders.
  assert.deepEqual(of('Kauklahti'),[['1','U-0x Kirkkonummi',true],['2','U-1 Helsinki',true],['3','E-1 Helsinki',true]])
  assert.deepEqual(of('Mäkkylä'),[['4','A-0 Leppävaara',true]])
  assert.deepEqual(of('Leppävaara').map(b=>b[0]).sort(),['1','2','2','4'])
  // Two stopping places on one track each show the trains of both, their own first.
  const second=signs.filter(b=>b.name==='Leppävaara'&&b.track==='2')
  assert.deepEqual(second.map(b=>b.calls.map(c=>c.key)),[['U-1','E-1'],['E-1','U-1']])
  assert.deepEqual(all,before)
})

test('a commuter train stopping farther along the same edge uses the long-distance track number',()=>{
  const line=(name:string,x:number,track:string,s:number,side:1|-1)=>({
    vehicle:'sm5',line:name,length:4000,passing:true,far:name==='IC',points:straight(x,0,-2),
    stops:[stop('Helsinki','1',42,1),stop('Tikkurila',track,s,side),stop('Kerava','1',3958,1)]})
  const routes={'R-0':line('R',0,'4',2000,-1),'N33-0':line('IC',.1,'3',2035,-1)}
  const signs=()=>signedBerths({routes}).filter(b=>b.name==='Tikkurila')
  assert.deepEqual(signs().map(b=>[b.track,b.calls.map(c=>c.line)]),[['3',['IC','R']],['3',['R','IC']]])
  assert.equal(signs()[1].liveTrack,'4')
  assert.equal(routes['R-0'].stops[1].platform,'4')
  // On the adjacent line, or at the other platform face, the original numbers must stand.
  for(const [x,side] of [[5,-1],[0,1]] as const){
    routes['R-0']=line('R',x,'4',2000,side)
    assert.deepEqual(signs().map(b=>b.track),['3','4'])
  }
})

test('lines that share a platform share its sign, and the train that stands there is the one to board',()=>{
  const line=(line:string,more={})=>({vehicle:'sm5',line,length:4000,first:42,last:3958,points:straight(0,0,-2),speed:Array<number>(count).fill(80),...more})
  const calls=(ends:string)=>[stop('Helsinki','3',42,1),stop('Ilmala','4',2000,1,'H7'),stop(ends,'1',3958,1,'H8')]
  const ring={'P-0':line('P',{destination:'Lentoasema',stops:calls('Lentoasema')})}
  const all={version:1,routes:{...ring,'A-0':line('A',{destination:'Leppävaara',stops:calls('Leppävaara')}),
    'K-0':line('K',{destination:'Kerava',passing:true,stops:calls('Kerava')})}}
  const routes=routesFrom(structuredClone(all)),table=new DutyTable(routes,{week:date,routes:{
    'P-0':[row('p',[30000,30200,30400])],'A-0':[row('a',[30300,30500,30700])],'K-0':[row('k',[30600,30800,31000])]}},{},[])
  const ilmala=(paths:unknown)=>signedBerths(paths).filter(b=>b.name==='Ilmala')
  const [sign,...rest]=ilmala(all)
  assert.equal(rest.length,0)
  assert.deepEqual(timetabled(table)(sign,29000,3).filter(d=>d.scheduled<86400).map(d=>d.line+' '+d.to[0]),['P Lentoasema','A Leppävaara'])
  assert.deepEqual(Object.keys(sign.marks),['P-0','A-0'])
  assert.equal(sign.whole,true)
  // With I and P alone the platform is as before: one line, whatever passes.
  for(const routes of [ring,{...ring,'K-0':all.routes['K-0']}]){
    const [own]=ilmala({version:1,routes})
    assert.deepEqual([own.calls.map(c=>c.line),Object.keys(own.marks),own.whole],[['P'],['P-0'],undefined])
  }

  const game=new Session(routes,table),{x,y,z}=routes['P-0'].pose(2000,2.9),floor=y+.55
  game.ground={surface:()=>({y:floor,kind:'platform'}),spawn:(x:number,z:number)=>({x,y:floor,z})} as unknown as typeof game.ground
  // Whichever line somebody came for, they get the train that is there.
  for(const key of ['P-0','A-0'])for(const [time,there] of [[29900,'P-0'],[30300,'A-0']] as const){
    game.start({mode:'walk',view:'walk',key,index:1,time,point:{x,y:floor,z,bearing:0,pitch:0}})
    assert.ok(game.wait())
    for(let i=0;i<60&&!game.boardable();i++)game.advance(.5)
    assert.equal(game.boardable()?.key,there)
    assert.ok(game.board())
    assert.deepEqual([game.key,game.route.line,game.route.destination],[there,routes[there].line,routes[there].destination])
  }
})

test('a train waits outside for one that came in late over other switches',()=>{
  const line=(key:string,x:number)=>new Route(key,{length:3000,first:100,last:2900,line:'IC',vehicle:'sm5',far:true,
    points:Array.from({length:1501},(_,i):Point=>[Math.max(0,x-i/10),0,i*2]),speed:Array<number>(1501).fill(80),
    stops:[{s:100,side:1,name:'Oulu',edge:true},{s:2900,side:1,name:'Helsinki',platform:'10'}]})
  const routes:Routes={a:line('a',60),b:line('b',90)},run={trip:{length:178}}
  const d=dutyDistance({routes},{key:'a',s:2000,run},{key:'b',s:2900,run})
  assert.equal(d,900)
  assert.equal(dutyDistance({routes},{key:'b',s:2900,run},{key:'a',s:2000,run}),Infinity)
  assert.equal(dutyDistance({routes},{key:'a',s:2000,run},{key:'b',s:2500,run}),Infinity)
})

test('two tracks with one platform name are two tracks',()=>{
  const line=(key:string,x:number,inward:boolean)=>new Route(key,{length:3000,first:100,last:2900,line:'E',vehicle:'sm5',
    points:Array.from({length:1501},(_,i):Point=>[x,0,i*2]),speed:Array<number>(1501).fill(80),
    stops:[{s:100,side:1,name:inward?'Masala':'Kauklahti',platform:'2-3'},{s:2900,side:1,name:inward?'Kauklahti':'Helsinki',platform:'2-3'}]})
  const routes:Routes={into:line('into',0,true),beside:line('beside',11,false),same:line('same',0,false)}
  const train={key:'into',s:1000}
  assert.equal(dutyDistance({routes},train,{key:'beside',s:100}),Infinity)
  assert.equal(dutyDistance({routes},train,{key:'same',s:100}),1900)
})

test('passengers at Helsinki use the track that their train uses',()=>{
  const whole=wholeRoutes(paths)
  assert(whole&&typeof whole==='object'&&'routes' in whole)
  const found=terminals(whole.routes)
  // K only passes. I shares its people between two tracks.
  assert.deepEqual(found.map(t=>[t.track,t.leaves,t.marks,t.part]),[[3,true,{'I-0':42},.5],[4,true,{'I-0b':42},.5]])
  assert.equal(found[1].at(0).x-found[0].at(0).x,6)
})

test('a platform of any train line with passengers gets a sign, and one of a tram or a passing train does not',()=>{
  const line=(line:string,x:number,more={})=>({vehicle:'sm5',line,destination:'Kauklahti',length:4000,first:42,last:3900,points:straight(x,0,-2),
    speed:Array(count).fill(80),stops:[stop('Helsinki','14',42,1),stop('Huopalahti','1',3000,-1,'H4'),stop('Kauklahti','2',3900,1,'H5')],...more})
  const names=(more={})=>signedBerths({version:1,routes:{'E-0':line('E',30,more)}}).map(b=>[b.name,b.track,b.line])
  assert.deepEqual(names(),[['Huopalahti','1','E']])
  assert.deepEqual(names({passing:true}),[])
  assert.deepEqual(names({vehicle:'artic'}),[])
})

test('the signs over the tracks at Helsinki name the train that leaves there',()=>{
  const route=(line:string,platform:string,destination:string,destinationSV:string)=>({vehicle:'sm5',line,destination,destinationSV,stops:[{name:'Helsinki',platform}]})
  const ring=(line:string,platform:string)=>route(line,platform,'Helsinki','Helsingfors')
  const today={'I-0':ring('I','1'),'P-0':ring('P','17')},coast={'I-0':ring('I','3'),'P-0':ring('P','19'),'A-0':route('A','17','Leppävaara','Alberga')}
  assert.deepEqual([trackSign(today,'1'),trackSign(today,'17')],[['I  Lentoasema','Tikkurila'],['P  Lentoasema','Myyrmäki']])
  assert.deepEqual([trackSign(coast,'1'),trackSign(coast,'17')],[['Saapuvat junat','Ankommande tåg'],['A  Leppävaara','Alberga']])
})

test('Wait stays on the chosen Helsinki track when the same line leaves another one earlier',()=>{
  const t=table(),game=new Session(t.routes,t,{
    spawn:(x,z)=>({x,z,y:.55}),surface:()=>({y:.55,kind:'platform',blocked:false}),move:()=>false
  })
  for(const [key,platform,departure] of [['I-0','3',30000],['I-0b','4',30600]] as const){
    game.start({mode:'walk',key,time:29000})
    assert.equal(game.nearby(11)?.stop.platform,platform)
    assert.ok(game.wait())
    assert.equal(game.clock,departure-11)
    assert.equal(game.boardable()?.key,key)
    assert.ok(game.board())
  }
})
