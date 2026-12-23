import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {InstancedMesh,Matrix4,Vector3} from 'three'
import {Ground,cellKey,hydrate,type Platform} from '../web/town/ground/spatial.js'
import {assertPaths,wholeRoutes,routesFrom} from '../web/core/route.js'
import {createWalkers} from '../web/life/walkers/index.js'
import {createHetki} from '../web/life/encounters/index.js'
import {castPose} from './fixtures/cast.mjs'
import {adultScale,southern} from '../web/life/encounters/sattuma.js'
import {setPieceSites} from '../web/life/encounters/setpieces.js'
import {procession} from '../web/life/encounters/etela.js'

/** Persons and kinds of props together. */
const counts:Record<string,number>={H0435:9,H0255:2,H0614:6}
const eye={x:32,y:3,z:0}
const frame={hour:12,time:1.75,season:'summer'}
type Scene=ReturnType<typeof createHetki>
const visible=(h:Scene)=>h.group.children.filter((m):m is InstancedMesh=>m instanceof InstancedMesh&&m.visible)
const pose=(h:Scene)=>castPose(h.cast).concat(visible(h).flatMap(m=>Array.from(m.instanceMatrix.array.subarray(0,m.count*16))))

function fixture(code:string){
  const platform:Platform={code,track:'test',s:32,start:0,end:64,width:3.1,side:1,
    points:[[0,1,0,1,0],[64,1,0,1,0]]}
  const ground={loaded:true,surface(x:number,z:number){
    if(z>4.45)return {x,z,kind:'pavement',blocked:!this.loaded,y:1+.01*(x-22),tile:'fixture'}
    return {x,z,kind:'platform',source:code,blocked:false,y:1.27,tile:'fixture'}
  }}
  return {ground,h:createHetki({paths:{platforms:[platform]},routes:{test:{}},ground})}
}

test('Through-service discoveries keep the bell, cast and distance limits independent',()=>{
  for(const {code,from,to} of southern){
    const {h}=fixture(code)
    h.update(frame,eye,{})
    const baseline=pose(h)
    assert.equal(baseline.length,counts[code]*16)
    assert.ok(baseline.every(Number.isFinite))
    assert.ok(visible(h).length<=10)
    const [x,y,z]=baseline.slice(12,15)
    for(const entry of [{walker:{x,y,z}},{people:[{x,y,z}]}]){
      h.update({...frame,...entry},eye,{})
      assert.ok(pose(h).length<baseline.length)
    }
    for(const hour of [from-.01,to]){
      h.update({...frame,hour},eye,{})
      assert.deepEqual(pose(h),[])
    }
    for(const point of [{x:220,y,z},{x,y:30,z}]){
      h.update(frame,point,{})
      assert.deepEqual(pose(h),[])
    }
    for(const hz of [15,60]){
      for(let j=0;j<=hz;j++)h.update({...frame,time:.75+j/hz},eye,{lastBellTime:1})
      assert.deepEqual(pose(h),baseline)
    }
    h.update({...frame,time:2.25},eye,{})
    assert.notDeepEqual(pose(h),baseline)
    const winter={...frame,season:'winter',weather:'snow'}
    h.update(winter,eye,{})
    assert.ok(h.group.visible)
    h.update(frame,eye,{})
    assert.deepEqual(pose(h),baseline)
    h.dispose()
    assert.equal(h.group.children.length,0)
  }
})

test('Olympia waits for the pavement and the travellers turn without teleporting',()=>{
  const {h,ground}=fixture('H0435')
  ground.loaded=false
  h.update(frame,eye,{})
  assert.deepEqual(pose(h),[])
  ground.loaded=true
  let first=NaN,last=NaN
  for(let i=0;i<=150;i++){
    h.update({...frame,time:i/15},eye,{})
    const [x,y,z]=pose(h).slice(12,15)
    assert.ok(Math.abs(y-ground.surface(x,z).y)<1e-5)
    if(i===0)first=x
    if(i===75)assert.ok(x-first>3.9)
    if(i===150)assert.equal(x,first)
    if(i)assert.ok(Math.abs(x-last)<.11)
    last=x
  }
  h.dispose()
})

test('The leading suitcase wheels follow the slope independently of the shoes',()=>{
  const {h,ground}=fixture('H0435')
  const a={role:'ferry',i:2,x:23,y:1.27,z:3.9,yaw:0}
  for(let j=0;j<=150;j++){
    const b=procession(a,ground,j/15)
    assert.ok(b)
    const axle=new Vector3(0,.055,-.103).applyMatrix4(b.handle).multiplyScalar(adultScale(a.i))
    const x=b.x+axle.x*Math.cos(b.yaw)+axle.z*Math.sin(b.yaw)
    const z=b.z+axle.z*Math.cos(b.yaw)-axle.x*Math.sin(b.yaw)
    const floor=b.y+axle.y-.055*adultScale(a.i)
    assert.ok(Math.abs(ground.surface(x,z).y-floor)<1e-6)
  }
  h.dispose()
})

