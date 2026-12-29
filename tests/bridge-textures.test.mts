import test from 'node:test'
import assert from 'node:assert/strict'
import {RepeatWrapping, SRGBColorSpace} from 'three'
import {texture} from '../web/town/bridges/mesh.js'

test('bridge procedural textures build DataTextures without DOM canvas or getImageData', () => {
  for (const kind of ['glow', 'wash', 'fins', 'grain', 'pave', 'stone'] as const) {
    const map = texture(kind)
    const image = map.image as {width: number; height: number; data: Uint8Array}
    // The glow and the fins change only from left to right, and the wash only from top to bottom.
    const [width, height] = kind === 'wash' ? [1, 512] : [512, kind === 'glow' || kind === 'fins' ? 1 : 512]
    assert.deepEqual([image.width, image.height, image.data.length], [width, height, width * height * 4])
    assert.equal(map.colorSpace, SRGBColorSpace)
    assert.equal(map.flipY, true)
    assert.equal(map.generateMipmaps, true)
    if (kind === 'glow') {
      assert.equal(map.channel, 1)
    } else {
      assert.equal(map.wrapS, RepeatWrapping)
      assert.equal(map.wrapT, RepeatWrapping)
    }
    if (kind === 'fins') {
      assert.equal(image.data[3], 255)
      assert.equal(image.data[30 * 4 + 3], 0)
    } else {
      assert.equal(image.data[3], 255)
    }
    map.dispose()
  }
})
