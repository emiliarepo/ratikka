/** Emit standalone functions for Python Playwright page.evaluate callers. */
import {execFileSync} from 'node:child_process'
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {Script} from 'node:vm'

export function browserExpression(output: string, name: string): string {
  const prologue = '"use strict";\n', trailer = ';\n'
  if (!output.startsWith(prologue) || !output.endsWith(trailer)) {
    throw new Error('Unexpected TypeScript expression emit: ' + name)
  }
  const expression = output.slice(prologue.length, -trailer.length)
  if (!/^(?:async )?\([^\r\n]*\) => \{\n/.test(expression)) {
    throw new Error('Expected an inline browser function: ' + name)
  }
  // Playwright treats this source as a single function expression.
  new Script('(' + expression + ')', {filename: name})
  return expression + '\n'
}

const names = ['cinema/captions.js', 'cinema/camera.js', 'cinema/espoo/live.js', 'cinema/espoo/sound.js', 'cinema/trailer/effects.js', 'cinema/trailer/gag.js', 'cinema/trailer/live.js', 'native/metal/motion.js', 'native/metal/freeze.js', 'native/matka/pack.js', 'native/matka/prepare.js', 'qa/traverse.js']
const destinationFor = (name: string) => name === 'qa/traverse.js' ? 'qa/traverse.mjs' : name

function emit() {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const stage = mkdtempSync(join(tmpdir(), 'ratikka-expression-'))
  try {
    execFileSync(process.execPath, ['node_modules/typescript/bin/tsc',
      '-p', 'tsconfig.browser-tools.json', '--outDir', stage],
      {cwd: root, stdio: 'inherit'})
    for (const name of names) {
      const output = readFileSync(join(stage, name), 'utf8')
      const destination = destinationFor(name)
      writeFileSync(join(root, destination), browserExpression(output, destination))
    }
  } finally {
    rmSync(stage, {recursive: true, force: true})
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv[2] === '--list-outputs') console.log(JSON.stringify(names.map(destinationFor)))
  else emit()
}
