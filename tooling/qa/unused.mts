/** Report declarations and modules the game can't reach, resolved by the TypeScript checker.
 *
 *   node qa/unused.mjs             modules no page can load, then unused declarations elsewhere
 *   node qa/unused.mjs src/metro   limit the report to a folder
 *   node qa/unused.mjs --cut=src/a.ts,src/b.ts:name
 *                                  show what else goes if these modules or declarations go
 *   node qa/unused.mjs --json      full result, including which tools and tests use each item
 *   node qa/unused.mjs --check     exit 1 if a module or declaration has no user at all
 */
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {dirname, relative, resolve} from 'node:path'
import {SyntaxKind as Kind, type Identifier, type Node, type Statement} from 'typescript/unstable/ast'
import {API, SymbolFlags, type Symbol} from 'typescript/unstable/sync'

const root = process.cwd()
const args = process.argv.slice(2), scope = args.filter(a => !a.startsWith('--'))
const cuts = args.find(a => a.startsWith('--cut='))?.slice(6).split(',') ?? []
const rel = (path: string) => relative(root, path)
// A statement is the unit of reachability. Unnamed statements run when anything in the module does.
type Unit = {file: string; names: string[]; line: number; lines: number; uses: Set<Unit>; modules: Set<string>; dynamic: Set<string>; words: Set<string>}

const api = new API({cwd: root})
const snapshot = api.updateSnapshot({openProjects: [resolve('tsconfig.check.json')]})
const project = snapshot.getProjects()[0]
if (!project) throw Error('tsconfig.check.json did not open')
const {program, checker} = project
const files = program.getSourceFileNames().filter(f => rel(f).startsWith('src/'))
const known = new Set(files)
const units = new Map<string, Unit[]>()
const owners = new Map<number, Unit[]>() // Overloads and merged declarations share a symbol.
const sizes = new Map<string, number>()
const references = new Map<Unit, Identifier[]>()
const shorthand = new Map<Unit, string[]>()
const imported = new Map<string, Identifier[]>()

const each = (node: Node, visit: (child: Node) => void) => { node.forEachChild(child => { visit(child); return undefined }) }
function bindings(node: Node, out: Identifier[]) {
  if (node.kind === Kind.Identifier) out.push(node as Identifier)
  else each(node, child => {
    const name = child.kind === Kind.BindingElement && (child as unknown as {name?: Node}).name
    if (name) bindings(name, out) // An array hole has no name.
  })
  return out
}
function declared(statement: Statement): Identifier[] {
  if (statement.kind === Kind.VariableStatement) {
    const out: Identifier[] = []
    const walk = (node: Node) => {
      if (node.kind === Kind.VariableDeclaration) bindings((node as unknown as {name: Node}).name, out)
      else if (node.kind === Kind.VariableDeclarationList) each(node, walk)
    }
    each(statement, walk)
    return out
  }
  const name = (statement as unknown as {name?: Node}).name
  if (name && (name as Identifier).text === 'global') return []
  return name?.kind === Kind.Identifier ? [name as Identifier] : []
}
const target = (from: string, specifier: string) => {
  if (!/^\.{0,2}[\w./-]*\.js$/.test(specifier)) return
  const path = resolve(dirname(from), specifier.replace(/\.js$/, '.ts'))
  return known.has(path) ? path : undefined
}

