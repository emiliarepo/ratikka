import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {vec3} from 'three/tsl'
import {glint} from '../web/render/glint.js'
import {valueOf} from './tsl-value.mjs'

test('a drop beside a lamp is as bright as paper at most, and one far away as before',()=>{
  const by=(light:number)=>(valueOf(glint(vec3(light,light*.8,light*.5),.7)) as number[])
  assert.ok(by(80).every(v=>v<=.7))
  assert.ok(by(80)[2]!<.55*by(80)[0]!)
  assert.ok(Math.abs(by(.02)[0]!-.02)<.001)
})

test('whatever flies through the light of a lamp has an end to its light',()=>{
  const files=(readdirSync('src',{recursive:true}) as string[]).filter(f=>f.endsWith('.ts')).map(f=>'src/'+f.replaceAll('\\','/'))
  // The passes in optics/ light walls and streets.
  const flies=files.filter(f=>!f.startsWith('src/render/optics/')&&/lamps\??\.around\(/.test(readFileSync(f,'utf8')))
  assert.ok(flies.length>=7,`${flies}`)
  assert.deepEqual(flies.filter(f=>!/glint\(|lit\.mul\(lampShare\).*negate\(\)\)/.test(readFileSync(f,'utf8'))),[])
})
