import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Group,InstancedMesh,Matrix4,Vector3} from 'three'
import {Ground,cellKey,hydrate} from '../web/town/ground/spatial.js'
import {assertPaths,wholeRoutes,routesFrom} from '../web/core/route.js'
import {createHetki} from '../web/life/encounters/index.js'
import {castPose} from './fixtures/cast.mjs'
import {street,jokeriStreet,onStage} from '../web/life/encounters/street.js'
import {setPieceSites} from '../web/life/encounters/setpieces.js'
import {luxSites,regionalLights} from '../web/life/encounters/lux.js'
import {winterLights} from '../web/life/encounters/winter.js'
import {batches} from '../web/life/people/kit.js'
import {jouluikkuna} from '../web/town/landmarks/stocka/index.js'

const url=(name:string)=>new URL('../web/city/'+name,import.meta.url)
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(url(name+'.rc'))).toString())
const city=existsSync(url('paths.rc'))
function fixture(){
  const paths=wholeRoutes(read('paths'))
  assertPaths(paths)
  const ground=new Ground(JSON.parse(readFileSync(url('city.json'),'utf8')),paths)
  const routes=routesFrom(paths)
  function load(x:number,z:number){
    for(const dx of [-5,0,5])for(const dz of [-5,0,5]){
      const key=cellKey(x+dx,z+dz)
      if(!ground.tiles.has(key))ground.tiles.set(key,hydrate(read('tiles/'+key)))
    }
  }
  const platforms=[...new Set([...ground.levels.lookup.values()].flatMap(rows=>rows.flatMap(row=>row.platform?[row.obj]:[])))]
  return {paths:{platforms},routes,ground,load}
}
type Scene=ReturnType<typeof createHetki>
function pose(h:Scene){
  return castPose(h.cast).concat(h.group.children.flatMap(m=>m instanceof InstancedMesh&&m.visible?
    Array.from<number>(m.instanceMatrix.array.subarray(0,m.count*16)):[]))
}

test('Winter walk has spectators at all five sculptures, a daytime window and evening ribbons',{skip:!city},t=>{
  const {ground,load}=fixture()
  const h=createHetki({paths:{platforms:[]},routes:{},ground})
  t.after(()=>h.dispose())
  const [x,y,z]=jouluikkuna.center
  load(-204,124)
  for(const eye of [...luxSites,{x,y,z,name:'window'}]){
    load(eye.x,eye.z)
    const frame={hour:19,time:1,clock:68401,season:'winter'}
    h.update(frame,eye)
    const night=pose(h)
    assert.ok(night.every(Number.isFinite)&&night.length>50*16,eye.name)
    h.update({...frame,hour:8},eye)
    // The lights are off. The lift at Nihti and the icebreaker are at work by then.
    const morning=pose(h).length
    assert.ok(morning<40*16&&(morning>0||eye.name!=='window'),eye.name)
    h.update({...frame,hour:16},eye)
    assert.deepEqual(pose(h),night)
    h.update({...frame,time:999},eye)
    assert.deepEqual(pose(h),night)
    h.update({...frame,clock:68402},eye)
    assert.notDeepEqual(pose(h),night)
    h.update({...frame,hour:12},eye)
    assert.equal(pose(h).length>30*16,eye.name==='window')
    h.update({...frame,season:'summer'},eye)
    assert.deepEqual(pose(h),[])
    h.update(frame,{...eye,y:eye.y+40})
    assert.deepEqual(pose(h),[])
  }
})


test('Each neighbourhood gets active and quiet arrivals across route keys',()=>{
  assert.equal(new Set(street.map(s=>s.code)).size,49)
  assert.equal(new Set(street.map(s=>s.cast[0][0])).size,49)
  assert.equal(jokeriStreet.length,17)
  for(const {code} of street)for(const key of ['12-0','8-1','6-0','walk','15-1','15-0']){
    const visits=Array.from({length:30},(_,i)=>onStage(code,key,7+i/2))
    assert.deepEqual(visits,Array.from({length:30},(_,i)=>onStage(code,key,7+i/2)))
    assert.ok(visits.includes(true)&&visits.includes(false),code)
  }
})

