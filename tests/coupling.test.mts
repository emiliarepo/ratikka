import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {PerspectiveCamera} from 'three'
import {readRC} from '../qa/ajot.mjs'
import {record} from '../web/core/rc.js'
import {Route,routesFrom,type Point,type Stop} from '../web/core/route.js'
import {signedBerths} from '../web/stations/rail/berths.js'
import {createWaiting} from '../web/stations/rail/waiting.js'
import {terminusStands} from '../web/scene/central-station.js'
import {Cab} from '../web/travel/drive.js'
import {DutyTable,surfaceRoutes} from '../web/travel/duties.js'
import {spacingTo} from '../web/travel/separation.js'
import {Session,isSessionSave} from '../web/travel/session.js'
import {journeyCommand} from '../web/ui/journey-command.js'
import {cabEnd} from '../web/vehicles/saloon/index.js'
import {docking,doorsAlong,endUnit,lampsOf,mostUnits,realTrain,shiftAt,stockOf,unitLength,unitNumber,unitsOf,unitPlace,unitsAt,unitsThatFit} from '../web/vehicles/commuter/coupling.js'
import {trains,trainStock} from '../web/vehicles/train-type.js'

const at=(text:string)=>{const [h,m]=text.split(':').map(Number);return h*3600+m*60}
const stop=(s:number,deck:Stop['deck'],name='Malmi'):Stop=>({s,side:1,code:name+s,name,deck}) as Stop
/** A straight track with a platform at each stop. */
function line(decks:readonly Stop[],letter='E'){
  const route=new Route(letter+'-0',{length:2000,first:decks[0].s,last:decks[decks.length-1].s,
    points:Array.from({length:2001},(_,x):Point=>[x,0,0]),speed:Array(2001).fill(80),stops:[...decks]})
  return Object.assign(route,{line:letter,vehicle:'sm5' as const})
}
const wide=[130,130] as const

test('trains have as many units as the real ones at that hour',()=>{
  assert.equal(realTrain('E','out',1,at('07:27')).units,2)
  assert.equal(realTrain('E','out',1,at('12:27')).units,1)
  assert.equal(realTrain('E','out',5,at('07:27')).units,1)
  assert.equal(realTrain('U','out',3,at('06:37')).units,3)
  // After midnight the next day has begun.
  assert.equal(realTrain('L','out',4,86400+at('00:03')).units,2)
  for(const letter of ['X',undefined])assert.equal(mostUnits(letter),1)
  assert.equal(mostUnits('U'),3)
  // R trains are of two types, and an Sm7 always runs alone.
  assert.deepEqual(realTrain('R','out',2,at('15:10')),{units:4,stock:'sm4'})
  assert.deepEqual(realTrain('R','out',2,at('12:10')),{units:1,stock:'sm7'})
  assert.deepEqual(realTrain('T','out',2,at('01:51')),{units:1,stock:'sm4'})
  // The Sm2s come in the rush only, between trains of other types.
  for(const [line,way,times] of [['R','in',['07:19','08:04','08:29']],['R','out',['15:30','16:10','16:26']],['Z','in',['08:24']],['Z','out',['16:35']]] as const)
    for(const time of times){
      assert.deepEqual(realTrain(line,way,2,at(time)),{units:3,stock:'sm2'},`${line} ${way} ${time}`)
      assert.notEqual(realTrain(line,way,5,at(time)).stock,'sm2')
    }
  for(const [line,way,time] of [['R','in','08:19'],['R','out','16:45'],['Z','in','07:24'],['Z','out','15:35']] as const)
    assert.deepEqual(realTrain(line,way,2,at(time)),{units:3,stock:'sm4'},`${line} ${way} ${time}`)
  assert.equal(mostUnits('R'),4)
  assert.equal(mostUnits('R','sm7'),1)
})

test('a train is only as long as every platform on its way',()=>{
  assert.equal(unitsThatFit(line([stop(300,wide),stop(900,wide)]),3,'sm5'),3)
  assert.equal(unitsThatFit(line([stop(300,wide),stop(900,[80,80])]),3,'sm5'),2)
  assert.equal(unitsThatFit(line([stop(300,wide),stop(900,[40,40])]),3,'sm5'),1)
  assert.equal(unitsThatFit(line([stop(300,undefined),stop(900,wide)]),2,'sm5'),1)
  // It draws up when the platform is longer at one end.
  const route=line([stop(300,wide),stop(900,[40,115])])
  const [first,second]=docking(route,2,'sm5')!
  assert.equal(first,0)
  assert.ok(second>25&&second<35)
  for(const [i,{s}] of route.stops.entries())assert.equal(shiftAt(route,2,'sm5',s),docking(route,2,'sm5')![i])
  for(const [i,{deck}] of route.stops.entries())for(const d of doorsAlong(route,i,2,'sm5'))assert.ok(d>-deck![0]&&d<deck![1])
  // The way between is smooth.
  for(let s=300;s<900;s++)assert.ok(Math.abs(shiftAt(route,2,'sm5',s+1)-shiftAt(route,2,'sm5',s))<.12)
})

