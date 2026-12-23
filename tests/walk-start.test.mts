import assert from 'node:assert/strict'
import {test} from 'node:test'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {routesFrom} from '../web/core/route.js'
import {stopPoint} from '../web/travel/session.js'
import {Ground,hydrate,cellKey,type Tile} from '../web/town/ground/spatial.js'
import {fitBridges,section} from '../web/town/bridges/index.js'
import {createRedi} from '../web/town/landmarks/redi/index.js'
import {ROOM,VIEW,freeView,landing} from '../web/ui/trip/landing.js'

const city=process.env.RATIKKA_CITY??'web/city'
const skip=existsSync(city+'/paths.rc')?false:'needs a compiled city'
const rc=(name:string)=>JSON.parse(gunzipSync(readFileSync(city+'/'+name+'.rc')).toString())

test('a walk from any spot on the map starts clear of the walls and does not face one',{skip},async t=>{
  const data=rc('paths')
  data.bridges=fitBridges(data.bridges,data.routes)
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),data,section)
  ground.redi=createRedi(false,new Set(),true)
  const stops=Object.values(routesFrom(data)).flatMap(r=>r.stops.map((_,i)=>stopPoint(r,i)))
  let seed=7
  const random=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648
  const around=(x:number,z:number,from:number,to:number)=>{
    const a=random()*2*Math.PI,r=from+random()*(to-from)
    return {x:x+r*Math.cos(a),z:z+r*Math.sin(a)}
  }
  // Beside the Metro cutting, in a passage and under Redi, then near Redi and near any stop.
  const spots=[{x:1637.5,z:-1932},{x:1673.7,z:-1922.6},{x:1674,z:-1963.2},
    ...Array.from({length:120},()=>around(1742,-1942,60,360)),
    ...Array.from({length:240},()=>{const {x,z}=stops[Math.floor(random()*stops.length)];return around(x,z,30,350)})]
  const tight:string[]=[],tiles=new Map<string,Tile>()
  let walks=0
  for(const p of spots){
    const near=stops.reduce((a,b)=>Math.hypot(b.x-p.x,b.z-p.z)<Math.hypot(a.x-p.x,a.z-p.z)?b:a)
    if(tiles.size>150)tiles.clear()
    const read=(key:string)=>{
      const tile=tiles.get(key)??hydrate(rc('tiles/'+key))
      tiles.set(key,tile)
      return tile
    }
    ground.tiles.clear()
    const start=await landing(p,{routes:{},ground},near,read)
    if(!start)continue
    walks++
    for(const dx of [-45,45])for(const dz of [-45,45]){
      const key=cellKey(start.x+dx,start.z+dz)
      if(ground.keys.has(key))ground.tiles.set(key,read(key))
    }
    const {y,kind,blocked}=ground.surface(start.x,start.z),eye={x:start.x,y,z:start.z}
    const at=`${start.x.toFixed(1)}, ${start.z.toFixed(1)}`
    assert.ok(!blocked&&kind!=='water',at)
    assert.ok(Math.hypot(start.x-p.x,start.z-p.z)<=28,at)
    assert.ok(freeView(ground,eye,start.bearing)>=VIEW-.5,at+' looks into a wall')
    const room=Math.min(...Array.from({length:36},(_,i)=>freeView(ground,eye,i*Math.PI/18)))
    if(room<ROOM-.5)tight.push(at)
  }
  t.diagnostic(`${walks} walks, ${tight.length} in a tight place: ${tight.join('; ')}`)
  assert.ok(walks>300)
  // Some spots have no wider ground within reach.
  assert.ok(tight.length<=walks*.01,tight.join('; '))
})
