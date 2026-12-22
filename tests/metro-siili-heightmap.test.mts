import assert from 'node:assert/strict'
import {test} from 'node:test'
import {existsSync, readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {aVestibule, aWings, bApron, siiliApronTile, siiliApronY, siiliTerrainTile} from '../web/stations/metro/siilitie/surface.js'
import {islandLength,siiliLocal,siiliStudyLevels,siiliWorld,SIILITIE} from '../web/stations/metro/siilitie/survey.js'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {localSurface} from '../web/town/ground/spatial.js'

const path=process.env.SIILI_CITY??'web/city'
const sha='8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1'
const fixture=existsSync(path+'/city.json')&&createHash('sha256').update(readFileSync(path+'/city.json')).digest('hex')===sha
const size=192,n=size+1
function tile(x:number,z:number){
  const packed=JSON.parse(gunzipSync(readFileSync(`${path}/tiles/${x}_${z}.rc`)).toString())
  assert.equal(packed.i,x)
  assert.equal(packed.k,z)
  assert.equal(typeof packed.h,'string','the original raw archive is part of this test')
  const h=Buffer.from(packed.h,'base64')
  assert.equal(h.length,n*n*2)
  return {x:x*size,z:z*size,h:Int16Array.from({length:n*n},(_,i)=>h.readInt16LE(i*2))}
}

test('Both old Siilitie apron tiles improve only inside their actual contours and keep all exact 1-metre seams', {
  skip:fixture?false:'Requires the exact coherent raw HRI city'
},()=>{
  for(const [x,z] of [[28,-22],[28,-21]]){
    const t=tile(x,z)
    const snapshot=t.h.slice(),updated=siiliApronTile(t)
    assert.notEqual(updated,t)
    assert.notEqual(updated.h,t.h)
    assert.deepEqual(t.h,snapshot,'never mutate shared cached tiles or legacy world source')
    let altered=0,max=0
    for(let i=0;i<t.h.length;i++){
      const before=t.h[i],after=updated.h[i]
      if(before===after)continue
      altered++; max=Math.max(max,before-after)
      const [s,,d]=siiliLocal([t.x+i%n,0,t.z+Math.floor(i/n)])
      const a=s>aVestibule.start-3.74&&s<aVestibule.end&&d>aVestibule.left-.981&&d<aVestibule.right+.981
      const wings=s>aWings.start-.9&&s<aWings.end+.4&&d>aWings.left&&d<aWings.right
      const b=s>bApron.start&&s<bApron.end&&d>bApron.left&&d<bApron.right
      const footing=s>=bApron.end&&s<bApron.end+1&&d>bApron.left&&d<8.28
      assert(before>after&&(a||wings||b||footing),'the correction cannot raise terrain or alter unrelated streets or rails')
    }
    assert(altered>=10&&altered<=450&&max<=72,JSON.stringify({altered,max,x,z}))
    for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]]){
      const other=siiliApronTile(tile(x+dx,z+dz))
      for(let i=0;i<n;i++){
        const a=dx?i*n+(dx>0?size:0):i+(dz>0?size*n:0)
        const b=dx?i*n+(dx>0?0:size):i+(dz>0?0:size*n)
        assert.equal(updated.h[a],other.h[b],`tile seam ${x}_${z}, ${dx} ${dz}, metre ${i}`)
      }
    }
  }
})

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
