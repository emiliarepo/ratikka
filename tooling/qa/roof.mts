// Count solid vertical rooftop faces in the actual game buffer, by building.
// Run after npm run build and a full bake. Use --all to include off-route cells.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {buildingKit} from '../web/view/buildings.js'
import {hydrate} from '../web/core/spatial.js'
import {enclosure} from '../web/view/roof.js'
import {list,record} from '../web/core/rc.js'
import {assertPaths} from '../web/core/route.js'

const base=new URL('../web/city/',import.meta.url)
const meta:unknown=JSON.parse(readFileSync(new URL('city.json',base),'utf8'))
assert.ok(record(meta)&&list(meta.cells)&&meta.cells.every((key):key is string=>typeof key==='string'))
const packed=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(new URL(name,base))).toString())
const all=process.argv.includes('--all')
const paths=packed('paths.rc'),cells=new Set<string>()
if(!all){
  assertPaths(paths)
  for(const {points} of Object.values(paths.routes)){
    for(const [x,,z] of points)cells.add(Math.floor(x/192)+'_'+Math.floor(z/192))
  }
}
// This CPU audit never compiles a shader and needs no weather uniforms.
const kit=buildingKit({}),skip=new Set<string>()
let read=0,changed=0,wedge=0,caseCount=0,triangles=0
for(const key of meta.cells){
  if(!all&&!cells.has(key))continue
  const tile=hydrate(packed('tiles/'+key+'.rc'))
  for(const b of tile.buildings){
    if(!b.mesh)continue
    const mesh=kit.build({key,x:tile.x,z:tile.z,buildings:[b]},skip)
    if(!mesh)continue
    read++
    const {position,houseInfo:h,normal}=mesh.geometry.attributes
    let strips=0,plant=0
    for(let i=0;i<position.count;i+=3){
      if(Math.abs(normal.getY(i))>.29||h.getX(i)>=0)continue
      if(h.getX(i)===enclosure)plant++
      else strips++
    }
    triangles+=position.count/3
    if(plant+strips){
      changed++
      wedge+=strips
      caseCount+=plant
      const address=b.address
      assert.ok(address==null||typeof address==='string')
      if(address?.startsWith('Mikonkatu ')||b.id==='b741129')
        console.log(key,b.id,address,{strips,plant})
    }
    const dispose:unknown=mesh.userData.dispose
    assert.ok(typeof dispose==='function')
    dispose()
  }
}
kit.plaster.dispose()
console.log({read,changed,wedge,caseCount,triangles})
