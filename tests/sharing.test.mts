import test from 'node:test'
import assert from 'node:assert/strict'
import {createSharing} from '../web/travel/sharing/index.js'

const data = {version: 1, spans: [
  {owner:'12-0', other:'13-0', knots:[[2414.4493,0],[2490.25,75.8007]]},
  {owner:'12-0', other:'13-1', knots:[[2266.5,6186.365],[2419.9552,6339.8198]]},
  {owner:'13-0', other:'13-1', knots:[[0,6334.3139],[5.5059,6339.8198]]},
  {owner:'13-0', other:'11-0', knots:[[139.75,3646.0846],[893.75,4400.0864],[5871.464,9377.8252]]},
]}

test('Nihti terminal overlap keeps the first claim across three paths', () => {
  const {owner, map} = createSharing(data)
  assert.equal(owner('12-0',2416),true)
  assert.equal(owner('13-0',0),false)
  assert.equal(owner('13-1',6339.8198),false)
  assert.equal(map('13-0','13-1',0),6334.3139)
  assert.equal(map('13-1','13-0',6339.8198),5.5059)
  assert.equal(map('13-0','13-1',5.506),null)
  assert.equal(map('13-1','13-0',6334.3138),null)
  assert.equal(owner('13-0',75.8007),false)
  assert.equal(owner('13-0',75.8008),true)
  assert.equal(owner('13-0',400),true)
  assert.equal(owner('11-0',3907),false)
})

test('interpolate both ways including Pasila, with no extrapolation', () => {
  const {map} = createSharing(data)
  for (const s of [139.75,400,893.75,4984,5871.464]) {
    const t = map('13-0','11-0',s)
    assert.ok(t!==null)
    const back=map('11-0','13-0',t)
    assert.ok(back!==null && Math.abs(back-s) < 1e-9)
  }
  assert.equal(map('13-0','11-0',893.75),4400.0864)
  assert.equal(map('13-0','11-0',5871.4641),null)
  assert.equal(map('13-0','11-1',4984),null)
  assert.equal(map('11-0','13-0',0),null)
  assert.equal(map('13-0','11-0',NaN),null)
})

test('future ranges are ordered in the requested direction and retain gaps', () => {
  const {ranges, map, owner} = createSharing({version:1, spans:[
    {owner:'a', other:'b', knots:[[30,50],[40,60]]},
    {owner:'a', other:'b', knots:[[0,10],[5,15],[10,21]]},
  ]})
  assert.deepEqual(ranges('b','a'), [[[10,0],[15,5],[21,10]], [[50,30],[60,40]]])
  assert.equal(map('b','a',18),7.5)
  assert.equal(map('a','b',20),null)
  assert.equal(owner('b',22),true)
  assert.equal(owner('b',50),false)
})

test('legacy paths and invalid tables', () => {
  const sharing = createSharing()
  assert.equal(sharing.owner('12-0',0),true)
  assert.equal(sharing.map('12-0','12-1',0),null)
  assert.deepEqual(sharing.ranges('12-0','12-1'),[])
  assert.equal(sharing.ranges('12-0','12-1'),sharing.ranges('13-0','13-1'),'empty ranges reuse one shared array')
  assert.throws(() => createSharing({version:2,spans:[]}),/version/)
  assert.throws(() => createSharing({version:1,spans:[
    {owner:'a',other:'b',knots:[[0,0],[1,0]]},
  ]}),/stations/)
})
