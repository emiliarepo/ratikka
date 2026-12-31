import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BLOCK,Band,Noise} from '../web/audio/engine/dsp.js'
import {Engine} from '../web/audio/engine/engine.js'
import {Beyond} from '../web/audio/engine/beyond.js'
import {Tram,machines} from '../web/audio/engine/tram.js'
import {Packer,ownTram} from '../web/audio/pack.js'
import type {Placed,SoundFrame} from '../web/audio/index.js'

// What public recordings of trams and streets have in common, and what ours once lacked. docs/sound.md has the numbers.
const RATE=48000,HZ=30
const level=(x:Float32Array,a=0,b=x.length/RATE)=>10*Math.log10(x.subarray(a*RATE,b*RATE).reduce((sum,v)=>sum+v*v,0)/((b-a)*RATE)+1e-14)
const octave=(x:Float32Array,hz:number)=>{const band=new Band(RATE,hz,1.41),twice=new Band(RATE,hz,1.41);return x.map(v=>twice.run(band.run(v)))}
function street(seconds:number,at:(t:number)=>Placed[],more:Partial<SoundFrame>={}){
  const engine=new Engine(RATE,true),packer=new Packer(10),out=new Float32Array(Math.floor(seconds*RATE/BLOCK)*BLOCK)
  for(let b=0,steps=0;b*BLOCK<out.length;b++){
    if(b*BLOCK/RATE>=steps/HZ){const t=steps++/HZ;engine.take(packer.pack({dt:1/HZ,time:t,view:'exterior',city:.6,...more,placed:at(t)}))}
    engine.render()
    out.set(engine.left,b*BLOCK)
  }
  return out
}
const car=(x:number,id=1):Placed=>({id,kind:'road',type:'car',x,y:-1.2,z:-6,gain:1,cut:2e4,speed:9,seed:3})
/** The front of one tram beside the ears, on rails that throw it up now and then. */
function rolls(speed:number,knock=0,indoor=false,part=0){
  const tram=new Tram(RATE,new Noise(7)),out=new Float32Array(3*RATE/BLOCK*BLOCK)
  Object.assign(tram.motion,{type:machines.indexOf('x54'),speed,indoor,power:.3})
  for(let b=0;b*BLOCK<out.length;b++){
    if(knock&&b===Math.floor(2*RATE/BLOCK))tram.impact(0,knock,0)
    tram.render()
    out.set(tram.parts[part],b*BLOCK)
  }
  return out
}
test('a dry street and a tram in it hum and do not hiss',()=>{
  const x=street(8,t=>[car(-32+t*8)]),front=rolls(9)
  for(const [name,y] of [['street',x],['tram',front]] as const){
    const low=level(octave(y,400),1),top=level(octave(y,8000),1)
    // Recordings: 15 to 33 dB.
    assert.ok(low-top>14,`${name} ${low-top}`)
  }
})
test('a city that nobody sees comes and goes, and says nothing where there is none',()=>{
  const beyond=new Beyond(RATE),left=new Float32Array(90*RATE),right=new Float32Array(BLOCK)
  for(let b=0;(b+1)*BLOCK<=left.length;b++){right.fill(0);beyond.run(left.subarray(b*BLOCK,(b+1)*BLOCK),right,.7)}
  const seconds=Array.from({length:88},(_,i)=>level(left,i+1,i+2)).sort((a,b)=>a-b)
  assert.ok(seconds[79]-seconds[8]>8,`${seconds[8]} ${seconds[79]}`)
  assert.ok(seconds[87]<-38,`${seconds[87]}`)
  const still=new Float32Array(BLOCK)
  for(let b=0;b<4000;b++)new Beyond(RATE).run(still,right,0)
  assert.ok(still.every(v=>!v))
})
test('steel cracks where a rail has a gap, and only there',()=>{
  const peak=(knock:number)=>{const x=octave(rolls(6,knock),6000).subarray(1.99*RATE,2.05*RATE);return 20*Math.log10(x.reduce((most,v)=>Math.max(most,Math.abs(v)),0))}
  assert.ok(peak(.035)>peak(0)+12,`${peak(.035)-peak(0)}`)
})
test('the note of the gears lies in the noise of the wheels and is no organ pipe',()=>{
  const x=street(4,()=>[0,1,2,3].map(part=>({id:part+1,kind:'tram',type:'x54',machine:0,part,seed:1,indoor:true,x:0,y:part===3?.9:-1.7,z:-1,gain:part===3?.95:.14,cut:part===3?7000:1500,speed:8,power:.3})),{view:'saloon',speed:8})
  // The octave in which the teeth meet, against the ones beside it.
  const at=(hz:number)=>level(octave(x,hz),2)
  assert.ok(at(424)<Math.max(at(212),at(848))+4,`${at(212)} ${at(424)} ${at(848)}`)
})
test('a car that has to leave its place among the sounds fades, and does not break off',()=>{
  const x=street(3,t=>t<2?[car(0)]:[],{city:0})
  const at=(a:number)=>level(x,a,a+.05)
  assert.ok(at(2.1)>at(1.9)-14,`${at(1.9)} ${at(2.1)}`)
  assert.ok(at(2.8)<at(1.9)-30,`${at(1.9)} ${at(2.8)}`)
})
test('in a car the lowest bass stays below the boom of the body, and an old one lets in the hiss of its rails',()=>{
  const ride=(type:'x54'|'x34')=>{
    const x=street(5,()=>ownTram({stock:type,view:'saloon',speed:12,traction:.2}),{view:'saloon',speed:12})
    const at=(hz:number)=>level(octave(x,hz),1)
    return {deep:at(125)-at(36),top:at(500)-at(5600)}
  }
  const fresh=ride('x54'),old=ride('x34')
  // Recordings: 10 to 19 dB, and a top that is 6 dB closer in the older car.
  assert.ok(fresh.deep>8&&old.deep>3,`${fresh.deep} ${old.deep}`)
  assert.ok(old.top<fresh.top-4,`${old.top} ${fresh.top}`)
})
test('grass, setts and the age of the rail are heard under a car',()=>{
  const at=(rough:number,ground:number)=>level(street(4,()=>ownTram({stock:'x34',view:'saloon',speed:11}).map(part=>part.part===3?part:{...part,rough,ground}),{view:'saloon',speed:11}),1)
  assert.ok(at(5,3)>at(-5,-3)+4,`${at(5,3)-at(-5,-3)}`)
})
test('a crossing is felt in a car, and a weld is heard over the rolling',()=>{
  const thud=(knock:number)=>{
    const x=octave(street(4,t=>ownTram({stock:'x34',view:'saloon',speed:9}).map(part=>part.part===0&&Math.abs(t-3)<.01?{...part,knocks:[knock,0]}:part),{view:'saloon',speed:9}),125)
    return level(x,3.02,3.22)-level(x,2,2.9)
  }
  const crossing=thud(.21),weld=thud(.035)
  assert.ok(crossing>5&&crossing<20,`${crossing}`)
  assert.ok(weld>2,`${weld}`)
  assert.ok(crossing>weld+3,`${crossing} ${weld}`)
})
