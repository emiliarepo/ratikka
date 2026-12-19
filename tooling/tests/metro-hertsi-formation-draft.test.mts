import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {DoubleSide,FrontSide,Group,Mesh,MeshLambertMaterial,Scene} from 'three'
import {Ground,hydrate} from '../web/core/spatial.js'
import {hertsiFormationDraftContract as study,prepareHertsiFormationDraft,prepareHertsiFormationFit} from '../web/metro/hertsi/formation-draft.js'
import {prepareLocalHertsiArt} from '../web/metro/access/local-hertsi-art.js'
import type {MetroReleaseFiles} from '../web/metro/east-access/release.js'
import {herttaMeshes} from '../web/metro/hertsi/formation-data/csg.js'
import {backedDryTail} from '../web/metro/hertsi/formation-data/dry.js'
import {reproduceHertsiFormationCSG} from '../qa/hertsi-formation-reproduce.mjs'

const archive=process.env.HERTSI_FORMATION_ARCHIVE
const plan='tooling/qa/fixtures/hertsi-formation-v1.json'
const read=(n:string)=>readFileSync(join(archive!,n==='release.json'?n:'city/'+n))
const value=(n:string)=>{
  const b=read(n)
  return JSON.parse((b[0]===31?gunzipSync(b):b).toString())
}
const role=(n:string)=>Uint8Array.from(read(n)).buffer
const digest=(x:ArrayBufferView)=>createHash('sha256')
  .update(Buffer.from(x.buffer,x.byteOffset,x.byteLength)).digest('hex')
const keys=Object.keys(study.tiles)
const pinned=[
  ['csg','435ca15ec3de15e0523b84e8c24df378fd70d7e05b29bb5e514bb337d7d1fb3d'],
  ['dry','7c353c9600302c9fd11a52655ac7f425a7b985c5c128acf3ae3a49fe618de77d'],
  ['connector','a7117e77d1533843acbc8d238d22c2518ce4a7516c94b74dddd7db8704693ef7'],
  ['slit','3d1a97a4e2da6271f62f0a5903d3b0111280a32f224d25f63dcefa79521e0bb0'],
] as const

test('formation data preserves all four independent source payloads, not a local preflight or runtime hook',()=>{
  assert.equal(study.kind,'detached-render-only')
  for(const [name,sha] of pinned)
    assert.equal(digest(readFileSync('src/metro/hertsi/formation-data/'+name+'.ts')),sha,name)
  const config=JSON.parse(readFileSync(plan,'utf8'))
  assert.deepEqual(Object.keys(config.owners),['b740114','b743328','b743764'])
  assert.equal(config.retainedLips.length,8)
  assert.equal(config.archive,study.sourceArchive)
})

test('exact original bytes produce detached art only; contacts, source and neighboring tile remain unchanged',{skip:!archive},async()=>{
  const loaded:string[]=[]
  const repair=await prepareHertsiFormationDraft(async name=>{loaded.push(name);return role(name)})
  assert.deepEqual(loaded.sort(),['city.json','metro.rc','release.json',...keys].sort())
  assert.equal(repair.kind,'detached-render-only')
  const originalGround=new Ground(value('city.json'),value('paths.rc'))
  const retainedGround=new Ground(value('city.json'),value('paths.rc'))
  const controls=[[4725.938118,11.85,-2783.159885],[4711.811,11.72,-2797.869],
    [4640.203,11.83,-2711.188],[4690,6.9,-2760],[4790,12,-2850],
    [4762,11.85,-2830],[4521,5.21,-2720],[4855,11.24,-2820]]
  for(const [i,key] of keys.entries()){
    const original=hydrate(value(key)),changed=await repair.fitTile(original)
    originalGround.tiles.set(original.key,original)
    retainedGround.tiles.set(original.key,changed)
    assert.equal(original.key,changed.key)
    assert.notEqual(original,changed)
    assert.notEqual(original.buildings,changed.buildings)
    for(const k of Object.keys(original) as (keyof typeof original)[])
      if(k!=='buildings')assert.equal(original[k],changed[k],String(k))
    const sources=herttaMeshes.tiles[i].owners
    for(const [j,old] of original.buildings.entries()){
      const fixed=changed.buildings[j],pin=sources.find(o=>o.id===old.id)
      if(!pin){assert.equal(old,fixed);continue}
      for(const k of Object.keys(old) as (keyof typeof old)[])
        if(k!=='renderTri'&&k!=='renderSource')assert.equal(old[k],fixed[k],old.id+' '+k)
      assert.equal(digest(fixed.renderTri!),pin.renderAfter)
      assert.equal(digest(fixed.renderSource!),pin.sourceAfter)
      assert.ok(fixed.renderSource?.every(n=>n<fixed.tri.length/9))
      fixed.renderTri![0]+=1 // borrower's copy never edits the sealed recipe
      assert.equal(digest((await repair.fitTile(original)).buildings[j].renderTri!),pin.renderAfter)
    }
  }
  const unaffected=hydrate(value('tiles/24_-14.rc'))
  assert.equal(await repair.fitTile(unaffected),unaffected)
  const contact=([x,y,z]:number[],g:Ground)=>g.surface(x,z,y)
  assert.deepEqual(controls.map(p=>contact(p,retainedGround)),controls.map(p=>contact(p,originalGround)))
  const art=repair.makeLining()
  try{
    assert.equal(art.group.parent,null)
    assert.deepEqual(art.group.children.map(o=>o.name),['b740114','b743328','b743764','dry','connector','slit'])
    let n=0,count=0
    art.group.traverse(o=>{
      if(o instanceof Mesh){
        assert.ok(o.material instanceof MeshLambertMaterial)
        assert.equal(o.material.side,o.parent!.name.startsWith('b')?DoubleSide:FrontSide)
        assert.ok(o.material.depthWrite&&!o.material.transparent&&o.material.opacity===1)
        assert.equal(o.castShadow,false)
        assert.equal(o.receiveShadow,!o.parent!.name.startsWith('b'))
        n+=o.geometry.getAttribute('position').count/3
        count++
      }
    })
    assert.deepEqual([n,count],[924+8802+616+8,18])
  }finally{art.dispose()}
  assert.equal(art.group.children.length,0)
})

