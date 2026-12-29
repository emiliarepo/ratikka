import test from 'node:test'
import assert from 'node:assert/strict'
import {WAYS,rowsFacing} from '../web/render/optics/glints.js'

/** Wall by the way that it faces, in degrees. */
const walls=(facing:Record<number,number>)=>{
  const out=new Float32Array(WAYS)
  for(const [degrees,wall] of Object.entries(facing))out[Math.round(Number(degrees)/360*WAYS)%WAYS]+=wall
  return out
}
const degrees=(rows:readonly number[])=>rows.map(row=>row*360/WAYS)

test('only walls that the sun reaches throw light, the longest row first',()=>{
  const street=walls({0:20,90:50,180:20,270:50})
  assert.deepEqual(degrees(rowsFacing(street,{x:.2,z:.9},[])),[90,0])
  assert.deepEqual(degrees(rowsFacing(street,{x:.2,z:-.9},[])),[270,0])
  assert.deepEqual(rowsFacing(street,{x:0,z:0},[]),[])
})

test('a bent front is one row, and a lone wall is none',()=>{
  assert.deepEqual(degrees(rowsFacing(walls({80:9,85:20,90:18,95:9,180:1}),{x:-.3,z:.8},[])),[85])
})

test('a row in use stays while two are nearly as long',()=>{
  const turning=(more:number)=>walls({85:20+more,90:20})
  const [first]=rowsFacing(turning(-1),{x:0,z:1},[])
  assert.equal(first*360/WAYS,90)
  assert.deepEqual(rowsFacing(turning(4),{x:0,z:1},[first]),[first])
  assert.deepEqual(degrees(rowsFacing(turning(30),{x:0,z:1},[first])),[85])
})
