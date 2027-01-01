import test from 'node:test'
import assert from 'node:assert/strict'
import {float} from 'three/tsl'
import {closedFilm,closedMirror,openMirror,plainGrey,skyPoints,slabFilm} from '../web/render/rainlight/road-film.js'
import {random} from '../web/core/random.js'
import {valueOf} from './tsl-value.mjs'

const film=(given:Partial<Record<'polish'|'speck'|'patina'|'scatter'|'sunk'|'smooth'|'tar'|'iron'|'gutter',number>>={})=>{
  const at=(name:keyof typeof given,usual=0)=>float(given[name]??usual)
  return valueOf(closedFilm({polish:at('polish'),speck:at('speck',.5),patina:at('patina',.5),scatter:at('scatter',.5),sunk:at('sunk'),smooth:at('smooth'),tar:at('tar'),iron:at('iron'),gutter:at('gutter')}))[0]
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

test('a track bed is wet all over, with no hole in its film, and even between the wheels a road is not one plane',()=>{
  const slab=[...Array(41).keys()].map(i=>valueOf(slabFilm(float(i/40)))[0])
  assert(Math.min(...slab)>.8&&slab.every((v,i)=>!i||Math.abs(v-slab[i-1])<.02))
  assert(film({patina:.75,scatter:.7})>film({patina:.3,scatter:.4})+.25)
  assert(film({polish:.25})>film()+.5,'a path that some wheels took')
  assert(film({polish:.1})>film()+.1,'a path in a back street')
  assert(film({polish:.8,patina:.3,scatter:.3})<film({polish:.8,patina:.7,scatter:.7})*.5,'a path is broken up along its way')
})

test('the points of the sky are as bright on the mean at every distance, never wider than a stone, and none is left ten metres off',()=>{
  const noise=grit(),lot=random(9),places=Array.from({length:2500},()=>[lot()*400,lot()*400])
  const at=([x,y]:number[],pixel:number,long:number)=>valueOf(skyPoints((stones,aside,on)=>{
    const [n]=valueOf(stones),[a]=valueOf(aside),[o]=valueOf(on)
    return float(noise(x*n+a*256,(y+o)*n+a*256))
  },float(pixel),float(long)))[0]
  // Metres from the eye of somebody who stands there, a thousandth of a metre to a pixel at each.
  let last=Infinity
  for(const far of [.5,2,4,5,6,7,8,10,14]){
    const pixel=Math.hypot(far,1.7)*.0011,long=pixel*Math.hypot(far,1.7)/1.7,all=places.map(p=>at(p,pixel,long)),mean=all.reduce((a,b)=>a+b)/all.length
    const spread=(some:number[])=>Math.sqrt(some.reduce((a,b)=>a+(b-mean)**2,0)/some.length)
    assert(Math.abs(mean-1)<.12,`${far} m: ${mean}`)
    if(far<=5)assert(spread(all)>.35,`${far} m: no points, ${spread(all)}`)
    // From where they thin out they end little by little and not at a line.
    if(far>5&&far<=10)assert(spread(all)<=last&&last-spread(all)<.5,`${far} m: from ${last} to ${spread(all)}`)
    last=spread(all)
    if(far>=10)assert(spread(all)<1e-6,`${far} m: ${spread(all)}`)
    // A stone and a half on, across the view or along it, another one has the word. Of a flake as wide as a hand the same would still be there.
    if(far<=7)for(const step of [[.022,0],[0,Math.max(.022,long*1.5)]]){
      const alike=places.reduce((sum,[x,y],i)=>sum+(all[i]-mean)*(at([x+step[0],y+step[1]],pixel,long)-mean),0)/places.length/spread(all)**2
      assert(alike<.2,`${far} m: a flake, ${alike}`)
    }
  }
})

test('the far road mirrors the houses, wheel paths stay clearer, and only the road near the feet is a neutral grey',()=>{
  const edge=(metres:number)=>1-1.7/Math.hypot(1.7,metres),of=(rule:typeof openMirror,at:number)=>valueOf(rule(float(at)))[0]
  for(const metres of [1,3,6,12,20,40]){
    const open=of(openMirror,edge(metres)),closed=of(closedMirror,edge(metres))
    assert(closed>open&&closed<1,`${metres} m: ${closed} closed, ${open} open`)
  }
  assert(of(openMirror,edge(12))>.3,'the houses show in the road from 12 m on')
  assert(of(openMirror,0)<.02,'from above it is a dark road and no mirror')
  const down=(metres:number)=>1.7/Math.hypot(1.7,metres)
  assert(of(plainGrey,down(3))>.99&&of(plainGrey,down(20))<.01)
})
