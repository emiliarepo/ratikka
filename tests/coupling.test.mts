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
import {docking,doorsAlong,endUnit,lampsOf,mostUnits,realTrain,shiftAt,stockOf,unitLength,unitNumber,unitPlace,unitsAt,unitsThatFit} from '../web/vehicles/commuter/coupling.js'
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
