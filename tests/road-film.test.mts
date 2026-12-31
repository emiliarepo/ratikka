import test from 'node:test'
import assert from 'node:assert/strict'
import {float} from 'three/tsl'
import {POINTS,closedFilm,skyPoints} from '../web/render/rainlight/road-film.js'
import {random} from '../web/core/random.js'
import {valueOf} from './tsl-value.mjs'

const film=(given:Partial<Record<'polish'|'speck'|'patina'|'sunk'|'smooth'|'tar'|'iron'|'gutter',number>>={})=>{
  const at=(name:keyof typeof given,usual=0)=>float(given[name]??usual)
  return valueOf(closedFilm({polish:at('polish'),speck:at('speck',.5),patina:at('patina',.5),sunk:at('sunk'),smooth:at('smooth'),tar:at('tar'),iron:at('iron'),gutter:at('gutter')}))[0]
}
/** The grit of the game between its points: 256 by 256 even values. */
const grit=()=>{
  const lot=random(5),held=Float32Array.from({length:65536},lot),at=(x:number,y:number)=>held[(y&255)*256+(x&255)]
  return (x:number,y:number)=>{
    const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
    return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v
  }
}

test('rain closes over wheel paths, sunken patches, tar and the gutter, and leaves the crown open',()=>{
  const crown=film()
  assert(crown<.1,`the crown is closed by ${crown}`)
  for(const [name,given] of Object.entries({wheels:{polish:.8},sunk:{sunk:.01},tar:{tar:1},gutter:{gutter:1},iron:{iron:1}}))assert(film(given)>crown+.5,`${name}: ${film(given)}`)
  assert(film({smooth:1})>crown+.3,'a new patch has fewer open stones')
  assert(film({polish:.8,sunk:-.004})<film({polish:.8})*.6,'a patch that stands out sheds its water')
  assert.equal(film({tar:1,sunk:-.004}),1)
  for(const polish of [0,.3,1])for(const speck of [0,1])for(const patina of [0,1]){const share=film({polish,speck,patina,gutter:1,smooth:1,sunk:.02});assert(share>=0&&share<=1)}
})

test('the points of the sky cover as much of the road at every distance, and none is left to sparkle far off',()=>{
  const noise=grit(),lot=random(9),places=Array.from({length:6000},()=>[lot()*400,lot()*400])
  for(const footprint of [.0005,.002,.005,.012,.03,.06,.1]){
    const all=places.map(([x,y])=>valueOf(skyPoints(stones=>float(noise(x*stones,y*stones)),float(footprint)))[0]),mean=all.reduce((a,b)=>a+b)/all.length
    assert(Math.abs(mean/POINTS-1)<.12,`${footprint} m a pixel: ${mean}`)
    const spread=Math.sqrt(all.reduce((a,b)=>a+(b-mean)**2,0)/all.length)
    if(footprint<=.005)assert(spread>.12,`${footprint} m a pixel: no points, ${spread}`)
    if(footprint>=.1)assert(spread<1e-6,`${footprint} m a pixel: ${spread}`)
  }
})
