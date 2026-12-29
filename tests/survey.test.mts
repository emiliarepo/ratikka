import test from 'node:test'
import assert from 'node:assert/strict'
import {Column,Points,routesFrom,type Point} from '../web/core/route.js'

test('points come back exactly, whether or not whole numbers can hold them',()=>{
  const lists:Point[][]=[
    [[1,2.5,-.05],[1234.567,-9.001,8765.432]],
    [[.1234,2,-21000.0001],[3,4,5]],
    [[Math.PI,1/3,-0],[1e9,.5,2]],
  ]
  for(const list of lists){
    const points=Points.of(list)
    assert.equal(points.length,list.length)
    assert.deepStrictEqual([...points],list)
    assert.deepStrictEqual(list.map((_,i)=>[points.x(i),points.y(i),points.z(i)]),list)
  }
  assert.deepStrictEqual([...Column.of([20,33.5,1/7])],[20,33.5,1/7])
})
test('a shared speed column keeps the exact values even when a byte is too small',()=>{
  const line=Column.of([0,15,200,255]),part=line.slice(1)
  assert.ok(part.shares(0,3,line,1))
  for(const other of [[256,-1],[33.5,1/7],[-0,2**31]]){
    const joined=Column.join([part,Column.of(other)])
    assert.deepEqual([...joined],[15,200,255,...other])
  }
})
test('parts of several lines read like one list',()=>{
  const row=(n:number,from:number):Point[]=>Array.from({length:n},(_,i)=>[from+i,(from+i)/8,-from-i/1000])
  const a=row(7,0),b=row(3,100),c=row(5,200).map(([x,y,z]):Point=>[x/3,y,z])
  const whole=[...a.slice(2,6),...b,...c],joined=Points.join([Points.of(a).slice(2,6),Points.of(b),Points.of(c)])
  assert.deepStrictEqual([...joined],whole)
  for(const [from,to] of [[0,4],[3,8],[4,7],[6,12],[5,99],[8,8]])
    assert.deepStrictEqual([...joined.slice(from,to)],whole.slice(from,to))
  assert.deepStrictEqual([...Column.join([Column.of([1,2,3]).slice(1),Column.of([.1])])],[2,3,.1])
})
test('a line that only starts and ends on other tracks joins its own ends to the shared one',()=>{
  const points=Array.from({length:11},(_,i):Point=>[i*2,1,0]),stops=[{s:2,side:1},{s:18,side:1}]
  const base={length:20,first:2,last:18,points,speed:points.map(()=>30),stops}
  const {b}=routesFrom({version:1,routes:{a:base,b:{of:'a',length:18,first:2,last:16,stops:[{s:2,side:1},{s:16,side:1}],
    start:{at:2,points:[[4,1,3.5]],speed:[10]},end:{at:8,points:[[18,1,2.5]],speed:[12]}}}})
  assert.deepStrictEqual([...b.points],[[4,1,3.5],...points.slice(2,9),[18,1,2.5]])
  assert.deepStrictEqual([...b.speed],[10,...Array<number>(7).fill(30),12])
  assert.deepStrictEqual(b.common,{from:4,to:16,shift:-2})
})