test('units stand coupler to coupler, off the buffers, with lamps at the two ends only',()=>{
  const route=line([stop(300,[60,200],'Helsinki'),stop(900,wide)]),long=unitLength('sm5')
  const train={s:300,units:3,number:80},cars=unitsAt(route,train)
  assert.ok(Math.abs(cars[0].s-300)<1e-9,'unit 0 stands where a single unit does')
  assert.ok(Math.abs(cars[1].s-cars[0].s-long)<1e-9&&Math.abs(cars[2].s-cars[1].s-long)<1e-9)
  assert.deepEqual(cars.map(c=>c.lamps),['rear','none','front'])
  assert.equal(new Set(cars.map(c=>c.number)).size,3)
  assert.deepEqual([0,1,2].map(i=>lampsOf({units:3,mirrored:true},i)),['front','none','rear'])
  // Units of another type have another length.
  const older=unitsAt(route,{...train,stock:'sm4'})
  assert.ok(Math.abs(older[1].s-older[0].s-54.37)<1e-9&&Math.abs(older[0].s-300)<1e-9)
  assert.equal(endUnit({units:3},1),2)
  assert.equal(endUnit({units:3,mirrored:true},1),0)
  assert.equal(unitNumber('sm5',unitNumber('sm5',80,2),-2),80)
  const single={s:300,number:80}
  assert.equal(unitsAt(route,single)[0],single)
  assert.equal(lampsOf({},0),'both')
})

test('trains keep the length of every unit between them',()=>{
  const route=line([stop(300,wide),stop(1800,wide)]),routes={[route.key]:route},extra=unitLength('sm5')
  const a={key:route.key,s:500},b={key:route.key,s:900},gap=spacingTo(routes,a,b)
  assert.ok(Math.abs(spacingTo(routes,{...a,run:{units:2}},b)-gap-extra/2)<1e-9)
  assert.ok(Math.abs(spacingTo(routes,{...a,run:{units:2}},{...b,run:{units:3}})-gap-extra*1.5)<1e-9)
  // An Sm7 is longer than an Sm5, on each side of its middle.
  assert.ok(Math.abs(spacingTo(routes,{...a,run:{stock:'sm7'}},b)-gap-(unitLength('sm7')-extra)/2)<1e-9)
})

test('people wait along the whole of a longer train and use its doors',()=>{
  const points=Array.from({length:301},(_,i)=>[0,10,-2*i])
  const paths={routes:{'E-0':{line:'E',vehicle:'sm5',length:600,first:200,last:590,points,
    stops:[{name:'Malmi',s:200,side:1,platform:'3'},{name:'Leppävaara',s:590,side:1}]}}}
  const route=line([stop(200,wide),stop(590,wide)]),real=new Route('E-0',{length:600,first:200,last:590,
    points:points as Point[],speed:Array(301).fill(80),stops:route.stops})
  const routes={'E-0':Object.assign(real,{line:'E',vehicle:'sm5' as const})}
  const berth=signedBerths(paths)[0],side=-berth.at(0).tz*berth.side
  const surface=(x:number)=>x*side>=1.7&&x*side<=8?{y:10.55,kind:'platform'}:{y:9,kind:'ground'}
  const crowd=(units:number)=>{
    const waiting=createWaiting(paths,surface,undefined,routes),camera=new PerspectiveCamera(90,1.6,.1,400)
    camera.position.set(side*60,20,-200);camera.lookAt(0,10,-200);camera.updateMatrixWorld(true)
    let clock=8*3600
    const step=(seconds:number,doors?:number)=>{
      let people:Parameters<typeof waiting.update>[0]['people']=[]
      for(let t=0;t<seconds;t+=.1){
        people=[];clock+=.1
        waiting.update({dt:.1,clock,camera,people,share:1,next:()=>({departure:clock+60,run:{units}}),
          trains:doors===undefined?[]:[{key:'E-0',s:200,speed:0,doors,units}]})
      }
      return people
    }
    return {before:step(4),after:step(25,1)}
  }
  const along=(people:readonly {z:number}[])=>people.map(p=>Math.abs(p.z+200))
  const one=crowd(1),two=crowd(2)
  assert.ok(Math.max(...along(one.before))<38)
  assert.ok(along(two.before).filter(d=>d>38).length>=5,'some wait beside the outer cars')
  assert.ok(two.before.length>one.before.length)
  assert.ok(two.after.length<two.before.length*.3,`${two.after.length} of ${two.before.length} are left`)
})

