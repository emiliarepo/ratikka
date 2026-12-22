import {asset as url,cityRevision,cityProducer} from '../core/city-url.js'
import {list,record} from '../core/rc.js'
import {requireNode} from './art.js'

// Make the actual installed database available without duplicating an archive
// on the host. A reader can also use the individual, same-origin files below.
const save=requireNode('save',HTMLButtonElement)
const status=requireNode('progress')
const encoder=new TextEncoder()
const put=(target:Uint8Array,data:string,offset:number)=>target.set(encoder.encode(data),offset)

function entry(name:string,body:Uint8Array<ArrayBuffer>|ArrayBuffer):BlobPart[]{
  const header=new Uint8Array(512)
  const size=body.byteLength
  const octal=(v:number,n:number)=>v.toString(8).padStart(n-1,'0')+'\0'
  put(header,name,0)
  put(header,'0000644\0',100)
  put(header,octal(0,8),108)
  put(header,octal(0,8),116)
  put(header,octal(size,12),124)
  put(header,octal(0,12),136)
  put(header,'        0',148)
  put(header,'ustar\0'+'00',257)
  put(header,octal(header.reduce((a,b)=>a+b,0),7)+' ',148)
  return [header,body,new Uint8Array((512-size%512)%512)]
}

function strings(value:unknown):value is string[]{
  return list(value)&&Array.from(value).every(item=>typeof item==='string')
}

async function start(){
  const meta:unknown=await fetch(url('city.json')).then(r=>r.json())
  if(!record(meta)||!strings(meta.cells))throw new Error('Invalid compiled city index')
  const extras:unknown=meta.extras??[]
  if(!strings(extras))throw new Error('Invalid compiled city extras')
  const regional=cityRevision&&cityProducer&&meta.cells.length===18298?
    (await (await import('../stations/metro/admission/release.js')).cityFiles(cityRevision,cityProducer,async name=>{
      const response=await fetch(url(name),{redirect:'error'})
      if(!response.ok)throw Error('Missing regional file '+name)
      return response.arrayBuffer()
    })).regional:undefined
  const files=regional?['release.json',...regional.roles]:['city.json','paths.rc','timetable.rc','network.rc','fronts.json','horizon.rc','kartta.rc','map.webp',
    ...extras,
    ...meta.cells.map(k=>'tiles/'+k+'.rc')]
  const list=requireNode('index')
  for(const name of files){
    const row=document.createElement('li'),a=document.createElement('a')
    a.textContent=name
    a.href=url(name).href
    a.download=name.slice(name.lastIndexOf('/')+1)
    row.append(a)
    list.append(row)
  }
  status.textContent=files.length+' files · TAR archive'
  save.disabled=false
  save.addEventListener('click',async()=>{
    save.disabled=true
    const copy=requireNode('notice').cloneNode(true)
    if(!(copy instanceof HTMLElement))throw new Error('Invalid archive notice')
    for(const a of copy.querySelectorAll('a'))a.append(' ('+a.href+')')
    const notice=Array.from(copy.children,c=>c.textContent).join('\n\n')+'\n'
    const chunks=entry('README.txt',encoder.encode(notice))
    const batchSize=8
    try{
      for(let pos=0;pos<files.length;pos+=batchSize){
        const parts=await Promise.all(files.slice(pos,pos+batchSize).map(async name=>{
          for(let attempt=0;attempt<3;attempt++){
            try{
              const response=await fetch(url(name))
              if(response.ok)return entry(name,await response.arrayBuffer())
            }catch{/* Retry transient connection errors. */}
            await new Promise(resolve=>setTimeout(resolve,300*(attempt+1)))
          }
          throw Error('Could not download '+name+'. Please try again.')
        }))
        for(const part of parts)chunks.push(...part)
        status.textContent='Reading '+Math.min(files.length,pos+batchSize)+' of '+files.length+' files…'
      }
      const blob=new Blob([...chunks,new Uint8Array(1024)],{type:'application/x-tar'})
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob)
      a.download='ratikka-helsinki.tar'
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(()=>URL.revokeObjectURL(a.href),60000)
      status.textContent='Archive prepared · '+(blob.size/1e6).toFixed(1)+' MB'
    }catch(error){
      status.textContent=error instanceof Error?error.message:String(error)
    }finally{save.disabled=false}
  })
}
start().catch(()=>{status.textContent='The compiled city is missing. Return to the game and retry.'})
