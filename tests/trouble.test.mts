import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Point} from '../web/core/route.js'
import {Cab} from '../web/travel/drive.js'
import {DriverShift,type DrivenCar} from '../web/travel/driver-shift.js'
import {kinds,LAYERS,placesFor,planTrouble,rolls,TroubleCase,type Kind,type Phase,type Seen,type Trouble} from '../web/travel/trouble/index.js'
import {shiftStatus} from '../web/ui/shift-page.js'
import {troubleCall,troubleOrder,troublePrompt,troubleReport} from '../web/ui/trouble.js'
import {tramSession} from './fixtures/tram-session.mjs'
import {carefulDriver} from './fixtures/careful-driver.mjs'

const names=['Alku','Niemi','Ranta','Metsä','Torni','Loppu']
/** Six stops, 700 m apart. */
const line=(height:(x:number)=>number=()=>0)=>new Route('12-0',{length:3600,first:25,last:3525,line:'12',destination:'Loppu',
  points:Array.from({length:3601},(_,x):Point=>[x,height(x),0]),speed:Array(3601).fill(40),
  stops:names.map((name,i)=>({code:'S'+i,s:25+700*i,side:1 as const,name}))})
const seen=(s:number,over:Partial<Seen>={}):Seen=>({leg:0,s,speed:9,acceleration:0,stop:-1,doors:'shut',...over})
const at=(stop:number,doors:Seen['doors']='shut',over:Partial<Seen>={})=>seen(25+700*stop,{stop,doors,speed:0,...over})
const plan=(kind:Kind,over:Partial<Trouble>={}):Trouble=>({kind,leg:0,stop:1,from:1000,to:1200,...over})
const start=(trouble:Trouble,route=line())=>new TroubleCase(trouble,route)
/** Lets seconds pass with the tram where it is. */
function wait(trouble:TroubleCase,seconds:number,view:Seen){
  const news:Phase[]=[]
  for(let i=0;i<seconds*4;i++){const n=trouble.update(.25,view);if(n)news.push(n)}
  return news
}

test('every trouble starts after the first stop and is over before the last stretch',()=>{
  const route=line()
  for(const kind of kinds){
    const places=placesFor(kind,route).flat()
    assert(places.length,kind)
    for(const {stop,from,to} of places){
      assert(stop>=1&&from>=route.stops[1].s,kind)
      assert(to<=route.stops[4].s,kind)
    }
  }
})

test('the kind and the place vary, and a shift without a fitting trip has no trouble',()=>{
  let n=1
  const random=()=>(n=n*48271%2147483647)/2147483647,plans=Array.from({length:200},()=>planTrouble([undefined,line()],random))
  assert(plans.every(p=>p?.leg===1))
  assert.deepEqual(new Set(plans.map(p=>p?.kind)),new Set(kinds))
  assert(new Set(plans.map(p=>p?.from)).size>20)
  assert.equal(planTrouble([undefined]),undefined)
})

test('the wire fails only where a tram can speed up, roll through and brake',()=>{
  for(const group of placesFor('wire',line()))for(const {stop,from,to} of group){
    assert(from>=25+700*stop+160&&to<=25+700*(stop+1)-120)
    assert(to-from>=120&&to-from<=240)
  }
  const hill=line(x=>Math.max(0,Math.min(x,1500)-800)*.05)
  assert.equal(rolls(hill,1000,1200),false)
  for(const {from} of placesFor('wire',hill).flat())assert(from>=1200)
  const waves=line(x=>4*Math.sin(x/160))
  for(const {from,to} of placesFor('wire',waves).flat()){
    const cab=new Cab(waves,from,{speed:22/3.6,holding:false})
    for(let t=0;cab.s<to;t++){
      cab.step(1/120,{})
      assert(cab.speed>2.5&&t<120*120,`${from}–${to} at ${cab.s}`)
    }
  }
})

test('dead wire: a tram that rolls through hears about it once and gets a report',()=>{
  const t=start(plan('wire'))
  assert.equal(t.update(1,seen(500)),undefined)
  assert.equal(troubleOrder(t,500),undefined,'nobody knows yet')
  assert.equal(t.update(1,at(1)),'told')
  assert.equal(troubleOrder(t,725)?.text,'Power ends in 280 m')
  assert.equal(t.update(1,seen(1010,{speed:10})),'on')
  assert.equal(t.dark,true)
  assert.equal(troubleOrder(t,1010)?.text,'No power for 200 m')
  t.update(1,seen(1150,{speed:7}))
  assert.equal(t.update(1,seen(1201,{speed:7})),'over')
  assert.equal(t.dark,false)
  assert.match(troubleReport(t)??'',/Rolled 200 m without power, never below 25 km\/h/)
})

