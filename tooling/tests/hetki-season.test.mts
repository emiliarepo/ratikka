import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {InstancedMesh,Matrix4,Vector3} from 'three'
import {Ground,cellKey,hydrate} from '../web/core/spatial.js'
import {assertPaths,routesFrom} from '../web/core/route.js'
import {createHetki} from '../web/hetki/index.js'
import {street,onStage} from '../web/hetki/street.js'
import {luxSites} from '../web/hetki/lux.js'
import {jouluikkuna} from '../web/landmarks/stocka/index.js'

const url=(name:string)=>new URL('../web/city/'+name,import.meta.url)
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(url(name+'.rc'))).toString())
const city=existsSync(url('paths.rc'))
function fixture(){
  const paths=read('paths')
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
  return h.group.children.flatMap(m=>m instanceof InstancedMesh&&m.visible?
    Array.from<number>(m.instanceMatrix.array.subarray(0,m.count*16)):[])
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
    assert.ok(night.every(Number.isFinite)&&night.length>70*16,eye.name)
    h.update({...frame,hour:8},eye)
    assert.equal(pose(h).length>0,eye.name==='window')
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
  assert.equal(new Set(street.map(s=>s.code)).size,16)
  assert.equal(new Set(street.map(s=>s.cast[0][0])).size,16)
  for(const {code} of street)for(const key of ['12-0','8-1','6-0','walk']){
    const visits=Array.from({length:30},(_,i)=>onStage(code,key,7+i/2))
    assert.ok(visits.includes(true)&&visits.includes(false),code)
  }
})

test('Street casts replay by clock at both rates and keep the boarding strip clear',{skip:!city},t=>{
  const {paths,ground,routes,load}=fixture()
  const h=createHetki({paths,routes,ground})
  t.after(()=>h.dispose())
  const matrix=new Matrix4(),v=new Vector3()
  for(const {code,along,season='summer',cast} of street){
    const d=paths.platforms.find(k=>k.code===code)
    assert.ok(d&&d.s!==undefined,code)
    const p=routes[d.track].pose(d.s+along),key=d.track
    load(p.x,p.z)
    let hour=8
    while(hour<22&&!onStage(code,key,hour))hour+=.5
    const frame={hour,clock:hour*3600,time:0,season}
    h.update(frame,p,{key})
    const start=pose(h)
    assert.ok(start.length>=cast.length*11*16,code)
    assert.ok(start.every(Number.isFinite))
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
    if(season==='spring'){
      h.update({...frame,season:'winter'},p,{key})
      assert.deepEqual(pose(h),[])
    }
  }
})
