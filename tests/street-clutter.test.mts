import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {MeshLambertMaterial} from 'three'
import {complete} from '../web/core/works.js'
import {hydrate,localSurface,type Tile} from '../web/town/ground/spatial.js'
import {occupied} from '../web/town/buildings/walls.js'
import {genericParts} from '../web/town/landmarks/replacements.js'
import {crossingsOf,flat,footprintOf,frontage,paving,pavementSites,sizes,type Piece,type Site} from '../web/town/buildings/shopfronts/pavement.js'
import {wares} from '../web/town/buildings/shopfronts/wares.js'
import {clutter} from '../web/town/streets/clutter/index.js'
import {boardOf,boards,plantOf,plants} from '../web/town/streets/clutter/greens.js'

const city=new URL('../web/city/',import.meta.url)
const stop={origin:{x:96,z:96,tx:1,tz:0},sign:{width:3}}
/** A pavement 6 m wide along a road, with a lamp post every 25 m near the kerb. */
function street(props:Tile['props']=[]):Tile{
  const dim=194,ground=new Uint8Array(dim*dim)
  for(let z=0;z<dim;z++)for(let x=0;x<dim;x++)ground[z*dim+x]=z>60&&z<67?7:6
  const posts:Tile['props']=Array.from({length:7},(_,i)=>['light',12.4+i*25,0,59.2,0,1,'l'+i])
  return {version:1,i:0,k:0,factor:1,key:'0_0',x:0,z:0,dim,h:new Int16Array(dim*dim),ground,blocked:new Uint8Array(4800),shift:0,
    props:[...posts,...props],plants:[],buildings:[]} as unknown as Tile
}
const all=(tile:Tile,stops=[] as typeof stop[])=>complete(clutter(tile,[],stops,()=>true))

test('things by the posts are the same every time, and never all alike',()=>{
  const once=all(street())
  assert.deepEqual(all(street()),once)
  const kinds=new Set(once.map(s=>s.kind))
  assert.ok(kinds.has('notes')&&kinds.size>1,[...kinds].join())
  assert.ok(once.filter(s=>s.kind==='notes').length<7,'some posts have nothing on them')
})

test('nothing that stands takes room at a stop, but gum does lie there',()=>{
  const here=all(street(),[stop]).filter(s=>Math.abs(s.x-96)<20&&Math.abs(s.z-96)<4)
  assert.ok(here.some(s=>s.kind==='gum'))
  assert.ok(here.every(s=>flat.has(s.kind)))
})

test('every shape stays within the room that its rule keeps free',()=>{
  const material=new MeshLambertMaterial()
  for(const kind of ['cabinet','cage','sacks','scooter','fallen','bike'] as const satisfies readonly Piece[]){
    const {geometry}=wares(kind,1,material),[w,d]=sizes[kind]
    geometry.computeBoundingBox()
    const {min,max}=geometry.boundingBox!
    assert.ok(Math.max(-min.x,max.x)<=w+.03,kind+' is too long')
    // By the wall it may use the strip that people cannot reach.
    assert.ok(max.z<=d/2+.06&&min.z>=-d/2-.2,kind+' is too deep')
  }
})

test('pots follow the seasons, and no look costs a phone much or leaves its room',()=>{
  const seeds=Array.from({length:30},(_,i)=>i),of=(season:string,few=false)=>new Set(seeds.map(s=>plantOf(s,season,few)))
  assert.deepEqual([...of('summer')].sort(),['ball','bloom','leaves'])
  assert.ok(!of('autumn').has('bloom'))
  assert.deepEqual(of('winter'),new Set([undefined,'twigs']))
  assert.equal(of('summer',true).size,1)
  assert.deepEqual(new Set(seeds.map(s=>boardOf(s,'summer',false,'cafe'))),new Set(['lunch','coffee','poster']))
  assert.deepEqual(new Set(seeds.map(s=>boardOf(s,'winter',false,'cafe'))),new Set(['lunch','coffee']))
  // A shop for shoes serves no lunch.
  assert.deepEqual(new Set(seeds.map(s=>boardOf(s,'summer',false,'shoes'))),new Set(['open']))
  const material=new MeshLambertMaterial()
  for(const few of [false,true])for(const [kind,shapes,limit] of [['pot',plants(few),236],['board',boards(few),360]] as const)
    for(const [name,draw] of Object.entries(shapes)){
      const {geometry}=wares(kind,1,material,draw),[w,d]=sizes[kind]
      geometry.computeBoundingBox()
      const {min,max}=geometry.boundingBox!
      assert.ok(Math.max(-min.x,max.x)<=w+.09&&Math.max(-min.z,max.z)<=d/2+.13,`${name} spreads to ${[min.x,max.x,min.z,max.z].map(v=>v.toFixed(2))}`)
      const used=seeds.some(s=>['summer','autumn','winter'].some(t=>plantOf(s,t,true)===name||['cafe','shoes'].some(shop=>boardOf(s,t,true,shop)===name)))
      if(few&&used)assert.ok(geometry.index!.count/3<=limit,`${name} has ${geometry.index!.count/3} triangles on a phone`)
    }
})

for(const key of ['0_-2','2_-6','-1_1','0_-8'])test('people get past everything that stands in the streets of '+key,{skip:!existsSync(new URL('tiles/'+key+'.rc',city))},()=>{
  const tile=hydrate(JSON.parse(gunzipSync(readFileSync(new URL('tiles/'+key+'.rc',city))).toString()))
  const fronts:unknown=JSON.parse(readFileSync(new URL('fronts.json',city),'utf8'))
  const walls=complete(pavementSites(tile,frontage(genericParts(tile),fronts,new Set()),[],()=>true))
  const sites=[...walls,...complete(clutter(tile,walls,[],()=>true))],crossings=crossingsOf(tile)
  assert.ok(sites.length>walls.length)
  const free=(x:number,z:number)=>paving.has(localSurface(tile,x,z).id)&&!occupied(tile,x,z)
  const solid:Site[]=sites.filter(s=>footprintOf(s))
  for(const s of solid){
    const body=footprintOf(s)!
    assert.ok(free(s.x,s.z),`${s.kind} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)} stands on paving`)
    assert.ok(crossings.every(p=>Math.hypot(p.x-s.x,p.z-s.z)>p.r+body.r),s.kind+' leaves the crossing free')
    for(const o of solid)if(o!==s){
      const other=footprintOf(o)!
      assert.ok(Math.hypot(o.x-s.x,o.z-s.z)>Math.max(body.r,other.r),`${s.kind} and ${o.kind} do not share a place`)
    }
  }
})