test('dead wire: a tram that stops gets its power back, and one that rolls back may try again',()=>{
  const t=start(plan('wire'))
  t.update(1,at(1))
  t.update(1,seen(1005,{speed:1}))
  assert.equal(t.update(1,seen(995,{speed:1})),'told')
  assert.equal(t.dark,false)
  assert.deepEqual(wait(t,11,seen(1050,{speed:0})),['on'])
  assert.deepEqual(wait(t,3,seen(1050,{speed:0})),['eased'])
  assert.equal(t.dark,false)
  t.update(1,seen(1201))
  assert.equal(t.ending,'stranded')
})

test('closed stop: passing it slowly after ringing is right, and other ways get their own line',()=>{
  const pass=(speed:number,rang:boolean,doors:Seen['doors']='shut')=>{
    const t=start(plan('closed',{from:1405,to:1445}))
    t.update(1,at(1))
    assert.equal(troubleOrder(t,800)?.text,'Pass Ranta at 15 km/h')
    assert.equal(troublePrompt(t,800,9),undefined,'too far to hear')
    assert.equal(troublePrompt(t,1300,9)?.action,'bell')
    t.update(1,seen(1300,{rang}))
    assert.equal(troublePrompt(t,1301,9)?.action,rang?undefined:'bell')
    t.update(1,at(2,doors,{speed}))
    t.update(1,seen(1446,{speed}))
    return [t.ending,troubleReport(t)]
  }
  assert.deepEqual(pass(12/3.6,true),['passed','Passed Ranta at 12 km/h. The people at the stop nodded. The bench is drying.'])
  assert.match(pass(12/3.6,false)[1]??'',/without ringing/)
  assert.match(pass(38/3.6,true)[1]??'',/at 38 km\/h. The paint/)
  assert.equal(pass(0,true,'open')[0],'stopped')
})

test('closed stop: skipping it costs no points, and skipping another one does',()=>{
  const times=[0,100,200,300,400,500],car=(over:Partial<DrivenCar>):DrivenCar=>({stop:-1,speed:9,doorsOpen:false,harsh:false,fast:false,slipping:false,held:false,...over})
  const drive=(skip:number)=>{
    const shift=new DriverShift([{key:'12-0',line:'12',arrive:times,depart:times.map(x=>x+20)}])
    shift.trouble=start(plan('closed',{from:1405,to:1445}))
    for(const [stop,t] of times.entries()){
      shift.observe(1,t,car({stop,speed:stop===skip?4:0,doorsOpen:stop!==skip}))
      shift.observe(1,t+20,car({}))
    }
    return shift.result()
  }
  assert.deepEqual([drive(2).score,drive(2).doors],[100,[5,5]])
  assert.deepEqual(drive(3).doors,[5,6])
  assert.deepEqual(drive(-1).doors,[6,6],'serving it anyway is no mistake')
})

test('friend: the door stays until the driver decides, and nothing waits for ever',()=>{
  const held=()=>{
    const t=start(plan('friend',{from:725,to:725}))
    t.update(1,at(1,'open'))
    assert.equal(t.phase,'ahead')
    assert.equal(t.update(.25,at(1,'closing')),'on')
    assert(t.jammed)
    assert.equal(troublePrompt(t,725,0)?.action,'bell')
    return t
  }
  const rung=held()
  assert.equal(rung.update(1,at(1,'closing',{rang:true})),'over')
  assert.equal(rung.ending,'left')
  assert.equal(rung.jammed,false)
  const open=held()
  assert.deepEqual(wait(open,24,at(1,'open')),['eased'])
  assert.equal(open.jammed,false)
  assert.deepEqual(wait(open,2,at(1,'open')),['over'])
  assert.equal(open.ending,'waited')
  const idle=held()
  assert.deepEqual(wait(idle,58,at(1,'closing')),[])
  assert.deepEqual(wait(idle,3,at(1,'closing')),['over'])
  assert.equal(idle.ending,'waited')
  const passed=start(plan('friend',{from:725,to:725}))
  passed.update(1,seen(760))
  assert.equal(passed.ending,'missed')
})

test('friend: a real door stops half way, opens again and closes once they let go',()=>{
  const cab=new Cab(line(),725,{open:true,doors:1,stop:1}),step=(seconds:number,power=0)=>{for(let i=0;i<seconds*120;i++)cab.step(1/120,{power})}
  cab.toggleDoors()
  cab.jam=.35
  step(8,1)
  assert.equal(cab.doors,.35)
  assert.equal(cab.speed,0,'no tram leaves with somebody in the door')
  cab.toggleDoors()
  step(8)
  assert.equal(cab.doors,1)
  cab.toggleDoors()
  cab.jam=0
  step(8)
  step(1,1)
  assert.equal(cab.doors,0)
  assert(cab.speed>0)
})

