import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate} from '../web/core/spatial.js'
import {accessPoints} from '../web/metro/entrances/index.js'
import {passage} from '../web/metro/passage/layout.js'
import {aaltoBCrossed,aaltoBThreshold,aaltoTietotieBuilding,fitAaltoBWallTile,aaltoBFits} from '../web/metro/aalto/b-approach.js'
import {aaltoBTerrainCut,aaltoBWaterCut} from '../web/metro/aalto/b-native-clearance.js'
import {AALTO,AALTO_CAMPUS,AALTO_TIETOTIE} from '../web/metro/aalto/layout.js'
import {aaltoATestedCity} from '../web/metro/aalto/a-approach.js'
import type {Point,Station} from '../web/metro/stations/frame.js'

const root=process.env.METRO_AALTO_B_CITY
const read=(path:string)=>{
  const b=readFileSync(join(root!,path))
  return JSON.parse((b[0]===31?gunzipSync(b):b).toString())
}
type Walker={x:number;y:number;z:number;bearing:number;pitch:number}
const at=(s:number,u=0,h=0):Point=>{
  const [x,y,z]=aaltoBThreshold.point,b=aaltoBThreshold.outward
  return [x+Math.sin(b)*s+Math.cos(b)*u,y+h,z-Math.cos(b)*s+Math.sin(b)*u]
}
const frame=({x,y,z}:Walker):Point=>[x,y,z]
const keys=['-37_-9','-36_-9','-37_-10','-36_-10']
const city=(fit:boolean)=>{
  const g=new Ground(read('city.json'),read('paths.rc'))
  for(const k of keys){
    const q=hydrate(read('tiles/'+k+'.rc'))
    g.tiles.set(k,fit?fitAaltoBWallTile(q):q)
  }
  return g
}
const withTietotie=(points:ReturnType<typeof accessPoints>)=>points.map(o=>o.entrance===AALTO_TIETOTIE?
  {...o,x:aaltoBThreshold.point[0],y:aaltoBThreshold.point[1],z:aaltoBThreshold.point[2],key:'15-0',bearing:aaltoBThreshold.outward}:o)
test('B’s narrow gate refuses a lateral jamb, wrong floor, backtrack and bogus jump',()=>{
  assert(aaltoBCrossed(at(.032,.34),at(-.02,.34)))
  assert(!aaltoBCrossed(at(.032,1.09),at(-.02,1.09)))
  assert(!aaltoBCrossed(at(.032,0,.30),at(-.02,0,.30)))
  assert(!aaltoBCrossed(at(-.02),at(.032)))
  assert(!aaltoBCrossed(at(3),at(-.02)))
})
test('exact B contact only clips the reviewed four halo facade copies, retaining setts, A and both full 15 routes',{skip:!root},()=>{
  const stations:Station[]=read('metro.rc').stations,s=stations.find(o=>o.id===AALTO)!
  assert.strictEqual(aaltoBFits(stations,aaltoATestedCity),s)
  assert.equal(aaltoBFits(stations,'other'),undefined)
  assert.equal(aaltoBFits([],aaltoATestedCity),undefined)
  const original=accessPoints([s],false,true),selected=withTietotie(accessPoints([s],false,true))
  assert.deepEqual(original.find(o=>o.entrance===AALTO_CAMPUS),selected.find(o=>o.entrance===AALTO_CAMPUS))
  assert.deepEqual(selected.find(o=>o.entrance===AALTO_TIETOTIE)?.bearing,aaltoBThreshold.outward)
  for(const k of keys){
    const raw=hydrate(read('tiles/'+k+'.rc')),fit=fitAaltoBWallTile(raw)
    assert.strictEqual(fit.ground,raw.ground);assert.strictEqual(fit.h,raw.h)
    assert.strictEqual(fit.buildings,raw.buildings);assert.strictEqual(fit.props,raw.props)
    assert.equal(fit.walls?.length,raw.walls?.length)
    for(const [i,q] of raw.walls!.entries())if(q[0]!==aaltoTietotieBuilding)assert.strictEqual(q,fit.walls![i])
  }
  const g=city(true),h=city(false)
  for(let i=0;i<=36;i++){
    const s=.48+.073*i,[x,y,z]=at(s)
    assert.deepEqual(g.surface(x,z,y),h.surface(x,z,y))
  }
  for(const d of [.45,0,-.45]){
    const [x,y,z]=at(-.23,d)
    assert(g.surface(x,z,y).y>8.81)
    assert.equal(g.surface(x,z,y).blocked,false)
    assert.equal(h.surface(x,z,y).blocked,true)
  }
  const route=passage(s,selected.find(o=>o.entrance===AALTO_TIETOTIE)!,0)
  assert.equal(route.aalto?.door,'B')
  assert(route.flights[0].s>20&&route.flights[0].run===34.504)
  assert(route.flights[1].s-route.flights[0].s-route.flights[0].run>60)
  assert.equal(route.flights[1].run,11.652)
  assert.deepEqual(frame({...route.sample(route.length),pitch:0}),[-6826.526,-16.5,-1643.607])
  assert(!/--[0-9.]/.test(aaltoBTerrainCut(route)()))
  assert(!/--[0-9.]/.test(aaltoBWaterCut(route)))
  const rawRoutes=read('paths.rc').routes
  for(const [k,from,to] of [['15-0','H0711','E0777'],['15-1','E0776','H0710']]){
    assert.equal(rawRoutes[k].stops.length,34,k)
    assert.equal(rawRoutes[k].stops[0].code,from)
    assert.equal(rawRoutes[k].stops.at(-1).code,to)
  }
})

