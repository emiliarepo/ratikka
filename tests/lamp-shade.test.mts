import test from 'node:test'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {float,vec3,vec4} from 'three/tsl'
import {Lamplight,WINDOW} from '../web/render/gpu/lamplight.js'
import {FROM_STREET,saloonLight} from '../web/scene/saloon-light.js'
import type {Lamp} from '../web/render/optics/lamps.js'
import {boxShade} from '../web/render/gpu/box-shade.js'
import {shadesSeen,share,type Post} from '../web/render/optics/lamp-shade.js'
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

test('only whoever rides through a wet street goes without these shadows, and they fade with the water',()=>{
  assert.deepEqual([shadesSeen(1,true),shadesSeen(0,true),shadesSeen(1,false),shadesSeen(0,false)],[0,1,1,1])
  let before=1
  for(let film=0;film<=1;film+=.01){
    const now=shadesSeen(film,true)
    assert.ok(now<=before&&before-now<.05,`${before-now} at once`)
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
  const edge=(x:number)=>Array.from({length:240},(_,k)=>dark(x,k*.005)).filter(v=>v>.02&&v<.98).length
  assert.ok(edge(1.8)>edge(.5)*1.4,`${edge(.5)} and ${edge(1.8)}: it gets softer`)
  assert.equal(valueOf(boxShade(vec3(.17,.2,0),vec3(-10.17,6.95,0),vec3(...r)))[0],0,'a coat does not lie in its own shadow')
})

test('the edge of a shadow is soft by the metres between a tram and the place, and never paper',()=>{
  const r:Three=[1.2,1.55,13],edge=(x:number)=>{
    // Across the shadow of the end of a tram, which stands on the road below a lamp that hangs ahead of it.
    const all=Array.from({length:600},(_,k)=>{
      const z=13+(k-300)*.01,o:Three=[x,-1.8,z],to:Three=[-5-x,8,-z+20]
      return valueOf(boxShade(vec3(...o),vec3(...to),vec3(...r)))[0]
    })
    return all.filter(v=>v>.05&&v<.95).length*.01
  }
  assert.ok(edge(1.8)>.08,`${edge(1.8)} m a step from the tram`)
  assert.ok(edge(2.8)>edge(1.8)*1.4,`${edge(1.8)} and ${edge(2.8)} m further off`)
})

test('the windows of a tram light the road in its own shadow',()=>{
  const group=new Group(),road=(glass?:number)=>{
    const list:Lamp[]=[]
    saloonLight(list,{stock:'x54',halfWidth:1.22,sections:[{group,length:9}]},{doors:0,doorSide:1},1,[],glass)
    return (x:number,z=0)=>list.reduce((sum,[u,y,w,reach,watt,,,,turn=0,pane])=>sum+watt*valueOf(Lamplight.fromPane(
      vec4(u,y,w,Math.round((reach+pane![0])*16)),float(turn-WINDOW),vec4(pane![0],pane![1],pane![2],pane![3]),vec3(x,0,z),vec3(0,1,0)))[0],0)
  }
  const seen=road(FROM_STREET),aboard=road()
  // A lamp gives the road beside it about 4 of these units.
  for(const x of [1.8,2.5,3.5])assert.ok(seen(x)>.08&&seen(x)<1.6,`${seen(x)} at ${x} m, and ${aboard(x)} for a rider`)
  assert.ok(aboard(2.5)<seen(2.5)/2,'a rider at the window is not dazzled by the railing outside')
  assert.equal(seen(12),0)
  // Its shadow often falls behind it, where the saloon shines out through the empty cab.
  const behind=seen(0,4.5+2),ahead=seen(0,-4.5-2)
  assert.ok(behind>.5&&behind<1.8,`${behind} two metres behind`)
  assert.ok(ahead<behind/4,`${ahead} two metres before the dark cab of the driver`)
})
