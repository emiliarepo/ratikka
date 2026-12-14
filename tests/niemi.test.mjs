import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createNiemi} from '../web/niemi/index.js'

const kit=createNiemi()
assert.equal(kit.makeTile({},0),null)
const kinds=['rock','stake','rail','mesh','barrier','box','hut','digger','pipes','sign','van']
const records=kinds.map((kind,i)=>[kind,3933+i,3.8,771,.54,1.9,.85,'item-'+i])
for(const row of [null,[],['wall',0,1,1,2,3,4,''],['rail',0,0,0,0,0,1,'r'],
  ['van',Number.MAX_VALUE,4,766,1,5,2,'overflow'],['hut',3950,NaN,789,0,7,2,'hut']])assert.throws(()=>kit.makeTile({niemi:[row]},1))
const tiles=[]
if(process.argv.includes('--live')){
  for(const key of ['19_2','20_2','19_3','20_3','19_4','20_4']){
    const tile=JSON.parse(gunzipSync(readFileSync(new URL('../web/city/tiles/'+key+'.rc',import.meta.url))))
    const trees=new Set(tile.plants.map(p=>p[6]))
    for(const row of tile.niemi??[])if(row[0]==='stake')assert.ok(trees.has(row[7]))
    tiles.push(tile)
  }
  assert.ok(kinds.every(kind=>tiles.some(tile=>tile.niemi?.some(row=>row[0]===kind))))
}else tiles.push({niemi:records})
let previous=Infinity
for(let level=0;level<3;level++){
  let triangles=0,draws=0
  for(const tile of tiles){
    const mesh=kit.makeTile(tile,level)
    if(!mesh)continue
    draws++
    const g=mesh.geometry
    triangles+=g.index.count/3
    for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite))
    assert.ok(g.index.array.every(v=>v<g.attributes.position.count))
    let cleaned=false
    g.addEventListener('dispose',()=>{cleaned=true})
    mesh.userData.dispose()
    assert.ok(cleaned)
  }
  assert.ok(triangles>0&&triangles<previous)
  assert.ok(draws<=6)
  previous=triangles
  console.log({level,triangles,draws})
}
kit.dispose()
