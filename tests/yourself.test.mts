import test from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight} from 'three'
import {vec2,vec3} from 'three/tsl'
import {CORNER,TALL,onYou} from '../web/render/rainlight/yourself.js'
import {LAST,LONG,SPARE,SPARE_SIDE} from '../web/render/rainlight/around.js'
import {CORNERS,PLOT} from '../web/render/water/seen.js'
import {margin} from '../web/scene/yourself.js'
import {valueOf} from './tsl-value.mjs'

test('a pane shows whoever stands before it at their own height, turned as in a mirror',()=>{
  // The pane lies 1.5 m to the north. Its picture is taken from there, so its right is the west.
  const feet=vec3(10,3,20),side=vec2(0,-1),seen=(x:number,y:number,r:readonly [number,number,number])=>valueOf(onYou(vec3(x,3+y,18.5),vec3(...r),feet,side))
  const [middle,eyes,metres]=seen(10,1.6,[0,0,1])
  assert.ok(Math.abs(metres-1.5)<1e-6&&Math.abs(middle-128)<1e-6)
  assert.ok(eyes>100&&eyes<120,'the eyes lie near the top')
  assert.ok(seen(10.3,1.6,[0,0,1])[0]<middle,'the east lies on the left')
  assert.ok(seen(10,.05,[0,0,1])[1]>TALL-30,'the shoes lie at the bottom')
  assert.ok(seen(10,1.6,[0,0,-1])[2]<0&&seen(10,1.6,[1,0,0])[2]<0,'a ray that leads away meets nobody')
})

test('your picture shares no place in the sheet of mirrors with the water, the tracks and the last picture',()=>{
  const [x,y]=CORNER
  assert.ok(x>=LONG,'the last picture and what the rays found lie to the left')
  for(const [[left,top],side] of [...CORNERS.map(at=>[at,PLOT] as const),[SPARE,SPARE_SIDE] as const])
    assert.ok(x>=left+side||x+TALL/2<=left||y>=top+side||y+TALL<=top,`${left}, ${top}`)
  assert.ok(y>=LAST)
})

test('your shadow is cast from before the margin of the sun map, at noon and in the last light',()=>{
  const sun=new DirectionalLight(),{camera,mapSize}=sun.shadow
  Object.assign(camera,{left:-76,right:76,near:1,far:333})
  mapSize.set(2048,2048)
  sun.shadow.bias=-.00022
  for(const degrees of [5.2,20,53]){
    const angle=degrees*Math.PI/180
    sun.position.set(0,Math.sin(angle)*160,Math.cos(angle)*160)
    // What `looksAround` and the bias leave out on level ground.
    const left=.00022*332+.75*152/2048/Math.max(.12,Math.sin(angle))*Math.cos(angle)
    assert.ok(margin(sun)>left,`${degrees} degrees`)
    assert.ok(margin(sun)<1,'and not so far that it shades what is above the head')
  }
})
