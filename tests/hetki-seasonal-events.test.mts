import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {InstancedMesh} from 'three'
import {Ground,cellKey,hydrate} from '../web/town/ground/spatial.js'
import {assertPaths,wholeRoutes,routesFrom} from '../web/core/route.js'
import {createHetki} from '../web/life/encounters/index.js'
import {castPose} from './fixtures/cast.mjs'
import {street,onStage} from '../web/life/encounters/street.js'
import {seasonalStreet,seasonalProps} from '../web/life/encounters/seasons.js'

const url=(name:string)=>new URL('../web/city/'+name,import.meta.url)
const read=(name:string)=>JSON.parse(gunzipSync(readFileSync(url(name+'.rc'))).toString())
const city=existsSync(url('paths.rc'))

function pose(h:ReturnType<typeof createHetki>){
  return castPose(h.cast).concat(h.group.children.flatMap(m=>m instanceof InstancedMesh&&m.visible?
    Array.from<number>(m.instanceMatrix.array.subarray(0,m.count*16)):[]))
}

test('32 seasonal/time/weather encounters have unique stops, roles and matching voice clips',()=>{
  assert.equal(seasonalStreet.length,32)
  const codes=new Set(seasonalStreet.map(s=>s.code))
  const roles=new Set(seasonalStreet.map(s=>s.cast[0][0]))
  assert.equal(codes.size,32)
  assert.equal(roles.size,32)
  const existingCodes=new Set(street.map(s=>s.code))
  for(const c of codes)assert.ok(!existingCodes.has(c),'Duplicate stop code '+c)
  const index=JSON.parse(readFileSync(new URL('../web/audio/speech/index.json',import.meta.url),'utf8')) as {
    voices:{id:string;role:string;lang:string;duration:number}[]
  }
  const byRole=new Map(index.voices.map(v=>[v.role,v]))
  for(const role of Object.keys(seasonalProps)){
    const clip=byRole.get(role)
    assert.ok(clip,'Missing voice index entry for '+role)
    assert.ok(clip.duration>0.5,'Short voice clip for '+role)
    const mp3=new URL(`../web/audio/speech/voices/${clip.id}.mp3`,import.meta.url)
    assert.ok(existsSync(mp3),'Missing mp3 for '+clip.id)
  }
})

test('All 32 seasonal encounters place on real platforms, respect gates, and emit spatial voice',{skip:!city},t=>{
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
  const h=createHetki({paths:{platforms},routes,ground,visitSeed:0})
  t.after(()=>h.dispose())

  const allSeasons=['spring','summer','autumn','winter'] as const
  for(const scene of seasonalStreet){
    const d=platforms.find(k=>k.code===scene.code)
    assert.ok(d&&d.s!==undefined,'Missing platform '+scene.code)
    const p=routes[d.track].pose(d.s+scene.along),key=d.track
    load(p.x,p.z)
    const activeSeason=scene.seasons?.[0]??'summer'
    const activeWeather=scene.weather?.[0]??'clouds'
    let hour=scene.from
    while(hour<scene.to&&!onStage(scene.code,key,hour))hour+=.5
    assert.ok(hour<scene.to,'No active half-hour for '+scene.code)

    // Active window: must render props and emit spatial speaker
    const frame={hour,clock:hour*3600,time:1.2,season:activeSeason,weather:activeWeather}
    const speaker=h.update(frame,p,{key})
    const active=pose(h)
    assert.ok(active.length>=scene.cast.length*16,'Expected pose for '+scene.code+' ('+scene.cast[0][0]+')')
    assert.equal(speaker?.role,scene.cast[0][0],'Expected voice speaker for '+scene.cast[0][0])

    // Off-season check (if season-gated)
    if(scene.seasons&&scene.seasons.length<4){
      const off=allSeasons.find(s=>!scene.seasons!.includes(s))!
      const offSpeaker=h.update({...frame,season:off},p,{key})
      assert.notEqual(offSpeaker?.role,scene.cast[0][0],'Expected off-season hidden for '+scene.code)
    }
    // Off-weather check (if weather-gated)
    if(scene.weather){
      const offW=['rain','snow','clear','mist'].find(w=>!scene.weather!.includes(w))!
      const offWSpeaker=h.update({...frame,weather:offW},p,{key})
      assert.notEqual(offWSpeaker?.role,scene.cast[0][0],'Expected off-weather hidden for '+scene.code)
    }
    // Reset approach latch by moving far away
    h.update(frame,{x:p.x+500,y:p.y,z:p.z+500},{key})
  }
})
