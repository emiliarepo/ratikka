import assert from 'node:assert/strict'
import {test} from 'node:test'
import {offlineLayerPlan,reconcileOfflineLayers} from '../qa/metro-offline-layer-assembly.mjs'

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
