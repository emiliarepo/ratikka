// The client tests that a city changes, for City checks: node qa/city_tests.mjs [FILE...]
// The pull request already ran all the others on the same commit, and there a test without its city skips itself.
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

/** Where the cities lie, and every variable through which qa/with_city.sh names one. */
export function sources(script:string){
  return new RegExp(['web/city','geometry20','RATIKKA_STAGE',...new Set(script.match(/\b[A-Z]+(?:_[A-Z]+)*_(?:CITY|FILE|DIR|PACK|WEB)\b/g))].join('|'))
}

/** A test file with the helpers that it imports. */
function whole(file:string,seen=new Set<string>()){
  if(seen.has(file)||!existsSync(file))return seen
  seen.add(file)
  for(const [,name] of readFileSync(file,'utf8').matchAll(/['"](\.{1,2}\/[\w./-]+)\.mjs['"]/g))
    whole(resolve(dirname(file),name+'.mts'),seen)
  return seen
}

/** A file that can skip a test is always here, whatever it waits for. So is one that names a city without skipping. */
export function needsCity(file:string,city:RegExp){
  return /\bskip\b/.test(readFileSync(file,'utf8'))||[...whole(resolve(file))].some(name=>city.test(readFileSync(name,'utf8')))
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const city=sources(readFileSync('qa/with_city.sh','utf8'))
  const files=process.argv.length>2?process.argv.slice(2):readdirSync('tests').filter(n=>n.endsWith('.test.mts')).map(n=>join('tests',n))
  console.log(files.filter(f=>needsCity(f.replace(/\.mjs$/,'.mts'),city)).map(f=>f.replace(/\.mts$/,'.mjs')).join('\n'))
}
