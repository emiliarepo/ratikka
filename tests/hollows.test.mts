import test from 'node:test'
import assert from 'node:assert/strict'
import {vec2} from 'three/tsl'
import {grit} from '../web/render/grit.js'
import {levels,startGraphics} from '../web/render/levels.js'
import {SUNKEN,hollowAt,hollowNear} from '../web/render/hollows.js'
import {valueOf} from './tsl-value.mjs'

const data=grit.image.data as Uint8Array
const noise=(x:number,z:number)=>{
  const u=x*SUNKEN-.5,v=z*SUNKEN-.5,i=Math.floor(u),k=Math.floor(v),f=u-i,g=v-k,at=(a:number,b:number)=>data[((b&255)*256+(a&255))*4]/255
  return (at(i,k)*(1-f)+at(i+1,k)*f)*(1-g)+(at(i,k+1)*(1-f)+at(i+1,k+1)*f)*g
}
/** The share of the edge of all pools in a square of 120 m that runs on for 2 m along a side of the map, within 5 cm. */
const ruled=(asked:(x:number,z:number)=>readonly [number,number])=>{
  const cell=.1,n=1200,deep=new Uint8Array(n*n)
  for(let k=0;k<n;k++)for(let i=0;i<n;i++)deep[k*n+i]=+(noise(...asked(640+i*cell,-2020+k*cell))>.7)
  let straight=0,all=0
  for(const [on,over] of [[n,1],[1,n]])for(let k=0;k<n-1;k++){
    let run=0
    for(let i=0;i<n;i++){
      const at=i*on+k*over,edge=deep[at]!==deep[at+over]
      if(edge)run++
      if(!edge||i===n-1){all+=run;if(run>=20)straight+=run;run=0}
    }
  }
  return straight/all
}

test('no pool has an edge as of a ruler on Ultra, and whoever steps into one asks at the same place as its picture',()=>{
  startGraphics(levels.length-1)
  const before=ruled((x,z)=>[x,z]),after=ruled(hollowNear)
  assert(before>.03,`the plain noise: ${before}`)
  assert(after<before/10,`${before} to ${after}`)
  for(const [x,z] of [[700,-1962],[-3330,-7892],[12.5,3.25]]){
    const drawn=valueOf(hollowAt(vec2(x,z))),near=hollowNear(x,z)
    assert(Math.hypot(drawn[0]-near[0],drawn[1]-near[1])<1e-6)
    assert(Math.hypot(near[0]-x,near[1]-z)<1.2)
  }
})
test('all lighter steps keep the hollows that they had',()=>{
  startGraphics(levels.length-2)
  assert.deepEqual(hollowNear(700,-1962),[700,-1962])
})
