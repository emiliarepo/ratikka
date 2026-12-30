import test from 'node:test'
import assert from 'node:assert/strict'
import {bool,float,property,vec2,vec3} from 'three/tsl'
import {closedLight} from '../web/render/weather.js'
import {dressing,shopFloor} from '../web/town/buildings/facade.js'
import {closedShops} from '../web/render/weather.js'
import {number,triple} from '../web/render/gpu/nodes.js'
import {awake,burning} from '../web/render/lit-windows.js'
import {HOME,SHOP,drapes,lampShare,twoPanes} from '../web/town/buildings/glass.js'
import {backWall,roomLights,stir,streetRoomKind,upstairsKind} from '../web/town/buildings/shopfronts/room.js'
import {valueOf} from './tsl-value.mjs'

const at=(name:string)=>property('float',name),yes=(name:string)=>at(name).greaterThan(.5)
const dressed=dressing({shop:yes('shop'),office:yes('office'),room:at('room'),glassID:at('glassID'),night:at('night'),trading:at('trading'),
  awake:vec2(at('homes'),at('offices'))})
const hung=drapes({at:vec2(at('x'),at('y')),half:float(.6),high:float(1.7),own:vec3(at('room'),at('glassID'),float(.3)),
  shop:yes('shop'),office:yes('office'),pixel:vec2(.002)})
function cells(kind:{shop:boolean;office?:boolean},night:number,trading=1,share=1){
  const all:{share:number;lit:number}[]=[]
  for(let room=.025;room<1;room+=.05)for(let glassID=.025;glassID<1;glassID+=.05)for(const x of [-.55,0,.3])for(const y of [.2,.9,1.6]){
    const given={office:false,...kind,room,glassID,x,y,night,trading,homes:share,offices:share}
    all.push({share:valueOf(hung.share,given)[0],lit:valueOf(dressed.lit,given)[0]})
  }
  return all
}

test('no shop window gets a curtain or a blind, open or closed',()=>{
  for(const night of [0,1])for(const trading of [1,closedLight])for(const office of [false,true])
    for(const c of cells({shop:true,office},night,trading))assert.equal(c.share,0)
})

test('homes and offices keep their curtains, blinds and lit rooms',()=>{
  for(const [office,threshold] of [[false,.69],[true,.84]] as const){
    const all=cells({shop:false,office},1)
    assert.ok(all.some(c=>c.share>.8)&&all.some(c=>c.share===0))
    const share=all.filter(c=>c.lit>0).length/all.length
    assert.ok(Math.abs(share-(1-threshold))<.06,`${share} of the rooms are lit`)
    for(const c of cells({shop:false,office},0))assert.equal(c.lit,0)
  }
})

test('a lamp indoors is lost at noon, shows under cloud and owns the night',()=>{
  const share=(up:number,cloud=0,lamps=HOME)=>valueOf(lampShare({sunDir:triple(0,up,0),cloud:number(cloud)},lamps))[0]
  assert.ok(share(.75)<.01)
  // On a grey noon, in summer or autumn, a home in four or five burns a lamp, and shops shine.
  for(const up of [.75,.41]){
    const dark=share(up,1),lit=Array.from({length:600},(_,i)=>valueOf(burning(at('chance'),at('dark'),at('share')),{chance:(i+.5)/600,dark,share:awake(12)[0]})[0]).filter(x=>x>.5).length/600
    assert.ok(lit>.15&&lit<.28&&share(up,1,SHOP)>.5,`${lit} of the homes`)
  }
  assert.ok(share(0)>.3&&share(0)<.6)
  assert.ok(share(-.2)>.99)
  assert.ok(share(.75,1,SHOP)>2.5*share(.75,1))
  let last=0
  for(let up=.8;up>-.3;up-=.02){const now=share(up);assert.ok(now>last);last=now}
})

test('two panes mirror a seventh of the light straight on and all of it along the wall',()=>{
  const mirror=(cos:number)=>valueOf(twoPanes(at('cos')),{cos})[0]
  assert.ok(mirror(1)>.13&&mirror(1)<.17)
  assert.ok(mirror(.5)>.2&&mirror(.5)<.32)
  assert.ok(mirror(0)>.99)
})

test('lamps go on one by one at dusk and out one by one after midnight',()=>{
  const lit=(night:number,share:number,office=false)=>cells({shop:false,office},night,1,share).filter(c=>c.lit>0).length
  const row=[.03,.15,.3,.45,1].map(night=>lit(night,1))
  assert.ok(row.every((n,i)=>!i||n>=row[i-1])&&row[0]<row[2]&&row[2]<row[4],String(row))
  assert.ok(lit(1,.1)<lit(1,.5)&&lit(1,.5)<lit(1,1))
  assert.equal(lit(.1,1,true),lit(1,1,true),'the lamps of an office burn all day')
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

test('people in a shop shift their weight and turn their heads, and all else stays in its place',()=>{
  const moved=stir(vec2(at('x'),at('y')),at('who'),at('own'),at('time'))
  const path=(x:number,y:number,who:number,own=.4)=>Array.from({length:400},(_,i)=>valueOf(moved,{x,y,who,own,time:3600+i/10}))
  const span=(list:readonly number[][])=>Math.max(...list.map(p=>p[0]))-Math.min(...list.map(p=>p[0]))
  // The pictures are 2.5 m wide, and a head is half way up or a little higher.
  for(const [who,head] of [[12,.5],[13,.62],[14,.62],[15,.62]]){
    const own=path(.75,head,who)
    assert.ok(span(own)*2.5>.08&&span(own)*2.5<.25,`${span(own)*2.5} m`)
    assert.equal(span(path(.75,.05,who)),0,'the feet stay')
    const steps=own.slice(1).map((p,i)=>Math.abs(p[0]-own[i][0])*2.5*10)
    assert.ok(Math.max(...steps)<.5,'nobody jumps')
    assert.ok(steps.filter(v=>v<.005).length>120,'and they keep still in between')
  }
  assert.ok(span(path(.24,.5,12))>.02,'both at the table move')
  assert.equal(span(path(.3,.6,14)),0,'the coats hang still')
  assert.equal(span(path(.48,.5,15)),0,'nobody turns under the scissors')
  const [left,right]=[path(.24,.5,12),path(.76,.5,12)]
  assert.ok(left.filter((p,i)=>Math.sign(p[0])!==Math.sign(right[i][0])).length>60,'each for themselves')
  const other=path(.75,.62,13,.7),one=path(.75,.62,13,.2)
  assert.ok(other.filter((p,i)=>Math.abs(p[0]-one[i][0])>.01).length>100,'and not as in the next window')
})