test('cake: only a hard push costs a layer, a long one costs more, and traffic costs none',()=>{
  const t=start(plan('cake',{from:725,to:2125})),push=(acceleration:number,held=false)=>seen(900,{acceleration,held})
  assert.equal(t.update(.25,at(1,'open')),'on')
  assert.equal(troubleOrder(t,725)?.text,'Cake · 7 of 7 layers')
  wait(t,5,push(.55))
  assert.equal(t.leans,false)
  wait(t,5,push(-.9))
  assert.equal(t.leans,true)
  wait(t,5,push(-2.4,true))
  assert.equal(t.layers,LAYERS)
  wait(t,1,push(-1.3))
  wait(t,1,push(0))
  wait(t,1,push(1.2))
  assert.equal(t.layers,5)
  wait(t,1,push(0))
  wait(t,3,push(-1.3))
  assert.equal(t.layers,3)
  t.update(1,at(2,'open'))
  assert.equal(t.phase,'on','one more stop')
  assert.equal(t.update(1,at(3,'open')),'over')
  assert.match(troubleReport(t)??'',/with three layers/)
})

test('signal: the driver stops, calls and passes slowly',()=>{
  const t=start(plan('signal',{to:1000}))
  t.update(1,at(1))
  assert.equal(troubleOrder(t,725)?.text,'Signal at stop in 260 m')
  t.update(1,seen(850,{speed:0}))
  assert.equal(t.phase,'told','stopping far away is not enough')
  assert.equal(t.update(1,seen(975,{speed:0})),'on')
  assert.equal(troublePrompt(t,975,0)?.action,'transfer')
  assert.equal(t.update(1,seen(975,{speed:0,called:true})),'asked')
  assert.deepEqual(wait(t,5,seen(975,{speed:0})),['eased'])
  t.update(1,seen(990,{speed:2.5}))
  assert.equal(t.update(1,seen(1020,{speed:2.5})),'over')
  assert.equal(t.ending,'permitted')
  assert.match(troubleReport(t)??'',/at 9 km\/h, with permission/)
})

test('signal: the control centre calls a shy driver, and notices one who does not ask',()=>{
  const shy=start(plan('signal',{to:1000}))
  shy.update(1,at(1))
  assert.deepEqual(wait(shy,50,seen(975,{speed:0})),['on','asked','eased'])
  const bold=start(plan('signal',{to:1000}))
  bold.update(1,at(1))
  assert.equal(bold.update(1,seen(990)),'over')
  assert.equal(bold.ending,'ran')
  const g=tramSession()
  let heard=0
  g.onSignal=()=>heard++
  g.passSignal()
  assert.deepEqual([heard,g.drivenCar()?.signals],[1,1])
})

test('the time a trouble takes is not the driver’s, but dawdling after it is',()=>{
  const cost=(t:TroubleCase,view:Seen,seconds:number)=>{
    let lost=0
    for(let i=0;i<seconds*4;i++){lost+=t.lost(.25,view.speed);t.update(.25,view)}
    return Math.round(lost)
  }
  const wire=start(plan('wire'))
  wire.update(1,at(1))
  wire.update(.25,seen(1050,{speed:0}))
  assert.equal(cost(wire,seen(1050,{speed:0}),60),12)
  const friend=start(plan('friend',{from:725,to:725}))
  friend.update(.25,at(1,'closing'))
  assert.equal(cost(friend,at(1,'open'),60),25)
  const signal=start(plan('signal',{to:1000}))
  signal.update(1,at(1))
  signal.update(.25,seen(975,{speed:0}))
  assert(cost(signal,seen(975,{speed:0}),200)<=40+4+6)
})

