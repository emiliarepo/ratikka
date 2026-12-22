import test from 'node:test'
import assert from 'node:assert/strict'
import {Cab,type DriveInput} from '../web/travel/drive.js'
import {Route,type Point} from '../web/core/route.js'
import {Session} from '../web/travel/session.js'
import {Timetable} from '../web/travel/service.js'
import {spacing} from '../web/travel/separation.js'
import {createTraffic,overlaps} from '../web/life/traffic/index.js'
import {trainBody} from '../web/life/traffic/clearance.js'
import type {RoadStart} from '../web/life/traffic/index.js'

function replay(seed:number){
  const key='12-0',week='2026-12-07'
  const route=new Route(key,{length:1400,first:25,last:1375,
    points:Array.from({length:1401},(_,x):Point=>[x,0,0]),speed:Array(1401).fill(45),
    stops:[25,375,675,1025,1375].map(s=>({s,side:1 as const}))})
  const routes={[key]:route}
  const table=new Timetable(routes,{week,routes:{[key]:[78,100,122,144,166,188].map(t=>({
    date:week,trip_id:'trip-'+t, arrivals:[t,t+40,t+80,t+120,t+160],
    departures:[t+2,t+43,t+83,t+123,t+160]
  }))}})
  const game=new Session(routes,table)
  game.start({mode:'drive',key,index:1,time:90})
  const cab=game.train
  assert(cab instanceof Cab)
  let state=seed>>>0
  const next=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  let power=0,brake=0,emergency=false,maxSpeed=0,minGap=Infinity,seen=0,doors=0,reversals=0
  for(let n=0;n<6000;n++){
    const label=():string=>`seed=${seed} frame=${n} clock=${game.clock.toFixed(3)} cab=${cab.s.toFixed(3)} speed=${cab.speed.toFixed(3)}`
    if(n===0||n===12){if(cab.toggleDoors()!=='moving')doors++}
    if(n===105||n===106){if(cab.reverse())reversals++}
    if(next()<.055){
      power=next()<.79?next():0
      brake=next()<.29?next():0
      emergency=next()<.08
    }
    if(next()<.018&&n>112){if(cab.reverse())reversals++}
    if(next()<.012&&n>112){
      const status=cab.toggleDoors()
      if(status==='opening'||status==='closing')doors++
    }
    const input:DriveInput=n<112?{brake:1}:{power,brake,emergency}
    const dt=[1/60,1/30,1/24,1/15,1/120][Math.floor(next()*5)]
    game.advance(dt,input)
    assert.equal(game.train,cab,label())
    assert.ok([cab.s,cab.speed,cab.acceleration,cab.doors].every(Number.isFinite),label())
    assert.ok(cab.s>=0&&cab.s<=route.length,label())
    assert.ok(cab.doors>=0&&cab.doors<=1,label())
    if(cab.doors>0)assert.ok(Math.abs(cab.speed)<=.09,label())
    const cars=game.traffic.filter(e=>e.key===key)
    assert.equal(new Set(cars.map(e=>e.uid)).size,cars.length,label())
    for(const tram of cars){
      seen++
      const gap=Math.abs(tram.s-cab.s)
      minGap=Math.min(minGap,gap)
      assert.ok(gap>=spacing-.03,`${label()} tram=${tram.uid} gap=${gap.toFixed(4)}`)
    }
    maxSpeed=Math.max(maxSpeed,Math.abs(cab.speed))
  }
  assert.ok(seen>1000&&maxSpeed>2&&doors>=2&&reversals>=2,JSON.stringify({seed,seen,maxSpeed,doors,reversals}))
  return {seen,maxSpeed,minGap,doors,reversals,s:cab.s,clock:game.clock}
}

for(const seed of [0x142a,0x911d,0xc0ffee]){
  test(`seeded control jitter preserves cab invariants around traffic (seed ${seed})`,t=>{
    const report=replay(seed)
    assert.deepEqual(report,replay(seed))
    t.diagnostic(JSON.stringify(report))
  })
}