test('wrong raw roles, owner swaps and post-edited render data fail closed',{skip:!archive},async()=>{
  for(const name of ['release.json','city.json','metro.rc',...keys]){
    await assert.rejects(()=>prepareHertsiFormationDraft(async request=>{
      const buf=role(request)
      if(request===name)new Uint8Array(buf)[10]^=1
      return buf
    }),new RegExp('wrong immutable '+name))
  }
  const draft=await prepareHertsiFormationDraft(async n=>role(n))
  const t=hydrate(value(keys[0])),owner=t.buildings.find(b=>b.id==='b740114')!
  const variant=(b:typeof owner)=>({...t,buildings:t.buildings.map(o=>o===owner?b:o)})
  const badnew=(message='changed effective owner b740114')=>new RegExp(message)
  const tri=owner.tri.slice();tri[0]+=1
  await assert.rejects(()=>draft.fitTile(variant({...owner,tri})),badnew())
  const renderTri=owner.renderTri!.slice();renderTri[0]+=1
  await assert.rejects(()=>draft.fitTile(variant({...owner,renderTri})),badnew())
  const renderSource=owner.renderSource!.slice();renderSource[0]+=1
  await assert.rejects(()=>draft.fitTile(variant({...owner,renderSource})),badnew())
  await assert.rejects(()=>draft.fitTile(variant({...owner,id:'b740115'})),badnew())
  await assert.rejects(()=>draft.fitTile({...t,buildings:[...t.buildings,owner]}),badnew())
})

test('changed post-CSG triangle and changed dry lining fail before producing a draft',{skip:!archive},async()=>{
  const output=herttaMeshes.tiles[0].owners[0].cm,old=output[0]
  try{
    output[0]=old+.0001
    await assert.rejects(()=>prepareHertsiFormationDraft(async n=>role(n)),/fitted render elements changed b740114/)
  }finally{output[0]=old}
  const floor=backedDryTail.mesh.floor[0][0],previous=floor[0]
  try{
    floor[0]=previous+.0001
    await assert.rejects(()=>prepareHertsiFormationDraft(async n=>role(n)),/unexpected lining geometry dry\/floor/)
  }finally{floor[0]=previous}
})

test('readable two-channel/Lip CSG plan regenerates all three exact render-only arrays',{skip:!archive},async()=>{
  const got=await reproduceHertsiFormationCSG(archive!,plan)
  assert.deepEqual(got.map(o=>[o.owner,o.faces,o.upperFacesRetained]),[
    ['b740114',319,104],['b743328',52,10],['b743764',124,45],
  ])
})


test('current checked inventory needs no legacy companion and fails on a wrong tile digest',{skip:!archive},async()=>{
  const companion='a'.repeat(64)
  const index={...value('release.json'),'metro-world.rc':companion}
  const loaded:string[]=[]
  await prepareHertsiFormationFit(index,async name=>{loaded.push(name);return role(name)})
  assert.deepEqual(loaded.sort(),['city.json','metro.rc',...keys].sort())
  await assert.rejects(()=>prepareHertsiFormationFit({...index,[keys[0]]:companion},async name=>role(name)),
    /wrong tile owner/)
})

test('normal Stage does not draw Herttoniemi retaining art for a prefetched or evicted owner',{skip:!archive},async()=>{
  const scene=new Scene(),layer=new Group()
  layer.name='landmarks'
  scene.add(layer)
  const art=await prepareLocalHertsiArt({checked:async (name:string)=>role(name)} as MetroReleaseFiles,
    ()=>role('release.json'),scene,{},async tile=>tile)
  const {group}=art.mount(layer)
  const fit=await Promise.all(keys.map(async key=>art.fitTile(hydrate(value(key)))))
  const resident=new Map<string,typeof fit[number]>()
  const visible=()=>group.children.filter(p=>p.visible).map(p=>p.name)
  art.updateResident(resident)
  assert.deepEqual(visible(),[])
  resident.set(fit[0].key,fit[0])
  art.updateResident(resident)
  assert.deepEqual(visible(),['b740114'])
  resident.set(fit[1].key,hydrate(value(keys[1]))) // same key but no fitted owner
  art.updateResident(resident)
  assert.deepEqual(visible(),['b740114'])
  resident.set(fit[1].key,fit[1])
  art.updateResident(resident)
  assert.deepEqual(visible(),['b740114','b743328','b743764','dry','connector','slit'])
  resident.delete(fit[0].key)
  art.updateResident(resident)
  assert.deepEqual(visible(),['b743328','b743764','dry','connector','slit'])
  resident.clear()
  art.updateResident(resident)
  assert.deepEqual(visible(),[])
})
