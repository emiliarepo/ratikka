import assert from 'node:assert/strict'
import {existsSync,readFileSync,statSync} from 'node:fs'
import test from 'node:test'

const mainJs=readFileSync(new URL('../web/main.js',import.meta.url),'utf8')

test('main.js stays a lightweight menu shell without static 3D or city imports',()=>{
  const staticImports=[...mainJs.matchAll(/^\s*import\s+[^;]*?from\s+['"]([^'"]+)['"]/gm)].map(m=>m[1])
  for(const spec of staticImports){
    assert.ok(!spec.includes('three'),'main.js must not statically import three: '+spec)
    assert.ok(!spec.includes('app.js'),'main.js must load app.js dynamically: '+spec)
    assert.ok(!spec.includes('scene/'),'main.js must not statically import scene/: '+spec)
    assert.ok(!spec.includes('travel/'),'main.js must not statically import travel/: '+spec)
    assert.ok(!spec.includes('stations/'),'main.js must not statically import stations/: '+spec)
    assert.ok(!spec.includes('town/'),'main.js must not statically import town/: '+spec)
  }
  assert.match(mainJs,/import\(['"]\.\/app\.js['"]\)/)
})

test('title stills exist and stay compact for mobile first load',()=>{
  for(const name of ['menu-landscape','menu-landscape-night','menu-portrait','menu-portrait-night']){
    const file=new URL('../web/identity/'+name+'.webp',import.meta.url)
    assert.ok(existsSync(file),name)
    assert.ok(statSync(file).size<65_000,name+' too large: '+statSync(file).size)
  }
})