for(const seed of [0x142a,0xc0ffee]){
  test(`crossing stays clear through seeded cab inputs (seed ${seed})`,t=>{
    const key='12-0',week='2026-12-07',cross=108
    const route=new Route(key,{length:400,first:40,last:365,
      points:Array.from({length:401},(_,x):Point=>[x,0,0]),speed:Array(401).fill(45),
      stops:[40,50,365].map(s=>({s,side:1 as const}))})
    const routes={[key]:route}
    const table=new Timetable(routes,{week,routes:{[key]:[]}})
    const ground={surface:(_x:number,_z:number,y:number)=>({y,kind:'street',blocked:false}),
      move:()=>false,spawn:()=>null}
    const edge=(x:number,v:number)=>{
      const p:Point[]=[[x,0,-108],[x,0,100]]
      const next:[number,Point[]][]=[[0,[p[1],[390,0,105],[390,0,-110],p[0]]]]
      return {p,v,next,w:1}
    }
    const starts:RoadStart[]=[
      {id:11,kind:'car',edge:0,s:38,speed:5},
      {id:12,kind:'cycle',edge:0,s:41,speed:3}
    ]
    const traffic=createTraffic({version:1,modes:{car:[edge(cross,5)],cycle:[edge(cross+4,3)]}},ground,routes,starts)
    const game=new Session(routes,table,ground)
    game.roads=traffic
    game.start({key,mode:'drive',index:1,time:95})
    const cab=game.train
    assert(cab instanceof Cab)
    const nearby=new Set<number>(),past=new Set<number>()
    const focus={x:cross,z:0}
    let min=Infinity,seen=0,interacting=0,wentBack=false
    let rng=seed
    const rand=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296)
    const inspect=(frame:number)=>{
      const {parts,spec}=trainBody(route,cab.s,game.stock,cab.flip)
      const rows=traffic.update({dt:0,focus,limit:Infinity})
      assert.equal(rows.length,2)
      for(const row of rows){
        const {id,x,z,yaw,kind}=row
        const distance=Math.hypot(x-cab.s,z)
        if(distance<63)nearby.add(id)
        if(distance<35&&Math.abs(z)<12&&Math.abs(cab.speed)>.5)interacting++
        if(z>5)past.add(id)
        if(frame===-1)assert.ok(z< -30&&distance>60,'clean fixture start')
        const road={...row,tx:-Math.sin(yaw),tz:-Math.cos(yaw),h:kind==='cycle'?1:2.4,w:kind==='cycle'?.38:.97}
        for(const [i,p] of parts.entries()){
          const body={...p,tx:-Math.sin(p.yaw),tz:-Math.cos(p.yaw),h:spec.lengths[i]/2,w:spec.width/2}
          assert.ok(!overlaps(body,road),`seed=${seed} frame=${frame} road=${id} s=${cab.s} x=${x} z=${z}`)
        }
        min=Math.min(min,distance)
        seen++
      }
    }
    inspect(-1)
    assert.equal(cab.toggleDoors(),'opening')
    let elapsed=0,opened=false,closed=false,reversed=false,restored=false
    for(let i=0;i<3200;i++){
      if(elapsed>1.5&&!closed){opened=cab.doors>.98;assert.equal(cab.toggleDoors(),'closing');closed=true}
      if(elapsed>3.9&&!reversed){assert.ok(cab.reverse());reversed=true}
      if(elapsed>5.9&&!restored&&Math.abs(cab.speed)<.02){assert.ok(cab.reverse());restored=true}
      const sustained=elapsed>=14
      const input:DriveInput=elapsed<3.9||reversed&&!restored&&elapsed>5.2?{brake:1}:
        sustained||reversed&&!restored?{power:1}:{power:rand()<.78?.2+.8*rand():0,brake:rand()<.26?rand():0,emergency:rand()<.04}
      const dt=[1/60,1/30,1/24,1/15,1/120][Math.floor(rand()*5)]
      game.advance(dt,input)
      elapsed+=dt
      wentBack||=cab.s<49.4
      inspect(i)
      if(sustained&&cab.s>cross+45&&past.size===starts.length)break
    }
    assert.ok(opened&&wentBack&&restored,JSON.stringify({opened,wentBack,restored}))
    assert.deepEqual([...nearby].sort(),[11,12],'both car and cyclist approached the tram')
    assert.ok(interacting>0,'moving cab approached occupied crossing')
    assert.deepEqual([...past].sort(),[11,12],'both road actors crossed')
    assert.ok(cab.s>cross+45,`cab failed to clear crossing: ${cab.s}`)
    t.diagnostic(JSON.stringify({seen,min,interacting,nearby:[...nearby],crossed:[...past],s:cab.s,elapsed}))
  })
}