for (const file of files) {
  const source = program.getSourceFile(file)
  if (!source) throw Error('Missing ' + file)
  let line = 1, at = 0
  const lineOf = (pos: number) => {
    for (; at < pos; at++) if (source.text.charCodeAt(at) === 10) line++
    return line
  }
  sizes.set(file, source.text.split('\n').length)
  const list: Unit[] = []
  units.set(file, list)
  const names: Identifier[] = [], named: Unit[] = [], brought: Identifier[] = []
  imported.set(file, brought)
  for (const statement of source.statements) {
    const unit: Unit = {file, names: [], line: 0, lines: 0, uses: new Set, modules: new Set, dynamic: new Set, words: new Set}
    if (statement.kind === Kind.ImportDeclaration) {
      // A bare import runs the module. Named imports are followed from their uses.
      const {importClause, moduleSpecifier} = statement as unknown as {importClause?: Node; moduleSpecifier: {text: string}}
      const gather = (node: Node) => { if (node.kind === Kind.Identifier) brought.push(node as Identifier); each(node, gather) }
      if (importClause && moduleSpecifier.text.startsWith('.')) gather(importClause)
      const path = importClause ? undefined : target(file, moduleSpecifier.text)
      if (path) { unit.modules.add(path); list.push(unit) }
      continue
    }
    const start = statement.getStart(source)
    unit.line = lineOf(start)
    unit.lines = lineOf(statement.end) - unit.line + 1
    const ids: Identifier[] = [], short: string[] = []
    const walk = (node: Node) => {
      if (node.kind === Kind.Identifier) { ids.push(node as Identifier); unit.words.add((node as Identifier).text) }
      else if (node.kind === Kind.StringLiteral) {
        const path = target(file, (node as unknown as {text: string}).text)
        if (path) unit.dynamic.add(path)
      }
      if (node.kind === Kind.ShorthandPropertyAssignment) short.push((node as unknown as {name: Identifier}).name.text)
      each(node, walk)
    }
    walk(statement)
    references.set(unit, ids)
    shorthand.set(unit, short)
    for (const id of declared(statement)) { unit.names.push(id.text); names.push(id); named.push(unit) }
    list.push(unit)
  }
  checker.getSymbolAtLocation(names).forEach((symbol, i) => { if (symbol) owners.set(symbol.id, [...owners.get(symbol.id) ?? [], named[i]]) })
}

const aliases = new Map<number, Symbol>()
function ownersOf(found: Symbol | undefined): Unit[] {
  if (!found) return []
  let symbol = found
  if (found.flags & SymbolFlags.Alias) {
    symbol = aliases.get(found.id) ?? checker.getAliasedSymbol(found)
    aliases.set(found.id, symbol)
  }
  return owners.get(symbol.id) ?? []
}
for (const [file, list] of units) {
  const brought = imported.get(file) ?? [], symbols = brought.length ? checker.getSymbolAtLocation(brought) : []
  const inFile = (name: string) => [...list.filter(u => u.names.includes(name)),
    ...brought.flatMap((id, i) => id.text === name ? ownersOf(symbols[i]) : [])]
  for (const unit of list) {
    const ids = references.get(unit) ?? []
    const found = ids.length ? checker.getSymbolAtLocation(ids).flatMap(ownersOf) : []
    // {name} resolves to the new property, so find the variable it copies by name.
    for (const owner of [...found, ...(shorthand.get(unit) ?? []).flatMap(inFile)]) if (owner !== unit) unit.uses.add(owner)
  }
}
api.close()

const isCutBy = (cut: string, file: string, list: Unit[]) => {
  const [path, name] = cut.split(':')
  return rel(file) === path && (!name || list.some(u => u.names.includes(name)))
}
const isCut = (file: string, unit?: Unit) => cuts.some(cut => isCutBy(cut, file, unit ? [unit] : []))
function reach(start: Iterable<Unit>, modules: Iterable<string>, cut = false) {
  const seen = new Set<Unit>(), loaded = new Set<string>(), queue: Unit[] = [...start]
  const load = (file: string) => {
    if (loaded.has(file) || cut && isCut(file)) return
    loaded.add(file)
    queue.push(...(units.get(file) ?? []).filter(u => !u.names.length))
  }
  for (const file of modules) load(file)
  for (let unit = queue.pop(); unit; unit = queue.pop()) {
    if (seen.has(unit) || cut && isCut(unit.file, unit)) continue
    seen.add(unit)
    load(unit.file)
    unit.modules.forEach(load)
    queue.push(...unit.uses)
    // A dynamic import binds names the checker can't trace, so match any name in the importing file.
    for (const file of unit.dynamic) {
      load(file)
      const words = new Set((units.get(unit.file) ?? []).flatMap(u => [...u.words]))
      queue.push(...(units.get(file) ?? []).filter(u => u.names.some(n => words.has(n))))
    }
  }
  return {seen, loaded}
}

const tracked = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z', '--',
  'web/*.html', 'tooling', 'browser-tooling', 'qa', 'tests', 'scripts', 'native', 'cinema', 'compiler', '.github'], {encoding: 'utf8'})
  .split('\0').filter(f => /\.(html|[mc]?ts|[mc]?js|py|swift|rs|yml)$/.test(f))
