// node qa/cars_in_view.mjs web/city [11-0 ...] [--rate=1,8] [--hz=30] [--metres=1200] [--from=0] [--time=17:30] [--phone=1] [--late=20] [--reach=200] [--all]
// Rides a tram with the chase camera and lists every vehicle that appears, vanishes or jumps in plain view.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readRC} from './ajot.mjs'
import {routesFrom} from '../web/core/route.js'
import {finite,list,record} from '../web/core/rc.js'
import {DutyTable,dutyRoutes} from '../web/travel/duties.js'
import {Session} from '../web/travel/session.js'
import {createSharing} from '../web/travel/sharing/index.js'
import {Ground,cellKey,hydrate} from '../web/town/ground/spatial.js'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {decodeHorizon} from '../web/town/ground/horizon.js'
import {cityCars,createTraffic} from '../web/life/traffic/index.js'
import {RegionTraffic,roadRequest} from '../web/life/traffic/flow/region.js'
import {readRoads} from '../web/life/traffic/flow/roads.js'
import {CityView} from '../web/scene/city.js'
import {roof} from '../web/ui/photo/roofs.js'
import {bridgeFittings} from './waychecks/paths.mjs'

const args=process.argv.slice(2),[dir='web/city',...keys]=args.filter(a=>!a.startsWith('--'))
const option=(name:string,other:string)=>args.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3)??other
const rates=option('rate','1,8').split(',').map(Number),hz=Number(option('hz','30')),reach=Number(option('reach','200'))
const metres=Number(option('metres','1200')),from=Number(option('from','0')),phone=args.some(a=>a.startsWith('--phone')),quality=Number(option('phone','1')),late=Number(option('late','0'))
const [h,m]=option('time','17:30').split(':').map(Number)

const paths=readRC(dir,'paths'),roads=readRC(dir,'traffic') as Parameters<typeof createTraffic>[0]
const meta:unknown=JSON.parse(readFileSync(join(dir,'city.json'),'utf8'))
assert.ok(record(paths)&&record(meta)&&list(meta.bounds)&&meta.bounds.length===4&&meta.bounds.every(finite))
const raw=routesFrom(paths)
paths.bridges=fitBridges(bridgeFittings(paths.bridges),raw)
const routes=dutyRoutes(raw,paths.turns),table=new DutyTable(routes,readRC(dir,'timetable'),paths.turns)
table.sharing=createSharing(paths.sharing)
const ground=new Ground(meta,paths,section),[x0,z0,x1,z1]=meta.bounds
const bytes=readFileSync(join(dir,'horizon.rc')),{step,h:heights}=await decodeHorizon(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),true)
const city={ground,horizon:{step,h:heights},bounds:[x0,z0,x1,z1] as const,routes:paths.routes as Parameters<typeof roadRequest>[1]['routes']}
const net=await readRoads(roadRequest(roads,city,!phone),()=>Promise.resolve(new Blob([gunzipSync(readFileSync(join(dir,'kartta.rc')))]).stream()))

function load(x:number,z:number){
  for(let u=x-400;u<=x+400;u+=100)for(let v=z-400;v<=z+400;v+=100){
    const key=cellKey(u,v)
    if(ground.keys.has(key)&&!ground.tiles.has(key))ground.tiles.set(key,hydrate(readRC(dir,'tiles/'+key)))
  }
}
// The tiles of a phone: the real choice of what to load next, a quarter of a second for each, one built a frame.
interface Streaming {travel:object;read:string[];desired:Map<string,object>;pending:Map<string,unknown>;loaded:Map<string,object>
  select(x:number,z:number,tx:number,tz:number):void;process():void;pump():void
  update(camera:object,forward:object,ctx:object,skip:boolean,now:number):void}