test('Street casts replay by clock at both rates and keep the boarding strip clear',{skip:!city},t=>{
  const {paths,ground,routes,load}=fixture()
  const matrix=new Matrix4(),v=new Vector3()
  for(const scene of street){
    if(jokeriStreet.includes(scene)&&!routes['15-1'])continue
    const {code,along,season='summer',cast}=scene
    const d=paths.platforms.find(k=>k.code===code)
    assert.ok(d&&d.s!==undefined,code)
    const p=routes[d.track].pose(d.s+along),key=d.track
    load(p.x,p.z)
    // Only this stop's cast. A neighbouring platform can have its own in view, and ships pass far out at sea.
    const h=createHetki({paths:{platforms:[d]},routes,ground,pieces:setPieceSites.filter(s=>!s.water)})
    t.after(()=>h.dispose())
    let hour=8
    while(hour<22&&!onStage(code,key,hour))hour+=.5
    const frame={hour,clock:hour*3600,time:0,season}
    h.update(frame,p,{key})
    const start=pose(h)
    assert.ok(start.length>=cast.length*16,code)
    assert.ok(start.every(Number.isFinite))
    const parts=h.group.children.length
    assert.ok(h.group.children.filter(m=>m.visible).length<=13,code)
    h.update({...frame,people:[{x:start[12],y:start[13],z:start[14]}]},p,{key})
    assert.ok(pose(h).length<start.length,code+' yields to a pedestrian')
    h.update({...frame,walker:{x:start[12],y:start[13],z:start[14]}},p,{key})
    assert.ok(pose(h).length<start.length,code+' yields to a walker')
    h.update({...frame,time:40},p,{key})
    assert.deepEqual(pose(h),start,code)
    let min=Infinity,max=-Infinity
    for(let i=0;i<60;i++){
      const clock=frame.clock+i/15
      h.update({...frame,clock,time:i/15},p,{key})
      const sample=pose(h)
      for(let j=0;j<4;j++)h.update({...frame,clock:frame.clock+(4*i+j-3)/60,time:40+i/15},p,{key})
      assert.deepEqual(pose(h),sample,code)
      for(const m of h.group.children){
        if(!(m instanceof InstancedMesh&&m.visible))continue
        for(let j=0;j<m.count;j++){
          m.getMatrixAt(j,matrix)
          const positions=m.geometry.attributes.position
          for(let k=0;k<positions.count;k++){
            v.fromBufferAttribute(positions,k).applyMatrix4(matrix)
            const inset=d.side*((v.z-p.z)*p.tx-(v.x-p.x)*p.tz)-1.35
            min=Math.min(min,inset)
            max=Math.max(max,inset)
          }
        }
      }
    }
    assert.ok(min>1.45&&max<d.width,code+' '+min+'..'+max)
    assert.notDeepEqual(pose(h),start)
    h.update(frame,{...p,y:p.y+50},{key})
    assert.deepEqual(pose(h),[])
    h.update(frame,p,{key})
    assert.deepEqual(pose(h),start)
    assert.equal(h.group.children.length,parts,code+' reuses props')
    h.update({...frame,hour:22},p,{key})
    assert.deepEqual(pose(h),[],code+' after hours')
    h.update(frame,{...p,x:p.x+110},{key})
    assert.deepEqual(pose(h),[],code+' outside the visit')
    let boundary=7.5
    while(boundary<22&&onStage(code,key,boundary)===onStage(code,key,boundary-.01))boundary+=.5
    assert.ok(boundary<22,code)
    h.update({...frame,hour:boundary-.01},p,{key})
    const held=pose(h)
    h.update({...frame,hour:boundary+.01},p,{key})
    assert.deepEqual(pose(h),held,code+' keeps its choice across the half hour')
    h.update(frame,{...p,y:p.y+50},{key})
    h.update({...frame,hour:boundary+.01},p,{key})
    assert.notEqual(pose(h).length>0,held.length>0,code+' chooses again after leaving')
    h.update(frame,p,{key})
    if(scene.season){
      h.update({...frame,season:'autumn'},p,{key})
      assert.deepEqual(pose(h),[])
    }
  }
})

