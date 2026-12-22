import test from 'node:test'
import assert from 'node:assert/strict'
import {inBore,tunnelSight} from '../web/core/tunnel-sight.js'

// A level tunnel along x with one open end, and a hall at the other.
const tube=Array.from({length:201},(_,i):[number,number,number]=>[i*9,-20,0])
const hall=Array.from({length:21},(_,i):[number,number,number]=>[1800+i*12,-20,6])
const sight=tunnelSight([tube],[{at:{x:0,y:-20,z:0},inner:{x:30,y:-20,z:0}}],[hall])

test('Only an eye beside the track is in the bore',()=>{
  const a={x:0,y:0,z:0},b={x:9,y:1,z:0}
  assert.ok(inBore({x:4,y:3,z:0},a,b))
  assert.ok(inBore({x:4,y:4,z:6.7},a,b),'trackside camera')
  assert.ok(!inBore({x:4,y:20,z:0},a,b))
  assert.ok(!inBore({x:4,y:3,z:14},a,b))
})

test('A tunnel shows from inside, from its hall and from its mouth',()=>{
  assert.ok(sight.open({x:900,y:-17,z:0},true))
  assert.ok(sight.open({x:1850,y:-15,z:30},true),'stairs beside the hall')
  assert.ok(sight.open({x:-120,y:-17,z:0},false),'approaching train')
  assert.ok(sight.open({x:-120,y:-17,z:0},true),'approaching in a cutting')
  assert.ok(sight.open({x:40,y:3,z:20},false),'above the mouth')
})

test('It stays hidden from the rock around it and from the ground above',()=>{
  assert.ok(!sight.open({x:150,y:-10,z:30},true),'rock behind the mouth')
  assert.ok(!sight.open({x:900,y:0,z:12},true))
  assert.ok(!sight.open({x:900,y:-17,z:40},true))
  assert.ok(!sight.open({x:900,y:25,z:0},false))
  assert.ok(!sight.open({x:1900,y:25,z:0},false))
})

test('Track under a roof is told apart from track beyond the mouth',()=>{
  assert.ok(sight.within({x:900,z:0})&&sight.within({x:1900,z:12}))
  assert.ok(!sight.within({x:-40,z:0}))
})
