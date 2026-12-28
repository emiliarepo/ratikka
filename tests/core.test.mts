import {onHelsinginkatu} from '../qa/headways.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Route,routesFrom,clock,type Point} from '../web/core/route.js'
import {Timetable,RunningChart} from '../web/travel/service.js'
import {Cab,FixedClock,type DriveInput} from '../web/travel/drive.js'
import {Ground,hydrate,localSurface} from '../web/town/ground/spatial.js'

const synthetic=new Route('12-0',{length:160,first:18,last:142,
  points:Array.from({length:161},(_,i): Point=>[i,2,12]),speed:new Array(161).fill(40),
  stops:[{s:18,side:-1},{s:75,side:1},{s:142,side:1}]})

test('fixed steps, release, brake hold and door interlock',()=>{
  let end: number|undefined
  for(const fps of [15,30,60,90,120,144]){
    const cab=new Cab(synthetic,18)
    assert.equal(cab.toggleDoors(),'opening')
    const clock=new FixedClock()
    const run=(sec: number,controls: DriveInput)=>{
      for(let i=0;i<sec*fps;i++)clock.add(1/fps,dt=>cab.step(dt,controls))
    }
    run(3,{power:1});assert.equal(cab.speed,0);assert.equal(cab.doors,1);assert.equal(cab.doorSide,-1)
    assert(!cab.reverse());cab.toggleDoors()
    run(2,{power:1});assert.equal(cab.speed,0)
    run(7,{power:1});assert(cab.speed>7);assert.equal(cab.toggleDoors(),'moving')
    run(9,{brake:1});assert.equal(cab.speed,0)
    assert(cab.reverse());run(1,{power:1});assert(cab.speed<0)
    if(end)assert.equal(cab.s,end)
    end=cab.s
    assert.equal(clock.ticks,22*120)
  }
})

test('Drive opens at an imperfect stop in either direction, without bypassing movement or platform checks',()=>{
  for(const delta of [-10,-8,8,10]){
    const cab=new Cab(synthetic,75+delta)
    if(delta>0)assert.ok(cab.reverse())
    assert.equal(cab.toggleDoors(),'opening')
    assert.equal(cab.stop,1)
    assert.equal(cab.doorSide,1)
    assert.equal(cab.toggleDoors(),'closing')
  }
  for(const delta of [-10.01,10.01]){
    const cab=new Cab(synthetic,75+delta)
    assert.equal(cab.toggleDoors(),'platform')
    assert.equal(cab.open,false)
  }
  for(const speed of [-.1,.1]){
    const cab=new Cab(synthetic,83)
    cab.speed=speed
    assert.equal(cab.toggleDoors(),'moving')
    assert.equal(cab.open,false)
  }
})

test('paired opposite-side berths resolve to the nearest marker, including with reverse selected',()=>{
  const paired=new Route('12-0',{length:160,first:18,last:142,
    points:Array.from({length:161},(_,i):Point=>[i,2,12]),speed:new Array(161).fill(40),
    stops:[{s:18,side:1},{s:75,side:-1},{s:88,side:1},{s:142,side:1}]})
  for(const [s,stop,side] of [[81,1,-1],[82,2,1]]){
    const cab=new Cab(paired,s)
    assert.ok(cab.reverse())
    assert.equal(cab.toggleDoors(),'opening')
    assert.equal(cab.stop,stop)
    assert.equal(cab.doorSide,side)
  }
})

test('repeated HSL minute timestamps never skip a stop',()=>{
  const chart=new RunningChart(synthetic)
  const run=chart.bind({arrivals:[21000,21000,21060],departures:[21000,21000,21060]})
  for(const [i,t] of run.arrive.entries()){
    const tram=chart.sample(run,t+4)
    assert.equal(tram.s,synthetic.stops[i].s);assert.equal(tram.speed,0);assert.equal(tram.doors,1)
  }
  assert.equal(clock(86400+123),'00:02')
})

const dir=new URL('../web/city/',import.meta.url)
const integration=existsSync(new URL('paths.rc',dir))?test:test.skip
const read=(name: string): unknown=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',dir))).toString())
integration('all weekly journeys stop in order on the matched physical path',()=>{
  const data=read('paths')
  const routes=routesFrom(data),t=new Timetable(routes,read('timetable'))
  const service=t.at(16*3600)
  assert(service.length>=4)
  for(const run of t.byId.values()){
    const route=routes[run.key],chart=t.charts[run.key]
    const top=route.vehicle==='sm5'?Math.max(...route.speed)/3.6+.01:23
    let prev=-1
    for(let time=run.arrive[0];time<run.depart.at(-1)!;time+=3){
      const {s,speed}=chart.sample(run,time)
      assert(s>=prev&&speed>=0&&speed<top)
      prev=s
    }
    for(const [i,stop] of route.stops.entries()){
      // A train passes the edge of the map without a stop.
      if(stop.edge)continue
      const p=chart.sample(run,run.arrive[i]+3)
      assert(p.doors===(stop.closed?0:1)&&p.s===stop.s&&p.doorSide===stop.side)
    }
  }
  const expected={'12':1691,'13':930,'11':792}
  for(const [line,count] of Object.entries(expected)){
    if(routes[line+'-0'])assert.equal([...t.byId.values()].filter(r=>r.key.startsWith(line+'-')).length,count)
  }
  for(const route of Object.values(routes)){
    for(let s=route.first;s<route.last;s+=.9){
      const a=route.pose(s),b=route.pose(s+.9)
      const limit=onHelsinginkatu(a.x,a.z)?.072:.067
      assert(Math.abs(a.grade)<limit,`${route.key} at ${s} m has grade ${a.grade}`)
      assert(Math.abs(a.tx-b.tx)+Math.abs(a.tz-b.tz)<.18)
    }
    // These few trains run only between one station and the edge of the map, early or late.
    if(route.stops.length===2&&route.stops.some(stop=>stop.edge))continue
    const ride=t.ride(route.key,1,16*3600)
    assert(ride)
    assert.equal(t.at(ride.time).find(r=>r.uid===ride.uid)?.stop,1)
  }
})
integration('first island overlays surveyed bare ground on both approaches',()=>{
  const data=read('paths'),routes=routesFrom(data)
  const map=new Ground({cells:['-1_-1'],sea:.2,materials:[]},data,()=>{throw new Error('Unexpected bridge section for the island fixture')})
  const tile=hydrate(read('tiles/-1_-1'))
  map.tiles.set(tile.key,tile)
  for(const dir of ['12-0','12-1']){
    const r=routes[dir],p=r.pose(dir==='12-0'?r.first:r.last,-2.14),q=map.surface(p.x,p.z)
    assert.equal(q.kind,'platform')
    assert(Math.abs(q.y-p.y-.27)<.005)
    assert(q.y>localSurface(tile,p.x,p.z).y)
  }
})
