// Noon departures with phone traffic, platform queues and the normal 4× simulation at ten pictures a second.
import assert from 'node:assert/strict'
import {readRC} from './ajot.mjs'
import {load} from './flow_sweep.mjs'
import {openRegion,loadTiles,reportDelays} from './region.mjs'
import {Session} from '../web/travel/session.js'
import {Priority,validData} from '../web/travel/signals.js'
import {createWalkers} from '../web/life/walkers/index.js'
import {walkerNetwork} from '../web/scene/scene-data.js'
import {levelPaths} from '../web/town/ground/spatial.js'

const [city,...keys]=process.argv.slice(2)
const count=Number(process.env.DEPARTURES??1)
const {routes,table,roads,ground,paths}=load(city),open=await openRegion(city,roads,ground,routes)
const signals=readRC(city,'signals'),people=readRC(city,'walkers')
assert.ok(validData(signals)&&walkerNetwork(people)&&levelPaths(paths))
for(const key of keys)for(const {departure} of table.next(key,0,43200,count)){
  ground.tiles.clear()
  const walkers=createWalkers(people,ground,routes,paths)
  let visible:ReturnType<typeof walkers.update>=[],users:ReturnType<ReturnType<typeof open>['visible']>=[]
  const game=new Session(routes,table,ground),traffic=game.roads=open()
  game.signals=new Priority(signals.movements)
  game.roadUsers=()=>users
  traffic.scale(0,true)
  game.start({mode:'ride',key,index:0,time:departure-.1})
  game.rate=4
  const uid=game.controlled,start=game.clock
  assert.ok(uid)
  let since=start,longest=0,stuck=0,arrived=false
  const report=reportDelays(game,traffic)
  for(let i=0;game.clock-start<7200&&game.ride&&game.controlled===uid;i++){
    if(i%2===0)loadTiles(city,ground,game.pose.x,game.pose.z)
    game.advance(.1)
    const {train,pose:focus,clock}=game
    if(game.lastStop&&train.stop!==undefined){arrived=true;break}
    if(i%2===0){
      const forward={x:focus.tx,z:focus.tz}
      traffic.others=visible.filter(a=>!a.aboard&&a.pose!=='cycle').map(a=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:.4,w:.4,speed:a.speed,crossing:a.crossing}))
      users=traffic.visible(clock,focus).filter(a=>a.d<320**2)
      const player={s:game.car.s,uid,key,stock:game.stock,speed:train.speed,doors:train.doors,doorSide:train.doorSide,flip:train.flip,player:true}
      visible=walkers.update({roads:traffic.flow,clock,focus,forward,trams:[...game.others,player],cars:users,walking:false,limit:22,rush:false})
    }
    if(i%2===0)report()
    if(train.speed>=.05||(train.stop??-1)>=0)since=clock
    if(clock-since>longest){longest=clock-since;stuck=train.s}
    if(longest>180)break
  }
  console.log('PLATFORM',key,arrived?'arrived':'failed',uid,'longest',longest.toFixed(1),'s at',stuck.toFixed(1),'m',game.waiting,'duration',Math.round(game.clock-start))
  if(!arrived)process.exitCode=1
}
