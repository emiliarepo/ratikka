// Ride tram lines in the rush hour and list every circle of road users and trams who each wait for
// the next, wherever they are awake. Nobody in one can move, so any circle that lasts is a lock.
// A lasting circle, a missed arrival, a tram held for five minutes or any tram contact fails the check.
// Each ride also says how late the tram got and how far the road users within 215 m drove, to compare
// two builds. On GitHub the job summary has these totals in a table.
//
//   node qa/wait_circles.mjs <city> <line-direction…> [--time=16:30] [--least=20]
import {appendFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {load} from './flow_sweep.mjs'
import {loadTiles,openRegion,roadSample,reportDelays} from './region.mjs'
import {trainBody} from '../web/life/traffic/clearance.js'
import {overlaps} from '../web/life/traffic/index.js'
import {roof} from '../web/ui/photo/roofs.js'
import {x34Spec} from '../web/vehicles/x34/spec.js'
import {valmetSpec} from '../web/vehicles/valmet/spec.js'
import {Session} from '../web/travel/session.js'

const {values,positionals:[city,...keys]}=parseArgs({allowPositionals:true,options:{
  time:{type:'string',default:'16:30'},least:{type:'string',default:'20'}
}})
if(!city||!keys.length)throw Error('Usage: node qa/wait_circles.mjs <city> <line-direction…> [--time=16:30] [--least=20]')
const [hours,minutes]=values.time.split(':').map(Number),wanted=hours*3600+minutes*60,least=Number(values.least)
if(!Number.isInteger(least)||least<1||least>20)throw Error('--least must be a whole number from 1 to 20 seconds')
const rule='Queues and signals can hold traffic without a circle of waits. '+
  'A brief circle can clear as a driver gives way. '+
  `Every circle lasting ${least} s or more fails, including those with cyclists, out of view or during a turnaround. `+
  'A missed arrival, tram contact or a nearby tram held for 300 s also fails.'
interface Hold {seconds:number;x:number;z:number;clock:number;who:string}
interface Delay extends Hold {id:Id; snapshots?:unknown[]}
interface Circle {seconds:number;behind:number;x:number;z:number;clock:number;nearest:number;who:string[]}
type Id=number|string
interface User {id:number;kind:string;x:number;z:number;reason?:string;blockedBy?:Id;blockerTramUid?:string}

/** Every circle among those who stand, given who each of them waits for. */
export function circles(waits:ReadonlyMap<Id,Id>){
  const done=new Set<Id>(),found:Id[][]=[]
  for(const start of waits.keys()){
    const path:Id[]=[]
    let next:Id|undefined=start
    while(next!==undefined&&waits.has(next)&&!done.has(next)){
      done.add(next)
      path.push(next)
      next=waits.get(next)
    }
    const from=next===undefined?-1:path.indexOf(next)
    if(from>=0)found.push(path.slice(from))
  }
  return found
}
/** How many stand behind a circle without being part of it. */
function queue(waits:ReadonlyMap<Id,Id>,circle:readonly Id[]){
  let count=0
  for(const id of waits.keys()){
    const seen=new Set<Id>()
    let next:Id|undefined=id
    while(next!==undefined&&!seen.has(next)&&!circle.includes(next)){
      seen.add(next)
      next=waits.get(next)
    }
    if(seen.size&&next!==undefined&&circle.includes(next))count++
  }
  return count
}

/** Who holds the tram, who holds them, and so on. */
function chain(first:Id,users:ReadonlyMap<Id,{kind:string;reason?:string;blockedBy?:Id;blockerTramUid?:string}>){
  const names:string[]=[],seen=new Set<Id>()
  let next:Id|undefined=first
  for(;next!==undefined&&!seen.has(next);){
    const a=users.get(next)
    seen.add(next)
    names.push([next,a?.kind??'tram',a?.reason??''].join(' ').trim())
    next=a?.blockerTramUid??a?.blockedBy
  }
  return names.join(' < ')+(next===undefined?'':' < '+next)
}

// Centred desktop camera, 16:9 at the default 66° vertical field of view.
// Test the car centre against building roofs as in cars_in_view. Other road
// users, window pillars and trees are not part of this geometric estimate.
function cabCars(game:Session,ground:ReturnType<typeof load>['ground'],cars:readonly {x:number;y:number;z:number;speed:number;type?:string}[]){
  const {stock,train,route}=game,{parts}=trainBody(route,train.s,stock,train.flip)
  const reverse=train.direction===-1,back=reverse!==!!train.flip
  const p=parts[back?parts.length-1:0],sign=back?-1:1,tx=-Math.sin(p.yaw)*sign,tz=-Math.cos(p.yaw)*sign
  const eye=stock==='x34'?x34Spec.driver:stock==='valmet'?valmetSpec.driver:{y:1.816,z:-2.962}
  const x=p.x-tx*eye.z,z=p.z-tz*eye.z,y=p.y+eye.y
  const pitch=p.pitch*sign-(stock==='x34'?.283:stock==='valmet'?.17:.087)
  const c=Math.cos(pitch),s=Math.sin(pitch),vertical=Math.tan(33*Math.PI/180)
  let count=0
  next:for(const a of cars){
    if(a.type!=='car'||a.speed<.05)continue
    const dx=a.x-x,dz=a.z-z,dy=a.y+1.2-y,d=Math.hypot(dx,dz),ahead=dx*tx+dz*tz
    if(d>150||ahead<=0)continue
    const half=(c*ahead+s*dy)*vertical
    if(Math.abs(dx*tz-dz*tx)>half*16/9||Math.abs(c*dy-s*ahead)>half)continue
    for(let i=2;i<d;i+=2)if(roof(ground.tiles,x+dx*i/d,z+dz*i/d)>y+dy*i/d)continue next
    count++
  }
  return count
}

function ride({routes,table,ground}:ReturnType<typeof load>,key:string){
  const runs=table.runs[key]?.[0]
  if(!runs?.length){
    console.log(key,'has no weekday runs')
    return {locks:[],holds:[],failed:true,row:[key,values.time,'no weekday runs']}
  }
  const run=runs.reduce((a,b)=>Math.abs(b.depart[0]-wanted)<Math.abs(a.depart[0]-wanted)?b:a)
  const last=routes[key].serviceCount-1,game=new Session(routes,table,ground)
  const traffic=game.roads=openLayer()
  game.start({mode:'ride',key,index:0,time:Math.floor(run.depart[0])})
  const uid=game.controlled,limit=run.arrive[last]+900,open=new Map<string,Circle>(),all:Circle[]=[],holds:Hold[]=[]
  const ahead:number[]=[],sections=routes[key].stops.map(()=>({empty:0,total:0}))
  const encounters=new Map<string,{clock:number,count:number,deep:number,closest:number,car:number,rider:number,x:number,z:number,carAt:number[],riderAt:number[]}>()
  const contacts=new Set<string>(),nearby=new Map<string,Delay>()
  const edges=new Map<Id,{by:Id;clock:number;seconds:number;path?:string;x:number;z:number}>()
  console.log('  START',key,values.time,run.depart[0])
  const finish=(id:Id)=>{
    const edge=edges.get(id)
    if(edge?.path)console.log('  EDGE',key,JSON.stringify({id,...edge}))
    edges.delete(id)
  }
  const done=(delay:Delay)=>{
    if(delay.snapshots)console.log('  HOLD',key,JSON.stringify(delay))
  }
  let longest:Hold|undefined,nearbyHeld=0,stop=0,late=0,total=0,arrived:number|undefined,hold:Hold|undefined,metres=0,standing=0,moving=0,samples=0,seconds=0
  const room=traffic.room
  let lastAt=-1,lastBy:number|string|undefined
  Object.assign(traffic,{room:Object.assign(((t,dir)=>{
    const range=room(t,dir)
    if(t.key===key&&Math.abs(t.s-game.train.s)<2&&range<60){
      const by=traffic.blocker(t,dir)
      if(by!==lastBy||game.clock-lastAt>.9){
        console.log('  ROOM',key,JSON.stringify([game.clock,t.s,t.speed,range,by,t.uid]))
        lastAt=game.clock
        lastBy=by
      }
    }
    return range
  }) as typeof room,room)})
  const report=reportDelays(game,traffic)
  for(let i=0;game.clock<limit&&game.ride;i++){
    if(!(i%10))loadTiles(city,ground,game.pose.x,game.pose.z)
    game.advance(.1)
    // At the last stop the tram turns round and takes on its next run.
    if(arrived===undefined&&game.controlled===uid&&game.train.stop!==undefined&&game.lastStop)arrived=game.clock-run.depart[0]
    const at=game.train.stop??-1
    if(arrived===undefined&&at>stop){
      stop=at
      const behind=Math.max(0,game.clock-run.arrive[stop])
      late=Math.max(late,behind)
      total+=behind
      console.log('  STATION',key,stop,game.clock.toFixed(1),behind.toFixed(1))
    }
    const focus=game.pose
    const rows=traffic.visible(game.clock,focus)
    const [event,cycle,...driving]=[63673,0,1123019138,1548898468,1119896913]
    if(game.clock>event+31)break
    if(game.clock>event-55&&game.clock<event+31){
      const f=traffic.flow,c=f.cars,drivers:Int32Array=f['id']
      const us=driving.map(id=>{
        const j=drivers.findIndex((a,k)=>a===id&&c.link[k]>=0)
        if(j<0)return null
        const k=c.link[j],pos=f['placed'](j)
        return [id,k,f['owner'][k],f['source'][k]>=0?f['owner'][f['source'][k]]:-1,c.s[j],c.v[j],...pos,f['pick'][j],f.riderAhead(id),f.delays?.get(id)?.why,f['held'][j],f['owner'][f['before'][j]],f['links'].length[k],f['plans'].get(j)?.turns,f['plans'].get(j)?.start,f['barred'][j],f['turns'][k]?.map((t:number)=>[t,f['owner'][f['goal'][t]],f['tail'][f['goal'][t]],f['claims'].get(t)]),f.delays?.get(id)?.by,f['make'][j],c.half[j],f['ends'](k,c.half[j]),c.ahead[j],Array.from(f['plans'].get(j)?.zones??[]),f['won'][j],f['kind'][k]]
      })
      const r=traffic.cycles?.inspect(focus,2000).find((a:{id:number})=>a.id===cycle)
      console.log('  STEP',key,JSON.stringify([game.clock,us,r]))
    }
    for(const rider of rows){
      if(rider.kind!=='cycle')continue
      const bike=roadSample(rider).boxes[0]
      for(const car of rows){
        if(car.kind==='cycle'||Math.abs(car.x-bike.x)>14||Math.abs(car.z-bike.z)>14||Math.abs(car.y-bike.y)>1)continue
        const part=roadSample(car).boxes.find(box=>overlaps(box,bike)&&overlaps(box,{...bike,h:1,w:.38}))
        if(!part)continue
        const pair=car.id+'/'+rider.id
        const hit=encounters.get(pair)??{clock:game.clock,count:0,deep:0,closest:Infinity,car:car.id,rider:rider.id,x:bike.x,z:bike.z,carAt:[],riderAt:[]}
        hit.count++
        const distance=Math.hypot(focus.x-bike.x,focus.z-bike.z)
        const deep=overlaps(part,bike,-.1)&&overlaps(part,{...bike,h:1,w:.38},-.1)
        if(deep)hit.deep++
        if(deep&&hit.deep===1||distance<hit.closest&&(deep||!hit.deep)){
          hit.clock=game.clock
          hit.x=bike.x;hit.z=bike.z
          hit.closest=distance
          hit.carAt=[part.x,part.y,part.z,part.tx,part.tz,part.h,part.w,car.speed]
          hit.riderAt=[bike.x,bike.y,bike.z,bike.tx,bike.tz,bike.h,bike.w,rider.speed]
        }
        encounters.set(pair,hit)
      }
    }
    // Check at the traffic step. A crossing can take less than a second.
    for(const t of game.traffic){
      const route=routes[t.key],p=route.pose(t.s)
      if((p.x-focus.x)**2+(p.z-focus.z)**2>330**2)continue
      const near=rows.filter(a=>(a.x-p.x)**2+(a.z-p.z)**2<32**2)
      if(!near.length)continue
      const {parts,spec}=trainBody(route,t.s,t.stock??'x54',t.flip)
      const body=parts.map((b,j)=>({...b,tx:-Math.sin(b.yaw),tz:-Math.cos(b.yaw),h:spec.lengths[j]/2,w:spec.width/2}))
      for(const a of near){
        if(!roadSample(a).boxes.some(box=>body.some(b=>overlaps(box,b))))continue
        const pair=t.uid+'/'+a.id
        if(contacts.has(pair))continue
        contacts.add(pair)
        console.log('  TOUCH',t.key,a.kind,a.id,'at',Math.round(a.x),Math.round(a.z),'clock',game.clock.toFixed(1))
      }
    }
    if(i%10)continue
    report()
    const users=new Map<Id,User>(rows.map(a=>[a.id,a]))
    const waits=new Map<Id,Id>(),now=new Set<string>()
    for(const a of rows)if(Math.hypot(a.x-focus.x,a.z-focus.z)<215){
      if(arrived===undefined&&a.type==='car'&&a.speed>=.05)moving++
      metres+=a.speed
      standing+=Number(a.speed<.05)
    }
    if(arrived===undefined){
      samples++
      if(values.time==='16:30'){
        const count=cabCars(game,ground,rows)
        ahead.push(count)
        const section=sections[stop]
        section.total++
        if(!count)section.empty++
      }
    }
    seconds++
    for(const {id,by,x,z,reason} of traffic.flow.waits()){
      waits.set(id,by)
      users.set(id,{id,kind:users.get(id)?.kind??'car',x,z,reason,blockedBy:by})
    }
    for(const a of traffic.cycles?.inspect(focus,2000)??[]){
      const other=a.blockerTramUid??(typeof a.blockedBy==='number'&&a.blockedBy>=2**31?Math.floor(a.blockedBy/2):a.blockedBy)
      users.set(a.id,{...a,blockedBy:other})
      if(a.speed<.05&&other!==undefined)waits.set(a.id,other)
    }
    const held=new Set<string>()
    for(const tram of game.traffic){
      const other=tram.speed<.05&&!tram.doors?traffic.blocker(tram):undefined
      if(other!==undefined){
        waits.set(tram.uid,other)
        const p=routes[tram.key].pose(tram.s)
        if(Math.hypot(p.x-focus.x,p.z-focus.z)>330)continue
        nearbyHeld++
        held.add(tram.uid)
        const wait=nearby.get(tram.uid)??{id:tram.uid,seconds:0,x:Math.round(p.x),z:Math.round(p.z),clock:Math.round(game.clock),who:tram.key+' by '+chain(other,users)}
        nearby.set(tram.uid,wait)
        wait.seconds++
        if(!longest||wait.seconds>longest.seconds)longest=wait
      }
    }
    // Read the same wait graph as the ride check. Preserve each continuous
    // hold even when the head of the queue changes partway through it.
    const trace=(first:Id)=>{
      const path:unknown[]=[],seen=new Set<Id>(),f=traffic.flow,c=f.cars
      const drivers:Int32Array=f['id']
      let id:Id|undefined=first
      while(id!==undefined&&!seen.has(id)){
        seen.add(id)
        const u=users.get(id),by=waits.get(id)
        const j=typeof id==='number'&&u?.kind!=='cycle'?drivers.findIndex((a,k)=>a===id&&c.link[k]>=0):-1
        if(j>=0){
          const link=c.link[j],owner=f['owner'][link],turn=f['source'][link]>=0
          const grant=f['held'][j],plan=f['plans'].get(j),front=c.ahead[j],target=f['lanes'].get(f['pick'][j])
          const tail=target===undefined?-1:f['tail'][target]
          path.push({id,by,reason:u?.reason??(front>=0&&drivers[front]===by?'queue':f.delays?.get(drivers[j])?.why),
            link,owner,turn,grant,s:+c.s[j].toFixed(2),speed:+c.v[j].toFixed(2),length:+f.links.length[link].toFixed(2),
            next:f['pick'][j],tail:tail<0?undefined:drivers[tail],turns:plan?.turns.slice()})
        }else path.push({id,by,kind:u?.kind,reason:u?.reason})
        id=by
      }
      return path
    }
    for(const [id,wait] of nearby){
      if(!held.has(id)){done(wait);nearby.delete(id);continue}
      if(wait.seconds===20||wait.seconds>20&&wait.seconds%10===0)
        (wait.snapshots??=[]).push([wait.seconds,trace(id)])
    }
    for(const [id,edge] of edges)if(waits.get(id)!==edge.by)finish(id)
    for(const [id,by] of waits){
      const u=users.get(id)
      if(!u)continue
      const edge=edges.get(id)??{by,clock:Math.round(game.clock),seconds:0,x:Math.round(u.x),z:Math.round(u.z)}
      if(++edge.seconds===20)edge.path=chain(id,users)
      edges.set(id,edge)
    }
    const own=game.traffic.find(t=>t.uid===uid),holder=arrived===undefined&&own&&own.speed<.05&&!own.doors?traffic.blocker(own):undefined
    if(holder===undefined)hold=undefined
    else{
      if(!hold){
        hold={seconds:0,x:Math.round(focus.x),z:Math.round(focus.z),clock:Math.round(game.clock),who:''}
        holds.push(hold)
      }
      hold.seconds++
      hold.who=chain(holder,users)
    }
    for(const ids of circles(waits)){
      const id=[...ids].map(String).sort().join('/'),at=ids.map(i=>users.get(i)).find(a=>a!==undefined)
      if(!at)continue
      now.add(id)
      const away=Math.round(Math.hypot(at.x-focus.x,at.z-focus.z))
      let circle=open.get(id)
      if(!circle){
        circle={seconds:0,behind:0,x:Math.round(at.x),z:Math.round(at.z),clock:Math.round(game.clock),nearest:away,
          who:ids.map(i=>[i,users.get(i)?.kind??'tram',users.get(i)?.reason??''].join(' ').trim())}
        open.set(id,circle)
        all.push(circle)
      }
      circle.seconds++
      if(circle.seconds===20)console.log('  CYCLE',key,JSON.stringify({clock:circle.clock,path:trace(ids[0])}))
      circle.nearest=Math.min(circle.nearest,away)
      circle.behind=queue(waits,ids)
    }
    for(const id of open.keys())if(!now.has(id))open.delete(id)
  }
  for(const id of edges.keys())finish(id)
  for(const wait of nearby.values())done(wait)
  const sum=(rows:readonly {seconds:number}[])=>rows.reduce((sum,h)=>sum+h.seconds,0),most=(rows:readonly {seconds:number}[])=>Math.max(0,...rows.map(h=>h.seconds))
  for(const hit of encounters.values())console.log('  RIDER',key,values.time,JSON.stringify(hit))
  const locks=all.filter(c=>c.seconds>=least),drove=(metres*60/seconds).toFixed(0),stood=(standing/seconds).toFixed(2)
  const cars=(moving/Math.max(1,samples)).toFixed(2)
  console.log(key,'arrived after',arrived===undefined?'never':Math.round(arrived)+' s','| late at most',late.toFixed(1),'s, in all',total.toFixed(1),
    's | road users drove',drove,'m a minute,',stood,'stood |',all.length,'circles, longest',most(all),'s | held for',sum(holds),
    's | contacts',contacts.size,'| moving cars within 215 m',cars)
  console.log('  HELD at one-second samples',sum(holds),'s on the ride,',nearbyHeld,'s nearby including the turnaround')
  if(longest)console.log('  LONGEST',longest.seconds,'s at',longest.x,longest.z,'clock',longest.clock,longest.who)
  if(ahead.length){
    for(const [i,{empty,total}] of sections.entries())if(total){
      const stops=routes[key].stops
      console.log('  SECTION',key,i,empty,total,stops[i].name,'to',stops[i+1]?.name)
    }
    ahead.sort((a,b)=>a-b)
    const mid=Math.floor(ahead.length/2),median=(ahead[mid]+ahead[ahead.length-1-mid])/2
    console.log('  CAB',key,median,'median moving cars visible within 150 m,',ahead.filter(n=>!n).length,'empty of',ahead.length,'seconds')
  }
  const row=[key,values.time,arrived===undefined?'never':Math.round(arrived),late.toFixed(1),sum(holds),drove,stood,locks.length,most(all),contacts.size,longest?.seconds??0,cars]
  return {locks,holds:holds.filter(h=>h.seconds>=5),failed:arrived===undefined||contacts.size>0||(longest?.seconds??0)>=300,row}
}

let failed=false
const table:(number|string)[][]=[]
console.log(rule)
const world=load(city),openLayer=await openRegion(city,world.roads,world.ground,world.routes)
for(const key of keys){
  const {locks,holds,row,failed:missed}=ride(world,key)
  table.push(row)
  for(const c of locks)console.log('  LOCK',c.seconds,'s at',c.x+','+c.z,'from clock',c.clock,'nearest',c.nearest,'m,',c.behind,'behind:',c.who.join(' | '))
  for(const h of holds)console.log('  HELD',h.seconds,'s at',h.x+','+h.z,'from clock',h.clock,'by',h.who)
  failed||=missed||locks.length>0
}
const summary=process.env.GITHUB_STEP_SUMMARY
if(summary){
  const heads=['Ride','Time','Arrived after, s','Late at most, s','Tram held, s','Road users drove, m a minute','Stood',`Locks of ${least} s`,'Longest circle, s','Contacts','Longest nearby hold, s','Moving cars within 215 m before arrival']
  appendFileSync(summary,'\n'+rule+'\n\n'+[heads,heads.map(()=>'---'),...table].map(row=>'| '+row.join(' | ')+' |').join('\n')+'\n')
}
if(failed)process.exitCode=1
