import test from 'node:test'
import assert from 'node:assert/strict'
import {createMetroTrain,M300_DOOR_WIDTH} from '../web/vehicles/m300/index.js'
import {bayOf,createWheels,wheelDoors} from '../web/life/metro-exchange/wheels.js'
import {boarding,leaving} from '../web/life/walkers/rollers.js'
import {createCarriage} from '../web/life/metro-passengers/index.js'
import {Ride,type Stand} from '../web/life/walkers/wheels.js'
import {aidOf} from '../web/life/people/aid.js'
import type {StreetPerson} from '../web/life/people/index.js'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'

const stocks=['M100','M200','M300'] as const,aids=['pram','chair'] as const
/** Corners of the pram or the chair, and the body of its owner. */
function corners(aid:'pram'|'chair',{person,load}:Stand){
  const half=aid==='pram'?.46:.45,wide=aid==='pram'?.29:.31,c=Math.cos(load.yaw),s=Math.sin(load.yaw)
  const box=[-half,half].flatMap(v=>[-wide,wide].map(u=>({x:load.x+c*u+s*v,z:load.z-s*u+c*v})))
  return aid==='chair'?box:[...box,...[-.24,.24].flatMap(d=>[{x:person.x+d,z:person.z},{x:person.x,z:person.z+d}])]
}

for(const stock of stocks)for(const {end} of wheelDoors)test(`${stock}: the way to the bay at ${end} fits through the door and past the seats`,()=>{
  const bay=bayOf(stock,end)
  for(const aid of aids)for(const side of [-1,1])for(const lane of [-1,1] as const)for(const way of [boarding,leaving]){
    const ride=new Ride(way(aid,bay,side,lane))
    assert.ok(ride.length<13,`${ride.length} s`)
    for(let at=0;at<=ride.length;at+=.05)for(const {x,z} of corners(aid,ride.stand(at))){
      const text=`${aid} ${side} ${lane} ${way.name} ${at.toFixed(2)}: ${x.toFixed(2)} ${z.toFixed(2)}`
      if(Math.abs(x)>1.4&&Math.abs(x)<1.72)assert.ok(Math.abs(z)<M300_DOOR_WIDTH/2-.05,'jamb '+text)
      if(x*side<=1.4)assert.ok(x*side>-1.42,'far wall '+text)
      if(Math.abs(x)>1.4)continue
      const along=z*end
      // Glass beside the doors of an M200, the grab rail and the cabinet of an M300, and the bench of an M100.
      if(stock==='M200'&&Math.abs(Math.abs(z)-.762)<.02)assert.ok(Math.abs(x)<.539,'glass '+text)
      if(stock==='M300'&&Math.abs(Math.abs(z)-.87)<.1)assert.ok(Math.abs(x)<1.4,'post '+text)
      assert.ok(along<(stock==='M300'?2.04:stock==='M100'?2.29:2.7),'end '+text)
      assert.ok(along>-1.2,'seats '+text)
    }
  }
})

test('the bay is free of the passengers who sit and stand in the car',()=>{
  const route={pose:(s:number)=>({x:0,y:0,z:-s,tx:0,tz:-1})},eye={x:0,y:90,z:0}
  for(const stock of stocks){
    const train=createMetroTrain({stock})
    train.update(route,0,0)
    for(let seed=0;seed<40;seed++){
      const people:StreetPerson[]=[]
      createCarriage('high',seed,stock).update(train,0,{draw:p=>{people.push({...p})}},eye)
      for(const {door,end} of wheelDoors){
        const p=train.door(door,'right'),bay=bayOf(stock,end)
        for(const aid of aids)for(const c of corners(aid,new Ride(boarding(aid,bay,1,1)).stand(99)))
          for(const q of people)assert.ok(Math.hypot(c.x-q.x,p.z+c.z-q.z)>.25,`${stock} ${seed}`)
      }
    }
    train.dispose()
  }
})

