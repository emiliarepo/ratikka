import {strict as assert} from 'node:assert'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {InterleavedBufferAttribute,Mesh,type BufferGeometry} from 'three'
import {createTuomiokirkko,replacedIds,blocks} from '../web/town/landmarks/tuomiokirkko/index.js'
import {east,south,yaw,foot,lip,going,tread,count} from '../web/town/landmarks/tuomiokirkko/ground.js'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
const read=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync('web/city/'+name+'.rc')).toString())
const paths=read('paths')
const meta:unknown=JSON.parse(readFileSync('web/city/city.json','utf8'))
const ground=new Ground(meta,paths)
const ids=new Set<string>()
for(const key of ['1_-1','2_-1','1_0','2_0']){
  const tile=hydrate(read('tiles/'+key))
  ground.tiles.set(tile.key,tile)
  for(const b of tile.buildings)ids.add(b.id)
}
for(const id of replacedIds)assert(ids.has(id),id)
for(const q of [0,2]){
  const m=createTuomiokirkko(q)
  assert.equal(m.group.children.length,2)
  let triangles=0,bytes=0,released=0
  for(const child of m.group.children){
    assert(child instanceof Mesh)
    assert(!Array.isArray(child.material))
    const g:BufferGeometry=child.geometry
    for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite))
    assert(g.index)
    for(const i of g.index.array)assert(i<g.attributes.position.count)
    g.computeBoundingBox()
    assert(g.boundingBox)
    if(child.castShadow)assert.equal(q,2)
    if(child===m.group.children[0])assert(g.boundingBox.max.y>80&&g.boundingBox.max.y<81)
    triangles+=g.index.count/3
    bytes+=g.index.array.byteLength+g.attributes.position.count*(g.attributes.normal instanceof InterleavedBufferAttribute?24:36)
    for(const a of [g,child.material])a.addEventListener('dispose',()=>released++)
  }
  for(const t of [0,.5,1,0])m.update(t)
  m.dispose()
  assert.equal(released,4)
  assert.equal(m.group.children.length,0)
  console.log({q,triangles,bytes})
}
const c=Math.cos(yaw),s=Math.sin(yaw)
const pos=(u:number,v:number):[number,number]=>[east+u*c+v*s,south-u*s+v*c]
for(const x of [-28.85,-23,-9,0,9,23,28.85]){
  for(let i=1;i<=count;i++){
    const p=ground.surface(...pos(x,lip+(i-.5)*going))
    assert(!p.blocked&&Math.abs(p.y-tread(i,x))<.001,JSON.stringify({x,i,p,expected:tread(i,x)}))
  }
  for(const hz of [15,60]){
    const p=ground.surface(...pos(x,foot+1))
    for(const dir of [-1,1])for(let i=0;i<10*hz;i++){
      const d=dir*2.9/hz
      assert(ground.move(p,s*d,c*d),JSON.stringify({x,hz,dir,p,i}))
    }
    assert(Math.abs(p.z-pos(x,foot+1)[1])<.001)
  }
}
for(const u of [-48,-30,30,48])assert(blocks(...pos(u,52)))
for(const [x,z] of [[219.25,91.97],[247.72,100.79],pos(0,68),pos(0,99)]){
  assert(!blocks(x,z))
  const p={x,z,y:1,blocked:false}
  const m=createTuomiokirkko(0)
  assert.equal(m.surface(p),p)
  m.dispose()
}
console.log('Stairs and stop boundaries passed')
