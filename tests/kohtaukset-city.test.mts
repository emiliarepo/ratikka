import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {openCity} from '../qa/landings.mjs'
import {cellKey,contains} from '../web/town/ground/spatial.js'
import {fits} from '../web/life/sketches/index.js'
import {scenes} from '../web/life/sketches/scenes.js'

// Another city folder can stand in for web/city, such as a pinned release.
const folder=process.env.RATIKKA_CITY??'web/city'
// Real ground comes with the regional city. Smaller cities skip what they lack.
const city=existsSync(folder+'/paths.rc')

test('every scene stands on open ground, clear of rails, platforms, buildings and walking routes',{skip:!city},()=>{
  const {ground,routes,around}=openCity(folder)
  const {loops}=JSON.parse(gunzipSync(readFileSync(folder+'/walkers.rc')).toString()) as {loops:{points:number[][]}[]}
  let checked=0
  for(const s of scenes){
    for(const i of [-10,10])for(const k of [-10,10])around(s.x+i,s.z+k)
    if(!ground.tiles.has(cellKey(s.x,s.z)))continue
    checked++
    assert.notEqual(fits(s,ground),undefined,s.id+' has no level ground')
    for(const [key,route] of Object.entries(routes)){
      const {distance}=route.nearest(s.x,s.z)
      assert.ok(distance>s.room+6,`${s.id} is ${distance.toFixed(1)} m from ${key}`)
    }
    for(let i=0;i<48;i++){
      const a=i*2.4,r=s.room*Math.sqrt(i/47),x=s.x+r*Math.cos(a),z=s.z+r*Math.sin(a)
      const tile=ground.tiles.get(cellKey(x,z))
      assert.ok(tile&&!tile.buildings.some(b=>b.rings.some(q=>contains(x,z,q[0]))),s.id+' touches a building')
      for(const [u,,v] of tile.plants)assert.ok(Math.hypot(u-x,v-z)>.5,`${s.id} has a plant at ${u} ${v}`)
      for(const [kind,u,,v] of tile.props)assert.ok(Math.hypot(u-x,v-z)>.5,`${s.id} has a ${kind} at ${u} ${v}`)
    }
    let near=Infinity
    for(const {points} of loops)for(let i=0;i<points.length;i++){
      const [ax,az]=points[i],[bx,bz]=points[(i+1)%points.length],u=bx-ax,v=bz-az
      if(Math.abs(ax-s.x)>400||Math.abs(az-s.z)>400)continue
      const t=Math.max(0,Math.min(1,((s.x-ax)*u+(s.z-az)*v)/(u*u+v*v||1)))
      near=Math.min(near,Math.hypot(ax+u*t-s.x,az+v*t-s.z))
    }
    assert.ok(near>s.room,`${s.id} blocks a walking route ${near.toFixed(1)} m away`)
  }
  assert.ok(checked,'no scene is inside this city')
})
