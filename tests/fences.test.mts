import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh} from 'three'
import type {Tile} from '../web/town/ground/spatial.js'
import {fenceWalls,readEnclosures} from '../web/town/streets/fences/record.js'
import {occupied,sweep} from '../web/town/buildings/walls.js'
import {roomToStop} from '../web/life/walkers/index.js'
import {streetScene} from '../web/scene/street.js'

const PANEL=1,IRON=2,MESH=4,RENDER=7,PORTAL=11
// 20 m east from (10, 50), in a tile that starts at (192, 0).
const line=[1000,5000,2000,0]
function tile(...enclosures:unknown[]):Tile{
  return {version:1,i:1,k:0,edgePixels:null,buildings:[],plants:[],key:'1_0',x:192,z:0,dim:194,factor:1,
    h:new Int16Array(193**2).fill(320),ground:new Uint8Array(194**2).fill(1),
    blocked:new Uint8Array(4657),walls:[],rails:[],props:[],enclosures}
}
function drawn(value:Tile,level=0){
  const out=new Map<string,number[][]>()
  streetScene(value,level)?.traverse(o=>{
    if(!(o instanceof Mesh))return
    const p=o.geometry.getAttribute('position')
    out.set(o.name,Array.from({length:p.count},(_,i)=>[p.getX(i),p.getY(i),p.getZ(i)]))
  })
  return out
}

test('fence rows unpack to metres of the world and reject damaged rows',()=>{
  assert.deepEqual(readEnclosures(tile([IRON,130,5,line]))[0],{kind:IRON,height:1.3,tone:5,points:[[202,50],[222,50]]})
  assert.deepEqual(readEnclosures({x:0,z:0}),[])
  for(const bad of [[IRON,130,5],[IRON,130,5,[1,2,3]],['iron',130,5,line]])assert.throws(()=>readEnclosures(tile(bad)),/Bad RC fence/)
})

test('people stop where the fence is drawn, and nowhere else',()=>{
  for(const [kind,reach] of [[MESH,.32],[RENDER,.47]] as const){
    const walls={walls:fenceWalls(tile([kind,120,0,line]))}
    assert.ok(occupied(walls,212,50+reach-.02)&&occupied(walls,212,50-reach+.02))
    assert.ok(!occupied(walls,212,50+reach+.02)&&!occupied(walls,222.6,50))
    const met=sweep(walls,212,51,0,-2,false)
    assert.ok(met===null||met.z>50+reach-.01,'nobody walks through')
    for(const [name,p] of drawn(tile([kind,120,0,line])))for(const [x,,z] of p)
      assert.ok(Math.abs(z-50)<.25&&x>201.7&&x<222.3,`${name} at ${x}, ${z}`)
  }
  assert.deepEqual(fenceWalls(tile([PORTAL,230,0,line])),[])
})

test('the seam of a tile stops people without drawing a second fence',()=>{
  const value=tile([0,120,0,[-60,5000,60,0]])
  assert.equal(fenceWalls(value).length,1)
  assert.equal([...drawn(value).keys()].filter(name=>/fence|wall|furniture/.test(name)).length,0)
})

test('a fence stands on the ground up to its height, close by and farther off',()=>{
  for(const kind of [PANEL,IRON,MESH,RENDER])for(const level of [0,1]){
    const y=[...drawn(tile([kind,120,1,line]),level).values()].flat().map(p=>p[1])
    assert.ok(Math.max(...y)>4.3&&Math.max(...y)<4.62,`kind ${kind} at level ${level} reaches ${Math.max(...y)}`)
    assert.ok(Math.min(...y)<3.35)
  }
  assert.equal(streetScene(tile([IRON,120,1,line]),2),null)
})

test('people of the city do not stop inside a fence',()=>{
  const tiles=new Map([['1_0',tile([MESH,120,0,line])]])
  assert.ok(!roomToStop(tiles,{x:212,y:3.2,z:50.3}))
  assert.ok(roomToStop(tiles,{x:212,y:3.2,z:52}))
})
