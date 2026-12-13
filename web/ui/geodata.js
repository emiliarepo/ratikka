// Make the actual installed database available without duplicating an archive
// on the host. A reader can also use the individual, same-origin files below.
const save=document.getElementById('save')
const status=document.getElementById('progress')
const encoder=new TextEncoder()
const put=(target,data,offset)=>target.set(encoder.encode(data),offset)

function entry(name,body){
  const header=new Uint8Array(512)
  const size=body.byteLength
  const octal=(v,n)=>v.toString(8).padStart(n-1,'0')+'\0'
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

async function start(){
  const url=path=>new URL('./city/'+path,location.href)
  const meta=await fetch(url('city.json')).then(r=>r.json())
  const files=['city.json','paths.rc','timetable.rc','network.rc','fronts.json','horizon.rc','kartta.rc','map.webp',
    ...(meta.extras||[]), ...Object.keys(meta.models).map(id=>'landmarks/'+id+'.glb'),
    ...meta.cells.map(k=>'tiles/'+k+'.rc')]
  const list=document.getElementById('index')
  for(const name of files){
    const row=document.createElement('li'),a=document.createElement('a')
    a.textContent=name
    a.href=url(name)
    a.download=name.split('/').pop()
    row.append(a)
    list.append(row)
  }
  status.textContent=files.length+' files · TAR archive'
  save.disabled=false
  save.addEventListener('click',async()=>{
    save.disabled=true
    const copy=document.getElementById('notice').cloneNode(true)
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
      status.textContent=error.message
    }finally{save.disabled=false}
  })
}
start().catch(()=>{status.textContent='The compiled city is missing. Return to the game and retry.'})
