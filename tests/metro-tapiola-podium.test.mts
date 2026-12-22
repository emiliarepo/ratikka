import assert from 'node:assert/strict'
import test from 'node:test'
import {Group,Mesh,Raycaster,Vector3} from 'three'
import {hydrate,type Building} from '../web/town/ground/spatial.js'
import {subtractShellVolumes} from '../web/stations/parts/access/shell-opening.js'
import {ainoaPodium,ainoaPodiumIds} from '../web/stations/metro/tapiola/podium.js'
import {fitTile} from '../web/stations/metro/tapiola/street.js'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'

test('AINOA keeps cut glass and projecting piers clear of the same doorway',()=>{
  const zeros=(n:number)=>Buffer.alloc(n).toString('base64')
  const tile=hydrate({version:1,i:-42,k:-3,factor:1,props:[],plants:[],buildings:[],
    h:zeros(193**2*2),blocked:zeros(Math.ceil(193**2/8)),ground:zeros(194**2)})
  const x=tile.x+96,z=tile.z+96
  const wall:Building={id:'bw713901958',rings:[],tri:Int16Array.from([
    0,400,0,0,1373,0,1800,1373,0,
    0,400,0,1800,1373,0,1800,400,0,
  ])}
  const group=new Group()
  tile.buildings=[{...wall,id:'unrelated'}]
  ainoaPodium(tile,group)()
  assert.equal(group.children.length,0)
  tile.buildings=[subtractShellVolumes(wall,[[[x+6,5,z-1],[x+8,10,z+1]]],x,z)]
  const dispose=ainoaPodium(tile,group)
  const hit=(s:number,y:number)=>new Raycaster(new Vector3(x+s,y,z-2),new Vector3(0,0,1)).intersectObject(group)
  for(const s of [6.1,7.2,7.3,7.9])assert.equal(hit(s,8).length,0)
  assert.ok(hit(7.2,11).length)
  assert.ok(hit(3.6,8)[0].distance<1.9)
  assert.equal(hit(4,8)[0].distance,2)
  const upper=hit(4,12)[0],lower=hit(4,5)[0]
  assert.equal(upper.uv?.x,lower.uv?.x)
  dispose();dispose()
  assert.equal(group.children.length,0)
})

test('All three public AINOA shells retain the fitted triangles in a single batch per tile',{skip:!geometryDir},async()=>{
  const {ground}=geometry(['-42_-3','-42_-4','-41_-4'])
  const ids=new Set<string>()
  for(const raw of ground.tiles.values()){
    const tile=await fitTile(raw),group=new Group()
    const dispose=ainoaPodium(tile,group)
    if(!tile.buildings.some(b=>ainoaPodiumIds.has(b.id))){
      assert.equal(group.children.length,0)
      dispose()
      continue
    }
    assert.equal(group.children.length,1)
    const mesh=group.children[0]
    assert.ok(mesh instanceof Mesh)
    const p=mesh.geometry.getAttribute('position')
    const vertices=new Set<string>()
    for(let i=0;i<p.count;i++){
      const point=[p.getX(i),p.getY(i),p.getZ(i)]
      assert.ok(point.every(Number.isFinite))
      vertices.add(point.join())
    }
    for(const b of tile.buildings)if(ainoaPodiumIds.has(b.id)){
      ids.add(b.id)
      const a=b.renderTri??b.tri
      for(let j=0;j<a.length;j+=3)
        assert.ok(vertices.has([tile.x+96+a[j]*.01,a[j+1]*.01,tile.z+96+a[j+2]*.01].map(Math.fround).join()),b.id)
    }
    dispose()
  }
  assert.deepEqual(ids,new Set(['bw542372266','bw45768233','bw713901958']))
  assert.equal(ainoaPodiumIds.has('bw791123148'),false,'Länsituuli is a separate mall')
})
