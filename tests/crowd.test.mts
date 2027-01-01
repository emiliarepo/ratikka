import test from 'node:test'
import assert from 'node:assert/strict'
import {crowdOf,uncrowd} from '../web/town/flora/crowd.js'

type Tree=readonly [number,number,number,number]
const wood=(step:number,tall:number,side=96):Tree[]=>Array.from({length:Math.floor(side/step)**2},(_,i)=>{const n=Math.floor(side/step);return [i%n*step,0,Math.floor(i/n)*step,tall] as const})

test('a tree that stands alone keeps all of its light',()=>{
  assert.deepEqual([...crowdOf([[0,0,0,15],[40,0,0,15]])],[0,0])
  assert.equal(crowdOf([]).length,0)
})
test('a wood closes over its trees and ends at their tops',()=>{
  const trees=wood(5,15),each=[...crowdOf(trees)].map(uncrowd),middle=each[trees.findIndex(([x,,z])=>x===45&&z===45)]
  assert(middle.cover>.6&&middle.cover<1,String(middle.cover))
  assert(Math.abs(middle.top-1)<.04,String(middle.top))
})
test('a small tree below tall ones knows how far they reach above it',()=>{
  const {top,cover}=uncrowd(crowdOf([...wood(6,18),[45,0,45,4]]).at(-1)!)
  assert(Math.abs(top-4.5)<.1,String(top))
  assert(cover>.5)
})
test('the rim of a tile is no bright line through a forest',()=>{
  const trees=wood(5,15),each=[...crowdOf(trees)].map(uncrowd),at=(x:number,z:number)=>each[trees.findIndex(t=>t[0]===x&&t[2]===z)].cover
  assert(at(0,45)>at(45,45)*.8,`${at(0,45)} beside ${at(45,45)}`)
})
test('a wood on a slope counts from the foot of each tree',()=>{
  const {top}=uncrowd(crowdOf([[0,10,0,10],[5,0,0,20],[-5,0,0,20]])[0])
  assert(Math.abs(top-1)<.04,String(top))
})
