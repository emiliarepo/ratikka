import assert from 'node:assert/strict'
import {test} from 'node:test'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BufferGeometry,Group,Material,Mesh} from 'three'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {atelier} from '../web/town/landmarks/asema/atelier.js'
import {packSurface} from '../web/render/packed.js'
import {createTripla,replacedIds} from '../web/town/landmarks/tripla/index.js'
import {PASILA_DOORS} from '../web/town/landmarks/tripla/stairs.js'
import {construction,forecourtDetails,nodeId} from '../web/town/landmarks/pasila-tower/index.js'

const root=new URL('../web/city/',import.meta.url)
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',root))).toString())
const hasCity=existsSync(new URL('paths.rc',root))
const paths=hasCity?read('paths'):undefined
assert.ok(!hasCity||record(paths))
const pasila=record(paths)?paths.pasila:undefined
const rows=record(pasila)?pasila.rows:undefined
test('Pasila construction replaces one registry shell in existing draws',{skip:!pasila},()=>{
  assert.equal(nodeId,'b881427')
  assert.equal(replacedIds.filter(id=>id===nodeId).length,1)
  const group=new Group(),g=atelier(group)
  construction(g)
  assert.ok(cityRows(rows))
  forecourtDetails(g,rows)
  g.finish()
  let triangles=0,bytes=0
  for(const mesh of group.children){
    assert.ok(mesh instanceof Mesh)
    const geometry:unknown=mesh.geometry,material:unknown=mesh.material
    assert.ok(geometry instanceof BufferGeometry && material instanceof Material && geometry.index)
    assert.ok(['Asema · stone','Asema · lamp','Asema · window'].includes(mesh.name))
    triangles+=geometry.index.count/3
    packSurface(geometry)
    const {position,normal,color}=geometry.attributes
    for(const a of [position,normal,color])assert.ok(a.array.every(Number.isFinite))
    bytes+=position.array.byteLength+normal.array.byteLength+geometry.index.array.byteLength
    if(color.array!==normal.array)bytes+=color.array.byteLength
    geometry.computeBoundingBox()
    assert.ok(geometry.boundingBox && geometry.boundingBox.max.y<145.4)
    if(mesh.name.endsWith('window'))assert.ok(geometry.boundingBox.max.y<94)
    geometry.dispose()
    material.dispose()
  }
  console.log({triangles,bytes})
  assert.ok(triangles<16000)
})
test('Station door approaches remain clear above the yard',{skip:!pasila},()=>{
  assert.ok(cityRows(rows))
  const model=createTripla(rows)
  const c=Math.cos(.233),s=Math.sin(.233)
  const blocked=(u:number,v:number,y=31.94)=>model.blocks(-700+u*c+v*s,-3133-u*s+v*c,y)
  for(const u of PASILA_DOORS)for(let i=0;i<180;i++)assert.equal(blocked(u,-16-i*.25),false)
  for(const [u,v] of [[18,-55],[16,-38],[40,-31.2]]){
    assert.ok(blocked(u,v))
    assert.ok(!blocked(u,v,23))
  }
  model.dispose()
})

test('Teollisuuskatu stays open between the construction abutments',{skip:!pasila},()=>{
  const ground=new Ground(JSON.parse(readFileSync(new URL('city.json',root),'utf8')),paths,section)
  for(const key of ['-4_-16','-4_-17','-5_-16','-5_-17'])ground.tiles.set(key,hydrate(read('tiles/'+key)))
  const c=Math.cos(.233),s=Math.sin(.233)
  const at=(u:number,v:number)=>ground.surface(-700+u*c+v*s,-3133-u*s+v*c)
  // Two mapped lanes of w426790110 and w426790112 in the station frame.
  for(const line of [[-42.8,54,-24,63],[-42.2,61.3,-24.2,72.9]]){
    const from=at(line[0],line[1]),to=at(line[2],line[3])
    assert.equal(from.blocked,false)
    const p={...from}
    for(const target of [to,from]){
      const dx=(target.x-p.x)/180,dz=(target.z-p.z)/180
      for(let i=0;i<180;i++)assert.ok(ground.move(p,dx,dz))
      assert.ok(Math.hypot(p.x-target.x,p.z-target.z)<.01)
    }
  }
  for(const [u,v] of [[-32,29],[-32,84],[-48,101],[-47,27],[-65,83]]){
    assert.equal(at(u,v).blocked,true,'construction base '+[u,v])
  }
})


function record(input:unknown):input is Record<string,unknown>{
  return !!input && typeof input==='object' && !Array.isArray(input)
}
function cityRows(input:unknown):input is Parameters<typeof forecourtDetails>[1]{
  return Array.isArray(input) && input.length>=2 && input.every((row:unknown)=>
    Array.isArray(row) && row.length>=28 && row.every((value:unknown)=>typeof value==='number' && Number.isFinite(value)))
}
