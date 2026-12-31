import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createYearSound,type YearSound} from '../web/audio/year.js'

/** A sound card that remembers what every voice was asked for last, and how many voices there were. */
function card(){
  const levels=new Set<{value:number}>()
  let made=0
  const param=()=>{const p={value:0,peak:0,setTargetAtTime(v:number){p.value=v},setValueAtTime(){},linearRampToValueAtTime(v:number){p.peak=v},exponentialRampToValueAtTime(){}};levels.add(p);return p}
  const node=():unknown=>{
    made++
    const n:Record<string,unknown>={gain:param(),pan:param(),frequency:param(),Q:param(),threshold:param(),ratio:param(),start(){},stop(){},disconnect(){},connect:(to:unknown)=>to}
    return n
  }
  const context={sampleRate:100,currentTime:0,destination:{},createGain:node,createBiquadFilter:node,createStereoPanner:node,createOscillator:node,createBufferSource:node,createDynamicsCompressor:node,
    createBuffer:(_:number,length:number)=>({duration:1,getChannelData:()=>new Float32Array(length)})}
  return {context,get made(){return made},sum:()=>[...levels].reduce((s,{value})=>s+(value<1?Math.abs(value):0),0)}
}
const still:YearSound={rain:0,snow:0,wind:.3,birds:0,trams:[],volume:1}
function heard(frame:Partial<YearSound>){
  const c=card(),sound=createYearSound(c.context as unknown as AudioContext),before=c.made
  for(let i=0;i<120;i++){c.context.currentTime+=1/30;sound.frame({...still,...frame})}
  return {sum:c.sum(),voices:c.made-before}
}
test('snow swallows the street, rain and a tram fill it, and birds sing one after the other',()=>{
  const plain=heard({})
  assert.equal(plain.voices,0)
  assert.ok(heard({snow:1}).sum<plain.sum)
  const shower=heard({rain:.65}).sum-plain.sum,drizzle=heard({rain:.3}).sum-plain.sum
  assert.ok(shower>.04&&shower<.12,`a shower stays below a tram: ${shower}`)
  assert.ok(drizzle<shower/4,'and swells from nothing')
  assert.ok(heard({trams:[{near:1,fast:1,pan:.4}]}).sum>plain.sum+.3)
  assert.ok(heard({trams:[{near:1,fast:0,pan:0}]}).sum<plain.sum+.05,'a tram at the stop is quiet')
  const birds=heard({birds:1}).voices
  assert.ok(birds>30&&birds<260,`${birds} voices`)
})
