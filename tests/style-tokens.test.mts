import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'

const folder=new URL('../web/ui/',import.meta.url)
const sheets=readdirSync(folder,{recursive:true,encoding:'utf8'}).filter(f=>f.endsWith('.css'))
const read=(f:string)=>readFileSync(new URL(f,folder),'utf8').replace(/\/\*[\s\S]*?\*\//g,'')
const names=(rx:RegExp,text:string)=>new Set(Array.from(text.matchAll(rx),m=>m[1]))

test('style sheets use the shared colours, text sizes and corners',()=>{
  assert.ok(sheets.length>5)
  for(const file of sheets.filter(f=>f!=='tokens.css')){
    for(const [,body] of read(file).matchAll(/\{([^{}]*)\}/g))for(const line of body.split(';')){
      const [name='',...rest]=line.split(':'),property=name.trim(),value=rest.join(':')
      // High contrast instruments are the one place with colours of their own.
      if(!property.startsWith('--'))assert.doesNotMatch(value,/#[0-9a-f]{3,8}\b|\brgba?\(/i,file+': '+line)
      if(property==='font-weight')assert.doesNotMatch(value,/^\s*\d{3}(?!\s+\d)/,file+': '+line)
      if(property==='border-radius')assert.doesNotMatch(value,/(?<!\d)([1-9]|1\d|2\d)px/,file+': '+line)
      if(property==='font-size'||property==='font')assert.doesNotMatch(value,/(?<!\d)([1-9]|[12]\d|3[0-8])px/,file+': '+line)
    }
  }
})

test('every shared name is defined and used',()=>{
  const all=sheets.map(read).join('\n'),defined=names(/(--[\w-]+)\s*:/g,read('tokens.css'))
  const used=names(/var\((--[\w-]+)/g,all+readFileSync(new URL('../src/ui/map/input.ts',import.meta.url),'utf8')+readFileSync(new URL('../src/ui/map/index.ts',import.meta.url),'utf8'))
  for(const name of defined)assert.ok(used.has(name),name+' is not used')
})
