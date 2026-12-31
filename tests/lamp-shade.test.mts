import test from 'node:test'
import assert from 'node:assert/strict'
import {vec3} from 'three/tsl'
import {boxShade,share,type Post} from '../web/render/optics/lamp-shade.js'
import {valueOf} from './tsl-value.mjs'

type Three=readonly [number,number,number]
const post=(x:number,z=0):Post=>[x,8,z,30,1,1,1,-1]
const slots=(n=8)=>Array.from({length:n},()=>({x:0,y:0,z:0,taken:false}))

test('the nearest street lamps throw shadows, and none of these springs up or away on a walk',()=>{
  const row=Array.from({length:40},(_,k)=>post(k*14,k%2*9)),own=slots(),seen=new Map<string,number>()
  let before=new Map<string,number>()
  for(let x=0;x<300;x+=.25){
    const given=share(row,{x,y:2,z:4},own),now=new Map(given.map(({post,much})=>[post.join(),much]))
    assert.ok(given.length<=8&&new Set(given.map(({slot})=>slot)).size===given.length,'each has a slot of its own')
    for(const key of new Set([...before.keys(),...now.keys()])){
      const step=Math.abs((now.get(key)??0)-(before.get(key)??0))
      if(x)assert.ok(step<.06,`${step} at once after ${x} m`)
    }
    for(const {post:[px,,pz],slot,much} of given){
      assert.ok(slot.x===px&&slot.z===pz)
      if(Math.hypot(px-x,pz-4)<18)assert.equal(much,1,'a lamp close by throws its whole shadow')
      const key=px+' '+pz,at=own.indexOf(slot)
      if(seen.has(key)&&before.has(post(px,pz).join()))assert.equal(seen.get(key),at,'a lamp keeps its map')
      seen.set(key,at)
    }
    before=now
  }
})

test('a lamp that sways in the wind keeps its slot, and its map stays where it was drawn',()=>{
  const own=slots()
  share([post(5)],{x:0,y:2,z:0},own)
  const [{slot,fresh}]=share([post(5.4)],{x:0,y:2,z:0},own)
  assert.deepEqual([fresh,slot.x],[false,5])
})

test('a person throws a long shadow away from the lamp, sharp at the feet and soft at the head',()=>{
  const r:Three=[.17,.83,.17],lamp:Three=[-10,8,0]
  /** How dark the ground is, so many metres behind somebody at 0, 0. */
  const dark=(x:number,z=0)=>{
    const o:Three=[x,-.85,z],to:Three=[lamp[0]-x,lamp[1],lamp[2]-z]
    return valueOf(boxShade(vec3(...o),vec3(...to),vec3(...r)))[0]
  }
  assert.ok(dark(.6)>.9,`${dark(.6)} at the feet`)
  assert.ok(dark(1.6)>.3,`${dark(1.6)} further out`)
  assert.equal(dark(3.4),0,'the light passes over the head')
  assert.equal(dark(-1),0,'and lies on the side of the lamp')
  assert.equal(dark(1.6,.9),0,'and beside it')
  // How wide the edge beside the shadow is, in steps of half a centimetre.
  const edge=(x:number)=>Array.from({length:120},(_,k)=>dark(x,k*.005)).filter(v=>v>.02&&v<.98).length
  assert.ok(edge(2.2)>edge(.5)*1.4,`${edge(.5)} and ${edge(2.2)}: it gets softer`)
  assert.equal(valueOf(boxShade(vec3(.17,.2,0),vec3(-10.17,6.95,0),vec3(...r)))[0],0,'a coat does not lie in its own shadow')
})