const dir=(process.env.RATIKKA_CITY??fileURLToPath(new URL('../web/city',import.meta.url))).replace(/\/?$/,'/')
const paths=existsSync(dir+'paths.rc')?readRC(dir,'paths'):undefined
const full=record(paths)&&record(paths.rata)&&record(paths.routes)&&!!paths.routes['E-0']&&!!paths.routes['U-0']
function city(){
  assert.ok(record(paths))
  const sharing=record(paths.sharing)?paths.sharing:{},routes=surfaceRoutes(routesFrom(paths),paths.turns)
  return {routes,table:new DutyTable(routes,readRC(dir,'timetable'),paths.turns,sharing.meets,sharing.opposed)}
}

test('coupled trains of the real timetable fit their platforms and stay whole when they turn',{skip:!full},()=>{
  const {routes,table}=city(),lines=new Set<string>()
  let long=0
  for(const [key,days] of Object.entries(table.runs))for(const run of days.flat()){
    const units=run.units??1,route=routes[key]
    if(route.vehicle==='sm5'&&!route.far&&run.next)assert.equal(stockOf(routes[run.next.key],run.next),stockOf(route,run),run.uid+' changes its type')
    if(units<2)continue
    long++
    lines.add(route.line!)
    const stock=stockOf(route,run)
    assert.ok(units<=mostUnits(route.line,stock),run.uid)
    for(const [i,{deck,edge,closed,name}] of route.stops.entries())if(!edge&&!closed)
      for(const d of doorsAlong(route,i,units,stock))assert.ok(deck&&d>=-deck[0]&&d<=deck[1],`${run.uid} ${name}`)
    const {next}=run
    if(!next||(next.units??1)!==units)continue
    const to=routes[next.key],a=route.pose(route.last),b=to.pose(to.first),apart=Math.hypot(a.x-b.x,a.z-b.z)
    // Each unit stays where it is.
    for(let i=0;i<units;i++){
      const a=route.pose(unitPlace(route,{s:route.last,run},i))
      const b=to.pose(unitPlace(to,{s:to.first,run:next},i))
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<4+apart,`${run.uid} unit ${i} jumps ${Math.hypot(a.x-b.x,a.z-b.z)}`)
    }
  }
  assert.ok(long>300,`only ${long}`)
  // Every Sm2 is a real one, on its own trip only.
  const rush=Object.entries(table.runs).flatMap(([key,days])=>days.flatMap((runs,day)=>runs.filter(r=>r.stock==='sm2').map(r=>({key,day,r}))))
  for(const {key,day,r:{uid,trip,units}} of rush){
    const {line,stops}=routes[key],out=stops[0].name==='Helsinki'
    assert.equal(realTrain(line,out?'out':'in',day,out?trip.departures[0]:trip.arrivals[trip.arrivals.length-1]).stock,'sm2',uid)
    assert.equal(units,3,uid)
  }
  for(let day=0;day<7;day++)assert.equal(rush.filter(r=>r.day===day).length,day<5?8:0)
  assert.deepEqual([...lines].sort(),[...lines].filter(l=>mostUnits(l)>1).sort())
  // Doors at the buffers of Helsinki are those of a single unit.
  for(const {doors,doorsOf,leaves} of terminusStands(record(paths)?paths.routes:{})){
    const two=doorsOf!({key:'',s:0,run:{units:2}})
    assert.deepEqual(two.slice(0,doors.length),doors)
    assert.ok(two.length===2*doors.length&&typeof leaves==='boolean')
  }
})

