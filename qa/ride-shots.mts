// Plan the shots of the cinematic ride on the real city, without a browser.
//   node qa/ride-shots.mjs STAGE [rides] [seed] [hour]     PHONE=1 for an upright phone
// It rides real services second by second, and reports what the camera would have shown.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {DutyTable,surfaceRoutes} from '../web/travel/duties.js'
import {routesFrom,type Paths} from '../web/core/route.js'
import {Session} from '../web/travel/session.js'
import {Ground,hydrate,type Tile} from '../web/town/ground/spatial.js'
import {Clearance} from '../web/scene/clearance.js'
import {createScenery,tracks} from '../web/screensaver/ride/scenery.js'
import {pause,plan,share,trouble,worth,type Kind} from '../web/screensaver/ride/shots.js'
import {choose,type Told} from '../web/screensaver/ride/cast.js'
import {services} from '../web/screensaver/ride/index.js'

const [stage,rides='12',seed='1',hour='14']=process.argv.slice(2)
if(!stage)throw Error('Name a stage folder')
const read=(name:string):unknown=>{
  const bytes=readFileSync(join(stage,'city',name))
  return JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString())
}
class Tiles extends Map<string,Tile>{
  constructor(private readonly known:ReadonlySet<string>){super()}
  override has(key:string){return this.known.has(key)}
  override get(key:string){
    if(!super.has(key)&&this.known.has(key))this.set(key,hydrate(read('tiles/'+key+'.rc')))
    return super.get(key)
  }
}
Object.assign(globalThis,process.env.PHONE?{innerWidth:390,innerHeight:844}:{innerWidth:1280,innerHeight:720})
let state=Number(seed)
const random=()=>{state=Math.imul(state^state>>>15,1|state);state^=state+Math.imul(state^state>>>7,61|state);return ((state^state>>>14)>>>0)/4294967296}

const paths=read('paths.rc') as Paths&{bridges:Parameters<typeof fitBridges>[0];routes:Parameters<typeof fitBridges>[1]}
paths.bridges=fitBridges(paths.bridges,paths.routes)
const rails=routesFrom(paths),routes=surfaceRoutes(rails,paths.turns)
const table=new DutyTable(routes,read('timetable.rc') as ConstructorParameters<typeof DutyTable>[1],paths.turns)
const ground=new Ground(read('city.json'),paths,section)
ground.tiles=new Tiles(ground.keys)
const clearance=new Clearance(ground),rail=tracks(Object.values(rails)),told:Told[]=[]
const count:Partial<Record<Kind,number>>={},times:number[]=[],sizes:number[]=[],steps:number[]=[],faults:string[]=[]
let cabs=0,sum=0,shots=0,dull=0
for(let n=0;n<Number(rides);n++){
  const time=2*86400+Number(hour)*3600+n*97,game=new Session(routes,table,ground)
  const c=choose(services(game,table,time),told,random)
  if(!c)throw Error('No tram')
  told.push(c)
  const {entry}=c,set=createScenery(game,table,ground,clearance,rail),past:Kind[]=[]
  let clock=0,cab=-Infinity
  game.start({mode:'ride',view:'cab',key:entry.key,rideId:entry.run.uid,offset:entry.offset,time:time+c.start,stock:entry.stock as 'x54',number:entry.number})
  let line=`${c.line} ${c.vehicle}, ${c.place} ${c.seconds} s ${c.beauty.toFixed(2)}:`
  for(let film=0;film<c.seconds;){
    for(let skip=pause(set,game.clock);skip>0;skip-=.25)game.advance(.25)
    const start=game.clock,work=plan(set,start,past,random),began=performance.now()
    let step
    do{const at=performance.now();step=work.next();steps.push(performance.now()-at)}while(!step.done)
    times.push(performance.now()-began)
    const shot=step.value
    past.push(shot.kind)
    if(shot.kind==='cab'){if(clock-cab<45)cabs++;cab=clock}
    clock+=shot.seconds
    count[shot.kind]=(count[shot.kind]??0)+1
    shots++;sum+=shot.score
    if(shot.score<.3)dull++
    line+=` ${shot.kind} ${shot.score.toFixed(2)}`
    let bad=0
    for(let t=0;t<shot.seconds;t+=.25){
      game.advance(.25)
      if(!shot.look)continue
      const view=shot.look(t+.25,game.train.s),why=trouble(set,view.eye)
      if(t===Math.floor(shot.seconds/2))sizes.push(share(set,view,game.train.s).fills)
      if(why)faults.push(`${entry.key} at ${Math.round(game.train.s)}: ${shot.kind} ${why}`)
      bad=worth(set.now(),view,game.train.s,shot.kind!=='wide')<.4?bad+.25:0
      if(bad>1.2){line+=' (given up)';past.push('cab');film+=t-shot.seconds;break}
    }
    film+=shot.seconds
  }
  console.log(line)
}
const at=(list:number[],q:number)=>list.sort((a,b)=>a-b)[Math.floor(q*(list.length-1))].toFixed(1)
console.log(JSON.stringify({shots,mean:+(sum/shots).toFixed(2),dull,'cab too soon':cabs,'fills a third':+(sizes.filter(v=>v>.33).length/sizes.length).toFixed(2),count,'ms per plan':[at(times,.5),at(times,.95)],'ms per step':[at(steps,.5),at(steps,.99),at(steps,1)],faults:faults.length}))
for(const f of faults.slice(0,10))console.log(f)
