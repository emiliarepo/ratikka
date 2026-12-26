// Ride tram lines in the rush hour and list every circle of road users and trams who each wait for
// the next, wherever they are awake. Nobody in one can move, so any circle that lasts is a lock.
// The cars of all other roads drive along, as in the game, and can hold up those on the tram streets.
// They count in the circles too. One that stands where its road ends waits for nobody, so whoever waits
// a minute for one of them is listed as well.
// It rides on for 15 minutes after the last stop, and names what held the tram for a minute or more.
// A lock on the tram streets alone, or road users that hold the tram for five minutes, fails the check.
// Locks with a car of another road and the waits behind one are only listed, until #1469 is solved.
// Each ride also says how late the tram got and how far the road users within 215 m drove, to compare
// two builds. On GitHub the job summary has these totals in a table.
//
//   node qa/wait_circles.mjs <city> <line-direction…> [--time=16:30] [--least=20]
import {appendFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {load} from './flow_sweep.mjs'
import {loadTiles,openRegion} from './region.mjs'
import {Session} from '../web/travel/session.js'

const {values,positionals:[city,...keys]}=parseArgs({allowPositionals:true,options:{
  time:{type:'string',default:'16:30'},least:{type:'string',default:'20'}
}})
if(!city||!keys.length)throw Error('Usage: node qa/wait_circles.mjs <city> <line-direction…> [--time=16:30] [--least=20]')
const [hours,minutes]=values.time.split(':').map(Number),wanted=hours*3600+minutes*60,least=Number(values.least)
interface Hold {seconds:number;x:number;z:number;clock:number;who:string}
interface Circle {mixed:boolean;seconds:number;behind:number;x:number;z:number;clock:number;nearest:number;who:string[]}
type Id=number|string
const stranger='other road'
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

function ride({routes,table,ground,traffic}:ReturnType<typeof load>,key:string){
  const runs=table.runs[key]?.[0]
  if(!runs?.length){
    console.log(key,'has no weekday runs')
    return {locks:[],holds:[],stuck:[],row:[key,values.time,'no weekday runs']}
  }
  const run=runs.reduce((a,b)=>Math.abs(b.depart[0]-wanted)<Math.abs(a.depart[0]-wanted)?b:a)
  const last=routes[key].serviceCount-1,game=new Session(routes,table,ground)
  game.roads=traffic
  game.start({mode:'ride',key,index:0,time:Math.floor(run.depart[0])})
  const waiting=new Map<Id,Hold>(),stuck:Hold[]=[]
  const uid=game.controlled,limit=run.arrive[last]+900,open=new Map<string,Circle>(),all:Circle[]=[],holds:Hold[]=[],region=openLayer()
  let nearbyHeld=0,stop=0,late=0,total=0,arrived:number|undefined,hold:Hold|undefined,metres=0,standing=0,seconds=0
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
    const focus=game.pose
    if(!(i%10))loadTiles(city,ground,focus.x,focus.z)
    // The controller looks at these cars from its next step on.
    const trams=game.traffic.map(t=>({...routes[t.key].pose(t.s),speed:t.speed})).filter(t=>Math.hypot(t.x-focus.x,t.z-focus.z)<340)
    region.join(traffic)
    region.advance({clock:game.clock,night:0,detail:2,mobile:false,eye:focus,forward:{x:0,z:0},trams,people:[],
      actors:traffic.update({dt:0,clock:game.clock,focus,limit:Infinity,range:320})})
    traffic.around(region.boxes,()=>region.exchange(traffic))
    if(i%10)continue
    const rows=traffic.inspect(focus,2000),users=new Map<Id,User>(rows.map(a=>[a.id,a]))
    const waits=new Map<Id,Id>(),now=new Set<string>()
    for(const a of rows)if(Math.hypot(a.x-focus.x,a.z-focus.z)<215){
      metres+=a.speed
      standing+=Number(a.speed<.05)
    }
    seconds++
    const strangers=new Set<Id>(region.boxes.map(b=>b.id))
    for(const a of rows){
      const other=a.blockerTramUid??a.blockedBy
      if(a.speed<.05&&other!==undefined)waits.set(a.id,other)
      if(a.speed>=.05||other===undefined||!strangers.has(other)){waiting.delete(a.id);continue}
      let wait=waiting.get(a.id)
      if(!wait){
        wait={seconds:0,x:Math.round(a.x),z:Math.round(a.z),clock:Math.round(game.clock),who:a.id+' '+a.kind+' < '+other}
        waiting.set(a.id,wait)
        stuck.push(wait)
      }
      wait.seconds++
    }
    // The cars of the other roads wait for these and for each other.
    for(const {id,by,x,z} of region.flow.waits()){
      waits.set(id,by)
      if(!users.has(id))users.set(id,{id,kind:'car',reason:stranger,x,z,blockedBy:by})
    }
    for(const tram of game.traffic){
      const other=tram.speed<.05&&!tram.doors?traffic.blocker(tram):undefined
      if(other!==undefined){
        waits.set(tram.uid,other)
        const p=routes[tram.key].pose(tram.s)
        if(Math.hypot(p.x-focus.x,p.z-focus.z)<=330)nearbyHeld++
      }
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
        circle={mixed:ids.some(i=>users.get(i)?.reason===stranger),seconds:0,behind:0,x:Math.round(at.x),z:Math.round(at.z),clock:Math.round(game.clock),nearest:away,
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
  const sum=(rows:readonly {seconds:number}[])=>rows.reduce((sum,h)=>sum+h.seconds,0),most=(rows:readonly {seconds:number}[])=>Math.max(0,...rows.map(h=>h.seconds))
  const locks=all.filter(c=>c.seconds>=least),long=stuck.filter(h=>h.seconds>=60),drove=(metres*60/seconds).toFixed(0),stood=(standing/seconds).toFixed(2)
  console.log(key,'arrived after',arrived===undefined?'never':Math.round(arrived)+' s','| late at most',late.toFixed(1),'s, in all',total.toFixed(1),
    's | road users drove',drove,'m a minute,',stood,'stood |',all.length,'circles, longest',most(all),'s | held for',sum(holds),
    's | waited for cars of other roads',sum(stuck),'s')
  console.log('  HELD at one-second samples',sum(holds),'s on the ride,',nearbyHeld,'s nearby including the turnaround')
  const row=[key,values.time,arrived===undefined?'never':Math.round(arrived),late.toFixed(1),sum(holds),drove,stood,locks.filter(c=>!c.mixed).length,locks.filter(c=>c.mixed).length,most(all),sum(stuck),long.length,most(stuck)]
  return {locks,holds:holds.filter(h=>h.seconds>=60),stuck:long,row}
}

let failed=false
const table:(number|string)[][]=[]
const world=load(city),openLayer=await openRegion(city,world.roads,world.ground)
for(const key of keys){
  const {locks,holds,stuck,row}=ride(world,key)
  table.push(row)
  for(const c of locks)console.log('  LOCK',c.seconds,'s at',c.x+','+c.z,'from clock',c.clock,'nearest',c.nearest,'m,',c.behind,'behind:',c.who.join(' | '))
  for(const h of holds)console.log('  HELD',h.seconds,'s at',h.x+','+h.z,'from clock',h.clock,'by',h.who)
  for(const h of stuck)console.log('  BEHIND',h.seconds,'s at',h.x+','+h.z,'from clock',h.clock,'by',h.who)
  failed||=locks.some(c=>!c.mixed)||holds.some(h=>h.seconds>=300)
}
const summary=process.env.GITHUB_STEP_SUMMARY
if(summary){
  const heads=['Ride','Time','Arrived after, s','Late at most, s','Tram held, s','Road users drove, m a minute','Stood',`Locks of ${least} s on tram streets`,'with cars of other roads','Longest circle, s','Waited for cars of other roads, s','Waits of 60 s','Longest wait, s']
  appendFileSync(summary,'\n'+[heads,heads.map(()=>'---'),...table].map(row=>'| '+row.join(' | ')+' |').join('\n')+'\n')
}
if(failed)process.exitCode=1
