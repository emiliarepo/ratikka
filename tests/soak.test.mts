import {test} from 'node:test'
import assert from 'node:assert/strict'
import {float,vec3} from 'three/tsl'
import {DULLEST,SOAKS,deepened,filmed,rainedOn} from '../web/render/soak.js'
import {underLamp} from '../web/render/gpu/lamplight.js'
import {valueOf} from './tsl-value.mjs'

const three=(node:Parameters<typeof valueOf>[0])=>valueOf(node) as number[]
const near=(a:number,b:number,by=.005)=>assert.ok(Math.abs(a-b)<by,`${a} is not ${b}`)

test('wet stone is darker, its colour deeper, and white hardly changes',()=>{
  const [r,g,b]=three(deepened(vec3(.4,.2,.1),1)),[white]=three(deepened(vec3(.95),1))
  near(r,.4*.565/(1-.4*.435));near(g,.2*.565/(1-.2*.435));near(b,.1*.565/(1-.1*.435))
  assert.ok(r/b>4&&white>.9)
  for(const c of three(deepened(vec3(.3),0)))near(c,.3)
})

test('every material takes in its own share of water, brick the most and enamel hardly any',()=>{
  const left=(amount:number)=>three(deepened(vec3(.3),amount))[0]/.3,{brick,concrete,granite,sheet,enamel}=SOAKS
  assert.ok(left(brick)<=left(concrete)&&left(concrete)<left(granite)&&left(granite)<left(sheet)&&left(sheet)<left(enamel)&&left(enamel)>.95)
})

test('rain wets what looks up and leaves the underside of a ledge dry',()=>{
  const [up,wall,below]=[vec3(0,1,0),vec3(1,0,0),vec3(0,-1,0)].map(n=>three(rainedOn(n))[0])
  assert.equal(up,1)
  assert.ok(wall>.2&&wall<.8)
  assert.equal(below,0)
})

test('on Ultra rain never makes a wall so smooth that it mirrors the open sky, and a smooth wall stays as it was',()=>{
  const rough=(dry:number,less:number,ultra:boolean)=>three(filmed(float(dry),float(less),ultra))[0]
  near(rough(.82,.1,true),.72);near(rough(.82,.54,true),DULLEST);near(rough(.3,.2,true),.3);near(rough(.82,.54,false),.28)
  // Twice wet is no smoother than once.
  near(three(filmed(filmed(float(.8),float(.36),true),float(.5),true))[0],DULLEST)
  // `environment` in `sky-light.ts` shows the surroundings in full from here on.
  assert.ok(DULLEST>=.42)
})

// Channel by channel, wet autumn grass took all the green out of an amber lamp and glowed scarlet.
test('grass below a sodium lamp is a dull yellow brown, and below a white one it keeps its colour',()=>{
  const grass=[.218,.106,.037] as const,lit=(lamp:readonly [number,number,number])=>three(underLamp(vec3(...grass).mul(vec3(...lamp)),vec3(...lamp)))
  const amber=[1,.54,.136] as const,[r,g,b]=lit(amber),plain=grass.map((c,i)=>c*amber[i])
  near(r/g,amber[0]/amber[1],.02)
  near(r+g+b,plain[0]+plain[1]+plain[2])
  const white=[.95,.8,.6] as const
  lit(white).forEach((c,i)=>near(c,grass[i]*white[i],.001))
})
