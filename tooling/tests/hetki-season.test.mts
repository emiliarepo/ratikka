import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {InstancedMesh} from 'three'
import {Ground,cellKey,hydrate} from '../web/core/spatial.js'
import {assertPaths,routesFrom} from '../web/core/route.js'
import {createHetki} from '../web/hetki/index.js'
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
  return {paths,routes,ground,load}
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
    assert.ok(night.every(Number.isFinite)&&night.length>50*16,eye.name)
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
