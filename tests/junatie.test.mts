import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Raycaster,Vector3} from 'three'
import {Ground,cellKey,hydrate} from '../web/town/ground/spatial.js'
import {readJunatie,frame,section} from '../web/town/places/junatie/surface.js'
import {createJunatie} from '../web/town/places/junatie/index.js'
import {list,record} from '../web/core/rc.js'
type XZ=[number,number]

const root=new URL('../web/city/',import.meta.url)
const rc=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',root))).toString())
const paths=existsSync(new URL('paths.rc',root))?rc('paths'):null
const model=readJunatie(paths)
const local={skip:model?false:'Requires a northern bake with Junatie'}
const c=Math.cos(frame.angle),s=Math.sin(frame.angle)
const world=(u:number,v:number):XZ=>[frame.x+c*u-s*v,frame.z+s*u+c*v]
function ground(){
  const g=new Ground(JSON.parse(readFileSync(new URL('city.json',root),'utf8')),paths)
  for(const u of [-430,-400,-305,-100,-50,0,100,200,270,300,350,490,580]){
    for(const v of [-84,-40,-10,0,40,80]){
      const key=cellKey(...world(u,v))
      if(!g.tiles.has(key)&&g.keys.has(key))g.tiles.set(key,hydrate(rc('tiles/'+key)))
    }
  }
  return g
}

test('Junatie is optional and rejects malformed rows',()=>{
  assert.equal(readJunatie({}),undefined)
  for(const junatie of [null,{}, {road:[[1,2]],ramp:[],columns:[],lamps:[]}]){
    assert.throws(()=>readJunatie({junatie}),/Bad Junatie/)
  }
})

test('the approach skin, collision and REDI meet at both edges',local,()=>{
  assert.ok(model)
  const wrong=structuredClone(model),landing=wrong.road.find(([u])=>u===222)
  assert.ok(landing)
  landing[1]=12.7
  assert.throws(()=>readJunatie({junatie:wrong}),/Bad Junatie/)
  const g=ground(),bridge=createJunatie(model)
  assert.ok(record(paths)&&list(paths.crossings))
  assert.ok(!paths.crossings.some(d=>record(d)&&d.way==='w442578579'))
  bridge.group.updateMatrixWorld()
  for(const u of [-38.01,222.01])for(const v of [0,5,13,18,26,32]){
    const [x,z]=world(u,v),p=g.surface(x,z,12.8)
    const expected=v===0||v===32?12.86:12.8
    assert.ok(!p.blocked&&Math.abs(p.y-expected)<.001)
    const ray=new Raycaster(new Vector3(x,16,z),new Vector3(0,-1,0))
    const [hit]=ray.intersectObject(bridge.group,true)
    assert.ok(hit&&Math.abs(hit.point.y-p.y)<.001)
    assert.ok(g.surface(x,z,4).y<4.2)
  }
  for(const u of [-76,0,242,400,530]){
    const [,y,n,l,m,r,t]=section(model.road,u)
    for(const v of [n+.3,l,m,r,t-.3])assert.ok(g.surface(...world(u,v),y).blocked)
  }
  for(const [u,v] of model.columns){
    if(u<310)assert.ok(g.surface(...world(u,v),3.7).blocked)
  }
  // The Rantatie traffic lanes and cycleways pass under the two-lane
  // bridge even when the caller has no initial level.
  for(const [u,v] of [[-406,-39],[-395,-36],[-387,-33]]){
    const [x,z]=world(u,v),low=g.surface(x,z),high=g.surface(x,z,10.4)
    assert.ok(!low.blocked&&Math.abs(low.y-3.5)<.2)
    assert.ok(!high.blocked&&high.source==='w17436865'&&high.y-low.y>6.5)
    const ray=new Raycaster(new Vector3(x,16,z),new Vector3(0,-1,0))
    const [hit]=ray.intersectObject(bridge.group,true)
    assert.ok(hit&&Math.abs(hit.point.y-high.y)<.02)
  }
  for(const [u,v] of model.bents)assert.ok(g.surface(...world(u,v),3.7).blocked)
  bridge.group.userData.dispose()
})

test('both paths, ramp and the streets below at 15 and 60 Hz',local,()=>{
  const g=ground()
  assert.ok(model)
  const traces:XZ[][]=[
    model.road.map(([u,,n,l]):XZ=>[u,(n+l)/2]),
    model.road.map(([u,,,,,r,t]):XZ=>[u,(r+t)/2]),
    [[276,-4.65],[292.65,-4.75],[431.85,-4.95],[432.29,.43],[446,.43]],
    [[-52,38],[-52,-23]],
    [[-409,-52.1],[-413.1,-41.3],[-414.5,-30.6],[-417.4,-18.3]],
    [[-393.9,-6.8],[-379.3,-61.8]],
    [[-396.5,-76.4],[-411.6,-11.7]],
    [[-400,-17.3],[-387.1,-74.5]],
    [[220,38],[220,-4.9],[266,-4.4]],
    [[266.4,-5],[282.1,41]],[[285.9,-5],[301.6,41]],
    [[-107.3,54],[-98.8,57],[-36.3,74.8],[-28.7,76],[-22.5,75.2]]
  ]
  // Stair transfers climb much more steeply than the road and ramp.
  const steps:XZ[][]=[
    [[-413.1,-41.3],[-422.6,-42.6],[-423.4,-34.7],[-436.5,-35.8]],
    [[-413.1,-41.3],[-422.6,-42.6],[-421.8,-50.4],[-435.2,-51.4]]
  ]
  for(const fps of [15,60])for(const line of [...traces,...steps])for(const path of [line,[...line].reverse()]){
    const stair=steps.includes(line)
    const start=g.surface(...world(...path[0]))
    assert.ok(!start.blocked)
    const p={...start}
    for(let i=1;i<path.length;i++){
      const [u,v]=path[i-1],[a,b]=path[i]
      const count=Math.ceil(Math.hypot(a-u,b-v)*fps/(stair?1.2:3))
      for(let j=1;j<=count;j++){
        const [x,z]=world(u+(a-u)*j/count,v+(b-v)*j/count)
        const y=p.y
        assert.ok(g.move(p,x-p.x,z-p.z),'blocked near '+[x,z])
        assert.ok(Math.abs(y-p.y)<(stair ? .17 : .10))
      }
    }
  }
})