const byName = new Map(files.map(f => [rel(f).replace(/^src\//, '').replace(/\.ts$/, '.js'), f]))
const entries: string[] = []
const outside = new Map<string, Set<Unit>>()
for (const name of new Set(tracked)) {
  let text: string
  try { text = readFileSync(name, 'utf8') } catch { continue }
  const words = new Set(text.match(/[\w$]+/g))
  const mentions = new Set((text.match(/[\w./-]+\.js\b/g) ?? []).flatMap(path => {
    // Tools load modules by served path, so match the part after web/ or the leading dots.
    const file = byName.get(path.replace(/^(?:.*\/)?web\//, '').replace(/^[./]+/, ''))
    return file ? [file] : []
  }))
  if (name.startsWith('web/')) { entries.push(...mentions); continue }
  const used = [...mentions].flatMap(f => (units.get(f) ?? []).filter(u => !u.names.length || u.names.some(n => words.has(n))))
  if (used.length) outside.set(name, new Set(used))
}

const product = reach([], entries)
const everything = reach([...outside.values()].flatMap(s => [...s]), entries)
const users = new Map<Unit, string[]>()
for (const [name, start] of outside) for (const unit of reach(start, []).seen)
  if (!product.seen.has(unit)) users.set(unit, [...users.get(unit) ?? [], name])

if (cuts.length) {
  const missing = cuts.filter(cut => ![...units].some(([file, list]) => isCutBy(cut, file, list)))
  if (missing.length) throw Error('No such module or declaration: ' + missing.join(', '))
  const kept = reach([], entries, true)
  const gone = files.map(file => ({file: rel(file), whole: product.loaded.has(file) && !kept.loaded.has(file),
    list: (units.get(file) ?? []).filter(u => product.seen.has(u) && !kept.seen.has(u))})).filter(f => f.list.length)
  const sum = (list: Unit[]) => list.reduce((n, u) => n + u.lines, 0)
  console.log(`${gone.reduce((n, f) => n + sum(f.list), 0)} lines in ${gone.length} modules lose their last user`)
  for (const {file, whole, list} of gone)
    console.log(whole ? `  ${file} ${sum(list)}` : list.map(u => `  ${file}:${u.line} ${u.names.join(', ')} ${u.lines}`).join('\n'))
  process.exit()
}

const inScope = (file: string) => !scope.length || scope.some(s => rel(file).startsWith(s))
const describe = (unit: Unit) => ({file: rel(unit.file), line: unit.line, lines: unit.lines, names: unit.names, users: users.get(unit) ?? []})
const modules = files.filter(f => inScope(f) && !product.loaded.has(f)).map(f => {
  const list = units.get(f) ?? []
  return {file: rel(f), lines: sizes.get(f) ?? 0,
    users: [...new Set(list.flatMap(u => users.get(u) ?? []))]}
})
const declarations = files.filter(f => inScope(f) && product.loaded.has(f))
  .flatMap(f => (units.get(f) ?? []).filter(u => u.names.length && !product.seen.has(u)).map(describe))
const orphans = files.filter(inScope).flatMap(f => units.get(f) ?? []).filter(u => u.names.length && !everything.seen.has(u)).map(describe)

const total = (list: {lines: number}[]) => list.reduce((sum, item) => sum + item.lines, 0)
if (args.includes('--json')) console.log(JSON.stringify({entries: entries.map(rel), modules, declarations, orphans}, null, 2))
else if (args.includes('--check')) {
  for (const o of orphans) console.log(`${o.file}:${o.line} ${o.names.join(', ')} has no user`)
  process.exitCode = orphans.length ? 1 : 0
} else {
  const note = (list: string[]) => list.length ? '  used by ' + list.slice(0, 3).join(', ') + (list.length > 3 ? ` +${list.length - 3}` : '') : '  no user'
  console.log(`${modules.length} modules no page loads (${total(modules)} lines)`)
  for (const m of modules) console.log(`  ${m.file} ${m.lines}${note(m.users)}`)
  console.log(`\n${declarations.length} declarations the game doesn't use in loaded modules (${total(declarations)} lines)`)
  for (const d of declarations) console.log(`  ${d.file}:${d.line} ${d.names.join(', ')} ${d.lines}${note(d.users)}`)
}
