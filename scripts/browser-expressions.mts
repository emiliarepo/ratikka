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

const names = ['media/film/captions.js', 'media/film/camera.js', 'media/film/espoo/live.js', 'media/film/espoo/sound.js', 'media/film/trailer/effects.js', 'media/film/trailer/gag.js', 'media/film/trailer/live.js', 'qa/page/exits.js', 'qa/page/graphics.js', 'qa/page/orders.js', 'qa/page/platforms.js', 'qa/page/traverse.js']
const destinationFor = (name: string) => name.replace(/^qa\/page\/(.*)\.js$/, 'qa/$1.mjs')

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
