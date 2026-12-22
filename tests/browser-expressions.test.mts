import assert from 'node:assert/strict'
import {test} from 'node:test'
import {runInNewContext} from 'node:vm'
import {browserExpression} from '../scripts/browser-expressions.mjs'

const name = 'media/film/captions.js'
const wrapped = '"use strict";\nasync ({ value }) => {\n    return value;\n};\n'

test('emits an expression that can be read directly by Python Playwright', async () => {
  const result = browserExpression(wrapped, name)
  assert.equal(result, 'async ({ value }) => {\n    return value;\n}\n')
  assert.equal(await runInNewContext(result)({value: 7}), 7)
})

test('rejects changed wrappers, module tails and non-function output', () => {
  assert.throws(() => browserExpression(wrapped.replace('"use strict";\n', ''), name), /Unexpected TypeScript/)
  assert.throws(() => browserExpression(wrapped.replace(';\n','\n'), name), /Unexpected TypeScript/)
  assert.throws(() => browserExpression(wrapped + 'export {};\n', name), SyntaxError)
  assert.throws(() => browserExpression('"use strict";\n4;\n', name), /inline browser function/)
})

test('also accepts the synchronous recorder entry point', () => {
  const source = '"use strict";\n() => {\n    return 24;\n};\n'
  assert.equal(runInNewContext(browserExpression(source, 'media/film/camera.js'))(), 24)
})
