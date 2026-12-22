// node --test reporter: a Markdown list of failures and of every skipped test,
// with the fixtures its file asks for. Skips otherwise vanish in a green run.
import {readFileSync} from 'node:fs'
import {relative} from 'node:path'
import type {TestEvent} from 'node:test/reporters'

const cell=(s:string)=>s.replace(/\s+/g,' ').replaceAll('|','\\|')

function fixtures(file:string){
  const source=readFileSync(file,'utf8')
  const found=new Set(source.match(/(?<=process\.env\.)[A-Z][A-Z_0-9]+|(?:web\/city|\.local)\/[\w./-]+/g))
  if(source.includes('geometryDir'))found.add('RATIKKA_GEOMETRY_DIR')
  return [...found].join(', ')
}

export default async function*(events:AsyncIterable<TestEvent>){
  let passed=0
  const failed:string[]=[],skipped=new Map<string,string[]>()
  for await(const {type,data} of events){
    if(type!=='test:pass'&&type!=='test:fail')continue
    const file=data.file??''
    if(type==='test:fail')failed.push(`- ${relative('.',file)}: ${cell(data.name)}`)
    else if(data.skip!==undefined&&data.skip!==false){
      const reason=typeof data.skip==='string'&&data.skip?` (${data.skip})`:''
      skipped.set(file,[...skipped.get(file)??[],cell(data.name+reason)])
    }else if(data.details.type!=='suite')passed++
  }
  const count=[...skipped.values()].reduce((n,names)=>n+names.length,0)
  yield `### ${passed} passed, ${failed.length} failed, ${count} skipped\n\n`
  if(failed.length)yield failed.join('\n')+'\n\n'
  if(!count)return
  yield '| Skipped in | Tests | Fixtures named in the file |\n| --- | --- | --- |\n'
  for(const [file,names] of [...skipped].sort())
    yield `| ${relative('.',file)} | ${names.join('<br>')} | ${file?cell(fixtures(file)):''} |\n`
}
