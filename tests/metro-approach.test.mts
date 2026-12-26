import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {approachCuts,approachFloor,type Approach} from '../web/stations/parts/access/approach.js'
import {gaps} from '../web/stations/parts/platforms/hall-finish.js'
import type {MetroData} from '../web/travel/metro/data.js'
import {branchGame} from './fixtures/vuosaari-game.mjs'

const deck:Approach={
  pads:[{l:0,r:10,back:-4,front:4,y:5}],
  ways:[{points:[[5,5,4],[5,4,14],[9,4,18]],half:2}],
}
test('Street decks carry a walker from the hall slab to the ground',()=>{
  assert.equal(approachFloor(deck,5,5,0),5)
  assert.equal(approachFloor(deck,5,4.6,9),4.5)
  // The outside of the bend is rounded. Both free ends stay square.
  assert.equal(approachFloor(deck,5,4,14.2),4)
  assert.equal(approachFloor(deck,9.9,4,18.9),undefined)
  // Rails keep a body 0.3 m from the edge.
  assert.equal(approachFloor(deck,6.6,4.5,9),4.5)
  assert.equal(approachFloor(deck,6.8,4.5,9),undefined)
})
test('Street decks ignore walkers on another level',()=>{
  assert.equal(approachFloor(deck,5,0,0),undefined)
  assert.equal(approachFloor(deck,5,1.5,9),undefined)
  assert.equal(approachFloor(deck,5,5.3,9),undefined)
})
test('Joints skip openings in the floor',()=>{
  assert.deepEqual(gaps(0,10,[[6,7],[2,4],[3,5]]),[[0,2],[5,6],[7,10]])
  assert.deepEqual(gaps(0,3,[[-1,4]]),[])
})

const file=process.env.VUOSAARI_FILE
const data:MetroData|undefined=file&&JSON.parse(readFileSync(file,'utf8'))
test('Every upper door at Puotila, Rastila and Vuosaari opens onto a street deck',{skip:!data},()=>{
  for(const {ends,approach,base,station} of branchGame(data!).layouts)for(const e of ends)for(const d of e.entries){
    const out=d.y<base?4:1.2,at=[d.x+(d.side?0:d.out*out),d.y-base,d.z+(d.side?d.out*out:0)] as const
    const level=approachFloor(approach,...at)
    assert.ok(level!==undefined&&Math.abs(level-at[1])<.01,`${station.fi} ${d.label}`)
  }
})

test('the street continues under the high end of a flight of stairs',()=>{
  const way:Approach={pads:[],ways:[{points:[[16,8,2],[0,0,2]],half:1.2,steps:true}]}
  const [cut]=approachCuts(way,([x,y,z])=>[100-z,8+y,200+x])
  assert.ok(cut.contains([98,8.1,200.5]))
  assert.ok(cut.contains([98,12.1,208]))
  assert.ok(!cut.contains([98,8.1,208]))
  assert.ok(!cut.contains([98,8.1,215]))
  assert.ok(!cut.contains([96,12.1,208]))
})