test('the player can board any unit, ride and drive it, and find it again',{skip:!full},()=>{
  const {routes,table}=city(),session=new Session(routes,table)
  const run=table.runs['E-0'][1].find(r=>r.units===2)!,route=routes['E-0'],index=2
  const time=86400+run.arrive[index]+(run.depart[index]-run.arrive[index])*.6
  assert.ok(run,'an E train of two units')
  const mark=route.stops[index]
  for(const unit of [0,1]){
    const s=unitPlace(route,{s:mark.s,run},unit),door=trains[trainStock('E')].doorCentres[1]
    const p=route.pose(s-door,mark.side*2.6)
    session.startOnFoot(run.arrive[index]>=86400?time-86400:time,{x:p.x,y:p.y+.55,z:p.z,bearing:0,pitch:0})
    const entry=session.boardable()
    assert.equal(entry?.run,run,'the doors of unit '+unit+' are open')
    const number=entry!.number!
    assert.ok(session.board())
    assert.equal(session.unit,unit)
    assert.equal(session.number,unitNumber('sm5',number,unit))
    assert.ok(Math.abs(session.car.s-s)<.5)
    // The other unit is drawn as a vehicle of its own, coupled to this one.
    const mates=session.others.filter(t=>t.uid===session.controlled)
    assert.deepEqual(mates.map(m=>m.unit),[1-unit])
    assert.ok(Math.abs(Math.abs(mates[0].s-session.car.s)-unitLength('sm5'))<1e-6)
    const saved=JSON.parse(JSON.stringify(session.save()))
    assert.ok(isSessionSave(saved,routes))
    const again=new Session(routes,table)
    again.start(saved as never)
    assert.equal(again.unit,unit)
    assert.equal(again.number,session.number)
    // Whoever looks at the track ahead does so from the first unit, and keeps their own unit otherwise.
    for(const view of ['saloon','exterior','front','cab'] as const){
      again.start({...saved,view} as never)
      assert.equal(again.unit,view==='front'||view==='cab'?endUnit(run,1):unit,view)
      assert.equal(again.number,unitNumber('sm5',number,again.unit))
    }
    // The driver sits in front.
    assert.ok(session.takeOver())
    assert.ok(session.train instanceof Cab&&session.train.units===2)
    assert.equal(session.unit,endUnit(run,1))
    assert.equal(session.car.lamps,'front')
    assert.equal(session.others.filter(t=>t.uid==='own').length,1)
    session.train.speed=0;session.train.open=false;session.train.doors=0
    const drove=JSON.parse(JSON.stringify(session.save()))
    assert.ok(isSessionSave(drove,routes)&&!isSessionSave({...drove,manual:{...drove.manual,units:9}},routes))
    assert.ok(session.train.reverse())
    session.move(1/60,{})
    assert.equal(session.unit,endUnit(run,-1))
  }
})

test('whoever steps off at any door can wait for the next train there',{skip:!full},t=>{
  const {routes,table}=city(),session=new Session(routes,table),lost=new Set<string>()
  let doors=0
  session.startOnFoot(43200,{x:0,y:4,z:0,bearing:0,pitch:0})
  for(const [key,route] of Object.entries(routes)){
    if(route.vehicle!=='sm5'||route.passing)continue
    const trains=new Map((table.runs[key]??[]).flat().map(run=>[stockOf(route,run)+' '+unitsOf(run),run]))
    for(const run of trains.values())for(let index=0;index<route.serviceCount-1;index++){
      const stop=route.stops[index]
      if(!stop.deck)continue
      const along=doorsAlong(route,index,unitsOf(run),stockOf(route,run))
      for(const d of [Math.min(...along),Math.max(...along)]){
        const p=route.pose(stop.s+d,stop.side*2.9)
        Object.assign(session.walker!,{x:p.x,y:p.y+.55,z:p.z})
        doors++
        if(session.nearby(11)?.stop.name!==stop.name)lost.add(route.line+' '+stop.name+', '+unitsOf(run)+' units, '+d.toFixed(0)+' m')
      }
    }
  }
  t.diagnostic(doors+' doors')
  assert.ok(doors>200,doors+' doors')
  assert.deepEqual([...lost],[])
})

