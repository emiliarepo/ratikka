import assert from 'node:assert/strict'
import {Band} from '../web/audio/engine/dsp.js'
import {Engine} from '../web/audio/engine/engine.js'
import {Packer,ownTram} from '../web/audio/pack.js'
import type {Placed} from '../web/audio/index.js'
import test from 'node:test'
import {createRattles} from '../web/life/answers/rattle.js'
import type {Passer} from '../web/render/stir/air.js'

type Site=Parameters<ReturnType<typeof createRattles>['update']>[3] extends Iterable<infer S>?S:never
const site=(kind:string,x:number,z:number)=>({kind,x,y:0,z,tx:1,tz:0,seed:1}) as Site
const eye={x:0,y:1.6,z:6}
const passer=(x:number,bulk:number,speed:number):Passer=>({x,z:0,tx:1,tz:0,half:14,wide:1.2,speed,bulk,nose:true,tail:true})
/** The sounds while `n` vehicles pass, one every twenty seconds. */
function heard(hz:number,n:number,{bulk=1,speed=11,kinds=['board','bike','table','grit','bin'],z=4}={}){
  let state=7
  const out:{type:string;at:number;strong:number}[]=[],all=kinds.map((kind,i)=>site(kind,i*1.5-3,z))
  let now=0
  const rattles=createRattles((type,_at,strong)=>{out.push({type,at:now,strong})},()=>(state=state*16807%2147483647)/2147483647)
  for(let i=0;i<n*20*hz;i++){
    now=i/hz
    rattles.update(1/hz,eye,[passer(-70+speed*(now%20),bulk,speed)],all)
  }
  return out
}
test('things rattle seldom, quietly and one at a time, and the same at 15 and 60 steps a second',()=>{
  const slow=heard(15,60),fast=heard(60,60)
  assert.deepEqual(slow.map(s=>s.type),fast.map(s=>s.type))
  assert.ok(slow.length>15&&slow.length<=60,String(slow.length))
  for(const [i,{at,strong}] of slow.entries()){
    assert.ok(strong<=1)
    if(i)assert.ok(at-slow[i-1]!.at>=14)
  }
  // The bell of a bicycle is the rarest.
  assert.ok(slow.filter(s=>s.type==='bell').length<slow.length/3)
})
test('cars, trams at walking pace and trams far away shake nothing loose',()=>{
  assert.equal(heard(15,30,{bulk:.34}).length,0)
  assert.equal(heard(15,30,{speed:1.2}).length,0)
  assert.equal(heard(15,30,{z:12}).length,0)
})

// They were first made some forty decibels too soft, and nobody would ever have heard them.
test('a rattling sign, a bell and glasses are heard beside the tram that shakes them, and not over it',()=>{
  const RATE=48000,AT=2
  const hear=(thing?:Placed)=>{
    const engine=new Engine(RATE,false),packer=new Packer(16),n=Math.floor(3.4*RATE/128),out=new Float32Array(n*128)
    let steps=0
    for(let b=0;b<n;b++){
      if(b*128/RATE>=steps/30){
        const t=steps++/30,tram=ownTram({stock:'x54',view:'exterior',distance:4,speed:9,traction:.2,dt:1/30}).map((part,i)=>({...part,id:100+i,x:-16+9*t-6*(i%3),z:-4.5}))
        engine.take(packer.pack({dt:1/30,time:t,view:'walk',placed:thing&&t>=AT?[...tram,thing]:tram}))
      }
      engine.render()
      out.set(engine.left,b*128)
    }
    return out
  }
  const quiet=hear()
  for(const [type,hz] of [['sign',1900],['bell',2180],['glass',3200]] as const){
    const all=hear({id:1,kind:'thing',type,x:1.6,y:-.9,z:-1.8,gain:.8,cut:2e4}),part=RATE/20,alone=new Band(RATE,hz,5),street=new Band(RATE,hz,5)
    let most=-99,a=0,b=0
    for(let i=0;i<all.length;i++){
      a+=alone.run(all[i]!-quiet[i]!)**2
      b+=street.run(quiet[i]!)**2
      if((i+1)%part)continue
      if(i>AT*RATE)most=Math.max(most,10*Math.log10(a/b))
      a=b=0
    }
    assert.ok(most>-3&&most<12,`${type} ${most.toFixed(1)} dB`)
  }
})
