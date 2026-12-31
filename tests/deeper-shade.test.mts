import test from 'node:test'
import assert from 'node:assert/strict'
import {vec4} from 'three/tsl'
import {deeper} from '../web/render/optics/steps.js'
import {valueOf} from './tsl-value.mjs'

// A point at the edge of a lamp post shares its place with the wall behind. The wall had its light as a colour and the post as how open it is
// to the sky. The least of each part by itself was nothing at all, and black flecks lay along the post.
const light=(a:number[],b:number[])=>{
  const [r,g,blue,open]=valueOf(deeper(vec4(...a as [number,number,number,number]),vec4(...b as [number,number,number,number])))
  return [r+open,g+open,blue+open].map(x=>+x.toFixed(3))
}
test('the edge of a post before a wall takes the deeper of two shades, and never less than both',()=>{
  assert.deepEqual(light([0,0,0,.7],[.4,.38,.36,0]),[.4,.38,.36],'the wall in shade behind an open post')
  assert.deepEqual(light([.4,.38,.36,0],[0,0,0,.7]),[.4,.38,.36],'the other way round')
  assert.deepEqual(light([.9,.9,.9,0],[.1,.1,.12,0]),[.1,.1,.12],'snow in the shade below a car stays dark')
})
