// Ride tram lines in the rush hour and list every circle of road users and trams who each wait for
// the next, wherever they are awake. Nobody in one can move, so any circle that lasts is a lock.
// It rides on for 15 minutes after the last stop. Each line also says how late the tram got, and how
// far the road users within 215 m drove, to compare two builds.
//
//   node qa/wait_circles.mjs <city> <line-direction…> [--time=16:30] [--least=20]
import {parseArgs} from 'node:util'
import {load} from './flow_sweep.mjs'
import {Session} from '../web/travel/session.js'

const {values,positionals:[city,...keys]}=parseArgs({allowPositionals:true,options:{
  time:{type:'string',default:'16:30'},least:{type:'string',default:'20'}
}})
if(!city||!keys.length)throw Error('Usage: node qa/wait_circles.mjs <city> <line-direction…> [--time=16:30] [--least=20]')
const [hours,minutes]=values.time.split(':').map(Number),wanted=hours*3600+minutes*60,least=Number(values.least)
interface Circle {seconds:number;behind:number;x:number;z:number;clock:number;nearest:number;who:string[]}
type Id=number|string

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

function ride({routes,table,ground,traffic}:ReturnType<typeof load>,key:string){
  const runs=table.runs[key]?.[0]
  if(!runs?.length){
    console.log(key,'has no weekday runs')
    return []
  }
  const run=runs.reduce((a,b)=>Math.abs(b.depart[0]-wanted)<Math.abs(a.depart[0]-wanted)?b:a)
  const last=routes[key].serviceCount-1,game=new Session(routes,table,ground)
  game.roads=traffic
  game.start({mode:'ride',key,index:0,time:Math.floor(run.depart[0])})
  const uid=game.controlled,limit=run.arrive[last]+900,open=new Map<string,Circle>(),all:Circle[]=[]
  let stop=0,late=0,total=0,arrived:number|undefined,metres=0,standing=0,seconds=0
  for(let i=0;game.clock<limit&&game.ride;i++){
    game.advance(.1)
    // At the last stop the tram turns round and takes on its next run.
    const riding=game.controlled===uid&&game.key===key
    if(arrived===undefined&&(!riding||game.train.stop===last))arrived=game.clock-run.depart[0]
    const at=game.train.stop??-1
    if(arrived===undefined&&at>stop){
      stop=at
      const behind=Math.max(0,game.clock-run.arrive[stop])
      late=Math.max(late,behind)
      total+=behind
    }
    if(i%10)continue
    const focus=game.pose,rows=traffic.inspect(focus,2000),users=new Map<Id,typeof rows[number]>(rows.map(a=>[a.id,a]))
    const waits=new Map<Id,Id>(),now=new Set<string>()
    for(const a of rows)if(Math.hypot(a.x-focus.x,a.z-focus.z)<215){
      metres+=a.speed
      standing+=Number(a.speed<.05)
    }
    seconds++
    for(const a of rows){
      const other=a.blockerTramUid??a.blockedBy
      if(a.speed<.05&&other!==undefined)waits.set(a.id,other)
    }
    for(const tram of game.traffic){
      const other=tram.speed<.05&&!tram.doors?traffic.blocker(tram):undefined
      if(other!==undefined)waits.set(tram.uid,other)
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
      circle.nearest=Math.min(circle.nearest,away)
      circle.behind=queue(waits,ids)
    }
    for(const id of open.keys())if(!now.has(id))open.delete(id)
  }
  console.log(key,'arrived after',arrived===undefined?'never':Math.round(arrived)+' s','| late at most',late.toFixed(1),'s, in all',total.toFixed(1),
    's | road users drove',(metres*60/seconds).toFixed(0),'m a minute,',(standing/seconds).toFixed(2),'stood |',all.length,'circles, longest',Math.max(0,...all.map(c=>c.seconds)),'s')
  return all.filter(c=>c.seconds>=least)
}

let locks=0
const world=load(city)
for(const key of keys)for(const c of ride(world,key)){
  locks++
  console.log('  LOCK',c.seconds,'s at',c.x+','+c.z,'from clock',c.clock,'nearest',c.nearest,'m,',c.behind,'behind:',c.who.join(' | '))
}
if(locks)process.exitCode=1
