// Ride tram lines on the same roads as the game. Every tram of the timetable drives.
// Lists every touch between a tram and a car, by the exact boxes of both, who stands for a minute or more, and how
// late the tram got. Counts the colours of the signals on which cars pass.
//
//   node qa/one_ride.mjs <city> <line-direction…> [--time=16:30] [--hz=10] [--limit=seconds]
import {parseArgs} from 'node:util'
import {load} from './flow_sweep.mjs'
import {loadTiles,openRegion} from './region.mjs'
import {watchLamps} from './lamps.mjs'
import {Session} from '../web/travel/session.js'
import {trainBody} from '../web/life/traffic/clearance.js'
import {covers} from '../web/life/traffic/flow/streets.js'
import {overlaps} from '../web/life/traffic/index.js'

const {values,positionals:[city,...keys]}=parseArgs({allowPositionals:true,options:{
  time:{type:'string',default:'16:30'},hz:{type:'string',default:'10'},limit:{type:'string',default:'0'}
}})
if(!city||!keys.length)throw Error('Usage: node qa/one_ride.mjs <city> <line-direction…> [--time=16:30]')
const [hours,minutes]=values.time.split(':').map(Number),wanted=hours*3600+minutes*60,hz=Number(values.hz)
const {routes,table,ground,roads}=load(city),openStreets=await openRegion(city,roads,ground,routes)
interface Row {seconds:number;x:number;z:number;clock:number;who:string}
const at=(row:Row)=>row.seconds.toFixed(1)+' s at '+Math.round(row.x)+','+Math.round(row.z)+' from clock '+Math.round(row.clock)+': '+row.who

function ride(key:string){
  const runs=table.runs[key]?.[0]
  if(!runs?.length){console.log(key,'has no weekday runs');return}
  const run=runs.reduce((a,b)=>Math.abs(b.depart[0]-wanted)<Math.abs(a.depart[0]-wanted)?b:a)
  const last=routes[key].serviceCount-1,game=new Session(routes,table,ground)
  const streets=game.roads=openStreets(),flow=streets.flow,lamps=watchLamps(city,ground,routes)
  game.start({mode:'ride',key,index:0,time:Math.floor(run.depart[0])})
  const uid=game.controlled,limit=Number(values.limit)?run.depart[0]+Number(values.limit):run.arrive[last]+900
  const touches=new Map<string,Row>(),stands=new Map<number,Row>(),holds=new Map<string,Row>(),all={touches:[] as Row[],stands:[] as Row[],holds:[] as Row[]}
  const astray=new Set<number>()
  let ownHeld=0,nearbyHeld=0,stop=0,late=0,total=0,arrived:number|undefined,metres=0,standing=0,cars=0,samples=0
  for(let i=0;game.clock<limit&&game.ride;i++){
    if(!(i%hz))loadTiles(city,ground,game.pose.x,game.pose.z)
    game.advance(1/hz)
    const riding=game.controlled===uid&&game.key===key,focus=game.pose
    if(arrived===undefined&&(!riding||game.train.stop===last))arrived=game.clock-run.depart[0]
    const here=game.train.stop??-1
    if(arrived===undefined&&here>stop){
      stop=here
      const behind=Math.max(0,game.clock-run.arrive[stop])
      late=Math.max(late,behind)
      total+=behind
    }
    for(const id of flow.astray())astray.add(id)
    // Without a height, above a trench, a car is not drawn.
    const seen=flow.visible(game.clock,focus.x,focus.z).filter(c=>c.d<330**2&&Number.isFinite(c.y)),boxes=seen.map(c=>covers(c)),now=new Set<string>()
    lamps.look(game,streets,seen)
    for(const t of game.traffic){
      const p=routes[t.key].pose(t.s)
      if(Math.hypot(p.x-focus.x,p.z-focus.z)>330)continue
      const {parts,spec}=trainBody(routes[t.key],t.s,t.stock??'x54',t.flip)
      const body=parts.map((b,j)=>({x:b.x,y:b.y,z:b.z,tx:-Math.sin(b.yaw),tz:-Math.cos(b.yaw),h:spec.lengths[j]/2,w:spec.width/2}))
      for(const [j,car] of seen.entries())if((car.x-p.x)**2+(car.z-p.z)**2<32**2){
        let deep=-1
        for(let m=0;m<1.4;m+=.1)if(boxes[j].some(a=>body.some(b=>overlaps(a,{...b,h:b.h-m,w:b.w-m},0))))deep=m
        if(deep<0)continue
        const id=t.uid+'/'+car.id
        now.add(id)
        let row=touches.get(id)
        if(!row){
          row={seconds:0,x:car.x,z:car.z,clock:game.clock,who:'tram '+t.key+' at '+t.speed.toFixed(1)+' m/s and '+car.type+' '+car.id+' at '+car.speed.toFixed(1)+' m/s'}
          touches.set(id,row);all.touches.push(row)
        }
        row.seconds+=1/hz
        row.who=row.who.replace(/( up to .*)?$/,' up to '+Math.max(deep,Number(/up to ([\d.]+)/.exec(row.who)?.[1]??0)).toFixed(1)+' m deep')
      }
      const by=t.speed<.05&&!t.doors?streets.blocker(t):undefined
      if(by===undefined&&!(t.speed<.05&&!t.doors&&streets.room(t)<1))holds.delete(t.uid)
      else{
        // Match wait_circles' one-second samples on the ridden tram up to arrival.
        if(!(i%hz)){
          nearbyHeld++
          if(arrived===undefined&&t.uid===uid)ownHeld++
        }
        let row=holds.get(t.uid)
        if(!row){holds.set(t.uid,row={seconds:0,x:p.x,z:p.z,clock:game.clock,who:'tram '+t.key+' '+(by===undefined?'by a permit':'by '+by)});all.holds.push(row)}
        row.seconds+=1/hz
      }
    }
    for(const id of touches.keys())if(!now.has(id))touches.delete(id)
    if(i%hz)continue
    samples++
    for(const c of seen){
      if(c.d<215**2){metres+=c.speed;cars++;standing+=Number(c.speed<.05)}
      if(c.speed>=.05){stands.delete(c.id);continue}
      let row=stands.get(c.id)
      if(!row){stands.set(c.id,row={seconds:0,x:c.x,z:c.z,clock:game.clock,who:c.type+' '+c.id});all.stands.push(row)}
      row.seconds++
    }
  }
  const sum=(rows:readonly Row[])=>rows.reduce((s,r)=>s+r.seconds,0).toFixed(0)
  console.log(key,values.time,'arrived after',arrived===undefined?'never':Math.round(arrived)+' s','| late at most',late.toFixed(1),'s, in all',total.toFixed(1),
    's | cars within 215 m',(cars/samples).toFixed(1),'of them standing',(standing/samples).toFixed(2),'driving',(metres*60/samples).toFixed(0),'m a minute | trams held for',sum(all.holds),'s | touches',all.touches.length,'| on a road they may not use',astray.size)
  console.log('  HELD at one-second samples',ownHeld,'s on the ride,',nearbyHeld,'s nearby including the turnaround')
  console.log('  LAMPS cars passed on',JSON.stringify(lamps.passes))
  for(const row of all.touches)console.log('  TOUCH',at(row))
  for(const row of all.holds)if(row.seconds>=15)console.log('  HELD',at(row))
  for(const row of all.stands)if(row.seconds>=90)console.log('  STANDS',at(row))
}
for(const key of keys)ride(key)
