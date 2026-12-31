import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {hydrate,surfaceId,type Tile} from '../web/town/ground/spatial.js'
import {gateways} from '../web/town/buildings/solid/gateways.js'
import {Survey} from '../web/town/yards/survey.js'
import {FLAT,fewer,isThing,sizes} from '../web/town/yards/sizes.js'
import {drawThing,porch,washing} from '../web/town/yards/shapes.js'
import {besideDrive,yards} from '../web/town/yards/plan.js'
import {hedgerow} from '../web/town/yards/hedges.js'
import {mown} from '../web/town/flora/mown.js'
import {approach,wayFrom,waysOf} from '../web/town/yards/approach.js'
import {shovelled} from '../web/life/winter/banks.js'
import type {Instance} from '../web/town/buildings/residential/place.js'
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
/** The nearest that the box of a thing comes to a point. */
const gap=([kind,x,,z,yaw]:Tile['props'][number],X:number,Z:number)=>{
  const [long,wide]=kind==='parked_car'?[2.4,.95]:kind==='rack'||kind==='seat'?[.9,.5]:isThing(kind)?sizes[kind]:[.3,.3],u=(X-x)*Math.cos(yaw)+(Z-z)*Math.sin(yaw),v=(Z-z)*Math.cos(yaw)-(X-x)*Math.sin(yaw)
  return Math.hypot(Math.max(0,Math.abs(u)-long),Math.max(0,Math.abs(v)-wide))
}
// Blocks with gateways and a yard.
const gated=['-5_-4','-14_-26','-15_-18','-10_11','-41_-25','-23_-27','-19_2','-39_-34']
test('nothing stands before a gateway or on the way through it',{skip:!gated.every(k=>existsSync(`web/city/tiles/${k}.rc`))&&'needs a city'},()=>{
  let ways=0,things=0
  for(const key of gated){
    const tile=hydrate(JSON.parse(gunzipSync(readFileSync(`web/city/tiles/${key}.rc`)).toString())),added=tile.props.filter(p=>own.test(String(p[6]))&&!FLAT.has(p[0]))
    things+=added.length
    for(const b of tile.buildings)if(b.tri&&typeof b.base==='number')for(const {mouths,length} of gateways(b.tri,b.base))for(const m of mouths){
      ways++
      for(let d=-Math.min(length,12);d<=5;d+=.5){
        for(const u of [-.5,-.25,0,.25,.5]){
          const x=tile.x+96+m.x-m.dz*d+m.dx*m.width*u,z=tile.z+96+m.z+m.dx*d+m.dz*m.width*u
          for(const p of added)assert.ok(gap(p,x,z)>0,`${p[6]} stands in a gateway of ${key}`)
        }
      }
    }
  }
  assert.ok(ways>3&&things>50,`${ways} ways, ${things} things`)
})
test('a phone keeps the large things of a yard and half of its cars, and all that the map has',()=>{
  const row=(kind:string,id:string)=>[kind,0,0,0,0,1,id] as const
  const cars=Array.from({length:40},(_,i)=>row('parked_car',`parked_car ${i} 1 1`)),mapped=[row('parked_car','w17-3'),row('light','l1'),row('rack','rack 5 1 1')]
  const all=[...cars,...mapped,row('shed','shed 1 1 1'),row('grill','grill 1 1 1')],kept=fewer(all,[40,0,1,0])
  // Nobody sees the yards where no tram passes.
  assert.deepEqual(fewer(all,[90,0,1,0]),mapped.slice(0,2))
  assert.equal(kept.filter(p=>p[0]==='parked_car').length,21)
  assert.deepEqual(kept.filter(p=>mapped.includes(p)),mapped)
  assert.ok(kept.some(p=>p[0]==='shed')&&!kept.some(p=>p[0]==='grill'))
})
test('a way from a door over a lawn leads to paving, and the snow beside it stays off the slabs',()=>{
  // A lawn with a pavement at x=20, level.
  const dim=194,ground=new Uint8Array(dim*dim)
  for(let k=0;k<dim;k++)for(let i=21;i<dim;i++)ground[k*dim+i]=6
  const tile={key:'0_0',x:0,z:0,factor:1,dim,shift:0,ground,h:new Int16Array(193*193),blocked:new Uint8Array(4657),plants:[],props:[]} as unknown as Tile
  const boxes:Instance[]=[]
  approach(tile,boxes,12,50,1,0,7)
  const [way]=waysOf(tile)
  assert.ok(way&&way[2]>.99&&way[4]>7&&way[4]<9.5,String(way))
  assert.ok(boxes.length>20&&boxes.every(([m])=>m.elements[12]>12&&m.elements[12]<21&&Math.abs(m.elements[14]-50)<.7))
  const heaps=shovelled(tile)
  assert.ok(heaps.length>8&&heaps.every(h=>Math.abs(h.z-50)-h.wide/2>.62&&Math.sign(Math.cos(h.yaw))===Math.sign(h.z-50)))
  assert.equal(heaps.filter(h=>h.high>0&&!h.next).length,0)
  // A tree on the way turns it, and a door on paving gets none.
  const treed={...tile,ground:ground.slice(),plants:[[16,0,50,8,'birch',1]]} as unknown as Tile
  const turned=wayFrom(treed,12,50,1,0)
  assert.ok(turned&&Math.abs(turned[3])>.1)
  assert.equal(wayFrom(tile,30,50,1,0),undefined)
})
test('grass is mown round homes, but not round a workshop, nor far away, nor in one garden of nine',()=>{
  const tile=(kind:string,seed:number)=>({ground:new Uint8Array(1),x:0,z:0,buildings:[{kind,seed,rings:[[[[90,90],[100,90],[100,100],[90,100]]]]}]})
  const garden=tile('timber',1)
  assert.ok(mown(garden,80,95)&&mown(garden,110,95))
  assert.ok(!mown(garden,60,95)&&!mown(garden,-5,95))
  assert.ok(!mown(tile('works',1),80,95)&&!mown(tile('timber',4),80,95))
})
test('nothing is set down at a mapped fence, and every planted hedge has its pictures',{skip:!existsSync('web/city/tiles')},()=>{
  let gone=0,hedges=0
  for(const key of ['-58_-8','-57_-8','-28_-23','-27_-23']){
    const file=`web/city/tiles/${key}.rc`
    if(!existsSync(file))continue
    const open=(more:object)=>hydrate({...JSON.parse(gunzipSync(readFileSync(file)).toString()) as object,...more})
    const own=(tile:Tile)=>tile.props.filter(([kind,,,,,,id])=>isThing(kind)&&/^\w+ \d+ -?\d+ -?\d+$/.test(String(id)))
    const before=open({}),{z}=before
    // A fence from west to east through whatever stood there.
    for(const [,,,Z] of own(before).slice(0,6)){
      const v=Math.round((Z-z)*100),after=own(open({enclosures:[[4,200,0,[0,v,19200,0]]]}))
      assert.ok(after.every(([,,,b])=>Math.abs(b-Z)>.9),key)
      gone+=own(before).filter(([,,,b])=>Math.abs(b-Z)<.9).length
    }
    const planted=before.props.filter(([kind])=>kind==='hedge'),shown=hedgerow(before)
    assert.equal(shown.length,planted.length*2)
    for(const [a,y,b] of shown)assert.ok(planted.some(([,u,h,v])=>Math.hypot(a-u,b-v)<.5&&Math.abs(y-h)<.5))
    hedges+=planted.length
  }
  assert.ok(gone&&hedges)
})

test('a pavement that continues beside the drive stays clear of the last parking bay',()=>{
  const bay={x:0,z:0,tx:1,tz:0,long:2.4,wide:1.2}
  for(const side of [-1,1]){
    const paving=(x:number,z:number)=>z*side>1.5||x< -2?7:6
    assert.ok(besideDrive(bay,paving))
    assert.ok(!besideDrive(bay,(x,z)=>x>5?1:paving(x,z)))
    assert.ok(!besideDrive({...bay,tx:0,tz:1},paving))
  }
  assert.ok(!besideDrive(bay,()=>6))
  assert.ok(!besideDrive(bay,()=>7))
})
