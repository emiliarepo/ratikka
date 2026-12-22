import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {load} from '../qa/flow_sweep.mjs'
import {Session} from '../web/travel/session.js'

const city=process.env.RATIKKA_TRAFFIC_CITY??'web/city'
const packed=process.env.RATIKKA_RUN_PACKED_JAMS==='1'&&
  ['city.json','paths.rc','timetable.rc','traffic.rc'].every(f=>existsSync(join(city,f)))

test('Ritarihuone road queue does not pin the Line 4 tram against a bicycle turn',{skip:!packed},()=>{
  const {routes,table,ground,traffic}=load(city)
  const game=new Session(routes,table,ground)
  game.roads=traffic
  game.start({mode:'ride',key:'4-0',time:5*86400+14*3600})
  const focus={x:417.19,z:83.37}
  const observed=new Set<number>()
  for(let i=0;i<6000;i++){
    game.advance(.1)
    if(i%10!==9)continue
    for(const a of traffic.inspect(focus,130)){
      if(a.id!==12000573&&a.id!==12003030)continue
      observed.add(a.id)
    }
  }
  assert.ok(observed.has(12000573)&&observed.has(12003030),'both original road users populated the crossing')
  assert.ok(game.train.s>1700,'the Line 4 tram proceeds beyond the original 1369.5 m hold')
})
