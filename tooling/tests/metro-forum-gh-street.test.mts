import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {hydrate} from '../web/core/spatial.js'
import {StreetPortals} from '../web/metro/access/street-portal.js'
import {createCentralStreetPortals} from '../web/metro/central/street-portals.js'
import {createForumCrossingStreetPortals,cutForumGroundFrontage} from '../web/metro/central/forum-crossing-street-portals.js'
import {centralStreetStation,localCentralStreet} from '../web/metro/central/street-runtime.js'

test('G/H loopback controls and D/F gating preserve one physical owner and stable independent labels',()=>{
  assert.equal(localCentralStreet('ratikka.emiliarepo.dev','?qa&central-street&central-forum-gh'),false)
  assert.equal(localCentralStreet('localhost','?central-street&central-forum-gh'),false)
  const a=createCentralStreetPortals('light',true,true,true,true,false,false,true)
  const b=createForumCrossingStreetPortals('light')
  try{
    assert.equal(a.some(x=>x.label==='G'||x.label==='H'),false)
    const doors=new StreetPortals(b,new Set([centralStreetStation]),new Set(['12-0']))
    assert.deepEqual(doors.doors.map(p=>p.entrance),['n256258041','n316414443','n256203377'])
    assert.equal(doors.components.length,1)
    assert.ok(doors.components[0].terrainCut(-576,0,192).includes('alongG'))
    assert.ok(doors.components[0].terrainCut(-384,0,192).includes('alongH'))
    assert.equal(doors.components[0].terrainCut(192,192,192),'')
    assert.equal(doors.doors[2].replaces,undefined)
  }finally{for(const p of new Set([...a,...b].map(p=>p.group))) [...a,...b].find(a=>a.group===p)?.dispose()}
})
test('Cut exactly the 555-face Forum identity without touching any neighboring buildings or source walls', {
  skip:!process.env.RATIKKA_FORUM_PRIVATE_PACK,
},async()=>{
  const root=process.env.RATIKKA_FORUM_PRIVATE_PACK!
  const tile=(key:string)=>hydrate(JSON.parse(gunzipSync(readFileSync(join(root,'city','tiles',key+'.rc'))).toString()))
  const west=tile('-3_0'),east=tile('-2_0'),north=tile('-2_-1')
  assert.equal(await cutForumGroundFrontage(east),east)
  assert.equal(await cutForumGroundFrontage(north),north)
  const fitted=await cutForumGroundFrontage(west),x=west.buildings.findIndex(b=>b.id==='b739801')
  assert.notEqual(x,-1);assert.equal(fitted.walls,west.walls)
  for(const [i,b] of fitted.buildings.entries())if(i!==x)assert.equal(b,west.buildings[i],b.id)
  const body=fitted.buildings[x],old=west.buildings[x]
  assert.equal(body.tri,old.tri)
  assert.equal(body.rings,old.rings)
  assert.notEqual(body.renderTri,old.renderTri)
  assert.ok(body.renderTri&&body.renderSource&&body.renderTri.length===body.renderSource.length*9)
  assert.equal(body.decorationCut?.([[-414,9,40],[-414.2,9,40],[-415,9,40.1]]),false)
  assert.equal(body.decorationCut?.([[-427,15,26],[-428,16,27],[-426,15.3,27]]),false)
  const original=west.buildings[x].tri[0]
  west.buildings[x].tri[0]=original+1
  await assert.rejects(()=>cutForumGroundFrontage(west),/revision changed/)
  west.buildings[x].tri[0]=original
})

test('D and Forum share a packed tile without taking one another’s owner; K stays independent',{
  skip:!process.env.RATIKKA_FORUM_PRIVATE_PACK,
},async()=>{
  const root=process.env.RATIKKA_FORUM_PRIVATE_PACK!
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(join(root,'city','tiles','-3_0.rc'))).toString()))
  const doors=createCentralStreetPortals('light',true,true,true,true,true,true,true)
  const r=new StreetPortals(doors,new Set([centralStreetStation]),new Set(['12-0']))
  try{
    assert.deepEqual(r.doors.map(d=>d.label),['A','B','O','E','S','F','D','D','G','G','H','K'])
    const d=r.doors.find(v=>v.label==='D')!,g=r.doors.find(v=>v.label==='G')!,k=r.doors.find(v=>v.label==='K')!
    assert.equal(new Set([d.group,g.group,k.group]).size,3)
    assert.deepEqual(d.replaces,['b784838'])
    assert.equal(g.replaces,undefined)
    assert.equal(k.replaces,undefined)
    const fit=await r.fitTile(tile),id='b739801'
    assert.equal(fit.walls,tile.walls)
    for(const [i,b] of tile.buildings.entries())
      if(b.id===id)assert.notEqual(fit.buildings[i],b)
      else assert.equal(fit.buildings[i],b)
    for(const owner of ['b784838',id]){
      const original=tile.buildings.find(b=>b.id===owner)!
      const shifted={...original,tri:original.tri.slice()}
      shifted.tri[0]++
      await assert.rejects(r.fitTile({...tile,buildings:tile.buildings.map(b=>b===original?shifted:b)}),/revision changed/)
    }
  }finally{for(const door of r.components)door.dispose()}
})
