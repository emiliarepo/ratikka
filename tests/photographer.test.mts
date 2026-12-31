import test from 'node:test'
import assert from 'node:assert/strict'
import {float,vec3} from 'three/tsl'
import {aureole,brightOf,darkOf,metered,NOON,photo,sunVeil,veiled} from '../web/render/optics/photographer.js'
import {develop,filmOf} from '../web/render/film.js'
import {valueOf} from './tsl-value.mjs'

const colour=(node:Parameters<typeof valueOf>[0])=>valueOf(node) as number[],near=(a:number[],b:number[])=>a.every((v,i)=>Math.abs(v-b[i]!)<1e-6)
const at=<T,>(share:number,of:()=>T)=>{photo.value=share;try{return of()}finally{photo.value=0}}

test('dusk, winter, rain and a grey day get nothing of the camera of a noon',()=>{
  for(const c of [[.1,.2,.03],[.4,.7,1.5],[2,2,2]] as const)
    assert.ok(near(colour(veiled(vec3(...c),vec3(1,1,1))),[...c]))
  assert.equal(valueOf(metered(float(9),float(1),float(1)))[0],1)
})

test('the film of a noon deepens the shade of a street and leaves a crown in the shade its light and its green',()=>{
  const screen=(c:readonly [number,number,number],noon:number)=>valueOf(develop(vec3(...c),filmOf(1.7+NOON.contrast*noon,.09+NOON.meet*noon,.3+NOON.bend*noon,NOON.toe*noon)))
    .map(v=>255*(1.055*v**(1/2.4)-.055)) as [number,number,number]
  const light=([r,g,b]:number[])=>.2126*r!+.7152*g!+.0722*b!,strong=(c:number[])=>1-Math.min(...c)/Math.max(...c)
  // A crown in the shade, one in the sun and an orange one in autumn.
  for(const [leaf,least] of [[[.055,.075,.04],.82],[[.2,.29,.08],.97],[[.3,.17,.07],.93]] as const){
    const before=screen(leaf,0),after=screen(leaf,1)
    assert.ok(light(after)>least*light(before),`${before.map(Math.round)} becomes ${after.map(Math.round)}`)
    assert.ok(strong(after)>strong(before)-.02,`${leaf} pales`)
  }
  const [setts,sunny]=[.045,.6].map(l=>[0,1].map(noon=>light(screen([l,l,l],noon)))) as [number[],number[]]
  assert.ok(setts[1]!<.9*setts[0]!&&sunny[1]!>=sunny[0]!,`${setts} and ${sunny}`)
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
  assert.ok(below>1.4&&below<=1.6,`${below}`)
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
