import test from 'node:test'
import assert from 'node:assert/strict'
import {AtlasReader,CompactWays} from '../web/ui/map/compact.js'

class Path{
  readonly steps:string[]=[]
  moveTo(x:number,z:number){this.steps.push('m'+x+','+z)}
  lineTo(x:number,z:number){this.steps.push('l'+x+','+z)}
  closePath(){this.steps.push('z')}
}
Object.assign(globalThis,{Path2D:Path})
const {GAPS,squares}=await import('../web/ui/map/light.js')

test('the map of a phone keeps its shapes packed, in squares that know their extent',()=>{
  const ways=new CompactWays(),reader=new AtlasReader(ways,GAPS),none='[]'
  const text=`{"version":1,"steps":1,"bounds":[0,0,2000,2000],"sea":[[[0,0],[90,0],[0,90]]],"layers":{
    "main":[[0,[[10,10],[700,0]],null],[0,[[600,20],[0,50]],null]],"street":${none},"bridge":${none},"rail":${none},"water":${none},"green":${none},
    "buildings":[[0,[[20,20],[30,0],[0,30]],null]]}}`
  reader.feed(new TextEncoder().encode(text))
  assert.deepEqual(reader.finish(),[0,0,2000,2000])
  let scale=1
  const {groups,water}=squares(ways,()=>scale)
  assert.deepEqual((water as unknown as Path).steps,['m0,0','l90,0','l90,90','z'])
  assert.deepEqual(Object.keys(groups).sort(),['buildings','main'])
  // Long streets reach out of the square they begin in.
  assert.deepEqual(groups.main.map(({l,t,r,b})=>[l,t,r,b]),[[10,10,710,10],[600,20,600,70]])
  const draw=()=>{const c=new Path(),{path}=groups.buildings[0];if(typeof path==='function')path(c as unknown as CanvasRenderingContext2D);return c.steps}
  assert.deepEqual(draw(),['m20,20','l50,20','l50,50'])
  scale=.01
  assert.deepEqual(draw(),['m20,20','l50,50'],'far out, points that fall together are left out')
})
