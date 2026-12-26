import test from 'node:test'
import assert from 'node:assert/strict'
import {vec3} from 'three/tsl'
import {develop,exposedBeforeFilm} from '../web/render/film.js'
import {valueOf} from './tsl-value.mjs'

test('the film curve of a phone rises evenly from black to nearly white',()=>{
  let last=-1
  for(let x=0;x<8;x=x*1.1+.005){
    const [y]=valueOf(develop(vec3(x,x,x)))
    assert.ok(y>last&&y<1.02,`${x} becomes ${y} after ${last}`)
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
  assert.equal(grey(0),0)
  assert.ok(grey(.025)>.016)
  assert.ok(grey(.05)-grey(.025)>.018)
  assert.ok(Math.abs(grey(.18)-.18)<.001)
})

test('white stone still shows the difference between sunlight and twice as much light',()=>{
  const grey=(x:number)=>valueOf(develop(vec3(x,x,x)))[0]
  assert.ok(grey(2)-grey(1)>.11)
  assert.ok(grey(4)-grey(2)>.07)
})
