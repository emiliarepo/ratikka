import test from 'node:test'
import assert from 'node:assert/strict'
import {journeyCommand} from '../web/ui/journey-command.js'
import {isSessionSave} from '../web/core/session.js'
import {journey,relativeDoor} from '../web/ui/guidance.js'
import {Cab} from '../web/core/drive.js'
import {tramSession as fixture} from './fixtures/tram-session.mjs'

test('door arrow follows the camera through a full turn and wraparound',()=>{
  const player={x:7,z:-3,bearing:0}
  for(const [x,z,angle] of [[7,-10,0],[12,-3,90],[2,-3,-90],[7,2,180]]){
    assert.equal(relativeDoor(player,{x,z}),angle)
  }
  player.bearing=Math.PI*2+Math.PI/2
  assert.equal(relativeDoor(player,{x:7,z:-4}),-90)
  player.bearing=-Math.PI*.98
  assert.ok(Math.abs(relativeDoor(player,{x:7,z:3}))<=4)
})
test('a stopped tram shows the actual stop and interlock, then the next distance',()=>{
  const g=fixture()
  assert.equal(journey(g).name,'Nihti')
  assert.equal(journey(g).doors,true)
  assert.equal(journey(g).warning,'')
  assert(g.train instanceof Cab)
  g.train.toggleDoors()
  for(let i=0;i<170;i++)g.advance(1/60,{})
  assert.equal(journey(g).action,'exit')
  assert.equal(journey(g).status,'Doors right')
  assert(g.train instanceof Cab)
  g.train.toggleDoors()
  assert.equal(journey(g).closing,true)
  assert.equal(journey(g).locking,true)
  for(let i=0;i<170;i++)g.advance(1/60,{})
  assert.equal(journey(g).locking,false)
  Object.assign(g.train,{s:75,speed:5})
  const moving=journey(g)
  assert.equal(moving.name,'Asemapäällikönkatu')
  assert.equal(moving.status,'Next · 150 m')
  assert.equal(moving.progress,.25)
  assert.equal(moving.doors,false)
  assert.equal(moving.warning,'')
})
test('warnings have one priority and never instruct a stopped driver to brake',()=>{
  const g=fixture()
  Object.assign(g.train,{s:211,speed:7})
  assert.equal(journey(g).warning,'Brake for stop')
  g.train.speed=10
  assert.equal(journey(g).warning,'Slow to 30 km/h')
  g.train.emergency=true
  assert.equal(journey(g).warning,'Emergency brake')
  Object.assign(g.train,{emergency:false,s:225,speed:0})
  assert.equal(journey(g).warning,'')
  assert.equal(journey(g).terminal,false)
  g.train.s=325
  assert.equal(journey(g).terminal,true)
  assert(g.train instanceof Cab)
  g.train.toggleDoors()
  assert.equal(journey(g).terminal,false)
})
test('the walking callout distinguishes waiting and a specific tram at a shared stop',()=>{
  const g=fixture('walk')
  const waiting=journey(g)
  assert.equal(waiting.board,null)
  assert.equal(waiting.nearby,true)
  assert.match(waiting.detail,/^13 /)
  assert.ok(g.wait())
  const nearby=journey(g)
  assert(nearby.board&&nearby.boarding)
  assert.equal(nearby.board.key,'13-0')
  assert.equal(typeof nearby.boarding.angle,'number')
  assert.ok(g.board())
  const aboard=journey(g)
  assert.equal(aboard.ride,true)
  assert.equal(aboard.board,null)
  assert.equal(aboard.doors,false)
  assert.equal(aboard.warning,'')
})

test('tram and street Continue use the same commands as the Metro commute',()=>{
  let game=fixture('walk')
  const command=(name:string)=>journeyCommand(name,game)
  command('wait')
  assert(journey(game).board)
  assert(command('transfer')?.transition)
  assert(command('take')?.transition)
  assert.equal(journey(game).doorLabel,'Close doors')
  command('doors')
  let braking=false,continued=false
  for(let i=0;i<60*90;i++){
    const {speed,s}=game.train
    if(speed>5&&!continued){
      assert.match(command('doors')?.message??'',/stop/)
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
  assert.equal(journey(game).doorLabel,'Open doors')
  command('doors')
  for(let i=0;i<200;i++)game.advance(1/60,{})
  assert(command('transfer')?.transition)
  assert(game.walking&&game.parked)
})
