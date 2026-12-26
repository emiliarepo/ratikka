import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {allowed} from '../qa/city_skips.mjs'
import {needsCity,sources} from '../qa/city_tests.mjs'

const city=sources(readFileSync('qa/with_city.sh','utf8'))

test('City checks take every client test that could need the city, and leave the others to the pull request',()=>{
  const files=readdirSync('tests').filter(n=>n.endsWith('.test.mts')).map(n=>'tests/'+n)
  const taken=new Set(files.filter(f=>needsCity(f,city)))
  // These read it through a helper, a variable and its folder.
  for(const name of ['coast-drives','baseline-rooms','streaming','metro-transfer'])assert.ok(taken.has(`tests/${name}.test.mts`),name)
  for(const file of allowed(readFileSync('tests/city-skips.txt','utf8')).keys())assert.ok(taken.has(file.replace('.mjs','.mts')),file)
  for(const file of files)if(/skip:|\.skip\(/.test(readFileSync(file,'utf8')))assert.ok(taken.has(file),file)
  assert.ok(taken.size<files.length/2,`${taken.size} of ${files.length}`)
})

test('a new variable of with_city.sh counts by itself',()=>{
  assert.match('process.env.NEW_THING_CITY',sources('export NEW_THING_CITY=web/city'))
  assert.doesNotMatch('process.env.HOME',city)
})
