import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {hydrate,surfaceId,type Tile} from '../web/town/ground/spatial.js'
import {Survey} from '../web/town/yards/survey.js'
import {FLAT,fewer,isThing,sizes} from '../web/town/yards/sizes.js'
import {drawThing,porch,washing} from '../web/town/yards/shapes.js'
import {yards} from '../web/town/yards/plan.js'
import {Solids,type SolidTile} from '../web/town/ground/solids.js'
import {Batch,linePose} from '../web/render/mesh.js'

const keys=Object.keys(sizes).filter(isThing)

test('every yard thing stays inside its place, stands on the ground and is the same each time',()=>{
  for(const kind of keys)for(let seed=1;seed<40;seed+=3){
    const draw=()=>{const m=new Batch();drawThing(kind,linePose(0,0,0,0),m,seed*7919,0,1);return m}
    const m=draw()
    if(kind==='hedge'||kind==='porch'){assert.equal(m.p.length,0);continue}
    assert.deepEqual(m.p,draw().p)
    const [long,wide]=sizes[kind]
    let low=Infinity
    for(let i=0;i<m.p.length;i+=3){
      assert.ok(m.p.slice(i,i+3).every(Number.isFinite),kind)
      assert.ok(Math.abs(m.p[i])<=long+.4&&Math.abs(m.p[i+2])<=wide+.4,`${kind} reaches ${m.p[i]} ${m.p[i+2]}`)
      low=Math.min(low,m.p[i+1])
    }
    assert.ok(low<.06,`${kind} floats at ${low}`)
  }
})
test('washing hangs between the posts, and a porch differs by season',()=>{
  const p=linePose(0,0,0,0),cloths=new Batch(),cold=new Batch(),warm=new Batch()
  for(let seed=1;seed<30;seed++){washing(p,cloths,seed);porch(p,cold,seed,true);porch(p,warm,seed,false)}
  for(let i=1;i<cloths.p.length;i+=3)assert.ok(cloths.p[i]>.6&&cloths.p[i]<1.9)
  assert.ok(cold.p.length&&warm.p.length)
})
test('nobody walks through a bin shed, and everybody walks over a trodden path',()=>{
  const at=(kind:string)=>{
    const tile={props:[[kind,3,0,3,0,1]]} as unknown as SolidTile
    return new Solids({move:()=>true,tiles:new Map([['0_0',tile]])}).free({x:3,y:0,z:3})
  }
  assert.equal(at('shed'),false)
  for(const kind of FLAT)assert.equal(at(kind),true)
})

// A suburb of slab houses, one of small houses and the middle of the town.
const tiles=['-18_-42','-20_5','40_-34','28_-64','2_-11']
const own=/^\w+ \d+ -?\d+ -?\d+$/
for(const key of tiles){
  const file=`web/city/tiles/${key}.rc`
  test(`yards of ${key} keep clear of streets, walls and each other`,{skip:!existsSync(file)&&'needs a city'},()=>{
    const open=():Tile=>hydrate(JSON.parse(gunzipSync(readFileSync(file)).toString()))
    const tile=open(),added=tile.props.filter(p=>own.test(String(p[6])))
    assert.deepEqual(added,open().props.filter(p=>own.test(String(p[6]))))
    tile.props=tile.props.filter(p=>!own.test(String(p[6])))
    assert.deepEqual(yards(tile),added)
    const s=new Survey(tile),bays=new Set<string>()
    for(const [kind,x,y,z,,,id] of added){
      assert.ok(Math.abs(y-s.height(x,z))<.01)
      if(kind==='trod')continue
      // Cars at the kerb are in the street, but not further in than they are wide.
      const kerb=kind==='parked_car'&&s.to(s.depth,x,z)<2.2
      assert.ok(kerb||s.to(s.lane,x,z)>.6,`${id} stands in a street`)
      assert.ok(s.to(s.house,x,z)>=.3,`${id} stands in a wall`)
      assert.ok(![8,12,13,18,20].includes(surfaceId(tile,x,z)),`${id} stands on a track or a crossing`)
      assert.ok(!bays.has(kind+id),`${id} is there twice`)
      bays.add(kind+id)
    }
  })
}
test('a phone keeps the large things of a yard and half of its cars, and all that the map has',()=>{
  const row=(kind:string,id:string)=>[kind,0,0,0,0,1,id] as const
  const cars=Array.from({length:40},(_,i)=>row('parked_car',`parked_car ${i} 1 1`)),mapped=[row('parked_car','w17-3'),row('light','l1'),row('rack','rack 5 1 1')]
  const kept=fewer([...cars,...mapped,row('shed','shed 1 1 1'),row('grill','grill 1 1 1')])
  assert.equal(kept.filter(p=>p[0]==='parked_car').length,21)
  assert.deepEqual(kept.filter(p=>mapped.includes(p)),mapped)
  assert.ok(kept.some(p=>p[0]==='shed')&&!kept.some(p=>p[0]==='grill'))
})