test('both ways to treat the friend score the same, and being late before them still counts',()=>{
  const score=(ring:boolean,late:number)=>{
    const shift=new DriverShift([{key:'12-0',line:'12',arrive:[0,100,200,300,400,500],depart:[20,120,220,320,420,520]}])
    const trouble=shift.trouble=start(plan('friend',{from:725,to:725}))
    const car=(over:Partial<DrivenCar>):DrivenCar=>({stop:-1,speed:9,doorsOpen:false,harsh:false,fast:false,slipping:false,held:false,...over})
    shift.observe(1,0,car({stop:0,speed:0,doorsOpen:true}))
    shift.observe(1,20,car({}))
    let clock=119+late
    shift.observe(1,clock,car({stop:1,speed:0,doorsOpen:true}))
    trouble.update(1,at(1,'closing'))
    while(trouble.phase!=='over'){
      clock++
      const lost=trouble.lost(1,0)
      trouble.update(1,at(1,'open',{rang:ring}))
      shift.observe(1,clock,car({stop:1,speed:0,doorsOpen:true,lost}))
    }
    shift.observe(1,clock+5,car({}))
    return [trouble.ending,shift.result().onTime]
  }
  assert.deepEqual(score(true,100),['left',[2,2]])
  assert.deepEqual(score(false,100),['waited',[2,2]])
  assert.deepEqual(score(true,150)[1],[1,2])
  assert.deepEqual(score(false,150)[1],[1,2])
})

test('trouble on a later trip waits for that trip, and a missed one is over',()=>{
  const t=start(plan('wire',{leg:1}))
  assert.equal(t.update(1,seen(1100)),undefined)
  assert.equal(t.phase,'ahead')
  assert.equal(t.update(1,seen(800,{leg:1})),'told')
  assert.equal(t.update(1,seen(30,{leg:2})),'over')
  assert.equal(troubleReport(t),undefined)
})

test('a careful driver with two pedals keeps all seven layers, and a hasty one does not',()=>{
  const ride=(push:number)=>{
    const route=line(x=>4*Math.sin(x/160)),cab=new Cab(route,725,{stop:1}),t=start(plan('cake',{from:725,to:2125}),route),drive=carefulDriver({push})
    t.update(1,at(1,'open'))
    for(const stop of [2,3]){
      for(let i=0;i<300*120&&!(Math.abs(cab.s-route.stops[stop].s)<4&&cab.speed===0);i++){
        cab.step(1/120,drive(cab,1/120,route.stops[stop].s))
        if(i%4===0)t.update(1/30,seen(cab.s,{speed:cab.speed,acceleration:cab.acceleration}))
      }
      assert(Math.abs(cab.s-route.stops[stop].s)<4,`${push} stops at ${cab.s}`)
    }
    return t.layers
  }
  assert.equal(ride(.6),LAYERS)
  assert(ride(1.3)<LAYERS)
})

test('no current means no power for the motors, and the brakes still work',()=>{
  const g=tramSession(),{train}=g
  assert(train instanceof Cab)
  g.powerless=true
  Object.assign(train,{s:100,speed:0,doors:0,open:false,interlock:0})
  g.advance(.4,{power:1})
  assert.equal(train.speed,0)
  g.powerless=false
  g.advance(.4,{power:1})
  assert(train.speed>0)
  g.powerless=true
  for(let i=0;i<8;i++)g.advance(.4,{brake:1})
  assert.equal(train.speed,0)
})

test('a saved shift goes on with its trouble, and a damaged one goes on without',()=>{
  const route=line(),trouble=start(plan('wire'),route)
  trouble.update(1,at(1))
  trouble.update(1,seen(1100,{speed:5}))
  const shift=new DriverShift([{key:'12-0',line:'12',arrive:[0,60,120,180],depart:[10,70,130,190]}])
  assert.equal('trouble' in shift.save(),false)
  shift.trouble=trouble
  const saved=JSON.parse(JSON.stringify(shift.save()))
  assert.deepEqual(TroubleCase.restore(saved.trouble,[route])?.save(),trouble.save())
  for(const bad of [undefined,{...saved.trouble,phase:'lunch'},{...saved.trouble,phase:'over'},{...saved.trouble,kind:'meteor'},{...saved.trouble,stop:9}])
    assert.equal(TroubleCase.restore(bad,[route]),undefined)
  assert.equal(TroubleCase.restore(saved.trouble,[undefined]),undefined)
  assert(DriverShift.restore(saved))
})

test('an order gives way to a departure and to a real wait unless it matters now',()=>{
  const shift=new DriverShift([{key:'12-0',line:'12',arrive:[0,60],depart:[10,70]}])
  const order={text:'No power for 100 m',first:false}
  assert.equal(shiftStatus(shift,20,undefined,order),'No power for 100 m')
  assert.equal(shiftStatus(shift,20,'traffic',order),'Waiting for traffic')
  assert.equal(shiftStatus(shift,20,'signal',{...order,first:true}),'No power for 100 m')
})

test('every trouble that calls has something to say',()=>{
  for(const kind of kinds){
    const [place]=placesFor(kind,line())[0],t=start({kind,leg:0,...place})
    const first=kind==='friend'||kind==='cake'?'on':'told'
    assert((troubleCall(t,first)??'').length>40,kind)
  }
})
