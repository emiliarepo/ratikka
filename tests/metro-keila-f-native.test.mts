import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {MetroClient} from '../web/scene/metro-client.js'
import {accessPoints} from '../web/stations/parts/entrances/index.js'
import {passage} from '../web/stations/parts/passage/layout.js'
import {KEILA_A,KEILA_B,KEILA_F,KEILA_G,KEILANIEMI,slide} from '../web/stations/metro/keilaniemi/geometry.js'
import {fitKeilaFWallTile,keilaFFits,keilaFThreshold} from '../web/stations/metro/keilaniemi/f-approach.js'
import {keilaATestedCity} from '../web/stations/metro/keilaniemi/a-approach.js'
import type {Point,Station} from '../web/stations/parts/platforms/frame.js'
import {PassageWalk} from './fixtures/passage-walk.mjs'
import {geometryDir} from './fixtures/metro-geometry.mjs'

const read=(path:string)=>{
  const b=readFileSync(join(geometryDir!,path))
  return JSON.parse((b[0]===31?gunzipSync(b):b).toString())
}
const [tx,ty,tz]=keilaFThreshold.point,yaw=keilaFThreshold.outward
const at=(s:number,d=0,up=0):Point=>{
  const [x,z]=slide([tx,tz],yaw,s,d)
  return [x,ty+up,z]
}

function exact(fit:boolean){
  const g=new Ground(read('city.json'),read('paths.rc'))
  for(let x=-35;x<=-33;x++)for(let z=-4;z<=-2;z++){
    const key=x+'_'+z,tile=hydrate(read('tiles/'+key+'.rc'))
    if(tile.key!=='-34_-3')assert(!tile.walls?.some(([id])=>id==='bw408848204'))
    g.tiles.set(key,fit?fitKeilaFWallTile(tile):tile)
  }
  return g
}
type Walker={x:number;y:number;z:number;bearing:number;pitch:number}

test('only the reviewed F owner changes; existing A/B/G points, paving, rail and island do not',{skip:!geometryDir},()=>{
  const stations:Station[]=read('metro.rc').stations, station=stations.find(s=>s.id===KEILANIEMI)!
  assert(keilaFFits(stations,keilaATestedCity));assert(!keilaFFits(stations,undefined))
  assert(!keilaFFits(stations.slice(0,15),keilaATestedCity))
  const old=accessPoints([station]),fit=accessPoints([station],false,false,false,true)
  for(const id of [KEILA_A,KEILA_B,KEILA_G])assert.deepEqual(fit.find(x=>x.entrance===id),old.find(x=>x.entrance===id))
  const r=passage(station,fit.find(x=>x.entrance===KEILA_F)!,0,false,false,true),f=r.keila!
  const a=passage(station,old.find(x=>x.entrance===KEILA_A)!,0).keila!
  assert.deepEqual(f.hall.exits,['A','F']);assert.equal(f.link.stairs.length,3)
  for(const u of [0,.2,.4,.6,.8,1])assert.deepEqual(f.sample(f.length*u),a.sample(a.length*u))
  assert.deepEqual(f.link.street(KEILA_A),a.link.street(KEILA_A))
  const tile=hydrate(read('tiles/-34_-3.rc')),newTile=fitKeilaFWallTile(tile)
  assert.throws(()=>fitKeilaFWallTile({...tile,walls:[]}),/Missing reviewed/)
  assert.equal(tile.h,newTile.h);assert.equal(tile.ground,newTile.ground);assert.equal(tile.props,newTile.props)
  assert.equal(tile.buildings,newTile.buildings)
  const aGround=exact(false),bGround=exact(true)
  for(const d of [-.6,0,.6])for(const s of [-.55,-.2,0,.4,1]){
    const [x,,z]=at(s,d)
    const a=aGround.surface(x,z,ty),b=bGround.surface(x,z,ty)
    assert.equal(a.y,b.y);assert.equal(a.id,b.id);assert.equal(b.blocked,false)
    if(s<0)assert.equal(a.blocked,true)
  }
  for(const d of [-1.53,1.53]){
    const [x,,z]=at(-.42,d)
    assert.equal(bGround.surface(x,z,ty).blocked,true)
  }
})

test('the local F pilot can turn back on the unqualified A branch, never terminate into an unowned room',{skip:!geometryDir},()=>{
  const station:Station=read('metro.rc').stations.find((s:Station)=>s.id===KEILANIEMI)!
  const point=accessPoints([station],false,false,false,true).find(p=>p.entrance===KEILA_F)!
  const route=passage(station,point,0,false,false,true)
  const p:Walker={...route.sample(.32),pitch:.12}
  const walk=new PassageWalk(route,KEILA_F,false,p,undefined,true,KEILA_F)
  // Isolate the last few ordinary locomotion steps on the wrong branch.
  walk.s=.32
  p.bearing+=Math.PI
  for(let i=0;i<150;i++)walk.step(p,{forward:1,turn:0},1/60)
  assert.equal(walk.s,0);assert.equal(walk.reached,undefined)
  p.bearing-=Math.PI
  for(let i=0;i<38;i++)walk.step(p,{forward:1,turn:0},1/60)
  assert(walk.s>.5);assert.equal(walk.reached,undefined);assert.equal(p.pitch,.12)
})

test('detached F has no legacy E/button bypass',{skip:!geometryDir},()=>{
  const station:Station=read('metro.rc').stations.find((s:Station)=>s.id===KEILANIEMI)!
  const entry=accessPoints([station],false,false,false,true).find(p=>p.entrance===KEILA_F)!
  const controls=Object.assign(Object.create(MetroClient.prototype),{
    app:{playing:true,game:{walking:true},stage:{scene:{}}},
    pickup:entry,fitKeilaF:true,keilaFArt:{group:{parent:null}},
    begin(){assert.fail('Detached F must not start any room')}
  }) as MetroClient
  assert.equal(controls.action('transfer'),false)
  assert.equal(controls.action('enter-metro'),false)
})
