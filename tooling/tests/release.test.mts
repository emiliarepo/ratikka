import assert from 'node:assert/strict'
import {test} from 'node:test'
import {addRelease,bump,notesIn,pending} from '../scripts/release.mjs'

test('every pending release note is ready to publish',()=>{
  for(const {name} of pending())assert.match(name,/^[a-z0-9-]+\.md$/)
})

test('versions follow the chosen size of release',()=>{
  assert.equal(bump('2.2.1','patch'),'2.2.2')
  assert.equal(bump('2.2.1','minor'),'2.3.0')
  assert.equal(bump('2.2.1','major'),'3.0.0')
  assert.throws(()=>bump('2.2.1',''),/patch, minor or major/)
})

test('fragments become one entry above the previous release',()=>{
  assert.deepEqual(notesIn('a.md','- First note.\n\nSecond note!\n'),['First note.','Second note!'])
  for(const text of ['','# Title.','A <b>tag</b>.','No full stop'])
    assert.throws(()=>notesIn('a.md',text))
  const old="export const releases:readonly [Release,...Release[]]=[\n  {\n    version:'1.0.0'"
  const source=addRelease(old,'1.0.1','2026-12-21',["Kontula's $& bridge.",'More.'])
  assert.match(source,/=\[\n {2}\{\n {4}version:'1\.0\.1',\n {4}date:'2026-12-21',\n/)
  assert.ok(source.includes("'Kontula\\'s $& bridge.',\n      'More.'\n    ]\n  },\n  {\n    version:'1.0.0'"))
})
