import test from 'node:test'
import assert from 'node:assert/strict'
import {Route} from '../web/core/route.js'
import {createFullBeam} from '../web/scene/full-beam.js'
import type {Lamp} from '../web/render/optics/lamps.js'

const length=2000,step=10
const points=Array.from({length:length/step+1},(_,i)=>[0,0,-i*step] as [number,number,number])
const route=new Route('t-0',{length,points,speed:points.map(()=>40),stops:[{s:20,side:1},{s:length-20,side:1}]} as unknown as ConstructorParameters<typeof Route>[1])
/** Street lamps beside the track along the first 400 m, and one far off in the woods. */
const lamps=[...Array.from({length:14},(_,i):Lamp=>[6,8,-i*30,22,100,1,1,1]),[45,8,-900,22,100,1,1,1] as Lamp]
const city={active:new Map,places:(key:string)=>lamps.filter(([x,,z])=>Math.floor(x/192)+'_'+Math.floor(z/192)===key),square:[]}
const clear={weather:'clear'} as const
/** Drive on for some seconds at one place and see how much of the full beam burns. */
const after=(beam:ReturnType<typeof createFullBeam>,s:number,others:{pos:{x:number;z:number}}[]=[],sky:{weather:'clear'|'mist'|'snow'|'rain'}=clear)=>{
  let share=0
  for(let t=0;t<3;t+=1/60)share=beam.update(1/60,route,s,others,sky)
  return share
}

test('a driver takes the full beam in the woods and dips it in a lit street',()=>{
  const beam=createFullBeam(city)
  assert.equal(after(beam,150),0)
  assert.equal(after(beam,420),1)
  assert.equal(after(beam,850),1,'a lamp far beside the track lights nothing on it')
  assert.equal(after(beam,850,[],{weather:'rain'}),1)
})

test('a driver dips for a tram ahead, for a stop, in mist and in falling snow',()=>{
  const beam=createFullBeam(city)
  assert.equal(after(beam,900,[{pos:{x:3,z:-1050}}]),0)
  assert.equal(after(beam,900,[{pos:{x:3,z:-850}}]),1,'one that has passed')
  assert.equal(after(beam,900,[],{weather:'mist'}),0)
  assert.equal(after(beam,900,[],{weather:'snow'}),0)
  assert.equal(after(beam,length-80),0)
})

test('the full beam comes and goes softly',()=>{
  const beam=createFullBeam(city)
  after(beam,900)
  let last=1,most=0
  for(let t=0;t<2;t+=1/60){
    const share=beam.update(1/60,route,900,[{pos:{x:0,z:-1000}}],clear)
    most=Math.max(most,last-share)
    last=share
  }
  assert.ok(last===0&&most<.05,`${last} ${most}`)
})

test('one small lamp close to the track makes the driver dip once, not again and again',()=>{
  const small:Lamp=[4.5,8,-1000,10,100,1,1,1]
  const beam=createFullBeam({active:new Map,places:key=>key===Math.floor(small[0]/192)+'_'+Math.floor(small[2]/192)?[small]:[],square:[]})
  let last=1,changes=0
  for(let s=600;s<1200;s+=.2){
    const share=Math.round(beam.update(1/60,route,s,[],clear))
    if(share!==last)changes++
    last=share
  }
  assert.equal(changes,2)
})
