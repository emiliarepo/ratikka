// Whether two trains are ever in the same place in the service week, from the running charts.
//   node qa/trains.mjs CITY [DAY [FROM TO]]
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {assertPaths,routesFrom,wholeRoutes,type Pose} from '../web/core/route.js'
import {DutyTable,surfaceRoutes} from '../web/travel/duties.js'
import {LONGEST as FARTHEST,ahead,behind} from '../web/vehicles/long-distance/spec.js'
import {record} from '../web/core/rc.js'
import {halfTrain} from '../web/vehicles/commuter/coupling.js'
import {readRC} from './ajot.mjs'

// Every train is this wide.
const LONGEST=2*FARTHEST,WIDTH=3.2
interface Meeting {keys:string,place:string,uids:readonly [string,string],from:number,to:number}

export function meetings(table:DutyTable,from:number,to:number,step=2){
  const found=new Map<string,Meeting>()
  for(let time=from;time<to;time+=step){
    const on=table.at(time).filter(e=>table.routes[e.key].vehicle==='sm5').map(e=>{
      const route=table.routes[e.key]
      const at=(d:number)=>route.pose(e.s+d),half=halfTrain(route,e.run),from=-behind(route,e.run,half,e.s),to=ahead(route,e.run,half,e.s)
      return {e,p:at((from+to)/2),half:(to-from)/2,
        body:()=>Array.from({length:Math.ceil((to-from)/4)+1},(_,k):Pose=>at(Math.min(to,from+k*4)))}
    }).sort((a,b)=>a.p.x-b.p.x)
    for(const [i,a] of on.entries())for(let j=i+1;j<on.length&&on[j].p.x-a.p.x<LONGEST;j++){
      const b=on[j]
      if(Math.hypot(b.p.x-a.p.x,b.p.z-a.p.z)>a.half+b.half||Math.abs(b.p.y-a.p.y)>3)continue
      const theirs=b.body()
      if(!a.body().some(p=>theirs.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<WIDTH)))continue
      const uids=[a.e.uid,b.e.uid].sort() as [string,string],known=found.get(uids.join())
      if(known)known.to=time
      else found.set(uids.join(),{uids,keys:[a.e.key,b.e.key].sort().join(' '),
        place:Math.round(a.p.x)+','+Math.round(a.p.z),from:time,to:time})
    }
  }
  return [...found.values()]
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [dir='web/city',day,from='0',to='24']=process.argv.slice(2)
  const paths:unknown=wholeRoutes(readRC(dir,'paths'))
  const sharing=record(paths)&&record(paths.sharing)?paths.sharing:{}
  assertPaths(paths)
  const table=new DutyTable(surfaceRoutes(routesFrom(paths),paths.turns),readRC(dir,'timetable'),paths.turns,
    sharing.meets,sharing.opposed)
  const time=(t:number)=>new Date(t*1000).toISOString().slice(11,19)
  let count=0
  for(const d of day===undefined?[0,1,2,3,4,5,6]:[Number(day)]){
    const met=meetings(table,(d*24+Number(from))*3600,(d*24+Number(to))*3600)
    count+=met.length
    for(const {keys,place,uids,from,to} of met)console.log('day',d,time(from),time(to),keys,'at',place,uids.join(' '))
  }
  const runs=[...table.byId.values()].filter(r=>table.routes[r.key].vehicle==='sm5')
  console.log(runs.length+' train runs, '+runs.filter(r=>r.next).length+' go on with another run, '+count+' meetings')
  if(count)process.exitCode=1
}
