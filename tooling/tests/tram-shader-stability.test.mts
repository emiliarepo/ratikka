import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {property} from 'three/tsl'
import {roofline} from '../web/tram/shader.js'
import {valueOf} from './tsl-value.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

test('tram glazing uses continuous skyline profile without discontinuous azimuth floor snaps', () => {
  const line = roofline(property('float', 'bearing')), at = (bearing: number) => valueOf(line, {bearing})[0], step = .001
  const heights: number[] = []
  for (let bearing = -Math.PI; bearing < Math.PI; bearing += step) {
    heights.push(at(bearing))
    assert.ok(Math.abs(at(bearing + step) - at(bearing)) < step, `the roofs jump at ${bearing}`)
  }
  assert.ok(Math.abs(at(Math.PI) - at(-Math.PI)) < 1e-6, 'the roofs jump behind the tram')
  assert.ok(Math.max(...heights) - Math.min(...heights) > .08, 'the skyline is flat')
})

test('rainlight tram glass probe uses prefiltered mip LOD and centerline side hysteresis', () => {
  const shaders = readFileSync(join(root, 'src/rainlight/shaders.ts'), 'utf8')
  const index = readFileSync(join(root, 'src/rainlight/index.ts'), 'utf8')
  assert.doesNotMatch(shaders, /sin\(pane\.y\*9/, 'world-space glass wobble causes shimmering on moving trams')
  assert.match(shaders, /rlSample\(sky,pane\+ray\*6\.,vec2\(0\.\),1\.35\)/, 'tram glass should sample prefiltered mip >= 1.0')
  assert.match(index, /Math\.abs\(side\)<\.35/, 'mirror normal should use hysteresis near the tram centerline')
})
