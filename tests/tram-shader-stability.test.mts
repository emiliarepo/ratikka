import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import test from 'node:test'
import {fileURLToPath} from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

test('tram glazing uses continuous skyline profile without discontinuous azimuth floor snaps', () => {
  const src = readFileSync(join(root, 'src/vehicles/artic/finishes.ts'), 'utf8')
  assert.doesNotMatch(src, /floor\s*\(\s*az\s*\*/, 'discontinuous floor(az*) causes window flicker when trams move/turn')
  assert.match(src, /float az = atan\(ray\.x,ray\.z\);/, 'must preserve rainlight glazing hook anchor')
  assert.match(src, /sin\(az\*5\.\)/, 'continuous skyline harmonics should be present')
})

test('rainlight tram glass probe uses prefiltered mip LOD and centerline side hysteresis', () => {
  const shaders = readFileSync(join(root, 'src/render/rainlight/shaders.ts'), 'utf8')
  const index = readFileSync(join(root, 'src/render/rainlight/index.ts'), 'utf8')
  assert.doesNotMatch(shaders, /sin\(pane\.y\*9/, 'world-space glass wobble causes shimmering on moving trams')
  assert.match(shaders, /rlSample\(sky,pane\+ray\*6\.,vec2\(0\.\),1\.35\)/, 'tram glass should sample prefiltered mip >= 1.0')
  assert.match(index, /Math\.abs\(side\)<\.35/, 'mirror normal should use hysteresis near the tram centerline')
})
