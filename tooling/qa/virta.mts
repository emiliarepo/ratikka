import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {routesFrom,type Stop} from '../web/core/route.js'
import {Ground,type Platform} from '../web/core/spatial.js'
import {createWalkers} from '../web/walkers/index.js'
import {doors,centres,lengths} from '../web/interior/layout.js'
import {bodySections} from '../web/core/duties.js'
import {fitBridges,section} from '../web/bridges/index.js'
import {finite,list,record} from '../web/core/rc.js'
import {bridgeFittings} from './waychecks/paths.mjs'

const point=(value:unknown):value is Platform['points'][number]=>list(value)&&value.length===5&&value.every(finite)
function platform(value:unknown):value is Platform {
  return record(value)&&typeof value.track==='string'&&finite(value.side)&&finite(value.width)&&finite(value.start)&&finite(value.end)&&
    (value.code===undefined||typeof value.code==='string')&&(value.s===undefined||finite(value.s))&&
    list(value.points)&&value.points.every(point)
}
const paths:unknown=JSON.parse(gunzipSync(readFileSync('web/city/paths.rc')).toString())
assert.ok(record(paths),'Invalid paths')
const raw=routesFrom(paths)
paths.bridges=fitBridges(bridgeFittings(paths.bridges),raw)
const routes=routesFrom(paths),ground=new Ground({cells:[]},paths,section)
const platforms=paths.platforms
assert.ok(list(platforms)&&platforms.every(platform),'Invalid passenger platforms')
const make=()=>createWalkers({version:1,loops:[]},ground,routes,{platforms})
type Point={x:number;y:number;z:number}
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
let maxSpeed=0,minGap=Infinity,count=0
function run(key:string,stop:Stop,hz:number,flip:boolean,close=10){
  const sim=make(),route=routes[key],focus=route.pose(stop.s,stop.side*5)
  const t={uid:'one',key,s:stop.s,doors:0,doorSide:stop.side,flip,speed:0,open:false}
  const tick=(time:number)=>sim.update({clock:30600+time,focus,trams:[t],limit:26})
  const start=tick(0),queue=start.filter(a=>!a.aboard),side=flip?-stop.side:stop.side
  const parts=bodySections(route,stop.s,lengths,flip)
  const label=key+' '+stop.code+' '+hz+' '+flip+' '+close
  let before=start,out=0,inside=0
  for(let f=1;f<=(close+4)*hz;f++){
    const time=f/hz
    t.open=time<close
    t.doors=Math.max(0,Math.min(1,time/1.38,(close+1.75-time)/1.75))
    const rows=tick(time)
    for(const a of rows){
      const b=before.find(b=>b.id===a.id)
      assert(b,label+' new '+a.id)
      const speed=dist(a,b)*hz
      maxSpeed=Math.max(speed,maxSpeed)
      assert(speed<1.85,label+' speed '+speed+' '+a.id+' '+time)
      for(const q of rows)if(q!==a)minGap=Math.min(minGap,dist(a,q))
      if(a.aboard!==b.aboard){
        assert(t.doors>.7,label+' crossing '+t.doors)
        if(a.aboard)inside++
        else out++
        assert(doors.some(d=>{
          if(d.side!==side)return false
          const p=parts[d.section],u=a.x-p.x,v=a.z-p.z
          const x=Math.cos(p.yaw)*u-Math.sin(p.yaw)*v
          const z=Math.sin(p.yaw)*u+Math.cos(p.yaw)*v
          return Math.abs(x*d.side-1.4)<.28&&Math.abs(z-d.z+centres[d.section])<.08
        }),label+' outside door '+a.id)
      }
      if(!a.aboard){
        const p=ground.surface(a.x,a.z,a.y)
        assert(!p.blocked&&Math.abs(p.y-a.y)<.01,label+' feet '+a.id+' '+(a.y-p.y))
      }
    }
    assert.equal(rows.length,start.length,label+' loss '+time+' '+before.filter(a=>!rows.some(b=>a.id===b.id)).map(a=>a.id))
    before=rows
  }
  if(close===10){
    assert(out>=1&&inside>=2,label+' out '+out+' in '+inside+' queue '+queue.length)
    const carried=before.filter(a=>a.aboard)
    assert(carried.every(a=>a.grip===1),label+' grip')
    t.speed=3
    for(let i=1;i<=hz;i++){
      t.s+=t.speed/hz
      const moved=tick(close+4+i/hz)
      assert.deepEqual(moved.filter(a=>a.aboard).map(a=>a.id).sort(),carried.map(a=>a.id).sort(),label)
    }
  }
  t.s=stop.s;t.speed=0
  assert.deepEqual(tick(0),start,label+' rewind')
  sim.dispose();count++
  return [out,inside]
}
for(const [key,r] of Object.entries(routes)){
  for(const stop of r.stops){
    for(const flip of [false,true]){
      const a=run(key,stop,15,flip)
      assert.deepEqual(run(key,stop,60,flip),a)
    }
  }
}
for(const hz of [15,60])for(const close of [1,1.9,2.4,2.7,3.8,4.4,5.3,5.9,6.6])
  run('12-0',routes['12-0'].stops[0],hz,false,close)
console.log({count,maxSpeed,minGap})
