// node --test reporter for City checks: a line for each file that skips more or fewer tests than
// tests/city-skips.txt allows. A test that skips even with the city never runs, and nobody notices.
import {readFileSync} from 'node:fs'
import {relative} from 'node:path'
import type {TestEvent} from 'node:test/reporters'

const ledger='tests/city-skips.txt'

export function allowed(text:string){
  const rows=text.split('\n').filter(line=>line&&!line.startsWith('#')).map(line=>line.split(' '))
  return new Map(rows.map(([file,count])=>[file,Number(count)]))
}

export function changes(limits:ReadonlyMap<string,number>,skipped:ReadonlyMap<string,readonly string[]>){
  const lines:string[]=[]
  for(const [file,names] of [...skipped].sort()){
    const limit=limits.get(file)??0
    if(names.length>limit)lines.push(`${file} skips ${names.length} tests here, and ${limit} are allowed. Read the city from web/city, `+
      `the old Metro release from RATIKKA_GEOMETRY_DIR, or build the case in the test. Skipped: ${names.join('; ')}`)
    else if(names.length<limit)lines.push(`${file} skips only ${names.length} tests now. Write "${file} ${names.length}" in ${ledger}, or remove the line at 0.`)
  }
  return lines
}

export default async function*(events:AsyncIterable<TestEvent>){
  const skipped=new Map<string,string[]>()
  for await(const {type,data} of events){
    if(type!=='test:pass'&&type!=='test:fail'||!data.file)continue
    const file=relative('.',data.file),names=skipped.get(file)??[]
    skipped.set(file,names)
    if(data.skip!==undefined&&data.skip!==false)names.push(data.name)
  }
  for(const line of changes(allowed(readFileSync(ledger,'utf8')),skipped))yield line+'\n'
}
