import test from 'node:test'
import assert from 'node:assert/strict'
import {bool,property,vec2} from 'three/tsl'
import {closedLight} from '../web/render/weather.js'
import {dressing,shopFloor} from '../web/town/buildings/facade.js'
import {closedShops} from '../web/render/weather.js'
import {awake} from '../web/render/lit-windows.js'
import {backWall,roomLights,streetRoomKind,upstairsKind} from '../web/town/buildings/shopfronts/room.js'
import {valueOf} from './tsl-value.mjs'

const at=(name:string)=>property('float',name),yes=(name:string)=>at(name).greaterThan(.5)
const dressed=dressing({shop:yes('shop'),office:yes('office'),room:at('room'),glassID:at('glassID'),x:at('x'),y:at('y'),
  halfW:at('halfW'),night:at('night'),trading:at('trading'),awake:vec2(at('homes'),at('offices'))})
function cells(kind:{shop:boolean;office?:boolean},night:number,trading=1,share=1){
  const all:Record<keyof typeof dressed,number>[]=[]
  for(let room=0;room<1;room+=.05)for(let glassID=0;glassID<1;glassID+=.05)for(const x of [.12,.3,.5,.88])for(const y of [.2,.5,.8]){
    const given={office:false,...kind,room,glassID,x,y,halfW:.4,night,trading,homes:share,offices:share}
    const look=(name:keyof typeof dressed)=>valueOf(dressed[name],given)[0]
    all.push({curtain:look('curtain'),blind:look('blind'),lamp:look('lamp'),lit:look('lit')})
  }
  return all
}

test('no shop window gets a curtain or a blind, open or closed',()=>{
  for(const night of [0,1])for(const trading of [1,closedLight])for(const office of [false,true])for(const c of cells({shop:true,office},night,trading)){
    assert.equal(c.curtain,0)
    assert.equal(c.blind,0)
  }
})

test('homes and offices keep their curtains, blinds and lit rooms',()=>{
  for(const [office,threshold] of [[false,.69],[true,.84]] as const){
    const all=cells({shop:false,office},1)
    assert.ok(all.some(c=>c.curtain>.5)&&all.some(c=>c.curtain===0))
    assert.ok(all.some(c=>c.blind>.5)&&all.some(c=>c.blind===0))
    const share=all.filter(c=>c.lit>0).length/all.length
    assert.ok(Math.abs(share-(1-threshold))<.06,`${share} of the rooms are lit`)
    for(const c of cells({shop:false,office},0))assert.equal(c.lit,0)
  }
})

test('lamps go on one by one at dusk and out one by one after midnight',()=>{
  const lit=(night:number,share:number)=>cells({shop:false},night,1,share).filter(c=>c.lit>.05).length
  const row=[.05,.15,.3,.45,1].map(night=>lit(night,1))
  assert.ok(row.every((n,i)=>!i||n>=row[i-1])&&row[0]<row[2]&&row[2]<row[4],String(row))
  assert.ok(lit(1,.1)<lit(1,.5)&&lit(1,.5)<lit(1,1))
  const [evening,small]=[awake(20),awake(3)]
  assert.ok(evening[0]>.9&&small[0]<.15&&small[1]>0,'somebody is always up')
})

test('a closed shop is dim at night but never black',()=>{
  const lit=(trading:number)=>cells({shop:true},1,trading).map(c=>c.lit)
  const bright=lit(1),dim=lit(closedLight)
  assert.ok(Math.min(...dim)>.05)
  assert.ok(Math.max(...dim)<Math.min(...bright)/2)
})

test('only a ground floor with several bays in a shop style is a shop',()=>{
  const shop=(ground:boolean,bays:number,styled:boolean)=>valueOf(shopFloor(bool(ground),at('bays'),bool(styled)),{bays})[0]
  assert.equal(shop(true,5,true),1)
  assert.equal(shop(false,5,true),0)
  assert.equal(shop(true,1,true),0)
  assert.equal(shop(true,5,false),0)
})

test('shops close through the evening and open again in the morning',()=>{
  for(const hour of [9,12,17.9])assert.equal(closedShops(hour),0)
  for(const hour of [22,23.99,24,26,3,6.9])assert.ok(Math.abs(closedShops(hour)-.8)<1e-9)
  let last=0
  for(let hour=18;hour<=22;hour+=.25){const now=closedShops(hour);assert.ok(now>=last);last=now}
})

test('street rooms vary by building and keep one bright bay in three',()=>{
  const lamp=roomLights(at('house'),at('bay'))
  for(const business of [true,false]){
    const kind=streetRoomKind(at('house'),at('bay'),bool(business))
    for(const house of [.03,.28,.66,.97]){
      const row=Array.from({length:24},(_,bay)=>valueOf(kind,{house,bay})[0])
      assert.ok(row.every(n=>Number.isInteger(n)&&n>=0&&n<12))
      assert.ok(row.filter(n=>n===4).length<3)
      assert.ok(row.every((n,i)=>n>1||i===0||row[i-1]>1))
      assert.equal(row.includes(0),business)
      const lights=row.map((_,bay)=>valueOf(lamp,{house,bay})[0])
      for(const state of [0,1,2])assert.equal(lights.filter(n=>n===state).length,8)
    }
  }
})

test('upper floors have desks in offices and curtains or books at home',()=>{
  for(const office of [true,false]){
    const kind=upstairsKind(at('seed'),bool(office))
    const row=[.05,.25,.63,.95].map(seed=>valueOf(kind,{seed})[0])
    assert.deepEqual(row,office?[0,0,1,1]:[11,2,3,9])
  }
})

test('ten adjacent flats have different back walls and none opens onto the stairs',()=>{
  const wall=backWall(at('row'),at('bay'))
  const sequence=(row:number)=>Array.from({length:10},(_,bay)=>valueOf(wall,{row,bay})[0])
  for(const row of [0,.28,.66,1]){
    assert.deepEqual(new Set(sequence(row)),new Set([0,1,2,3,4,5,8,9,10,11]))
  }
  assert.notDeepEqual(sequence(.28),sequence(.66))
})
