// node qa/flow_watch.mjs web/city [name=x,z ...] [--grid=1800] [--shard=0/4] [--minutes=7] [--time=16:30] [--hz=15] [--list]
// Stands still in the rush hour and watches the cars on roads without trams:
// who waits, who drives into somebody else and who jumps.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readRC} from './ajot.mjs'
import {Ground,cellKey,hydrate} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {decodeHorizon} from '../web/town/ground/horizon.js'
import {createSite} from '../web/life/traffic/flow/site.js'
import {Flow,type FlowCar} from '../web/life/traffic/flow/index.js'
import {roadRequest} from '../web/life/traffic/flow/region.js'
import {readRoads} from '../web/life/traffic/flow/roads.js'
import {overlaps} from '../web/life/traffic/index.js'
import {finite,list,record} from '../web/core/rc.js'

const args=process.argv.slice(2),[dir='web/city',...spots]=args.filter(a=>!a.startsWith('--'))
const option=(name:string,other:string)=>args.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3)??other
const minutes=Number(option('minutes','7')),hz=Number(option('hz','15')),[h,m]=option('time','16:30').split(':').map(Number)
const grid=Number(option('grid','0')),[shard,shards]=option('shard','0/1').split('/').map(Number)
const places=new Map<string,readonly [number,number]>([['Itäkeskus',[7341,-4472]],['Länsiväylä',[-3386,817]],['Kontula',[7626,-7347]],['Finnoo',[-13050,1512]]])

const paths=readRC(dir,'paths'),meta:unknown=JSON.parse(readFileSync(join(dir,'city.json'),'utf8'))
assert.ok(record(paths)&&record(meta)&&list(meta.bounds)&&meta.bounds.length===4&&meta.bounds.every(finite))
const ground=new Ground(meta,paths,section),bytes=readFileSync(join(dir,'horizon.rc'))
const {step,h:heights}=await decodeHorizon(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),true)
const [x0,z0,x1,z1]=meta.bounds,bounds=[x0,z0,x1,z1] as const,horizon={step,h:heights}
const city={ground,horizon,bounds,routes:paths.routes as Parameters<typeof roadRequest>[1]['routes']}
const net=await readRoads(roadRequest(readRC(dir,'traffic'),city,true),
  ()=>Promise.resolve(new Blob([gunzipSync(readFileSync(join(dir,'kartta.rc')))]).stream()))

const halves={car:2.25,van:2.66,lorry:4.7,artic:8.2,bus:6},flanks={car:.95,van:1.02,lorry:1.25,artic:1.27,bus:1.28}
const box=(a:FlowCar)=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:halves[a.type],w:flanks[a.type]})
interface Seen {x:number;z:number;speed:number;wait:number}

