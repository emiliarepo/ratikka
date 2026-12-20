import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {routesFrom} from '../web/core/route.js'
import {stopPoint} from '../web/core/session.js'
import {cellKey,Ground,hydrate,levelPaths,offset} from '../web/core/spatial.js'
import * as x54 from '../web/interior/index.js'
import {supportsX54} from '../web/core/stock.js'
import * as valmet from '../web/valmet/interior.js'
import * as x34 from '../web/x34/interior.js'

const city=process.argv[2]
assert(city,'Usage: node qa/line-6-access.mjs CITY [DIRECTION ...]')
const packed=readFileSync(join(city,'paths.rc'))
console.log('paths SHA-256',createHash('sha256').update(packed).digest('hex'))
const paths:unknown=JSON.parse(gunzipSync(packed).toString())
assert(levelPaths(paths))
const routes=routesFrom(paths)
const ground=new class extends Ground{
  override surface(x:number,z:number,y=NaN){
    const key=cellKey(x,z)
    if(!this.tiles.has(key)){
      const tile=hydrate(JSON.parse(gunzipSync(readFileSync(join(city,'tiles',key+'.rc'))).toString()))
      assert.equal(tile.key,key)
      this.tiles.set(key,tile)
    }
    return super.surface(x,z,y)
  }
}(JSON.parse(readFileSync(join(city,'city.json'),'utf8')),paths)

type Point={x:number;y:number;z:number}
function roundTrip(points:Point[],hz:number,code?:string){
  const {x,y,z}=points[0]
  const p=ground.surface(x,z,y)
  assert(!p.blocked)
  for(const q of [...points.slice(1),...points.slice(0,-1).reverse()]){
    const n=Math.ceil(Math.hypot(q.x-p.x,q.z-p.z)*hz/3.8)
    const dx=(q.x-p.x)/n,dz=(q.z-p.z)/n
    for(let i=0;i<n;i++){
      assert(ground.move(p,dx,dz),`blocked at ${p.x}, ${p.z}`)
      if(code)assert.equal(ground.surface(p.x,p.z,p.y).source,code,`left ${code} at ${p.x}, ${p.z}`)
    }
  }
}

// Walk between the forward ramps via the two ends of zebra n292859320.
for(const hz of [15,60])test(`Hietalahdentori crossing at ${hz} Hz`,()=>{
  const points=[[-814.52,844.05],[-813.45,830.00],[-801.90,821.90],[-794.34,820.51]]
    .map(([x,z])=>ground.surface(x,z))
  assert.equal(points[0].source,'H0807')
  assert.equal(points.at(-1)?.source,'H0808')
  roundTrip(points,hz)
})

const calls=[
  ['6-0','H0807'],['6-1','H0808'],['6-1','H0318'],
  ['1-0','H0285'],['1-1','H0285'],['1T-0','H0285'],['1T-1','H0285'],
  ...process.argv.slice(3).flatMap(key=>routes[key].stops.map(stop=>{
    assert(stop.code,key)
    return [key,stop.code] as const
  }))
] as const
for(const [key,code] of calls){
  const route=routes[key],stop=route.stops.findIndex(p=>p.code===code)
  assert(stop>=0,key+' '+code)
  const {s,side}=route.stops[stop],train={s,doorSide:side,stop,doors:1,speed:0}
  const platform=paths.platforms.find(p=>p.code===code)
  assert(platform)
  const strip=platform.points.map(sample=>{
    const [x,y,z]=offset(sample,side*1.83)
    return {x,y,z}
  })
  if(code==='H0807'||code==='H0808')test(key+' '+code+' crossing clearance',()=>{
    const expected=code==='H0807'?1311.667-7:6824.005
    assert(Math.abs(s-expected)<.01,`berth ${s}, expected ${expected}`)
    const toe=strip.at(-1)!
    const ahead=route.nearest(toe.x,toe.z,s,s+25).s-s
    assert(Math.abs(ahead-(code==='H0807'?18:19))<.05,`forward edge ${ahead}`)
  })
  for(const hz of [15,60]){
    if(code==='H0318')test(`${code} pole detour at ${hz} Hz`,()=>{
      const {x,y,z,tx,tz}=stopPoint(route,stop)
      const at=(d:number,out=0)=>({x:x-d*tx+out*tz,y,z:z-d*tz-out*tx})
      const pole=at(1.45)
      assert(ground.surface(pole.x,pole.z,y).blocked)
      roundTrip([at(0),at(0,.55),at(3,.55),at(3),at(12)],hz,code)
    })
    const fleet=Object.entries({valmet,x34,x54}).filter(([,car])=>car!==x54||supportsX54(key,routes))
    for(const [name,car] of fleet)test(`${key} ${code} ${name} at ${hz} Hz`,()=>{
      const openings=car.portals(route,train)
      assert.equal(openings.length,5)
      const doors=openings.map((door,i)=>{
        const p=car.landing(route,train,ground,door.z)
        assert(p)
        assert.equal(ground.surface(p.x,p.z,p.y).source,code)
        if('board' in car){
          const rider=car.board(route,train,p)
          assert(rider&&car.beside(rider)===car.doors[i],`door ${i} used another entrance`)
        }else assert.equal(car.entrance(route,train,p)?.d.z,door.z)
        return p
      }).reverse()
      const station=(p:Point)=>route.nearest(p.x,p.z,s-25,s+25).s
      // On the tight Pohjolanaukio curve, straight chords cut inside the platform.
      const walk=code==='H0285'&&car===x34?doors.flatMap((p,i)=>{
        const q=doors[i+1]
        return q?[p,...strip.filter(v=>station(v)>station(p)&&station(v)<station(q))]:[p]
      }):doors
      roundTrip(walk,hz,code)
      for(const [path,start] of [[strip,doors[0]],[strip.slice().reverse(),doors.at(-1)!]] as const){
        const [toe,next]=path,k=1/Math.hypot(toe.x-next.x,toe.z-next.z)
        const end={x:toe.x+(toe.x-next.x)*k,y:toe.y,z:toe.z+(toe.z-next.z)*k}
        const ramp=path.slice(1).filter(p=>Math.hypot(p.x-toe.x,p.z-toe.z)<Math.hypot(start.x-toe.x,start.z-toe.z))
        const approach=[start,...ramp.reverse()]
        roundTrip(approach,hz,code)
        roundTrip([approach.at(-1)!,end],hz)
        assert.notEqual(ground.surface(end.x,end.z,end.y).kind,'platform')
      }
    })
  }
}