test('Missing line 15 leaves no actors or props and central scenes still dispose',{skip:!city},()=>{
  const {paths,ground,routes}=fixture()
  const central=Object.fromEntries(Object.entries(routes).filter(([key])=>!key.startsWith('15-')))
  const h=createHetki({paths,routes:central,ground})
  const initial=h.group.children.length
  for(const {code,along,season='summer'} of jokeriStreet){
    const d=paths.platforms.find(k=>k.code===code)
    if(!d||d.s===undefined)continue
    const p=routes[d.track].pose(d.s+along)
    for(let hour=7;hour<22;hour++)h.update({hour,time:0,season},p,{key:d.track})
    assert.deepEqual(pose(h),[])
    assert.equal(h.group.children.length,initial)
  }
  const d=paths.platforms.find(k=>k.code==='H0279')
  assert.ok(d&&d.s!==undefined)
  const p=routes[d.track].pose(d.s-15)
  h.update({season:'spring',hour:12,time:0},p,{key:d.track})
  assert.ok(pose(h).length>0)
  const meshes=h.group.children.filter(m=>m instanceof InstancedMesh)
  let disposed=0
  for(const m of meshes)m.geometry.addEventListener('dispose',()=>disposed++)
  h.dispose()
  assert.equal(disposed,meshes.length)
  assert.equal(h.group.children.length,0)
})

test('Seeded return visits vary independently of frame count and hold through closing time',{skip:!city},t=>{
  const {paths,ground,routes}=fixture()
  const d=paths.platforms.find(k=>k.code==='H0882')
  assert.ok(d&&d.s!==undefined)
  const p=routes[d.track].pose(d.s-26),platforms=[d]
  function replay(hz:number){
    const h=createHetki({paths:{platforms},ground,routes,visitSeed:42})
    t.after(()=>h.dispose())
    const frame={season:'summer',hour:21.999,time:0}
    return Array.from({length:16},()=>{
      h.update(frame,p)
      const seen=h.group.visible
      for(let i=0;i<2*hz;i++){
        h.update({...frame,hour:21.999+i/hz/360,time:i/hz},i%2?p:{...p,x:p.x+99})
        assert.equal(h.group.visible,seen)
      }
      h.update(frame,{...p,x:p.x+800})
      assert.equal(h.group.visible,false)
      return seen
    })
  }
  const visits=replay(15)
  assert.deepEqual(visits,replay(60))
  assert.ok(visits.includes(true)&&visits.includes(false))
})

test('regional light art waits for dusk and local ground, the spruce stays through daytime',t=>{
  const group=new Group(),pool=batches(group),draw=winterLights(pool.part)
  t.after(()=>pool.dispose())
  const tree={x:4946.8,z:-11762.55,y:17.06}
  function visit(eye:typeof tree,hour:number,blocked=false){
    pool.reset()
    const ground={surface:(x:number,z:number)=>({x,z,y:eye.y,kind:'meadow',tile:'test',blocked})}
    const shown=draw(eye,ground,hour,3600*hour,()=>{})
    pool.flush()
    const count=group.children.reduce((sum,m)=>sum+(m instanceof InstancedMesh&&m.visible?m.count:0),0)
    assert.equal(shown,count>0)
    return count
  }
  for(const site of regionalLights){
    assert.equal(visit(site,12),0)
    assert.ok(visit(site,19)>=48)
    assert.equal(visit(site,19,true),0)
  }
  const day=visit(tree,12)
  assert.ok(day>100)
  assert.ok(visit(tree,19)>day)
  assert.equal(visit(tree,19,true),0)
  assert.equal(visit({...tree,x:tree.x+250},19),0)
  assert.equal(visit(tree,12),day)
})
