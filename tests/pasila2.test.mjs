// Exercise the packed metre triangles after pointwork has cleared both LODs.
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate,localSurface,cellKey} from '../web/core/spatial.js'
import {routesFrom} from '../web/core/route.js'
import {createPasilansilta} from '../web/pasilansilta/index.js'
import {createTripla} from '../web/landmarks/tripla/index.js'
import {pasilaMesh} from '../qa/network.mjs'

const root=new URL('../web/city/',import.meta.url)
const read=name=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',root))))
const paths=existsSync(new URL('paths.rc',root))?read('paths'):null
const enabled=!!paths?.routes['2-1']

function scene(t){
  const g=new Ground(JSON.parse(readFileSync(new URL('city.json',root))),paths)
  for(const key of ['-2_-19','-2_-18','-3_-19','-3_-18','-4_-17']){
    g.tiles.set(key,hydrate(read('tiles/'+key)))
  }
  g.pasila=createPasilansilta(paths)
  g.tripla=createTripla()
  t.after(()=>{g.tripla.dispose();g.pasila.dispose()})
  return g
}

test('Pasila rail support on both sides of the eastern joint and below the walks',{skip:!enabled},t=>{
  const g=scene(t),routes=routesFrom(paths),mesh=pasilaMesh(paths.pasila)
  for(const [key,start,end] of [
    ['2-0',6495,6540],['2-1',466,500],['2-1',545,580],['2-0',5947,5975],
    ['13-0',4982,5015],['13-1',961,997],['11-0',8494,8527],['11-1',961,997]
  ]){
    let min=Infinity,max=-Infinity
    for(let i=start*20;i<=end*20;i++){
      const p=routes[key].pose(i/20)
      for(const side of [-.559,-.5345,-.413,-.15,0,.15,.413,.5345,.559]){
        const x=p.x-p.tz*side,z=p.z+p.tx*side
        const floor=localSurface(g.tiles.get(cellKey(x,z)),x,z).y
        const slab=mesh.top(x,z)
        if(slab.id)assert(Math.abs(g.pasila.surface(x,z,p.y).y-slab.y)<1e-6)
        const gap=p.y-Math.max(slab.y,floor)
        min=Math.min(min,gap)
        max=Math.max(max,gap)
      }
    }
    t.diagnostic(key+' '+start+'–'+end+' m support gap '+(1000*min).toFixed(1)+'…'+(1000*max).toFixed(1)+' mm')
    assert(min>=.013&&max<.08)
  }
})

for(const hz of [15,60])test('Pasila upper and lower paths at '+hz+' Hz',{skip:!enabled},t=>{
  const g=scene(t)
  function walk(a,b,y){
    const steps=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])*hz/3)
    const p=g.surface(...a,y)
    assert(!p.blocked&&Math.abs(p.y-y)<1)
    for(const sign of [1,-1])for(let i=0;i<steps;i++){
      const previous=p.y
      assert(g.move(p,sign*(b[0]-a[0])/steps,sign*(b[1]-a[1])/steps),'walk at '+[p.x,p.z])
      assert(Math.abs(previous-p.y)<.06&&Math.abs(p.y-y)<1)
    }
  }
  for(const [id,extension,below] of [
    ['w15242092',6.5,[2.5,14,25,30.5,37]],
    ['w358243282',1.48,[3,7.6,13,19,26,35.6]]
  ]){
    const [x,z,u,v,L,y]=paths.crossings.find(d=>d.way===id).axis
    const xy=(s,t)=>[x+u*s-v*t,z+v*s+u*t]
    // Kellosilta continues onto open banks. Opastinsilta ends at closed doors.
    const inset=id==='w15242092'?-1:.6
    for(const t of [-4.5,4.5])walk(xy(inset,t),xy(L-inset,t),y)
    for(const s of below)walk(xy(s+extension,-10),xy(s+extension,10),y-6)
    if(id==='w15242092')walk(xy(2.5+extension,-.5),xy(37+extension,-.5),y-6)
  }
  const c=Math.cos(.233),s=Math.sin(.233)
  for(const v of [-16,-12,-8,-4,0,4,8,12,16,20,24,26]){
    const xy=u=>[-700+c*u+s*v,-3133-s*u+c*v]
    walk(xy(81.98),xy(85),30)
  }
  const path=paths.pasila.lines.find(l=>l.ids.includes('w1108024535')).points
  for(const side of [-1.4,0,1.4]){
    const world=([u,,v])=>[-700+c*(u+side)+s*v,-3133-s*(u+side)+c*v]
    for(let i=1;i<path.length;i++)walk(world(path[i-1]),world(path[i]),path[i][1])
  }
})
