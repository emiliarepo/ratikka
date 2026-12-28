import test from 'node:test'
import assert from 'node:assert/strict'
import {Cells,namesOf} from '../web/core/cells.js'

test('packed lists hold what a map of arrays holds, in the same order',()=>{
  let seed=7
  const random=(n:number)=>(seed=Math.imul(seed,48271)%2147483647,Math.abs(seed)%n)
  const map=new Map<number,number[]>(),cells=new Cells
  for(let i=0;i<20000;i++){
    const cell=random(90)-45+65536*(random(90)-45),value=i%3?random(2**30):random(1000)*2**21+i
    const row=map.get(cell)
    if(row)row.push(value)
    else map.set(cell,[value])
    cells.add(cell,value)
  }
  const sealed=cells.seal()
  for(const [cell,row] of map)assert.deepEqual([...sealed.get(cell)!],row)
  for(let i=0;i<2000;i++){
    const cell=random(200)-100+65536*(random(200)-100)
    assert.equal(sealed.get(cell)===undefined,!map.has(cell))
    if(!map.has(cell))assert.equal(sealed.row(cell),-1)
  }
})

test('nothing at all is fine too',()=>{
  const sealed=new Cells().seal()
  assert.equal(sealed.get(0),undefined)
  assert.equal(sealed.row(-5),-1)
})

test('everybody who asks for the names of one list gets the same set',()=>{
  const list=['0_0','0_1','0_0'],names=namesOf(list)
  assert.deepEqual([...names],['0_0','0_1'])
  assert.equal(namesOf(list),names)
  assert.notEqual(namesOf([...list]),names)
})
