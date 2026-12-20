import assert from 'node:assert/strict'
import {load,LoopWatch,reversedCall} from './flow_sweep.mjs'
import {Session} from '../web/core/session.js'
import type {RoadRoom} from '../web/core/separation.js'

const [dir,key,date,rate]=process.argv.slice(2)
const hz=Number(rate)
assert.ok(dir&&(key==='6-0'||key==='6-1')&&(date==='Mon'||date==='Sat')&&(hz===15||hz===60),
  'Expected CITY 6-0|6-1 Mon|Sat 15|60')
const {routes,ground,table,traffic}=load(dir)
const day=date==='Mon'?0:5,offset=day*86400,route=routes[key]
const run=table.runs[key][day].find(r=>r.next&&r.start>=40000)
assert.ok(run?.next&&run.vehicle,'no linked departure')
const game=new Session(routes,table,ground)
game.roads=traffic
const loops=new LoopWatch(),room:RoadRoom=traffic.room
const stalls:{uid?:string,key:string,s:number,time:number,blocker?:number}[]=[]
room.onStall=car=>stalls.push({uid:car.uid,key:car.key,s:car.s,time:game.clock-offset,blocker:traffic.blocker(car)})
const calls:{code?:string,delay:number}[]=[]
let frames=0,local=-Infinity,frozen=0,longest=0,delay=0
let cycle:ReturnType<LoopWatch['sample']>
const last=route.serviceCount-1
try{
  game.start({mode:'walk',key,index:0,time:offset+run.start-8})
  assert.equal(game.boardable()?.uid,run.vehicle)
  assert.ok(game.board())
  while(calls.length<=last){
    const i=calls.length,t=game.train,p=game.pose,stop=route.stops[i]
    assert.equal(game.controlled,run.vehicle)
    assert.equal(game.traffic.filter(e=>e.uid===run.vehicle).length,1)
    assert.ok(!game.separation.staged.has(run.vehicle))
    if(frames%hz===0&&!cycle)cycle=loops.sample(traffic.inspect(p,Infinity),game.clock)
    const chart=game.separation.held.get(run.vehicle)?.local??game.clock-offset
    frozen=chart>local+1e-8?0:frozen+1
    longest=Math.max(longest,frozen/hz)
    local=chart
    assert.ok(frozen<180*hz&&game.clock-offset<run.arrive[last]+900,'stalled or overdue')
    const reverse=reversedCall(run,game.ride?.run.uid,i===last,t.stop)
    if(t.doors>.9&&t.stop!==undefined&&(game.route.stops[t.stop]?.code===stop.code||reverse)){
      const berth=route.pose(stop.s)
      assert.ok(Math.abs(t.speed)<.1&&Math.hypot(p.x-berth.x,p.z-berth.z)<6.5,'wrong berth')
      if(i===last&&route.serviceCount===route.stops.length)assert.equal(game.ride?.run.uid,run.next.uid)
      else assert.equal(t.stop,i)
      assert.ok(game.alight())
      if(i!==last||route.serviceCount===route.stops.length){
        assert.equal(game.boardable()?.uid,run.vehicle)
        assert.ok(game.board())
      }
      const late=game.clock-offset-(i===0?run.start:run.arrive[i])
      calls.push({code:stop.code,delay:late})
      delay=Math.max(delay,late)
      console.error(key,date,hz,stop.code,late.toFixed(2))
      if(i===last)break
    }
    game.advance(1/hz)
    frames++
    const q=game.pose
    assert.ok(Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)<25/hz,'position jump')
  }
  assert.ok(longest<45&&delay<300&&!cycle&&!stalls.length,'hold, delay or road stall')
}finally{
  console.log(JSON.stringify({trip:run.uid,hz,frames,calls,longest,delay,stalls,cycle,
    time:game.clock-offset,s:game.train.s,active:game.ride?.run.uid}))
}
