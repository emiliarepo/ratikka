import assert from 'node:assert/strict'
import {test} from 'node:test'
import {siiliApronTile, siiliApronY, siiliTerrainTile} from '../web/stations/metro/siilitie/surface.js'
import {islandLength,siiliLocal,siiliStudyLevels,siiliWorld,SIILITIE} from '../web/stations/metro/siilitie/survey.js'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {localSurface} from '../web/town/ground/spatial.js'

const size=192,n=size+1

test('Siilitie keeps the packed ground below both tracks without changing the streets or tile seams',{skip:!geometryDir},()=>{
  const {ground,service}=geometry(['28_-21','28_-22'])
  const north=ground.tiles.get('28_-21')!,south=ground.tiles.get('28_-22')!
  const original=north.h.slice(),apron=siiliApronTile(north),fit=siiliTerrainTile(north)
  const other=siiliTerrainTile(south)
  assert.deepEqual(north.h,original)
  assert.deepEqual(other.h,siiliApronTile(south).h)
  assert.equal(fit.blocked,north.blocked)
  assert.equal(fit.ground,north.ground)
  for(let i=0;i<n;i++){
    assert.equal(fit.h[i],other.h[size*n+i])
    for(const j of [i,i*n,i*n+size,size*n+i])assert.equal(fit.h[j],apron.h[j])
  }
  for(let i=0;i<fit.h.length;i++){
    if(fit.h[i]===apron.h[i])continue
    const [s,,d]=siiliLocal([north.x+i%n,0,north.z+Math.floor(i/n)])
    assert.ok(s<0&&s>-islandLength-2&&d> -10&&d<9&&Math.abs(d)>.8)
    assert.ok(fit.h[i]<apron.h[i])
  }
  for(const route of service.routes){
    const stop=route.stops[route.stations.findIndex(s=>s.id===SIILITIE)]
    let covered=0
    for(let i=-68;i<=68;i+=.25){
      const p=route.pose(stop.s+i)
      for(const d of [-1.42,-.76,0,.76,1.42]){
        const x=p.x-p.tz*d,z=p.z+p.tx*d
        if(localSurface(north,x,z).y>=p.y-.14)covered++
        assert.ok(localSurface(fit,x,z).y<p.y-.14,JSON.stringify({route:route.id,i,d}))
      }
    }
    assert.ok(covered>0)
  }
})

test('The waiting area inside A clears the packed terrain up to the benches and WC doors',{skip:!geometryDir},()=>{
  const {ground}=geometry(['28_-21','28_-22'])
  for(const [key,tile] of ground.tiles)ground.tiles.set(key,siiliTerrainTile(tile))
  for(let s=41.87;s<47.3;s+=.125)for(let d=3.9;d<10.5;d+=.125){
    const [x,,z]=siiliWorld([s,0,d])
    assert.ok(ground.surface(x,z).y<siiliStudyLevels.a,JSON.stringify({s,d}))
  }
})

test('The B shelter paving clears the packed ground up to both stone walls',{skip:!geometryDir},()=>{
  const {ground}=geometry(['28_-21','28_-22'])
  for(const [key,tile] of ground.tiles)ground.tiles.set(key,siiliTerrainTile(tile))
  for(const s of [10.65,11,26.8,27.5])for(let d=-8;d<8.25;d+=.125){
    const [x,,z]=siiliWorld([s,0,d])
    assert.ok(ground.surface(x,z).y<siiliApronY(s,d,siiliStudyLevels),JSON.stringify({s,d}))
  }
})