test('Drive always gives the leading cab, on every line both ways and after each turn',{skip:!full},t=>{
  const {routes,table}=city(),session=new Session(routes,table)
  const seen=new Set<string>()
  let turned=0
  /** The unit that the player drives has every other one behind it, and its cab is at the leading end. */
  function leads(what:string){
    const {train,route}=session
    assert.ok(train instanceof Cab&&session.mode==='drive'&&session.view==='cab',what)
    const way=train.direction,{car}=session,own=session.others.filter(o=>o.uid==='own')
    assert.equal(own.length,unitsOf(train)-1,what)
    for(const o of own)assert.ok((car.s-o.s)*way>40,what+': a unit stands before the windscreen')
    const end=cabEnd(car),doors=session.interior.portals(route,{...car,doors:1,speed:0} as never)
    const door=doors.reduce((a,b)=>b.z*end>a.z*end?b:a),{x,z}=door.point(0)
    assert.ok((route.nearest(x,z,car.s-60,car.s+60).s-car.s)*way>15,what+': the cab is at the back of the unit')
  }
  /** Walk to the desk at each end of the unit where the player is. */
  function desks(what:string){
    const {interior}=session,front=session.unit===endUnit(session.train,1)
    session.stand()
    for(const end of [1,-1]){
      session.rider={...session.rider!,x:0,z:end>0?interior.maxZ:interior.minZ,bearing:end>0?Math.PI:0}
      assert.equal(session.interaction()==='take',front&&end===cabEnd(session.train),`${what}, desk ${end}`)
    }
  }
  /** Where each unit stands, by its number. */
  const places=()=>new Map([{s:session.car.s,number:session.number},...session.others.filter(o=>o.uid===session.controlled||o.uid==='own')]
    .map(({s,number})=>[number,session.route.pose(s)]))
  function stays(before:ReturnType<typeof places>,what:string){
    const after=places()
    assert.deepEqual([...after.keys()].sort(),[...before.keys()].sort(),what)
    for(const [number,p] of before){
      const q=after.get(number)!
      assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<4,`${what}: unit ${number} jumps`)
    }
  }
  for(const [key,days] of Object.entries(table.runs)){
    const route=routes[key]
    if(route.vehicle!=='sm5'||!route.serviceCount)continue
    for(const flip of [false,true])for(const units of [2,3,4]){
      const day=days.findIndex(runs=>runs.some(r=>(r.units??1)===units&&!!r.flip===flip))
      if(day<0)continue
      const run=days[day].find(r=>(r.units??1)===units&&!!r.flip===flip)!
      // Past the first stop. Some routes have only two.
      const index=1,time=day*86400+(run.arrive[1]+run.depart[0])/2
      for(let unit=0;unit<units;unit++){
        const what=`${key}, ${units} units${flip?', turned round':''}, from unit ${unit}`
        const ride=()=>{
          session.startOnFoot(time,{x:0,y:0,z:0,bearing:0,pitch:0})
          const entry=session.traffic.find(e=>e.run===run)
          assert.ok(entry,what)
          session.follow(entry as never,'saloon',unit)
          assert.equal(session.unit,unit,what)
        }
        ride()
        desks(what)
        ride()
        assert.ok(session.takeOver(),what)
        leads(what)
        // R drives back along the line, and the driver changes ends.
        const cab=session.train as Cab
        cab.speed=0;cab.open=false;cab.doors=0
        for(const way of [-1,1]){
          assert.ok(cab.reverse())
          session.move(1/60,{})
          assert.equal(cab.direction,way)
          leads(`${what}, way ${way}`)
        }
        // At the terminus R changes ends.
        cab.s=route.last;cab.speed=0;cab.open=false;cab.doors=0
        session.refresh()
        const stood=places()
        assert.ok(journeyCommand('reverse',session)?.cab)
        session.move(1/60,{})
        leads(what+', back from the terminus')
        stays(stood,what)
        // A rider stays on board while the train turns, and then takes over.
        const {next}=run
        if(next&&(next.units??1)===units&&!run.ends){
          ride()
          const gone=day*86400+run.arrive[route.stops.length-1]
          session.clock=gone
          session.move(1/60,{})
          const rode=places()
          session.clock=day*86400+next.start+1
          session.move(1/60,{})
          assert.equal(session.key,next.key,what)
          stays(rode,what+' riding')
          desks(what+' after the turn')
          assert.ok(session.takeOver())
          leads(what+' after the turn')
          turned++
        }
        seen.add(key)
      }
      // The menu starts a drive too, and so does a saved one.
      session.start({mode:'drive',key,index,time} as never)
      if(unitsOf(session.train)>1)leads(key+' from the menu')
      const saved=JSON.parse(JSON.stringify(session.save()))
      session.start(saved)
      if(unitsOf(session.train)>1)leads(key+' from a save')
    }
  }
  t.diagnostic([...seen].sort().join(' ')+`; ${turned} turns`)
  const lines=new Set([...seen].map(key=>routes[key].line))
  for(const line of new Set(Object.keys(table.runs).filter(k=>table.runs[k].flat().some(r=>(r.units??1)>1)).map(k=>routes[k].line)))assert.ok(lines.has(line),line)
  assert.ok(turned>0)
})
