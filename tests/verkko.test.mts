import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {cellKey,Ground,hydrate,localSurface} from '../web/town/ground/spatial.js'
import {list,record} from '../web/core/rc.js'
import {stepWalker,walkSpeed} from '../web/core/stride.js'
import {createVerkko} from '../web/town/track/wire-supports/index.js'

const root=new URL('../web/city/',import.meta.url)
const meta=new URL('city.json',root)
const city:unknown=existsSync(meta)&&JSON.parse(readFileSync(meta,'utf8'))
const cells=record(city)&&list(city.cells)?city.cells:[]
const enabled=cells.includes('9_-12')&&cells.includes('9_-14')
function load(){
  const ground=new Ground(city,{bridges:[],platforms:[]})
  for(const key of cells.filter((k):k is string=>typeof k==='string'&&/^[789]_-1[2-7]$/.test(k))){
    const path=new URL('tiles/'+key+'.rc',root)
    ground.tiles.set(key,hydrate(JSON.parse(gunzipSync(readFileSync(path)).toString())))
  }
  return ground
}

test('line 13 covered routes stay clear in both raw occupancy and swept walking', {skip:!enabled},()=>{
  const ground=load()
  const lanes=[
    [1776.14,-2169.90,1716.517,-2182.512],
    [1743.717,-2451.75,1761.555,-2442.752],
    [1728.434,-2518.515,1735.24,-2498.725]
  ]
  for(const [x,z,u,v] of lanes){
    const p=ground.surface(x,z)
    assert.ok(ground.move(p,u-x,v-z))
    assert.ok(ground.move(p,x-u,z-v))
    for(const hz of [15,60]){
      const walker={...ground.surface(x,z),bearing:Math.atan2(u-x,z-v)}
      const velocity={x:0,z:0}
      const ticks=Math.round(Math.hypot(u-x,v-z)*hz/walkSpeed)
      for(let i=0;i<ticks;i++)stepWalker<typeof walker>(walker,velocity,{forward:1},1/hz,ground)
      assert.ok(Math.hypot(walker.x-u,walker.z-v)<.2)
    }
    for(let i=0;i<=300;i++){
      const a=x+(u-x)*i/300,b=z+(v-z)*i/300
      const tile=ground.tiles.get(cellKey(a,b))
      assert.ok(tile)
      const surface=localSurface(tile,a,b)
      assert.equal(surface.blocked,false)
      assert.ok(typeof surface.id==='number'&&[7,10,11,23].includes(surface.id))
    }
  }
  assert.ok(ground.surface(1790,-2334).blocked)
  assert.ok(ground.surface(1754,-2171).blocked)
  assert.ok(ground.surface(1738,-2510).blocked)
  for(const [x,z] of [[1790,-2420],[1786,-2351],[1651,-2733]]){
    const p=ground.surface(x,z)
    assert.ok(!p.blocked&&typeof p.id==='number'&&[7,19,23].includes(p.id))
  }
})

test('Hermannin rantatie adds at most one detail mesh per close cell and none far away',{skip:!enabled},()=>{
  const kit=createVerkko()
  let cells=0
  for(const tile of load().tiles.values()){
    assert.equal(kit.makeTile(tile,2),null)
    if(!tile.verkko)continue
    cells++
    for(const level of [0,1]){
      const mesh=kit.makeTile(tile,level)
      if(!mesh)continue
      assert.ok(mesh.isMesh)
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
      assert.ok(mesh.geometry.index&&mesh.geometry.index.count/3<12000)
      mesh.userData.dispose()
    }
  }
  assert.ok(cells>=6)
  kit.dispose()
})
