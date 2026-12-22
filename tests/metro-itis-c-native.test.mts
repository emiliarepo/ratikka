import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Scene} from 'three'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'
import {cellKey,Ground,hydrate} from '../web/town/ground/spatial.js'
import {eastRoutes} from '../web/stations/metro/admission/routes.js'
import {easternAccessScene} from '../web/stations/metro/admission/scene.js'
import {itisAReviewed} from '../web/stations/metro/itakeskus/a-approach-study.js'
import {ITAKESKUS,itisLocal,itisWorld} from '../web/stations/metro/itakeskus/layout.js'
import {itisStreetRoute} from '../web/stations/metro/itakeskus/street-proof.js'
import {streetTie} from './fixtures/itakeskus-walk.mjs'

const city=process.env.METRO_ITIS_A_CITY
const routes=eastRoutes().filter(row=>row.station===ITAKESKUS)
const c=routes.find(row=>row.door==='C')!
const [u,v]=[Math.sin(c.outward),Math.cos(c.outward)]
function withCity(quality:'light'|'high',verify:(atlas:ReturnType<typeof easternAccessScene>,scene:Scene)=>void){
  const atlas=withStationCanvas(()=>easternAccessScene(quality)),scene=new Scene()
  try {scene.add(atlas.group);verify(atlas,scene)}
  finally {
    atlas.dispose()
  }
}
test('the exact archived city carries the public Tallinnanaukio approach to C and back at 15/60 Hz',{skip:!city},()=>withCity('light',atlas=>{
  assert.ok(city)
  const read=(name:string)=>readFileSync(join(city,name))
  const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
  const manifest=read('../release.json')
  assert.equal(sha(manifest),itisAReviewed.release)
  const inventory=JSON.parse(String(manifest)) as Record<string,string>
  const decode=(name:string)=>{
    const bytes=read(name)
    assert.equal(sha(bytes),inventory[name],name)
    return JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString())
  }
  const g=new Ground(decode('city.json'),decode('paths.rc')),chain=itisStreetRoute('C').map(itisWorld)
  const allCells=new Set<string>()
  for(let i=1;i<chain.length;i++){
    const [A,B]=[chain[i-1],chain[i]],n=Math.ceil(Math.hypot(B[0]-A[0],B[2]-A[2])/4)
    for(let j=0;j<=n;j++)allCells.add(cellKey(A[0]+(B[0]-A[0])*j/n,A[2]+(B[2]-A[2])*j/n))
  }
  for(const id of allCells)g.tiles.set(id,hydrate(decode('tiles/'+id+'.rc')))
  const pin=itisWorld([streetTie.at[0],streetTie.packedY,streetTie.at[1]])
  const native=g.surface(pin[0],pin[2])
  assert.ok(!native.blocked&&!native.missing&&Math.abs(native.y-pin[1])<.06)
  g.eastAccess=atlas.street
  let steps=0
  for(const hz of [15,60]){
    const p={x:native.x,y:native.y,z:native.z}
    for(const points of [chain,chain.toReversed()])for(let j=1;j<points.length;j++){
      const [A,B]=[points[j-1],points[j]],n=Math.ceil(Math.hypot(B[0]-A[0],B[2]-A[2])*hz/2.2)
      for(let i=1;i<=n;i++){
        const x=A[0]+(B[0]-A[0])*i/n,z=A[2]+(B[2]-A[2])*i/n
        assert.ok(g.move(p,x-p.x,z-p.z),JSON.stringify({j,i,hz,local:itisLocal([x,p.y,z])}))
        assert.equal(g.surface(p.x,p.z,p.y).source,'east-access')
        steps++
      }
    }
    assert.ok(Math.hypot(p.x-native.x,p.y-native.y,p.z-native.z)<.06)
  }
  console.log(steps,'actual archived Ground movements from original sidewalk around Tallinnanaukio to C and back')
}))
