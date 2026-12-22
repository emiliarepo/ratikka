import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {releases} from '../web/ui/releases.js'

test('the title and the published changelog agree with the package version',()=>{
  const read=(path:string)=>readFileSync(new URL(path,import.meta.url),'utf8')
  for(const file of ['package.json','package-lock.json']){
    const pkg:unknown=JSON.parse(read('../'+file))
    assert.ok(pkg&&typeof pkg==='object'&&'version' in pkg)
    assert.equal(pkg.version,releases[0].version)
  }
  const script=fileURLToPath(new URL('../scripts/changelog.mjs',import.meta.url))
  const text=execFileSync(process.execPath,[script],{encoding:'utf8'})
  assert.equal(read('../CHANGELOG.md'),text,'Run npm run changelog after editing the release notes')
  assert.doesNotMatch(text,/AI[- ]generated/i)
})

test('the release history contains dated, unique game versions in newest-first order',()=>{
  const versions=new Set<string>()
  for(const [i,{version,date,notes}] of releases.entries()){
    assert.match(version,/^\d+\.\d+\.\d+$/)
    assert.ok(!versions.has(version))
    versions.add(version)
    assert.equal(new Date(date).toISOString().slice(0,10),date)
    if(i>0)assert.ok(date<=releases[i-1].date)
    for(const note of notes)assert.ok(note.trim()&&!/[<>\n]/.test(note))
  }
  assert.ok(versions.has('1.0.0'))
})
