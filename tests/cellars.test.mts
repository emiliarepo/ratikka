import test from 'node:test'
import assert from 'node:assert/strict'
import {buildingKit,paintedWalls} from '../web/town/buildings/index.js'
import {clearRuns} from '../web/town/buildings/residential/trim.js'
import {openingData} from '../web/town/buildings/solid/openings.js'

type P=[x:number,y:number,z:number]
const quad=(a:P,b:P,c:P,d:P)=>[...a,...b,...c,...a,...c,...d]
/** A house of 32 by 12 m, in centimetres. */
const X=1600,Z=600,TOP=1700
const tri=new Int16Array([
  ...quad([-X,0,Z],[X,0,Z],[X,TOP,Z],[-X,TOP,Z]),...quad([X,0,-Z],[-X,0,-Z],[-X,TOP,-Z],[X,TOP,-Z]),
  ...quad([X,0,Z],[X,0,-Z],[X,TOP,-Z],[X,TOP,Z]),...quad([-X,0,-Z],[-X,0,Z],[-X,TOP,Z],[-X,TOP,-Z]),
  ...quad([-X,TOP,Z],[X,TOP,Z],[X,TOP,-Z],[-X,TOP,-Z])])
/** The table of a house on flat ground at this height, in centimetres. Without a height the ground is unknown, as far away. */
function table(kind:string,h?:number,seed=7){
  const house={id:'cellar',kind,seed,floors:5,year:1955,base:0,top:17,mesh:true,facade:null,tri,rings:[[[[-16,-6],[16,-6],[16,6],[-16,6]]]]}
  const mesh=buildingKit({}).build({x:0,z:0,buildings:[house],h:h===undefined?undefined:new Int16Array(193**2).fill(h)},new Set())
  assert.ok(mesh)
  const data=openingData(mesh.geometry)
  assert.ok(data)
  return data
}
const cellars=(data:Uint8Array)=>{let n=0;for(let i=4;i<data.length;i+=4)if(data[i]&&data[i+3]===8)n++;return n}

test('a cellar has windows only where the pavement leaves room for them',()=>{
  assert.ok(cellars(table('apartment',0))>=3)
  assert.equal(cellars(table('apartment',30)),0,'the pavement would cover them')
  assert.equal(cellars(table('apartment')),0)
  assert.equal(cellars(table('modern',0)),0)
})

test('a cellar window leaves the window above it as it was',()=>{
  const a=table('apartment',0),b=table('apartment')
  assert.equal(a.length,b.length)
  let seen=0
  for(let i=4;i<a.length;i+=4)if(a[i+3]===8){
    seen++
    assert.deepEqual([...a.subarray(i,i+3)],[...b.subarray(i,i+3)])
    assert.equal(b[i+3],0)
    assert.ok(a[i+1]>.2*255,'it would run into the window above')
  }
  assert.ok(seen)
})

test('the plinth of a house leaves its cellar windows open',()=>{
  const house={id:'cellar',kind:'apartment',seed:7,floors:5,year:1955,base:0,top:17,mesh:true,facade:null,tri,rings:[[[[-16,-6],[16,-6],[16,6],[-16,6]]]]}
  let seen=0
  for(const wall of paintedWalls(house,0,0,undefined,new Int16Array(193**2))!.walls)for(const o of wall.openings)if(o.cellar){
    seen++
    const middle=(o.left+o.right)/2
    assert.ok(clearRuns(wall,wall.lo,wall.hi,.08,.6).every(([from,to])=>to<=o.left||from>=o.right),`a plinth covers the window at ${middle}`)
  }
  assert.ok(seen>=3)
})