const network=geometryDir?geometry([]):undefined
/** Everybody with wheels at one station while trains come and go. */
function watch(hz:number,options:{stock:typeof stocks[number];stop:number;seed:number;close?:number;trains?:number}){
  const {service}=network!,route=service.routes[0],stop=route.stops[options.stop],eye=route.pose(stop.s)
  const people:StreetPerson[]=[],bodies={draw:(p:StreetPerson)=>{people.push({...p})}}
  const cast=createWheels(service,options.seed,bodies),model=createMetroTrain({stock:options.stock})
  const runs=route.runs.filter(r=>r.stock===options.stock&&r.calls[options.stop]).slice(0,options.trains??1)
  const frames:{people:StreetPerson[];doors:number;s:number;run:string}[]=[]
  for(const run of runs){
    const call=run.calls[options.stop]
    for(let n=0;n<=24*hz;n++){
      const time=call.arrive-3+n/hz,frame=route.sample(run,time,0)
      if(options.close!==undefined&&n/hz>3+options.close)frame.doors=Math.max(0,Math.min(frame.doors,1-(n/hz-3-options.close)/1.35))
      model.update(route,frame.s,frame.doors,stop.side)
      people.length=0
      cast.update(time,eye,[{model,direction:0,frame}])
      frames.push({people:people.slice(),doors:frame.doors,s:frame.s-stop.s,run:run.id})
    }
  }
  cast.dispose();model.dispose()
  const out=(p:{x:number;z:number})=>Math.abs((p.x-eye.x)*eye.tz-(p.z-eye.z)*eye.tx)
  return {frames,out}
}

test('people with wheels get on and off without jumps, the same at 15 and 60 Hz',{skip:!geometryDir},()=>{
  let on=0,off=0
  for(const stock of stocks)for(let seed=0;seed<8;seed++){
    const [a,b]=[15,60].map(hz=>watch(hz,{stock,stop:2,seed}))
    for(const [{frames,out},hz] of [[a,15],[b,60]] as const){
      for(const [i,{people,s}] of frames.entries()){
        assert.equal(new Set(people.map(p=>p.id)).size,people.length)
        for(const p of people){
          assert.ok(p.aid&&aidOf(p.id,true)===p.aid)
          const before=frames[i-1]?.people.find(q=>q.id===p.id)
          if(i)assert.ok(before,'nobody appears')
          if(before)assert.ok(Math.hypot(p.x-before.x,p.z-before.z)<Math.abs(s-frames[i-1].s)+2.6/hz,`${stock} ${seed} ${i}`)
        }
      }
      if(hz===60)for(const p of frames[0].people){
        const later=frames.at(-1)!.people.find(q=>q.id===p.id)!
        if(out(p)>1.6&&out(later)<1.6)on++
        if(out(p)<1.6&&out(later)>1.6)off++
      }
    }
    const [x,y]=[a,b].map(({frames})=>frames.at(-1)!.people)
    assert.equal(x.length,y.length)
    for(const p of x){
      const q=y.find(q=>q.id===p.id)!
      assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<.05,`${stock} ${seed}: ${p.id}`)
    }
  }
  assert.ok(on>2&&off>2,`${on} on and ${off} off`)
})

test('nobody is in the doorway when the leaves meet, also when the driver closes early',{skip:!geometryDir},()=>{
  for(const seed of [0,1,2,3,4,5,6,7,8,9])for(const close of [2,3,3.6,4.2,4.8,5.4,6,6.6,7.4]){
    const {frames,out}=watch(30,{stock:'M300',stop:2,seed,close})
    for(const {people,doors} of frames)if(doors<.42)for(const p of people){
      const yaw=p.yaw+(p.hold?.yaw??0)
      const {x=0,z=0}=p.hold??{},c=Math.cos(p.yaw),d=Math.sin(p.yaw)
      const load=p.aid==='pram'?{x:p.x+c*x+d*z-Math.sin(yaw),z:p.z+c*z-d*x-Math.cos(yaw)}:p
      assert.ok(Math.abs(out(p)-1.6)>.25&&Math.abs(out(load)-1.6)>.25,`${seed} ${close}: ${p.aid} at ${out(p)} and ${out(load)}, doors ${doors}`)
    }
  }
})

test('platforms never fill up and nobody is lost over many trains',{skip:!geometryDir},()=>{
  const {frames}=watch(15,{stock:'M300',stop:2,seed:3,trains:12})
  for(const [i,{people,run}] of frames.entries()){
    assert.ok(people.length<=6)
    if(i&&frames[i-1].run===run)assert.equal(people.length,frames[i-1].people.length)
  }
})
