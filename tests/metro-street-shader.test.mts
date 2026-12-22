import {test} from 'node:test'
import assert from 'node:assert/strict'
import {centralKaivotaloSeaCut} from '../web/stations/metro/central/kaivotalo-access.js'
import {centralOSeaCut} from '../web/stations/metro/central/tram-island-access.js'

test('Metro sea clipping emits floating-point rectangle bounds even at an integer coordinate',()=>{
  for(const cut of [centralKaivotaloSeaCut(),centralOSeaCut()]){
    const bounds=[...cut.matchAll(/vSurface\.[xz]\s*[<>]=\s*(-?[\d.]+)/g)]
    assert.ok(bounds.length>=12,'expected bounded gallery apertures')
    for(const [,value] of bounds)assert.match(value,/^-?\d+\.\d+$/)
  }
  assert.match(centralKaivotaloSeaCut(),/vSurface.x <= -310\.0+/)
})
