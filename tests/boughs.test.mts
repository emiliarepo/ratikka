import assert from 'node:assert/strict'
import test from 'node:test'
import {createBoughs} from '../web/life/answers/boughs.js'
import {Engine} from '../web/audio/engine/engine.js'
import {Packer} from '../web/audio/pack.js'
import type {Passer} from '../web/render/stir/air.js'

type Tiles=Parameters<ReturnType<typeof createBoughs>['update']>[4]
const row=(plants:[x:number,far:number][])=>[{x:-96,z:-96,plants:plants.map(([x,z],i)=>[x,0,z,11,'linden',77+i])}] as unknown as Tiles
/** Three lindens beside a street that runs east, some metres from the middle of the track. */
const trees=(far:number)=>row([[-9,far],[0,far],[9,far]]),eye={x:0,z:8}
const seeded=()=>{let state=7;return ()=>(state=state*16807%2147483647)/2147483647}
/** What falls while trams come by, one a minute, long after the last curtain. */
function pass({hz=60,times=1,wet=1,snow=0,falls=0,bulk=1,speed=11,far=4}={}){
  const all:{round:number;kind:string;when:number;now:number;y:number;life:number}[]=[],tiles=trees(far)
  let round=0,now=0
  const boughs=createBoughs((kind,when,_x,y,_z,_vx,_vy,_vz,life)=>{all.push({round,kind,when,now,y,life})},seeded())
  for(let i=0;i<1600;i++)boughs.update(now+=.25,.25,eye,[],tiles,wet,snow,0)
  for(;round<times;round++)for(let i=0;i<60*hz;i++){
    now+=1/hz
    const x=-60+speed*i/hz,passers:Passer[]=[0,1,2].map(k=>({x:x-9.2*k,z:0,tx:1,tz:0,half:4.6,wide:1.2,speed,bulk,nose:!k,tail:k===2}))
    boughs.update(now,1/hz,eye,x<80?passers:[],tiles,wet,snow,falls)
  }
  return all
}

test('rain comes down from the boughs beside a tram, as much at 15 as at 60 steps a second',()=>{
  const slow=pass({hz:15}),fast=pass()
  assert.ok(fast.length>700&&fast.length<1900,`${fast.length} drops from three trees`)
  assert.ok(Math.abs(slow.length/fast.length-1)<.05,`${slow.length} and ${fast.length}`)
  for(const {kind,when,now,y,life} of fast){
    assert.equal(kind,'drop')
    assert.ok(y>=4.4&&y<10,`from ${y} m`)
    assert.ok(when>=now&&when<now+2,'after the tram has come')
    // It lands on the street, and not above it or far below.
    const fell=9*(life-(1-Math.exp(-9.8*life/9))*9/9.8)
    assert.ok(Math.abs(fell-y)<.25,`${fell} m of ${y}`)
  }
})
test('the next trams find nothing, and only long after more rain there is something again',()=>{
  const rounds=(falls:number)=>[...new Set(pass({times:24,hz:15,falls}).map(d=>d.round))]
  assert.deepEqual(rounds(0),[0])
  const wet=rounds(1)
  assert.ok(wet.length===2&&wet[1]!-wet[0]!>=13,`${wet}`)
})
test('a ride of forty minutes below wet trees meets a curtain two or three times',()=>{
  let now=0
  const at:number[]=[],avenue=row(Array.from({length:24},(_,i)=>[i*8-90,4]))
  for(const boughs=createBoughs((_kind,when)=>{at.push(when)},seeded());now<2400;){
    now+=1/15
    const x=now*11%180-90
    boughs.update(now,1/15,{x,z:0},[{x,z:0,tx:1,tz:0,half:14,wide:1.2,speed:11,bulk:1,nose:true,tail:true}],avenue,1,0,1)
  }
  at.sort((a,b)=>a-b)
  const curtains=at.filter((t,i)=>!i||t-at[i-1]!>60)
  assert.ok(curtains.length>=2&&curtains.length<=3,`${curtains.length} curtains`)
  const first=at.filter(t=>t<curtains[0]!+20)
  assert.ok(first.length>300&&first.at(-1)!-first[0]!<9,`${first.length} drops`)
})
test('fresh snow falls in pieces with its powder, and what is dry, far or passed by a car lets nothing go',()=>{
  assert.deepEqual([...new Set(pass({wet:0,snow:1}).map(d=>d.kind))].sort(),['crust','flour'])
  for(const none of [{wet:.2},{bulk:.34},{speed:2},{far:14}])assert.equal(pass(none).length,0)
})
test('whoever rides in the tram hears the drops on its roof for a moment, and nobody else does',()=>{
  const heard=(z:number,snow=0)=>{
    let now=0,most=0,last=0
    const boughs=createBoughs(()=>{},seeded()),tiles=trees(4)
    for(let i=0;i<1600;i++)boughs.update(now+=.25,.25,eye,[],tiles,1,snow,0)
    for(let i=0;i<12*30;i++){
      const x=-40+11*i/30
      boughs.update(now+=1/30,1/30,{x,z},[{x,z:0,tx:1,tz:0,half:14,wide:1.2,speed:11,bulk:1,nose:true,tail:true}],tiles,1,snow,0)
      most=Math.max(most,last=boughs.patter)
    }
    return [most,last] as const
  }
  const [most,last]=heard(0)
  assert.ok(most>.4&&last<.02,`${most} and ${last}`)
  assert.equal(heard(5)[0],0)
  assert.equal(heard(0,1)[0],0)
})
test('drops from a tree sound on the roof inside a tram, less than a downpour, and not outside',()=>{
  const level=(view:'saloon'|'exterior',more:object)=>{
    const engine=new Engine(48000,false),packer=new Packer(16)
    let sum=0,steps=0
    for(let b=0;b<750;b++){
      if(b*128/48000>=steps/30)engine.take(packer.pack({dt:1/30,time:steps++/30,view,speed:0,placed:[],...more}))
      engine.render()
      if(b>375)for(const v of engine.left)sum+=v*v
    }
    return 10*Math.log10(sum/48000+1e-14)
  }
  const dry=level('saloon',{}),tree=level('saloon',{patter:.6}),rain=level('saloon',{weather:'rain',fall:1})
  assert.ok(tree>dry+3&&tree<rain,`${dry} dry, ${tree} below the tree, ${rain} in the rain`)
  assert.ok(Math.abs(level('exterior',{patter:.6})-level('exterior',{}))<.5)
})
