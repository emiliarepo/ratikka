// Turn the pending notes in docs/changes/ into a dated release entry.
// node scripts/release.mjs patch|minor|major   prepare a release
// node scripts/release.mjs --notes             print the newest release's notes
import {execFileSync} from 'node:child_process'
import {readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {fileURLToPath, pathToFileURL} from 'node:url'

const root=new URL('../',import.meta.url)

/** Each non-empty line of a fragment is one player-facing note. */
export function notesIn(name:string,text:string){
  const notes=text.split('\n').map(line=>line.trim().replace(/^- /,'')).filter(Boolean)
  if(!notes.length)throw Error(`docs/changes/${name} is empty`)
  for(const note of notes)
    if(/[<>]/.test(note)||note.startsWith('#')||!/[.!?]$/.test(note))
      throw Error(`docs/changes/${name}: write plain sentences, one note per line: ${note}`)
  return notes
}

export function pending(folder=new URL('docs/changes/',root)){
  return readdirSync(folder).filter(name=>name.endsWith('.md')&&name!=='README.md').sort()
    .map(name=>({name,notes:notesIn(name,readFileSync(new URL(name,folder),'utf8'))}))
}

export function bump(version:string,kind:string){
  const [major=0,minor=0,patch=0]=version.split('.').map(Number)
  if(kind==='major')return `${major+1}.0.0`
  if(kind==='minor')return `${major}.${minor+1}.0`
  if(kind==='patch')return `${major}.${minor}.${patch+1}`
  throw Error('Choose patch, minor or major')
}

export function addRelease(source:string,version:string,date:string,notes:readonly string[]){
  const start='export const releases:readonly [Release,...Release[]]=[\n'
  if(source.split(start).length!==2)throw Error('Unexpected src/ui/releases.ts layout')
  const quoted=notes.map(note=>`      '${note.replaceAll('\\','\\\\').replaceAll("'","\\'")}'`).join(',\n')
  return source.replace(start,()=>`${start}  {\n    version:'${version}',\n    date:'${date}',\n    notes:[\n${quoted}\n    ]\n  },\n`)
}

function setVersion(file:string,from:string,to:string,count:number){
  const url=new URL(file,root)
  const text=readFileSync(url,'utf8')
  // The root package comes first in both files. Dependencies may share its version number.
  let left=count
  const next=text.replaceAll(`"version": "${from}"`,match=>left-->0?`"version": "${to}"`:match)
  if(left>0)throw Error(`${file} does not name version ${from}`)
  writeFileSync(url,next)
}

async function main(argument:string|undefined){
  const {releases}=await import('../web/ui/releases.js')
  const [latest]=releases
  if(argument==='--notes'){
    console.log(latest.notes.map(note=>'- '+note).join('\n'))
    return
  }
  const version=bump(latest.version,argument??'')
  const fragments=pending()
  if(!fragments.length)throw Error('Nothing to release: docs/changes/ has no notes')
  const source=new URL('src/ui/releases.ts',root)
  // Helsinki's date, since the game and its players are there.
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Helsinki'}).format(new Date())
  writeFileSync(source,addRelease(readFileSync(source,'utf8'),version,date,fragments.flatMap(f=>f.notes)))
  setVersion('package.json',latest.version,version,1)
  setVersion('package-lock.json',latest.version,version,2)
  for(const {name} of fragments)rmSync(new URL('docs/changes/'+name,root))
  execFileSync('npm',['run','changelog'],{cwd:fileURLToPath(root),stdio:['ignore','ignore','inherit']})
  console.log(`Prepared ${version} from ${fragments.length} files. Edit the notes in src/ui/releases.ts, then run npm run changelog.`)
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main(process.argv[2])
