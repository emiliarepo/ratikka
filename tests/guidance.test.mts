import test from 'node:test'
import assert from 'node:assert/strict'
import {journeyCommand} from '../web/ui/journey-command.js'
import {Session,isSessionSave} from '../web/travel/session.js'
import {surfaceTrip} from '../web/ui/guidance.js'
import {surfacePrompt} from '../web/ui/prompt.js'
import {padButton} from '../web/ui/gamepad/input.js'
import {Cab} from '../web/travel/drive.js'
import type {DutyRun} from '../web/travel/duties.js'
import {tramSession as fixture} from './fixtures/tram-session.mjs'

const prompt=(g:ReturnType<typeof fixture>,served=false,departing=false)=>surfacePrompt(g,{served,departing})
test('a stop asks for one thing at a time: open, step out, then close to leave',()=>{
  const g=fixture()
  assert.equal(surfaceTrip(g).name,'Nihti')
  assert.equal(surfaceTrip(g).here,true)
  assert.equal(surfaceTrip(g).warning,'')
  assert.deepEqual(prompt(g),{action:'doors',label:'Open doors'})
  assert(g.train instanceof Cab)
  g.train.toggleDoors()
  for(let i=0;i<170;i++)g.advance(1/60,{})
  assert.deepEqual(prompt(g,true),{action:'transfer',label:'Step out'})
  assert.deepEqual(prompt(g,true,true),{action:'doors',label:'Close doors'})
  const skip=(departing:boolean)=>surfacePrompt(g,{served:true,departing},null,true)?.label
  assert.equal(skip(false),'Skip wait')
  assert.equal(skip(true),'Close doors')
  assert(g.train instanceof Cab)
  g.train.toggleDoors()
  assert.equal(surfaceTrip(g).locking,true)
  assert.equal(prompt(g,true),null)
  for(let i=0;i<170;i++)g.advance(1/60,{})
  assert.equal(surfaceTrip(g).locking,false)
  assert.equal(prompt(g,true),null,'the stop is served')
  Object.assign(g.train,{s:75,speed:5})
  const moving=surfaceTrip(g)
  assert.equal(moving.name,'Asemapäällikönkatu')
  assert.equal(moving.status,'150 m')
  assert.equal(moving.progress,.25)
  assert.equal(moving.warning,'')
  assert.equal(prompt(g),null)
})
test('warnings have one priority and never instruct a stopped driver to brake',()=>{
  const g=fixture()
  Object.assign(g.train,{s:211,speed:7})
  assert.equal(surfaceTrip(g).warning,'Brake for stop')
  assert.equal(surfaceTrip(g,g.next).warning,'','a closed stop')
  g.train.speed=10
  assert.equal(surfaceTrip(g).warning,'Slow to 30 km/h')
  g.train.emergency=true
  assert.equal(surfaceTrip(g).warning,'Emergency brake')
  Object.assign(g.train,{emergency:false,s:225,speed:0})
  assert.equal(surfaceTrip(g).warning,'')
  g.train.s=325
  assert.equal(surfaceTrip(g).status,'Terminus')
})
test('on foot the prompt is a lift, then the vehicle at the kerb, then waiting for one',()=>{
  const g=fixture('walk')
  assert.deepEqual(prompt(g),{action:'wait',label:'Wait for tram'})
  assert.ok(g.wait())
  assert.deepEqual(prompt(g),{action:'transfer',label:'Board'})
  assert.equal(surfacePrompt(g,{served:false,departing:false},{action:'transfer',label:'Ride lift'})?.label,'Ride lift')
  assert.ok(g.board())
  assert.notEqual(prompt(g)?.label,'Board')
})
test('pad labels follow the button map and a swapped layout',()=>{
  assert.equal(padButton('walk','transfer',false),'A')
  assert.equal(padButton('walk','transfer',true),'X')
  assert.equal(padButton('walk','wait',false),'X')
  assert.equal(padButton('drive','doors',true),'A')
  assert.equal(padButton('drive','reverse',false),'LB')
  assert.equal(padButton('ride','doors',false),undefined)
})

test('tram and street Continue use the same commands as the Metro commute',()=>{
  let game=fixture('walk')
  const prompt=(departing=false)=>surfacePrompt(game,{served:false,departing})?.label
  const command=(name:string)=>journeyCommand(name,game)
  command('wait')
  assert.equal(prompt(),'Board')
  assert(command('transfer')?.transition)
  assert(command('take')?.transition)
  assert.equal(prompt(true),'Close doors')
  command('doors')
  let braking=false,continued=false
  for(let i=0;i<60*90;i++){
    const {speed,s}=game.train
    if(speed>5&&!continued){
      assert.match(command('doors')?.message??'',/Stop/)
      const save=JSON.parse(JSON.stringify(game.save()))
      assert(isSessionSave(save,game.routes))
      game=fixture()
      game.start(save)
      assert.equal(game.train.s,s)
      assert.equal(game.train.speed,speed)
      continued=true
    }
    braking||=speed>2&&game.route.stops[1].s-s<speed**2/2.7+speed*1.65
    game.advance(1/60,braking?{brake:1}:{power:1})
    if(braking&&game.train.speed===0)break
  }
  assert(continued)
  assert.equal(game.stop,1)
  assert.equal(prompt(),'Open doors')
  command('doors')
  for(let i=0;i<200;i++)game.advance(1/60,{})
  assert(command('transfer')?.transition)
  assert(game.walking&&game.parked)
})

test('a rider reads that the trip ends here, also when the tram goes on as another service',()=>{
  const g=fixture('ride')
  assert(g.ride)
  const {run,offset}=g.ride,onward=g.table.runs['12-0'][0][0] as DutyRun
  const at=(local:number)=>{g.clock=offset+local;g.train=g.sample();return surfaceTrip(g)}
  assert.equal(at(170).last,false)
  assert.match(at(161).status,/^Departs in/)
  const end=at(run.arrive[2]+10)
  assert.deepEqual([end.last,end.status],[true,'Last stop'])

  Object.assign(onward,{arrive:[240,360,420],depart:[290,374,458],start:290})
  g.table.current=(now,local)=>now===run&&local>=240?onward:now
  const turned=at(250)
  assert.equal(g.key,'12-0')
  assert.deepEqual([turned.last,turned.status],[true,'Last stop'])
  const saved:unknown=JSON.parse(JSON.stringify(g.save()))
  assert.ok(isSessionSave(saved,g.routes))
  assert.equal(isSessionSave({...saved,arrived:'yes'},g.routes),false)
  const resumed=new Session(g.routes,g.table,g.ground)
  resumed.start(saved)
  assert.equal(surfaceTrip(resumed).status,'Last stop')
  assert.equal(at(300).last,false)
  for(let i=0;i<200;i++)resumed.advance(.25)
  assert.equal(surfaceTrip(resumed).last,false)

  const boarded=fixture('ride')
  assert.equal(surfaceTrip(boarded).last,false,'somebody who boards at the first stop')
})
