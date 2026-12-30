import test from 'node:test'
import assert from 'node:assert/strict'
import {buildFigure,type Detail} from '../web/life/people/body/figure.js'
import {lookOf} from '../web/life/people/body/look.js'
import {float,vec3} from 'three/tsl'
import {valueOf} from './tsl-value.mjs'
import {develop} from '../web/render/film.js'
import {skinLight,skinTint} from '../web/life/people/flesh.js'
import {ink,UNIT,type Form} from '../web/life/people/body/clay.js'
import {shadeOf} from '../web/life/people/body/shade.js'
import {rooms} from '../web/life/people/skin.js'

const GRAIN=.075
/** Lowest and highest place along each axis of the corners that are named. */
const reach=({position}:Form,list:ArrayLike<number>)=>[0,1,2].flatMap(axis=>{
  let low=Infinity,high=-Infinity
  for(let i=0;i<list.length;i++){
    const v=position[list[i]*4+axis]/UNIT
    low=Math.min(low,v);high=Math.max(high,v)
  }
  return [low,high]
})

test('a body throws its shadow with a fifth of its triangles and is as large',()=>{
  for(const level of [0,1,2] as Detail[]){
    const most=Math.ceil(rooms[level].faces/5),counts:number[]=[]
    for(let i=0;i<40;i++){
      const form=buildFigure(lookOf(1000+i*37,i%2?'winter':'summer'),level),shade=shadeOf(form,GRAIN,most)
      counts.push(shade.length/3)
      assert.ok(shade.length<=most*3&&shade.length>90,`${shade.length/3}`)
      assert.ok(shade.every(v=>v<form.vertices))
      const a=reach(form,form.index),b=reach(form,shade)
      a.forEach((v,k)=>assert.ok(Math.abs(v-b[k])<GRAIN*2,`${level} ${i} ${k}: ${v} ${b[k]}`))
    }
    console.log(level,'most',most,'made',Math.min(...counts),Math.max(...counts))
  }
})

test('all twelve skin tones keep their hue and saturation under blue sky and warm lamps',()=>{
  const tones=new Set([34,14,44,50,184,219,88,109,28,2073,649,207].map(id=>lookOf(id,'summer').skin))
  assert.equal(tones.size,12)
  const srgb=(x:number)=>x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055
  // Light incident on a cheek in sun, open shade and under a lamp.
  const scenes=[
    [vec3(.55,.65,.79),.027,.7],
    [vec3(.56,.64,.76),.022,0],
    [vec3(.12,.106,.1),.001,.13],
  ] as const
  for(const deep of [false,true])for(const hex of tones){
    const base=ink(hex),pigment=vec3(...base).mul(skinTint(float(1)))
    const {sky,sheen,sun}=skinLight(float(1),pigment,deep)
    for(const [fill,reflection,key] of scenes){
      const light=pigment.mul(fill.mul(sky).add(key)).add(sheen.mul(reflection)).add(sun.mul(key*.017))
      const [r,g,b]=valueOf(develop(light)).map(srgb)
      const hue=60*(g-b)/(r-b),saturation=(r-b)/r
      const note=hex.toString(16)+' hue '+hue+' saturation '+saturation
      assert.ok(r>g&&g>b&&hue>10&&hue<25,note)
      assert.ok(saturation>(base[0]<.2?.38:.1),note)
    }
  }
})

test('skin lighting leaves the reflections of eyes and clothing alone',()=>{
  const {sky,sheen,sun}=skinLight(float(0),vec3(.055,.032,.02),true)
  assert.deepEqual(valueOf(sky),[1,1,1])
  assert.deepEqual(valueOf(sheen),[1])
  assert.deepEqual(valueOf(sun),[1])
})
