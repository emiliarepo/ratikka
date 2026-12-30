import test from 'node:test'
import assert from 'node:assert/strict'
import {float,vec3} from 'three/tsl'
import {develop,exposedBeforeFilm} from '../web/render/film.js'
import {sunFacing,sunSlope} from '../web/render/optics/steps.js'
import {valueOf} from './tsl-value.mjs'

test('the film curve of a phone rises evenly from black to nearly white',()=>{
  let last=-1
  for(let x=0;x<8;x=x*1.1+.005){
    const [y]=valueOf(develop(vec3(x,x,x)))
    assert.ok((y>last||y===1)&&y<1.02,`${x} becomes ${y} after ${last}`)
    last=y
  }
})

test('signs keep their own colours through the film',()=>{
  for(const [r,g,b] of [[0,0,0],[.02,.02,.02],[.18,.21,.23],[.9,.1,.05],[.05,.3,.6],[.45,.47,.31],[.97,.97,.97],[.8,.7,.1]]){
    const seen=valueOf(develop(exposedBeforeFilm(vec3(r,g,b))))
    for(const [i,want] of [r,g,b].entries())assert.ok(Math.abs(seen[i]-want)<.02,`${[r,g,b]} becomes ${seen}`)
  }
})

test('dark rail and paving remain distinct below middle grey',()=>{
  const grey=(x:number)=>valueOf(develop(vec3(x,x,x)))[0]
  // Out of 255 steps on the screen.
  const step=(x:number)=>255*(1.055*grey(x)**(1/2.4)-.055)
  assert.equal(grey(0),0)
  assert.ok(step(.025)>20)
  assert.ok(step(.05)-step(.025)>20)
  assert.ok(Math.abs(grey(.18)-.18)<.001)
})

test('the brightest light reaches the white of the paper, and a strong colour pales on the way without turning',()=>{
  assert.equal(valueOf(develop(vec3(9,9,9)))[0],1)
  const hue=([r,g,b]:number[])=>(g-b)/(r-b)
  const dim=valueOf(develop(vec3(.3,.12,.03))),bright=valueOf(develop(vec3(3,1.2,.3)))
  assert.ok(bright[2]/bright[0]>2*dim[2]/dim[0])
  assert.ok(Math.abs(hue(bright)-hue(dim))<.45,`${hue(dim)} becomes ${hue(bright)}`)
})

test('sunlit white stone comes close to the white of the paper and keeps its shape',()=>{
  const grey=(x:number)=>valueOf(develop(vec3(x,x,x)))[0]
  // The brightest hundredth of a noon in the city gets some 1.7 times the light of white.
  assert.ok(grey(1.7)>.93&&grey(1.7)<.99,String(grey(1.7)))
  assert.ok(grey(1.7)-grey(.85)>.17,String(grey(.85)))
  assert.ok(grey(2)-grey(1)>.13&&grey(4)-grey(2)>.03)
  assert.ok(grey(4)<1)
})

test('the sunlight estimate follows the curve of a cheek and stops at its outline',()=>{
  const r=.014
  const slope=(a:number,b:number)=>valueOf(sunSlope(vec3(r,0,a),vec3(r,0,b),float(r)))[2]
  // Equal and opposite depths on either side of the crown of the curve.
  assert.ok(Math.abs(slope(-.002,.002))<1e-7)
  assert.ok(Math.abs(slope(.004,.004)-.004)<1e-7)
  // Neither a wall behind the ear nor a pole in front can tilt the face.
  for(const jump of [-.4,.4]){
    assert.ok(Math.abs(slope(jump,.004)-.004)<1e-7)
    assert.ok(Math.abs(slope(.004,jump)-.004)<1e-7)
  }
})

test('sunlight fades through the turn of a curved surface without lighting its back',()=>{
  const light=(cosine:number,near=1)=>valueOf(sunFacing(float(cosine),float(near)))[0]
  assert.equal(light(-.5),0)
  assert.equal(light(.5),.5)
  assert.ok(light(0)>0&&light(0)<.1)
  assert.ok(Math.abs((light(.01)-light(0))-(light(0)-light(-.01)))<.0002)
  for(const x of [-.3,0,.2])assert.ok(Math.abs(light(x,0)-Math.max(0,x))<1e-7)
})
