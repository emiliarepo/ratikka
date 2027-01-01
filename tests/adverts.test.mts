import {paintAhead} from '../web/render/drawn.js'
import assert from 'node:assert/strict'
import {existsSync,statSync} from 'node:fs'
import {test} from 'node:test'
import {arrange,hanging,posters,SHOWN,strong} from '../web/town/adverts/choice.js'
import {deferAdverts,posterSheet,WIDE} from '../web/town/adverts/sheet.js'

const stations=['1000101','1000102','1000103','1000104','1000109'],now=Date.UTC(2026,11,24)

test('every poster has a small picture',()=>{
  for(const name of posters){
    const file=new URL('../web/adverts/'+name+'.webp',import.meta.url)
    assert.ok(existsSync(file),name)
    assert.ok(statSync(file).size<60_000,name)
  }
})

test('a station keeps its posters for a campaign, and no poster hangs everywhere',()=>{
  for(let week=0;week<60;week++){
    const time=now+week*7*86400e3,shown=stations.map(id=>hanging(id,time))
    for(const names of shown)assert.equal(new Set(names).size,Math.min(SHOWN,posters.length-1))
    for(const name of posters)assert.ok(!shown.every(names=>names.includes(name)),name)
  }
  assert.deepEqual(hanging('1000102',now),hanging('1000102',now+3600e3))
  assert.notDeepEqual(hanging('1000102',now),hanging('1000102',now+15*86400e3))
  assert.ok(hanging('central-tunnel',now).every(Boolean),'a place without a number asks for pictures without a name')
})

test('a place in the light of lamps never gets a poster on white paper',()=>{
  for(let week=0;week<60;week++){
    const shown=hanging('2',now+week*7*86400e3,strong)
    assert.equal(new Set(shown).size,SHOWN)
    for(const name of shown)assert.ok(strong.includes(name),name)
  }
  for(const name of ['penkkivirasto','lapanen','ehdot','piip','nelio','aanetta','eilissaa','linkousvuoro','valikeli','vierasliina','pussipussi','viimeinenlista','ulkokierre','soittoharjoitus','putkikalenteri'] as const)assert.ok(!strong.includes(name),name)
  for(const name of ['ennakkoheratys','lampoarvio','neljannesmetri'] as const)assert.ok(strong.includes(name),name)
})

test('neighbours differ, and copies hang as far apart as they can',()=>{
  const row=Array.from({length:30},(_,i)=>[i*2,0,0] as const),chosen=arrange(row,6)
  for(const [i,a] of chosen.entries())for(const b of chosen.slice(i+1,i+6))assert.notEqual(a,b)
  assert.deepEqual(chosen,arrange(row,6))
})

test('deferAdverts holds poster fetches until released',async()=>{
  const prevDoc=globalThis.document,prevFetch=globalThis.fetch,prevBitmap=globalThis.createImageBitmap
  let fetches=0,hung=0
  const ctx={scale(){},fillRect(){},drawImage(){},fillStyle:''}
  globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})} as unknown as Document
  globalThis.fetch=(async()=>{fetches++;return {ok:true,blob:async()=>new Blob()}}) as unknown as typeof fetch
  globalThis.createImageBitmap=(async()=>({close(){}})) as unknown as typeof createImageBitmap
  try{
    deferAdverts(true)
    const sheet=posterSheet(['aanetta'],.5)
    sheet.ready(()=>{hung++})
    await Promise.resolve()
    assert.equal(fetches,0)
    assert.equal(hung,0)
    deferAdverts(false)
    for(let i=0;i<10&&hung===0;i++)await new Promise(r=>setTimeout(r,5))
    assert.equal(fetches,1)
    assert.equal(hung,1)
    sheet.dispose()
  }finally{
    deferAdverts(false)
    globalThis.document=prevDoc
    globalThis.fetch=prevFetch
    globalThis.createImageBitmap=prevBitmap
  }
})

test('leaving a station between two poster draws releases the sheet and stops painting',async()=>{
  const saved={document:globalThis.document,fetch,createImageBitmap:globalThis.createImageBitmap,matchMedia:globalThis.matchMedia}
  let drawn=0,closed=0
  const ctx={scale(){},fillRect(){},drawImage(image:{closed:boolean}){
    assert.equal(image.closed,false,'a detached poster reached drawImage')
    drawn++
  }}
  Object.assign(globalThis,{
    document:{createElement:()=>({getContext:()=>ctx})},matchMedia:()=>({}),
    fetch:async()=>new Response(new Blob()),
    createImageBitmap:async()=>({closed:false,close(this:{closed:boolean}){this.closed=true;closed++}})
  })
  try{
    const sheet=posterSheet(['aanetta','lapanen'],.5)
    await new Promise<void>(resolve=>sheet.ready(resolve))
    const painting=paintAhead(sheet.map)
    painting.next()
    assert.equal(drawn,1)
    sheet.dispose()
    assert.equal(closed,2)
    for(const _ of painting){}
    assert.equal(drawn,1)
  }finally{Object.assign(globalThis,saved)}
})

test('one missing poster leaves the other phone prints in their own cells and releases them',async()=>{
  const saved={document:globalThis.document,fetch,createImageBitmap:globalThis.createImageBitmap,matchMedia:globalThis.matchMedia}
  const drawn:number[]=[]
  let closed=0
  const ctx={scale(){},fillRect(){},drawImage(_image:ImageBitmap,x:number){drawn.push(x)}}
  Object.assign(globalThis,{
    document:{createElement:()=>({getContext:()=>ctx})},matchMedia:()=>({}),
    fetch:async(url:URL)=>url.pathname.endsWith('/eilissaa.webp')?new Response(null,{status:404}):new Response(new Blob()),
    createImageBitmap:async()=>({close(){closed++}})
  })
  const sheet=posterSheet(['lampoarvio','eilissaa','pussipussi'],.5)
  try{
    await new Promise<void>(resolve=>sheet.ready(resolve))
    for(const _ of paintAhead(sheet.map)){}
    assert.deepEqual(drawn,[0,2*WIDE])
  }finally{
    sheet.dispose()
    Object.assign(globalThis,saved)
  }
  assert.equal(closed,2)
})

test('a sheet that comes back to the graphics card shows dark cases until its pictures are there, and never white ones',async()=>{
  const saved={document:globalThis.document,fetch,createImageBitmap:globalThis.createImageBitmap,matchMedia:globalThis.matchMedia}
  const sent:string[]=[]
  let fetches=0,ground=''
  const ctx={fillStyle:'',scale(){},fillRect(){ground=ctx.fillStyle},drawImage(){ground='picture'}}
  Object.assign(globalThis,{
    document:{createElement:()=>({getContext:()=>ctx})},matchMedia:()=>({}),
    fetch:async()=>{fetches++;return new Response(new Blob())},
    createImageBitmap:async()=>({close(){}})
  })
  const sheet=posterSheet(['lampoarvio'],1)
  /** Three reads the picture and then says that it is on the card. */
  const upload=async()=>{
    assert.ok(sheet.map.source.data)
    sheet.map.onUpdate?.(sheet.map)
    sent.push(ground)
    await new Promise(resolve=>setTimeout(resolve,5))
  }
  try{
    await new Promise<void>(resolve=>sheet.ready(resolve))
    await upload()
    const {version}=sheet.map
    await upload()
    assert.equal(fetches,2)
    assert.ok(sheet.map.version>version,'the pictures are back and nobody asks for another upload')
    await upload()
    assert.deepEqual(sent,['picture','#23272a','picture'])
  }finally{
    sheet.dispose()
    Object.assign(globalThis,saved)
  }
})
