import test from 'node:test'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {float,property,vec2,vec3} from 'three/tsl'
import {repeated} from '../web/town/buildings/facade.js'
import {algae,ashlar,covered,cut,groove,skywards} from '../web/town/buildings/masonry.js'
import {houseNumber} from '../web/town/buildings/residential/numbers.js'
import {valueOf} from './tsl-value.mjs'

const at=(name:string)=>property('float',name)
const mean=(of:(t:number)=>number,over:number,steps=400)=>Array.from({length:steps},(_,i)=>of((i+.5)/steps*over)).reduce((a,b)=>a+b)/steps

test('a row of windows keeps its share of the wall at any distance',()=>{
  const seen=repeated(at('t'),at('w'),float(.3),float(.4))
  for(const w of [.01,.1,.4,.9,2.3])assert.ok(Math.abs(mean(t=>valueOf(seen,{t:t+3,w})[0],1)-.4)<.01,`pixel ${w}`)
  assert.equal(valueOf(seen,{t:5.5,w:.05})[0].toFixed(3),'1.000')
  assert.equal(valueOf(seen,{t:5.1,w:.05})[0].toFixed(3),'0.000')
  // Wider than the bays, a pixel sees almost the same tone wherever it falls.
  const far=Array.from({length:20},(_,i)=>valueOf(seen,{t:i/20,w:2.3})[0])
  assert.ok(Math.max(...far)-Math.min(...far)<.1)
})

test('a joint has two leaning flanks and the same mean shade from afar',()=>{
  const joint=cut(at('d'),.005,at('pixel'))
  const lean=(d:number)=>valueOf(joint.lean,{d,pixel:.0005})[0],shade=(pixel:number)=>mean(t=>valueOf(joint.shade,{d:t-.2,pixel})[0],.4,4000)
  assert.ok(lean(.006)<-.8&&lean(-.006)>.8,'each flank faces the middle of the joint')
  assert.equal(Math.abs(lean(.05)),0)
  for(const pixel of [.002,.01,.04])assert.ok(shade(pixel)/shade(.0005)>.6&&shade(pixel)/shade(.0005)<1.5,`pixel ${pixel}`)
})

test('courses of stone break their upright joints and lean towards the light',()=>{
  const wall=ashlar(vec2(at('x'),at('y')),vec2(1,.5),.005,vec2(.001))
  const shade=(x:number,y:number)=>valueOf(wall.shade,{x,y})[0]
  assert.ok(shade(2,.25)>.9&&shade(2,.75)<.1&&shade(2.5,.75)>.9&&shade(2.3,.5)>.9&&shade(2.3,.25)<.1)
  const sky=(y:number)=>valueOf(skywards(vec2(0,at('y'))),{y})[0]
  assert.ok(sky(.4)>1&&sky(-.4)<1&&sky(0)===1)
})

test('a house shows the number at the end of its address, or none',()=>{
  assert.deepEqual(['Mannerheimintie 17','Töölönkatu 30a','Mechelininkatu 1 B','Linnanmäki','Tie 7 talo','',undefined].map(houseNumber),['17','30a','1b',undefined,undefined,undefined,undefined])
})

test('algae grow a hand\'s breadth above the wet ground on the north side, and nowhere higher on the wall',()=>{
  const grown=(foot:number,north=1)=>valueOf(algae(vec3(0,0,-north),float(foot),float(12-foot)))[0]
  assert.ok(grown(.05)>.9)
  assert.equal(grown(.05,-1),0)
  for(const foot of [.3,1,2,5,9])assert.ok(grown(foot)<.01,`${grown(foot)} at ${foot} m`)
})

test('a joint ends at whatever is set into the wall, and goes on beside it',()=>{
  // The middle of a joint in full sun, which lies on the left of a window.
  const {open,dark,lean}=groove(at('d'),.017,.03,float(1),float(.001)),joint={sun:float(1).sub(dark),tone:vec3(float(1).sub(open.mul(.2))),lean:vec2(0,lean)}
  const left=covered(joint,at('set')),seen=(d:number,set:number)=>[valueOf(left.sun,{d,set})[0],...valueOf(left.tone,{d,set}),...valueOf(left.lean,{d,set}).map(Math.abs)]
  const stone=seen(0,0)
  assert.ok(stone[0]<.2&&stone[1]<.9,stone.join())
  assert.ok(Math.max(...Array.from({length:40},(_,i)=>seen(i/1000,0).at(-1)!))>.3)
  for(const d of [-.016,0,.01,.016])assert.deepEqual(seen(d,1),[1,1,1,1,0,0],`on the glass, ${d} m from the middle`)
})

test('the front keeps every joint in the layer that openings and fittings cover',()=>{
  const source=readFileSync(new URL('../src/town/buildings/facade.ts',import.meta.url),'utf8').split('\n')
  let grooves=0
  for(const [i,row] of source.entries()){
    const names=[...row.matchAll(/(\w+)=groove\(/g)].map(([,name])=>name)
    if(!names.length)continue
    grooves+=names.length
    const uses=new RegExp(`\\b(${names.join('|')})\\.(dark|lean)\\b`)
    for(const use of source.slice(i,i+9))if(uses.test(use))assert.match(use,/^\s*joints\?\./,'a joint straight on the wall runs across the windows')
  }
  // The two last ones lie between the tiles of a blind gable.
  assert.equal(grooves,8)
  // Glass with its frame, valves, cellar windows, shop boards, balconies, grilles, pipes and ledges.
  for(const what of ['max(inner,outer)','plate.mul(shown)','round','board','width.mul(','parapet','trim.mul(visible)','radius,aa.x).mul(visible)','face'])
    assert.ok(source.some(row=>row.includes('joints?.cover(')&&row.includes(what)),what)
})