test('the actual B portal frame and original island end expose a clear eye-level opening without mutating A contacts',{skip:!root},async()=>{
  const {CanvasTexture,Group,Raycaster,Vector3}=await import('three')
  const {aaltoPortal}=await import('../web/metro/aalto/entrances.js')
  const {createStations}=await import('../web/metro/stations/index.js')
  const stations:Station[]=read('metro.rc').stations,s=stations.find(o=>o.id===AALTO)!
  const points=withTietotie(accessPoints([s],false,true))
  const prev=globalThis.document
  const pixels=(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})
  const gradient=()=>({addColorStop(){}})
  const c=new Proxy({measureText:()=>({width:200}),createLinearGradient:gradient,createRadialGradient:gradient,
    createImageData:pixels,getImageData:(_x:number,_y:number,w:number,h:number)=>pixels(w,h)},
    {get:(o,k)=>Reflect.has(o,k)?Reflect.get(o,k):()=>{}})
  globalThis.document={createElement:()=>({width:1024,height:1024,getContext:()=>c})} as unknown as Document
  try{
    const site=new Group(),map=new CanvasTexture(document.createElement('canvas'))
    const [x,y,z]=aaltoBThreshold.point
    site.position.set(x,y,z);site.rotation.y=-aaltoBThreshold.outward
    const shell=aaltoPortal(site,map,false,true,false,true)
    site.updateMatrixWorld()
    function skyline(u:number,v:number){
      const eye=new Vector3(u,9,v).applyMatrix4(site.matrixWorld)
      const [hit]=new Raycaster(eye,new Vector3(0,-1,0)).intersectObject(site,true)
      assert.ok(hit,`Missing Tietotie roof at ${u}, ${v}`)
      return hit.point.y-y
    }
    assert.ok(skyline(3,35.2)<1.25)
    assert.ok(skyline(3,23.5)>5.35)
    assert.ok(skyline(-4.75,34.4)>5.35)
    for(const u of [-2,0,2])assert.ok(skyline(u,-1.7)>4)
    for(const d of [-.66,0,.66])for(const h of [.14,1.62,2.20]){
      const from=new Vector3(...at(1.1,d,h)),to=new Vector3(...at(-.7,d,h)),v=to.sub(from)
      const hits=new Raycaster(from,v.clone().normalize(),0,v.length()).intersectObject(site,true)
      assert.equal(hits.length,0,JSON.stringify({d,h,hits:hits.map(a=>a.distance)}))
    }
    shell.dispose();map.dispose()
    const original=createStations([s],'light',false,[s],new Map(),true,undefined,false)
    const fit=createStations([s],'light',false,[s],new Map(),true,undefined,true)
    const {stationFrame}=await import('../web/metro/stations/frame.js')
    const frame=stationFrame(s)
    const pane=fit.obstacles.filter(o=>frame.local([o.x,0,o.z])[0]<.2)
    assert.deepEqual(original.obstacles,fit.obstacles.filter(o=>!pane.includes(o)))
    assert.equal(pane.length,4)
    assert(pane.every(o=>Math.abs(frame.local([o.x,0,o.z])[2]-.66)<.59))
    for(const q of [original,fit])q.group.updateMatrixWorld()
    const a=passage(s,points.find(p=>p.entrance===AALTO_CAMPUS)!,0),b=passage(s,points.find(p=>p.entrance===AALTO_TIETOTIE)!,0)
    for(const u of [-.62,0,.62])for(const h of [.16,1.62,2.43]){
      function first(group:typeof original.group,r:typeof a){
        const o=r.sample(r.length-8.5,u),q=r.sample(r.length-.12,u),v=new Vector3(q.x-o.x,q.y-o.y,q.z-o.z)
        return new Raycaster(new Vector3(o.x,o.y+h,o.z),v.clone().normalize(),0,v.length())
          .intersectObject(group,true).map(i=>i.distance)
      }
      // A geometry and actual contact policy are byte-stable. B must no
      // longer duplicate an obstruction from the stock decorative bank.
      assert.deepEqual(first(original.group,a),first(fit.group,a))
      assert.equal(first(fit.group,b).length,0,[u,h,first(fit.group,b)].join(' '))
    }
    original.dispose();fit.dispose()
  }finally{globalThis.document=prev}
})
