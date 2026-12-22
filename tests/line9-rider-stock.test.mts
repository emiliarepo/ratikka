import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {load} from '../qa/flow_sweep.mjs'
import {Session} from '../web/travel/session.js'

const city=process.env.RATIKKA_TRAFFIC_CITY??'web/city'
const packed=process.env.RATIKKA_RUN_PACKED_JAMS==='1'&&
  ['city.json','paths.rc','timetable.rc','traffic.rc'].every(f=>existsSync(join(city,f)))

test('the Line 9 rider and timetable give a shared lane the same tram body',{skip:!packed},()=>{
  const {routes,table,ground,traffic}=load(city)
  const game=new Session(routes,table,ground)
  game.roads=traffic
  game.start({mode:'ride',key:'9-0',time:8*3600})
  const schedule=game.traffic.find(row=>row.uid===game.controlled)
  assert.ok(schedule&&!schedule.parked)
  assert.equal(game.stock,'valmet')
  assert.equal(game.separation.stockFor?.(schedule),game.stock)
  const id=12000130,focus={x:-994.4136856921152,z:454.4469624654023}
  let passedCar=false
  for(let i=0;i<7800;i++){
    game.advance(.1)
    if(i%10!==9)continue
    for(const a of traffic.inspect(focus,180)){
      if(a.id===id&&Math.hypot(a.x-focus.x,a.z-focus.z)>15&&a.x>focus.x+10)passedCar=true
    }
  }
  assert.ok(game.train.s>2700,'the controlled tram proceeds past the original s=2529.5 m hold')
  assert.ok(passedCar,'the original road user advances rather than disappearing from the simulation')
})