export function watch(name:string,x:number,z:number){
  for(let u=x-576;u<=x+576;u+=192)for(let v=z-576;v<=z+576;v+=192){
    const key=cellKey(u,v)
    if(ground.keys.has(key)&&!ground.tiles.has(key))ground.tiles.set(key,hydrate(readRC(dir,'tiles/'+key)))
  }
  const flow=new Flow({...net,open:net.open.slice()},createSite(ground,horizon,bounds)),clock=h*3600+m*60
  const last=new Map<number,Seen>(),waits=new Map<number,{t:number;x:number;z:number;type:string}>()
  const contacts=new Map<string,{x:number;z:number;deep:number;frames:number}>(),jumps:{d:number;x:number;z:number;id:number}[]=[]
  let cars=0,metres=0,frames=0
  const start=process.cpuUsage()
  let cpu=0
  for(let i=0;i<=minutes*60*hz;i++){
    const now=clock+i/hz,before=process.cpuUsage()
    flow.advance(now,x,z)
    const rows=flow.visible(now,x,z),used=process.cpuUsage(before)
    cpu+=used.user+used.system
    const here=new Set<number>()
    cars+=rows.length;frames++
    for(const a of rows){
      here.add(a.id)
      const was=last.get(a.id)
      if(was){
        const d=Math.hypot(a.x-was.x,a.z-was.z)
        metres+=d
        const extra=d-Math.max(a.speed,was.speed)/hz
        if(extra>.2)jumps.push({d:extra,x:a.x,z:a.z,id:a.id})
        was.wait=a.speed<.6?was.wait+1/hz:0
        if(was.wait>(waits.get(a.id)?.t??0))waits.set(a.id,{t:was.wait,x:a.x,z:a.z,type:a.type})
        was.x=a.x;was.z=a.z;was.speed=a.speed
      }else last.set(a.id,{x:a.x,z:a.z,speed:a.speed,wait:0})
    }
    for(const id of last.keys())if(!here.has(id))last.delete(id)
    if(i%Math.round(hz/5)===0){
      const all=rows.map(box).map((b,j)=>({...b,id:rows[j].id})).sort((a,b)=>a.x-b.x)
      for(let j=0;j<all.length;j++)for(let k=j+1;k<all.length&&all[k].x-all[j].x<17;k++){
        const a=all[j],b=all[k]
        if(Math.abs(a.y-b.y)>1.6||!overlaps(a,b,-.1))continue
        let deep=.1
        while(deep<1.5&&overlaps(a,b,-deep-.1))deep+=.1
        const key=Math.min(a.id,b.id)+'/'+Math.max(a.id,b.id),row=contacts.get(key)
        if(row){row.frames++;if(deep>row.deep)Object.assign(row,{deep,x:a.x,z:a.z})}
        else contacts.set(key,{x:a.x,z:a.z,deep,frames:1})
      }
    }
  }
  const all=[...waits.values()].sort((a,b)=>b.t-a.t),r=Math.round
  return {name,x,z,cars:r(cars/frames),km:r(metres/100)/10,longest:r(all[0]?.t??0),
    over30:all.filter(a=>a.t>30).length,over60:all.filter(a=>a.t>60).length,over90:all.filter(a=>a.t>90).length,
    contacts:contacts.size,jumps:new Set(jumps.map(j=>j.id)).size,far:r(Math.max(0,...jumps.map(j=>j.d))*100)/100,
    cpuMs:r(cpu/1000),
    worst:all.slice(0,6).filter(a=>a.t>30).map(a=>[r(a.t),r(a.x),r(a.z),a.type]),
    touching:[...contacts.values()].sort((a,b)=>b.deep-a.deep).slice(0,8).map(c=>[r(c.deep*10)/10,c.frames,r(c.x),r(c.z)]),
    jumped:jumps.sort((a,b)=>b.d-a.d).slice(0,5).map(j=>[r(j.d*100)/100,r(j.x),r(j.z)])}
}

const jobs:(readonly [string,number,number])[]=[]
if(grid)for(let x=x0+grid/2;x<x1;x+=grid)for(let z=z0+grid/2;z<z1;z+=grid){
  // Only places with a proper amount of road.
  let metres=0
  for(let e=0;e<net.from.length;e++){
    const i=(net.first[e]+net.first[e+1])>>1
    if(net.rank[e]>2&&(net.points[2*i]-x)**2+(net.points[2*i+1]-z)**2<700**2)metres+=net.length[e]
  }
  if(metres>2500)jobs.push(['grid',Math.round(x),Math.round(z)])
}else for(const spot of spots.length?spots:places.keys()){
  const [name,at]=spot.split('='),[x,z]=at?at.split(',').map(Number):places.get(name)??[]
  assert.ok(finite(x)&&finite(z),'Unknown place '+spot)
  jobs.push([name,x,z])
}
if(args.includes('--list'))console.log(jobs.length,jobs)
else for(const [i,job] of jobs.entries())if(i%shards===shard){
  ground.tiles.clear()
  console.log(JSON.stringify(watch(...job)))
}
