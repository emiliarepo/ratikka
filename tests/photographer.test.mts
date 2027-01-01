import test from 'node:test'
import assert from 'node:assert/strict'
import {float,vec3} from 'three/tsl'
import {aureole,brightOf,burntOf,comfortable,darkOf,metered,photo,shielded,sunVeil,veiled} from '../web/render/optics/photographer.js'
import {valueOf} from './tsl-value.mjs'

const colour=(node:Parameters<typeof valueOf>[0])=>valueOf(node) as number[],near=(a:number[],b:number[])=>a.every((v,i)=>Math.abs(v-b[i]!)<1e-6)
const at=<T,>(share:number,of:()=>T)=>{photo.value=share;try{return of()}finally{photo.value=0}}

test('dusk, winter, rain and a grey day get nothing of the camera of a noon',()=>{
  for(const c of [[.1,.2,.03],[.4,.7,1.5],[2,2,2]] as const)
    assert.ok(near(colour(veiled(vec3(...c),vec3(1,1,1))),[...c]))
  assert.equal(valueOf(metered(float(9),float(1),float(1)))[0],1)
})

const measured=(seen:number[],eye=1)=>{
  const mean=(of:typeof brightOf,times:number)=>float(seen.reduce((sum,l)=>sum+valueOf(of(float(l*times)))[0]!,0)/seen.length)
  return valueOf(metered(mean(brightOf,1),mean(darkOf,eye),float(eye)))[0]!
}
const view=(...parts:[number,number][])=>parts.flatMap(([light,places])=>Array<number>(places).fill(light))
test('the camera closes for white walls and for the sun, and opens in a street without either',()=>at(1,()=>{
  const street=view([.1,60],[.2,36]),walls=view([.2,70],[1,26]),sun=view([.2,60],[.6,20],[3,16])
  assert.ok(measured(street)>1.25,`${measured(street)}`)
  assert.ok(measured(walls)>.6&&measured(walls)<.85,`${measured(walls)}`)
  assert.ok(measured(sun)>=.5&&measured(sun)<.7,`${measured(sun)}`)
  // One place of 96 falls on the disc of the sun and off it again.
  const lit=view([.2,60],[.6,36]),disc=view([.2,60],[.6,35],[60,1])
  assert.ok(measured(disc)/measured(lit)>.8,`${measured(disc)/measured(lit)}`)
}))

test('under a bridge the camera opens for the dark road, and the small bright end may burn',()=>at(1,()=>{
  const opening:[number,number]=[.7,18],below=measured(view([.045,60],[.15,18],opening)),street=measured(view([.045,18],[.15,60],opening))
  assert.ok(below>1.2&&below<=1.4,`${below}`)
  assert.ok(street<1.1,`${street}`)
  // It drives out from below: no step on the way.
  let last=below
  for(let dark=60;dark>=0;dark-=6){const now=measured(view([.045,dark],[.3,78-dark],opening));assert.ok(now<=last+1e-6&&last-now<.75,`${dark}: ${last} to ${now}`);last=now}
}))

test('at noon the glow around the sun is short, and the sky beside it as it was far off',()=>{
  const glow=(degrees:number)=>valueOf(aureole(vec3(.13,.2,.33),vec3(2.4,2.8,3.1),float(1-Math.cos(degrees*Math.PI/180))))[1]!
  const [before,after]=[0,1].map(share=>at(share,()=>[0,8,15,60].map(glow))) as [number[],number[]]
  assert.ok(after[0]!>.9*before[0]!&&after[1]!<.4*before[1]!&&after[2]!<.4*before[2]!&&after[3]!>.7*before[3]!,`${before} becomes ${after}`)
  const veil=(r:number)=>valueOf(sunVeil(float(r)))[0]!
  assert.ok(at(1,()=>veil(.15))<.4*at(0,()=>veil(.15)))
})

test('stray light greys the black of a view into the sun and hardly that of a street',()=>at(1,()=>{
  const black=(all:number)=>valueOf(veiled(vec3(0,0,0),vec3(all,all,all)))[0]!
  assert.ok(black(3)>.03&&black(.25)<.004)
}))

test('a street that drowns is opened, a view that glares is closed, and what lies between stays',()=>{
  const by=(mean:number,closed=0,pale=0)=>valueOf(comfortable(float(mean),float(closed),float(pale)))[0]!
  // A narrow street in the rain, and a platform in the noon sun.
  assert.ok(by(.045,1)>2&&by(.045,1)<=2.2,`${by(.045,1)}`)
  assert.ok(by(.5)<.7&&by(.5)>=.65,`${by(.5)}`)
  for(const mean of [.13,.2,.29])for(const closed of [0,1])assert.equal(by(mean,closed),1)
  // The shaded side of a sunny street stays in the shade, and snow stays white.
  assert.ok(by(.03)<=1.3+1e-6)
  assert.equal(by(.4,1,1),1)
  // No step on the way out of a dark street.
  let last=by(.02,1)
  for(let mean=.02;mean<.6;mean*=1.1){const now=by(mean,1);assert.ok(now<=last+1e-6&&last/now<1.09,`${mean}: ${last} to ${now}`);last=now}
})

test('a square in the shade of a low sun is no black floor, and only there the eye opens further',()=>{
  const by=(mean:number,low:number,closed=0)=>valueOf(comfortable(float(mean),float(closed),float(0),float(0),float(low)))[0]!
  // What the eye made of the Senate Square at 21:54 in June, and of a street in its shade at noon.
  assert.ok(by(.103,1)>1.4&&by(.103,1)<=1.6&&by(.03,1)<=1.9+1e-6,`${by(.103,1)}`)
  assert.equal(by(.103,0),1)
  assert.equal(by(.18,1),1,'a sunlit evening stays as it was')
  let last=by(.103,0)
  for(let low=0;low<=1;low+=.05){const now=by(.103,low);assert.ok(now>=last-1e-6&&now/last<1.05);last=now}
})

test('the eye closes for a church that burns in a low sun, and hardly for the sun itself',()=>{
  /** `share` of the places show `white`, and the rest a street in the shade. */
  const by=(white:number,share:number)=>valueOf(shielded(burntOf(float(white)).mul(share).add(burntOf(float(.1)).mul(1-share))))[0]!
  assert.ok(by(3,.25)<.81&&by(3,.25)>=.8-1e-6)
  assert.equal(by(1,.25),1)
  assert.ok(by(50,1/96)>.85)
})

test('the eye opens for a dim hallway and leaves a white tunnel alone',()=>{
  const at=(mean:number,room:number)=>valueOf(comfortable(float(mean),float(0),float(0),float(room)))[0]!
  assert.ok(at(.11,1)>1.3&&at(.11,0)===1)
  assert.equal(at(.22,1),1)
  assert.ok(at(.35,1)<.8&&at(.35,0)>at(.35,1),'white walls keep their shape')
})