function streaming(){
  const view=Object.create(CityView.prototype) as Streaming,active=new Map<string,object>(),read:string[]=[]
  ground.tiles.clear()
  Object.assign(view,{travel:{x:0,z:0},fast:false,skipped:0,mobile:true,quality,ultra:false,origin:{x:0,z:0},force:false,generation:0,changed:0,stepCount:0,
    budget:{tiles:0,peak:0},landmarks:[],ground,active,loaded:new Map(),pending:new Map(),desired:new Map(),failed:new Set(),read,
    renderQueue:[],loadQueue:[],unready:new Map(),horizon:{update(){},flush(){},pump(){}},terrain:{cull(){},distant:{children:[]}},
    fit:{tileBytes:()=>undefined},reader:{read(key:string){read.push(key);return new Promise(()=>{})}},
    evict(key:string){active.delete(key);ground.tiles.delete(key)},
    make({key}:{key:string},level:number){active.set(key,{level});ground.tiles.set(key,hydrate(readRC(dir,'tiles/'+key)));view.loaded.delete(key)}})
  const arrivals=new Map<string,number>()
  let known=0
  function arrive(t:number){
    for(;known<read.length;known++)arrivals.set(read[known],t+.25)
    for(const [key,at] of arrivals)if(at<=t){
      arrivals.delete(key);view.pending.delete(key)
      if(view.desired.has(key))view.loaded.set(key,{key})
      view.pump()
    }
  }
  return {
    start(eye:Eye){
      view.select(eye.x,eye.z,eye.dx,eye.dz)
      for(let t=-10;t<0;t+=.05){arrive(t);view.process()}
    },
    frame(eye:Eye,t:number){
      arrive(t)
      // The rest of the city is not here.
      try{view.update({position:eye},{x:eye.dx,y:0,z:eye.dz},{},false,(t+100)*1000)}catch{/* Only its tiles count. */}
    },
  }
}
interface Row {id:number;layer:string;kind:string;x:number;y:number;z:number;speed:number}
interface Eye {x:number;y:number;z:number;dx:number;dz:number}
/** The camera behind the tram, and the way it looks. */
function chase(game:Session):Eye{
  const {route,train}=game,dir=train.direction===-1?-1:1,a=route.pose(train.s-dir*30.7),b=route.pose(train.s+dir*3)
  const d=Math.hypot(b.x-a.x,b.z-a.z)||1
  return {x:a.x,y:a.y+6.56,z:a.z,dx:(b.x-a.x)/d,dz:(b.z-a.z)/d}
}
// A wide screen shows about 45 degrees to each side.
function inside(eye:Eye,a:Row){
  const dx=a.x-eye.x,dz=a.z-eye.z,along=dx*eye.dx+dz*eye.dz
  return dx*dx+dz*dz<reach*reach&&along>0&&Math.abs(dx*eye.dz-dz*eye.dx)<along+3
}
function hidden(eye:Eye,a:Row){
  const n=Math.ceil(Math.hypot(a.x-eye.x,a.z-eye.z)/2)
  for(let i=1;i<n;i++){
    const t=i/n
    if(roof(ground.tiles,eye.x+(a.x-eye.x)*t,eye.z+(a.z-eye.z)*t)>eye.y+(a.y+1.2-eye.y)*t)return true
  }
  return false
}
function ride(key:string,rate:number){
  const traffic=createTraffic(roads,ground,routes,undefined,phone?1:cityCars),game=new Session(routes,table,ground)
  const region=new RegionTraffic({...net,open:net.open.slice()},city,late>0),day=table.runs[key].findIndex(runs=>runs.length>0)
  game.roads=traffic
  game.start({mode:'ride',key,index:0,time:day*86400+h*3600+m*60})
  game.rate=rate
  const start=game.train.s,clock=game.clock,found:{what:string;at:string;d:number;row:Row}[]=[]
  let before=new Map<number,Row>(),eye=chase(game),last=game.clock,frames=0,seen=0
  const tiles=phone?streaming():undefined
  tiles?.start(eye)
  while(Math.abs(game.train.s-start)<from+metres&&game.key===key&&game.clock<clock+3600){
    game.advance(1/hz)
    const was=eye,dt=game.clock-last,now=new Map<number,Row>()
    eye=chase(game);last=game.clock
    if(tiles)tiles.frame(eye,frames/hz)
    else load(eye.x,eye.z)
    const trams=game.traffic.filter(t=>t.uid!==game.controlled).map(t=>({...routes[t.key].pose(t.s),key:t.key,s:t.s,flip:t.flip,speed:t.speed,doors:t.doors}))
    const own={...game.pose,key:game.key,s:game.train.s,flip:game.train.flip,speed:game.train.speed,doors:game.train.doors}
    region.join(traffic)
    const actors=traffic.update({dt:0,clock:game.clock,focus:eye,trams:[...trams,own],limit:Infinity,range:320})
    const joined=frames/hz>=late
    if(joined)region.advance({clock:game.clock,night:0,detail:phone?1:2,mobile:phone,eye,forward:{x:eye.dx,z:eye.dz},actors,
      trams:[...trams,own].filter(t=>(t.x-eye.x)**2+(t.z-eye.z)**2<340*340),people:[]})
    traffic.around(region.boxes,()=>region.exchange(traffic))
    for(const a of actors)now.set(a.id,{...a,layer:'street'})
    if(joined)for(const a of region.flow.visible(game.clock,eye.x,eye.z))now.set(a.id,{...a,layer:'region',kind:a.type})
    if(frames++&&Math.abs(game.train.s-start)>=from){
      const note=(what:string,row:Row,seat:Eye)=>{
        if(!inside(seat,row)||hidden(seat,row))return
        found.push({what,at:`${(game.clock-clock).toFixed(1)} s, ${Math.abs(game.train.s-start).toFixed(0)} m`,d:Math.hypot(row.x-seat.x,row.z-seat.z),row:{...row}})
      }
      for(const a of now.values()){
        const old=before.get(a.id)
        if(inside(eye,a))seen++
        if(!old)note('appears',a,eye)
        else if(Math.hypot(a.x-old.x,a.z-old.z)>Math.max(a.speed,old.speed,1)*dt*1.3+.5){
          note(`jumps ${Math.hypot(a.x-old.x,a.z-old.z).toFixed(1)} m`,a,eye)
        }
      }
      for(const a of before.values())if(!now.has(a.id))note('vanishes',a,was)
    }
    before=new Map([...now].map(([id,a])=>[id,{...a}]))
  }
  console.log(`${key} at ${rate}x, ${hz} Hz${phone?', phone '+quality:''}: ${found.length} in view, ${frames} frames, ${(seen/frames).toFixed(1)} vehicles in view, ${(game.clock-clock).toFixed(0)} s`)
  for(const {what,at,d,row} of found.slice(0,args.includes('--all')?Infinity:25))
    console.log(`  ${what} ${row.layer} ${row.kind} ${row.id} ${d.toFixed(0)} m away at ${at}: ${row.x.toFixed(1)},${row.z.toFixed(1)}, ${row.speed.toFixed(1)} m/s`)
  return found.length
}
let total=0
for(const key of keys.length?keys:['11-0'])for(const rate of rates)total+=ride(key,rate)
if(total)process.exitCode=1
