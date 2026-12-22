import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {section} from '../web/town/bridges/index.js'
import {Ground} from '../web/town/ground/spatial.js'
import {hertsiRoute,type HertsiEntrance} from '../web/stations/metro/hertsi/access.js'
import {changedFields,decodeTile} from '../qa/metro-matinkyla-guards.mjs'

const root=process.env.MATINKYLA_CANDIDATE
const key='24_-15'
const fit=(city:string,trunk:string)=>execFileSync('python3',['-m','scripts.fit_matinkyla_hertsi',city,trunk],
  {stdio:['ignore','pipe','pipe'],maxBuffer:4*1024*1024})

function walk(ground:Ground,door:HertsiEntrance,offset:number,start:number,end:number,below=false){
  const {street:[x,y,z],outward}=hertsiRoute(door,0)
  const s=Math.sin(outward),c=Math.cos(outward)
  const p={x:x+start*s+offset*c,y,z:z-start*c+offset*s}
  const surface=ground.surface(p.x,p.z,y)
  if(surface.blocked)return false
  p.y=below?y-4.8:surface.y
  const steps=Math.ceil(Math.abs(end-start)/.04),step=(end-start)/steps
  for(let i=0;i<steps;i++)if(!ground.move(p,step*s,-step*c))return false
  return true
}

test('Matinkylä preserves the Herttoniemi hall perimeter and all 24 street walks',{skip:!root},()=>{
  assert.ok(root)
  const city=join(root,'city'),name='tiles/'+key+'.rc'
  const source=join(city,name),archive=join(root,'trunk',name)
  const before=decodeTile(readFileSync(source),key,'hPlanes')
  const ground=new Ground(JSON.parse(readFileSync(join(city,'city.json'),'utf8')),
    JSON.parse(gunzipSync(readFileSync(join(city,'paths.rc'))).toString()),section)
  const doors=['A','B','C1','C2'] as const
  const counts=()=>doors.map(door=>[-.31,0,.31].flatMap(offset=>[
    walk(ground,door,offset,9,-.17),walk(ground,door,offset,-.17,9),
  ]).filter(Boolean).length)
  ground.tiles.set(key,before)
  assert.deepEqual(counts(),[0,0,6,6])
  const data=fit(source,archive)
  const after=decodeTile(data,key,'hPlanes')
  ground.tiles.set(key,after)
  assert.deepEqual(counts(),[6,6,6,6])
  for(const door of doors){
    for(const offset of [-.31,0,.31])assert.equal(walk(ground,door,offset,1.8,-.17,true),false)
    if(door==='A'||door==='B')
      for(const offset of [-1.35,1.35])assert.equal(walk(ground,door,offset,4,.02),false)
  }
  assert.deepEqual(changedFields(before,after),['buildings','walls'])
  const donor=decodeTile(readFileSync(archive),key,'hPlanes')
  const hall='b743328'
  assert.deepEqual(after.buildings,before.buildings.map(b=>b.id===hall?donor.buildings.find(o=>o.id===hall):b))
  assert.deepEqual(after.walls,before.walls?.map(w=>w[0]===hall?donor.walls?.find(o=>o[0]===hall):w))
  assert.deepEqual(fit(source,archive),data)
  assert.throws(()=>fit(source,source))
  assert.throws(()=>fit(archive,archive))
})
