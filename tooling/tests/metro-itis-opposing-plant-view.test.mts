import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {hydrate} from '../web/core/spatial.js'
import {publishedEastDock} from '../web/metro/east-access/dock-study.js'
import {easternAccessScene} from '../web/metro/east-access/scene.js'
import {itisAReviewed} from '../web/metro/itakeskus/a-approach-study.js'
import {itisBallastHidesTerrain,itisBallastRenderPlants,itisBallastSourceTiles,
  localItisPlatformPlantPreview} from '../web/metro/itakeskus/ballast-view.js'
import {ITAKESKUS,platformY} from '../web/metro/itakeskus/layout.js'

const city=process.env.METRO_ITIS_A_CITY
const flags='?qa&itakeskus-station-ballast-proof&itakeskus-opposing-platform-plant-proof'
test('single opposite-platform control remains a separate exact local option',()=>{
  const p=itisAReviewed
  assert.ok(localItisPlatformPlantPreview(p.release,p.metro,'localhost',flags))
  assert.ok(!localItisPlatformPlantPreview(p.release,p.metro,'localhost','?qa&itakeskus-opposing-platform-plant-proof'))
  assert.ok(!localItisPlatformPlantPreview(p.release,p.metro,'localhost','?qa&itakeskus-station-ballast-proof'))
  assert.ok(!localItisPlatformPlantPreview(p.release,p.metro,'ratikka.emiliarepo.dev',flags))
})
test('exact row 132 intersects the real opposite deck; no neighboring plant changes',{skip:!city},async()=>{
  assert.ok(city)
  const archive=readFileSync(join(city,'tiles/38_-24.rc'))
  const hash=createHash('sha256').update(archive).digest('hex')
  assert.equal(hash,itisBallastSourceTiles['38_-24'])
  const t=hydrate(JSON.parse((archive[0]===31?gunzipSync(archive):archive).toString()))
  const row=t.plants[132],neighbor=t.plants[121],before=itisBallastRenderPlants(t),after=itisBallastRenderPlants(t,true)
  assert.deepEqual(row,[7308.02,5.35,-4487.06,1.59,'bush',66228909])
  assert.ok(before.includes(row)&&before.includes(neighbor)&&after.includes(neighbor))
  assert.deepEqual(after,before.filter(p=>p!==row))
  assert.equal(t.plants[132],row)
  const [x,y,z,h]=row
  assert.ok(y<platformY&&y+h-platformY>.63)
  assert.ok(!itisBallastHidesTerrain([x,y,z]),'the first visual cut could not remove this plant')
  const near=row.slice() as typeof row
  near[1]+=.01
  assert.equal(itisBallastRenderPlants({key:t.key,plants:[near]},true)[0],near)
  const {fit}=await publishedEastDock()
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>
    new Proxy({}, {get:(_t,k)=>k==='createLinearGradient'||k==='createRadialGradient'?
      ()=>({addColorStop(){}}):()=>{}})})}})
  try{
    for(const quality of ['light','high'] as const){
      const atlas=easternAccessScene(quality,fit,false,true)
      try{
        assert.ok(atlas.platform(ITAKESKUS,1,[x,platformY,z]),'actual released westbound deck crosses the bush')
        assert.equal(atlas.platform(ITAKESKUS,0,[x,platformY,z]),false)
      }finally{atlas.dispose()}
    }
  }finally{
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  }
})
