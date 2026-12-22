/** Exercise the offline terrain with the archived fit, without granting release authority. */
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {record} from '../web/core/rc.js'
import {Ground,cellKey,type Tile} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {HERTSI} from '../web/stations/metro/admission/geometry.js'
import {activateReleasedEast,eastAccess} from '../web/stations/metro/admission/contract.js'
import {fitEastTile} from '../web/stations/metro/admission/masks.js'
import {releasedMetroFiles,verifyMetroCompanion} from '../web/stations/metro/admission/release.js'
import {dStudyCut} from '../web/stations/metro/itakeskus/d-study-cut.js'
import {westernTracks} from '../web/scene/west-extension.js'
import {decodeTile,hertsiWalk,probe,terrainDelta} from './metro-matinkyla-guards.mjs'

const [root,archive]=process.argv.slice(2)
const hash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex')
const raw=readFileSync(join(root,'candidate.json'))
assert.ok([
  '5ffa1b2f6dc6fa9b295f911bdb173d4a52de143f4e4d9029fb585fe1e1e21aa5',
  '300beee0fb160411c4bc75c2ab20b0165816365dd15e0422a74b79bbe041eb9e',
].includes(hash(raw)),'Unknown regional candidate')
const index:unknown=JSON.parse(raw.toString())
assert.ok(record(index)&&index.notDeployable===true&&record(index.files))
const files=index.files
function read(name:string){
  const bytes=readFileSync(join(root,name))
  assert.equal(hash(bytes),files[name],name)
  return bytes
}
for(const name of ['city/kartta.rc','vuosaari.json','mellunmaki.json'])read(name)
const trunk=await releasedMetroFiles(
  '2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb',
  'd808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7',
  async name=>Uint8Array.from(read('trunk/'+name)).buffer)
assert.ok(trunk)
const data=await activateReleasedEast(trunk),access=eastAccess(data)
assert.ok(access?.westTrench)
const west=await westernTracks(data,Uint8Array.from(read('matinkyla.json')).buffer,
  Uint8Array.from(read('kivenlahti.json')).buffer)
assert.equal(west.stations.length,24)
const ground=new Ground(JSON.parse(read('city/city.json').toString()),
  JSON.parse(gunzipSync(read('city/paths.rc')).toString()),section)
function candidate(key:string){
  return decodeTile(read('city/tiles/'+key+'.rc'),key,'hPlanes')
}
function old(key:string){
  const name='tiles/'+key+'.rc',bytes=readFileSync(join(archive,name))
  assert.equal(hash(bytes),trunk!.hashMap[name])
  return decodeTile(bytes,key,'hPlanes')
}
const {guards}=await verifyMetroCompanion(trunk,await trunk.checked('metro-world.rc'))
const mall=(tile:Tile)=>tile.buildings.filter(b=>b.id===dStudyCut.owner)
let targets=0
const terrain=guards.map(name=>{
  const key=name.slice(6,-3),before=old(key),after=candidate(key)
  const rows=access.westTrench?.get(key)
  const delta=terrainDelta(before,after,rows)
  assert.deepEqual(delta.mismatches,[])
  const fitted=fitEastTile(after,data),reference=fitEastTile(before,data)
  ground.tiles.set(key,fitted)
  for(const [i,,low] of rows??[]){
    assert.equal(fitted.fineTerrain,true)
    assert.equal(fitted.h[i],low)
    targets++
  }
  if(key===dStudyCut.tile){
    assert.equal(mall(after).length,1)
    assert.equal(mall(candidate('39_-25')).length,0)
    assert.deepEqual(mall(after)[0].tri,mall(before)[0].tri)
    assert.ok(mall(fitted)[0].renderTri)
    assert.deepEqual(mall(fitted)[0].renderTri,mall(reference)[0].renderTri)
    assert.deepEqual(mall(fitted)[0].renderSource,mall(reference)[0].renderSource)
  }
  if(key==='37_-24')assert.ok(fitted.buildings.find(b=>b.id==='bw1336426505')?.renderTri)
  return {key,...delta}
})
assert.equal(targets,1030)
// Compare both copies of each shared grid edge after the runtime edits.
for(const tile of ground.tiles.values()){
  for(const [di,dk] of [[1,0],[0,1],[-1,0],[0,-1]]){
    const key=(tile.i+di)+'_'+(tile.k+dk)
    if(!Object.hasOwn(files,'city/tiles/'+key+'.rc'))continue
    const other=ground.tiles.get(key)??candidate(key)
    for(let i=0;i<=192;i++){
      const index=di?193*i+(di>0?192:0):i+(dk>0?192*193:0)
      assert.equal(tile.h[index],other.h[index-192*(di+193*dk)],tile.key+' / '+key+' at '+i)
    }
  }
}
const walks=access.routes.filter(r=>r.station===HERTSI&&r.deck===0).flatMap(r=>hertsiWalk(ground,r))
assert.equal(walks.length,24)
assert.ok(walks.every(w=>w.blockedAt===null))
const entrances=data.stations.flatMap(s=>s.entrances.map(e=>{
  const {x,z}=e,key=cellKey(x,z)
  const origin=fitEastTile(old(key),data),next=ground.tiles.get(key)??candidate(key)
  const before=probe(origin,x,z),after=probe(next,x,z)
  const route=access.routes.find(r=>r.id===e.id&&r.station===s.id)
  if(route)for(const d of [.1,.2,.3,.4,.5,.6,.67]){
    const u=x+d*Math.sin(route.outward),v=z-d*Math.cos(route.outward)
    assert.ok(probe(origin,u,v).collision||!probe(next,u,v).collision,route.key+' '+d)
  }
  assert.equal(after.y,before.y,s.id+' '+e.label)
  assert.ok(before.collision||!after.collision,s.id+' '+e.label)
  return {station:s.id,id:e.id,dy:after.y-before.y}
}))
assert.equal(new Set(entrances.map(e=>e.station)).size,16)
console.log(JSON.stringify({terrain,targets,walks:walks.length,entrances},null,2))
