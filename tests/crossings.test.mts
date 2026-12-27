import {test} from 'node:test'
import {existsSync, readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {bridgeLevel, Ground, hydrate} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {list,numbers,record} from '../web/core/rc.js'
import {routesFrom} from '../web/core/route.js'

// Local metre coordinates of the seven independent transport axes on
// Hiekkasilta, from the December Helsinki extract, © OpenStreetMap contributors.
const corridors=[
  [725918180,1729.99,-1016.71,1717.81,-1002.29],
  [762789442,1715.27,-1004.22,1727.33,-1018.5],
  [1152268084,1725.74,-996.2,1738.05,-1011.47],
  [1307476762,1740.93,-1009.58,1728.5,-994.1],
  [1307476763,1744.7,-1007.1,1731.33,-991.91],
  [1307476765,1722.77,-998.49,1735.51,-1013.12],
  [1307476767,1732.86,-1014.84,1720.29,-1000.39]
]
const dir=new URL('../web/city/',import.meta.url)
const rc=(name:string):unknown=>JSON.parse(gunzipSync(readFileSync(new URL(name+'.rc',dir))).toString())
const missing=!existsSync(new URL('paths.rc',dir))

test('supplementary grades are continuous and clamped at both landings',()=>{
  const axis=[1,4,0,1,80,2.1,3.8,1.3]
  assert.equal(bridgeLevel(axis,14,2),2.1)
  assert.equal(bridgeLevel(axis,-9,86),3.8)
  assert.equal(bridgeLevel(axis,-9,44),4.25)
})

test('cross Hiekkasilta on every lane without dropping through either bank',{skip:missing},()=>{
  const paths=rc('paths')
  const meta=JSON.parse(readFileSync(new URL('city.json',dir),'utf8'))
  const ground=new Ground(meta,paths,section)
  assert.ok(record(paths)&&list(paths.crossings))
  const deck=paths.crossings.find(c=>record(c)&&c.way==='w1103242090')
  assert.ok(record(deck)&&numbers(deck.axis)&&list(deck.faces)&&list(deck.members))
  const {axis,members,way:deckWay}=deck
  assert.equal(deck.source,'outline')
  assert.equal(deck.name,'Hiekkasilta')
  assert.ok(deck.faces.some(face=>list(face)&&face[0]===8&&typeof face[1]==='string'&&face[1].startsWith('s')))
  const rails=new Set()
  for(const name of ['8_-6','9_-6']){
    const tile=hydrate(rc('tiles/'+name))
    ground.tiles.set(tile.key,tile)
    assert.ok(list(tile.rails))
    for(const span of tile.rails){
      assert.ok(list(span))
      const [way,pts]=span
      if(way!=='w1307476765'&&way!=='w1307476767')continue
      assert.ok(list(pts)&&pts.every(numbers))
      rails.add(way)
      for(const [x,y,z] of pts)assert.ok(Math.abs(y-bridgeLevel(axis,x,z)-.035)<.001,way+' railhead')
    }
  }
  const routes=routesFrom(paths)
  if(routes['13-0']){
    assert.equal(rails.size,0,'avoid secondary duplicates of active tracks')
    for(const key of ['13-0','13-1']){
      const inside=[...routes[key].points].filter(([x,,z])=>ground.levels.secondary(x,z)?.source===deckWay)
      assert.ok(inside.length>=17,key+' missing canal span')
      for(const [x,y,z] of inside)
        assert.ok(Math.abs(y-bridgeLevel(axis,x,z)-.035)<.001,key+' railhead')
    }
  }else assert.equal(rails.size,2)
  for(const [id,x0,z0,x1,z1] of corridors){
    assert.ok(members.includes('w'+id))
    const len=Math.hypot(x1-x0,z1-z0),dx=(x1-x0)/len,dz=(z1-z0)/len
    for(const reverse of [false,true]){
      const s=reverse?len+5:-5
      const start=ground.surface(x0+dx*s,z0+dz*s)
      assert.ok(!start.blocked && start.y>2.5,'bank '+id)
      const p={...start},step=reverse?-.07:.07
      for(let d=0;d<len+10;d+=.07){
        const moved=ground.move(p,dx*step,dz*step)
        assert.ok(moved,'failed crossing '+id+' at '+d.toFixed(2)+' m, '+[p.x,p.y,p.z].map(v=>v.toFixed(2)).join(', '))
        assert.ok(p.y>2.55&&p.y<4.2)
      }
    }
  }
  // The channel is left navigable beneath the deck.
  assert.equal(ground.surface(1729.5,-1006,.2).kind,'water')
})


test('Vuorikatu stair treads stay connected to the lobby and pedestrian street',{skip:missing},()=>{
  const ground=new Ground(JSON.parse(readFileSync(new URL('city.json',dir),'utf8')),rc('paths'),section)
  const tile=hydrate(rc('tiles/0_-1'))
  ground.tiles.set(tile.key,tile)
  assert.ok(tile.buildings.find(b=>b.id==='b740069'))
  assert.ok(tile.buildings.find(b=>b.id==='b743320'))
  for(const u of [-3.86,4.75])for(const fps of [15,30,60,120]){
    for(const dir of [-1,1]){
      const v=dir===1?-2:13
      const p=ground.surface(87.16+u+.05*v,-160.26+v-.05*u)
      assert.ok(!p.blocked)
      const initial=p.y
      for(let j=0;j<5*fps;j++){
        const step=dir*3/fps
        assert.ok(ground.move(p,.05*step,step),'blocked stair '+[u,dir,j,fps])
      }
      assert.ok((p.y-initial)*dir>3.37)
    }
  }
})