const url=(name:string)=>new URL('../web/city/'+name,import.meta.url)
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(url(name+'.rc'))).toString())
function packedPaths(){
  if(!existsSync(url('paths.rc')))return null
  const data=wholeRoutes(read('paths'))
  assertPaths(data)
  return data
}
const paths=packedPaths()
test('Actual 2/3 platforms keep the boarding strip and rush-hour queues clear',
    {skip:!paths?.routes['3-1']},t=>{
  assert.ok(paths)
  const routes=routesFrom(paths), ground=new Ground(JSON.parse(readFileSync(url('city.json'),'utf8')),paths)
  const platforms=[...new Set([...ground.levels.lookup.values()].flatMap(rows=>rows.flatMap(row=>row.platform?[row.obj]:[])))]
  const h=createHetki({paths:{platforms},routes,ground})
  t.after(()=>h.dispose())
  const walkers=createWalkers({version:1,loops:[]},ground,routes,{platforms})
  t.after(()=>walkers.dispose())
  const matrix=new Matrix4(),v=new Vector3()
  for(const {code,along} of southern){
    const d=platforms.find(k=>k.code===code)
    assert.ok(d&&d.s!==undefined)
    const p=routes[d.track].pose(d.s+along)
    const key=cellKey(p.x,p.z)
    ground.tiles.set(key,hydrate(read('tiles/'+key)))
    let inset=Infinity
    for(let i=0;i<=150;i++){
      const time=i/15,people=walkers.update({clock:16*3600+time,focus:p})
      h.update({...frame,hour:16,time,people},p,{})
      const meshes=visible(h)
      assert.equal(meshes.reduce((n,m)=>n+m.count,h.cast.length),counts[code],code+' at '+time)
      if(i%5)continue
      for(const c of h.cast)inset=Math.min(inset,d.side*((c.z-p.z)*p.tx-(c.x-p.x)*p.tz)-1.35-.3)
      for(const m of meshes)for(let j=0;j<m.count;j++){
        m.getMatrixAt(j,matrix)
        const positions=m.geometry.attributes.position
        for(let k=0;k<positions.count;k++){
          v.fromBufferAttribute(positions,k).applyMatrix4(matrix)
          const depth=d.side*((v.z-p.z)*p.tx-(v.x-p.x)*p.tz)-1.35
          inset=Math.min(inset,depth)
        }
      }
    }
    assert.ok(inset>(code==='H0435'?d.width:1.45),code+' clearance '+inset)
  }
})

test('Simonkatu keeps the selected cast or quiet visit across the half hour',()=>{
  const {h}=fixture('H0232'),game={key:'9-0'}
  const show=(hour:number,season='summer')=>{
    // Headgear comes in the order the bodies are made, and after that in the order of the cast.
    for(let i=0;i<2;i++)h.update({...frame,season,hour},eye,game)
    return pose(h)
  }
  for(const season of ['summer','autumn','winter','spring']){
    for(const [hour,parts] of [[9,8],[12,5],[15,0],[17,4],[22,0]]){
      const start=show(hour,season)
      assert.equal(start.length,parts*16)
      assert.ok(start.every(Number.isFinite))
      assert.ok(visible(h).length<=8)
      for(let j=1;j<=31;j++)assert.deepEqual(show(hour+j/60,season),start)
      h.update(frame,{...eye,y:30},game)
      assert.equal(pose(h).length,0)
    }
  }
  const clock=show(17)
  game.key='9-1'
  assert.notDeepEqual(show(17),clock)
  game.key='9-0'
  for(const hz of [15,60]){
    for(let i=0;i<=hz;i++)h.update({...frame,hour:17,time:.75+i/hz},eye,game)
    assert.deepEqual(pose(h),clock)
  }
  h.dispose()
})

test('Simonkatu performances stay behind the boarding strip on the real island',
    {skip:!paths?.routes['9-0']},t=>{
  assert.ok(paths)
  const routes=routesFrom(paths), ground=new Ground(JSON.parse(readFileSync(url('city.json'),'utf8')),paths)
  const platforms=[...new Set([...ground.levels.lookup.values()].flatMap(rows=>rows.flatMap(row=>row.platform?[row.obj]:[])))]
  const d=platforms.find(k=>k.code==='H0232')
  assert.ok(d&&d.s!==undefined)
  const p=routes[d.track].pose(d.s-8),key=cellKey(p.x,p.z)
  ground.tiles.set(key,hydrate(read('tiles/'+key)))
  const h=createHetki({paths:{platforms},routes,ground})
  t.after(()=>h.dispose())
  const walkers=createWalkers({version:1,loops:[]},ground,routes,{platforms})
  t.after(()=>walkers.dispose())
  // Somebody on its spot keeps the wrong queue, across the street, out of the count.
  const queue=setPieceSites.find(s=>s.id==='wrong-queue')
  const matrix=new Matrix4(),v=new Vector3()
  for(const [hour,count] of [[9,8],[12,5],[17,4]]){
    let inset=Infinity
    for(let j=0;j<=90;j++){
      const time=j/15,people=walkers.update({clock:hour*3600+time,focus:p})
      h.update({...frame,time,hour,people,walker:queue},p,{key:'9-0'})
      const meshes=visible(h)
      assert.equal(meshes.reduce((n,m)=>n+m.count,h.cast.length),count,hour+' at '+time)
      if(j%3)continue
      for(const c of h.cast)inset=Math.min(inset,d.side*((c.z-p.z)*p.tx-(c.x-p.x)*p.tz)-1.35-.3)
      for(const m of meshes)for(let i=0;i<m.count;i++){
        m.getMatrixAt(i,matrix)
        const positions=m.geometry.attributes.position
        for(let k=0;k<positions.count;k++){
          v.fromBufferAttribute(positions,k).applyMatrix4(matrix)
          inset=Math.min(inset,d.side*((v.z-p.z)*p.tx-(v.x-p.x)*p.tz)-1.35)
        }
      }
    }
    assert.ok(inset>1.45,'Simonkatu clearance '+inset)
  }
})
