import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import {assembleOfflineCorridor,offlineLayerPlan,reconcileOfflineLayers} from '../qa/metro-offline-layer-assembly.mjs'

const archive=process.env.HERTSI_FORMATION_ARCHIVE
const take=()=>{const [h,k,e]=offlineLayerPlan();return {h,k,e}}

test('all three exact layers share only immutable inputs; changing input ordering does not change the receipt index',()=>{
  const {h,k,e}=take()
  const a=reconcileOfflineLayers([h,k,e])
  assert.deepEqual(a,reconcileOfflineLayers([e,h,k]))
  assert.equal(Object.keys(a.tiles).length,5)
  assert.ok(a.effects.includes('building-render:24_-15/b743764'))
  assert.ok(a.effects.includes('terrain-fragment:24_-15/Herttoniemi A+B upper hall'))
})

test('duplicate owner, duplicate station and conflicting terrain layer or input cannot compose',()=>{
  const {h,k,e}=take()
  assert.throws(()=>reconcileOfflineLayers([h,h,k,e]),/Duplicate source layer Tapiola\/H/)
  const role='tiles/24_-15.rc',admitted={...k,tiles:{...k.tiles,[role]:e.tiles[role as keyof typeof e.tiles]}}
  const owner={effect:'building-render',scope:'24_-15/b743764'} as const
  assert.throws(()=>reconcileOfflineLayers([h,{...admitted,claims:[...k.claims,owner]},e]),/Duplicate draw\/contact scope/)
  const terrain={effect:'terrain-fragment',scope:'24_-15/substitute mask'} as const
  assert.throws(()=>reconcileOfflineLayers([h,{...admitted,claims:[...k.claims,terrain]},e]),/Multiple terrain layers/)
  assert.throws(()=>reconcileOfflineLayers([h,{...k,tiles:{...k.tiles,[role]:'1'.repeat(64)}},e]),/Conflicting immutable tile/)
})

test('stale archive, unowned shell and reduced route cannot masquerade as the exact combined recipe',()=>{
  const {h,k,e}=take()
  assert.throws(()=>reconcileOfflineLayers([h,{...k,archive:'0'.repeat(64)},e]),/Incompatible archive/)
  const outside={effect:'building-render',scope:'25_-15/b123'} as const
  assert.throws(()=>reconcileOfflineLayers([h,k,{...e,claims:[...e.claims,outside]}]),/lacks its exact tile preimage/)
  assert.throws(()=>reconcileOfflineLayers([h,k,{...e,claims:e.claims.slice(0,-1)}]),/Different physical plan/)
  assert.throws(()=>reconcileOfflineLayers([h,k]),/Unexpected or missing source layer/)
})

test('exact offline composition changes only approved render copies and emits no native authority',{skip:!archive},async()=>{
  const recipe=await assembleOfflineCorridor(archive!)
  assert.equal(recipe.immutableInputTileCount,5)
  assert.equal(recipe.inMemoryRenderTileCount,3)
  assert.equal(recipe.archiveFilesModified,0)
  assert.deepEqual(recipe.renderChangedOwners.map(r=>r.owner).sort(),['b740114','b743328','b743764','b771667'])
  assert.deepEqual(recipe.kulosaari.changedRailPoints,[213,213])
  assert.deepEqual(recipe.kulosaari.retainedCallCodes,['H0029','H0028'])
  assert.equal(recipe.herttoniemi.detachedLiningTriangles,10350)
  assert.equal(recipe.browserQualified,false)
  assert.equal(recipe.authorityGranted,false)
  assert.equal(recipe.deploymentApproved,false)
  const {compositionSha256,...payload}=recipe
  assert.equal(compositionSha256,createHash('sha256').update(JSON.stringify(payload)).digest('hex'))
  assert.deepEqual(await assembleOfflineCorridor(archive!),recipe)
})
