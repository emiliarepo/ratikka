import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {hydrate,localSurface} from '../web/town/ground/spatial.js'
import {flushCover} from '../web/life/encounters/clearing.js'
import {pitches,trading,occupied} from '../web/town/landmarks/halli/market.js'

test('outdoor market observes Helsinki service week and half-open trading hours',()=>{
  for(const day of [0,5,6,7]){
    const open=(hour: number)=>trading({clock:day*86400+hour*3600})
    assert.equal(open(6.49),false)
    assert.equal(open(6.5),day!==6)
    assert.equal(open(14.99),day!==6)
    assert.equal(open(15),false)
  }
})
test('canopies and counters have world-space collision and an open central aisle',()=>{
  for(const [x,z] of pitches){
    for(const a of [-1,1])for(const b of [-1,1]){
      assert.ok(occupied(x+1.43*a-.11*b,z+1.76*b+.085*a))
    }
  }
  for(let z=-1056;z< -1034;z+=.1)for(let x=284;x<=288;x+=.5)assert.ok(!occupied(x,z))
})

test('only a flush utility cover may share a market plot',()=>{
  const [x,z]=pitches[0],level=()=>0
  assert.ok(flushCover(['cover',x,.03,z,0,1,'a'],level))
  assert.ok(!flushCover(['cover',x,.031,z,0,1,'b'],level))
  assert.ok(!flushCover(['cabinet',x,0,z,0,1,'c'],level))
})

const tile=new URL('../web/city/tiles/1_-6.rc',import.meta.url)
test('market plots stay on dry unoccupied setts, clear of mapped traffic and furniture',{skip:!existsSync(tile)},()=>{
  const t=hydrate(JSON.parse(gunzipSync(readFileSync(tile)).toString()))
  assert.equal(t.buildings.find(b=>b.id==='b741097')?.ratu,2062)
  for(const [x,z,y] of pitches){
    assert.ok(Math.abs(localSurface(t,x,z).y-y)<.006)
    for(let i=-3;i<=3;i+=.25)for(let j=-3;j<=3;j+=.25){
      const p=localSurface(t,x+i,z+j)
      assert.ok(!p.blocked&&p.id===11&&p.y>2.5&&Math.abs(p.y-y)<.15)
    }
    for(const prop of t.props)assert.ok(Math.hypot(prop[1]-x,prop[3]-z)>6||flushCover(prop,(a,b)=>localSurface(t,a,b).y))
    for(const [u,,v] of t.plants)assert.ok(Math.hypot(u-x,v-z)>6)
    type SurveyedLine = [unknown,[number,number,number][]]
    const lines=[...t.paths as SurveyedLine[],...t.rails as SurveyedLine[],...t.roads as SurveyedLine[]]
    for(const [,points] of lines){
      for(let j=1;j<points.length;j++){
        const [u,,v]=points[j-1],[a,,b]=points[j],dx=a-u,dz=b-v
        const k=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1)))
        assert.ok(Math.hypot(x-u-k*dx,z-v-k*dz)>6)
      }
    }
  }
})
