import {decodeBase64} from '../edges/index.js'
import {finite,list,numbers} from '../core/rc.js'
import type {HorizonData} from './distant.js'

type Rows=HorizonData['skyline'][string]
type Colour=NonNullable<Rows[number][9]>
const text=(value:unknown):value is string=>typeof value==='string'
function colour(value:unknown):value is Colour {
  const tint=(v:unknown)=>v===null||finite(v)||text(v)
  return list(value)&&value.length===4&&tint(value[0])&&finite(value[1])&&tint(value[2])&&finite(value[3])
}
export function skylineRow(row:unknown):row is Rows[number] {
  return list(row)&&finite(row[0])&&finite(row[1])&&text(row[2])&&numbers(row[3])&&text(row[4])&&
    (row[5]===undefined||finite(row[5]))&&(row[6]==null||text(row[6]))&&(row[7]==null||finite(row[7]))&&
    (row[8]==null||text(row[8]))&&(row[9]==null||colour(row[9]))&&(row[10]===undefined||typeof row[10]==='boolean')&&
    (row[11]===undefined||!!row[8]&&list(row[11])&&row[11].every(numbers))
}

const encoder=new TextEncoder(),decoder=new TextDecoder()

// Keep only the validated JSON for cold cells. A substring could pin the
// rest of a decompression chunk, including neighbouring terrain and trees.
class SkylineCell {
  constructor(readonly json:Uint8Array<ArrayBuffer>){}
  static parse(value:string){
    const rows:unknown=JSON.parse(value)
    if(!list(rows)||!rows.every(skylineRow))throw Error('Invalid horizon.rc skyline')
    return new SkylineCell(encoder.encode(value))
  }
  rows():Rows{return JSON.parse(decoder.decode(this.json))}
}

export type {SkylineCell}

export class PackedHorizon {
  constructor(readonly step:number,readonly h:Int16Array<ArrayBuffer>,readonly ground:Uint8Array<ArrayBuffer>,
    readonly skyline:Record<string,SkylineCell>,readonly crowns:Record<string,Int16Array<ArrayBuffer>>,readonly pages?:HorizonPages){}
}

// ArrayBuffer garbage may outlive the entire load. Detach each temporary
// allocation as soon as its decoded contents are safe on supporting engines.
function release(buffer:ArrayBuffer){
  const transferable:ArrayBuffer & {transfer?:(size:number)=>ArrayBuffer}=buffer
  transferable.transfer?.(0)
}

// The checked V3 pack contains two base64 grids and two dictionaries keyed
// by tile. Frame one dictionary entry at a time, leaving row syntax to JSON.
export async function decodeHorizon(buffer:ArrayBuffer,pageScenery=false){
  const source=new Uint8Array(buffer)
  let cursor=0
  const stream=new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controller){
      if(cursor===source.length)return controller.close()
      const part=source.subarray(cursor,cursor+65536)
      cursor+=part.length
      controller.enqueue(part)
    },
  })
  const body=source[0]===31?stream.pipeThrough(new DecompressionStream('gzip')):stream
  const reader=body.getReader()
  const utf8=new TextDecoder()
  let chunk='',pos=0
  async function more(){
    const next=await reader.read()
    chunk=utf8.decode(next.value,{stream:!next.done})
    if(next.value&&next.value.buffer!==buffer&&next.value.byteLength===next.value.buffer.byteLength)release(next.value.buffer)
    pos=0
    return !next.done
  }
  function invalid():never{throw Error('Invalid horizon.rc framing')}
  async function peek(){
    for(;;){
      while(pos<chunk.length&&/\s/.test(chunk[pos]))pos++
      if(pos<chunk.length)return chunk[pos]
      if(!await more())return ''
    }
  }
  async function expect(c:string){
    if(await peek()!==c)invalid()
    pos++
  }
  async function object(entry:(key:string)=>Promise<void>){
    await expect('{')
    if(await peek()==='}'){pos++;return}
    for(;;){
      await expect('"')
      let key=''
      while(true){
        const end=chunk.indexOf('"',pos)
        if(end>=0){key+=chunk.slice(pos,end);pos=end+1;break}
        key+=chunk.slice(pos)
        if(!await more())invalid()
      }
      await expect(':')
      await entry(key)
      if(await peek()!==',')break
      pos++
    }
    await expect('}')
  }
  async function binary(){
    await expect('"')
    const blocks:Uint8Array<ArrayBuffer>[]=[]
    let size=0,tail=''
    for(;;){
      const quote=chunk.indexOf('"',pos)
      const text=tail+chunk.slice(pos,quote<0?chunk.length:quote)
      const n=quote<0?text.length-text.length%4:text.length
      const bytes=decodeBase64(text.slice(0,n))
      if(quote>=0&&!blocks.length){pos=quote+1;return bytes}
      blocks.push(bytes)
      size+=bytes.length
      if(quote>=0){pos=quote+1;break}
      tail=text.slice(n)
      if(!await more())invalid()
    }
    const result=new Uint8Array(size)
    let offset=0
    for(const block of blocks){result.set(block,offset);offset+=block.length;release(block.buffer)}
    return result
  }
  async function skylineCell(){
    if(await peek()!=='[')invalid()
    let depth=0,quoted=false,escaped=false,text=''
    do{
      const start=pos
      while(pos<chunk.length){
        const c=chunk[pos++]
        if(escaped)escaped=false
        else if(quoted&&c==='\\')escaped=true
        else if(c==='"')quoted=!quoted
        else if(!quoted&&c==='[')depth++
        else if(!quoted&&c===']'&&--depth===0)return SkylineCell.parse(text+chunk.slice(start,pos))
      }
      text+=chunk.slice(start)
    }while(await more())
    return invalid()
  }
  async function number(){
    let text=''
    do{
      const start=pos
      while(pos<chunk.length&&!/[,}]/.test(chunk[pos]))pos++
      text+=chunk.slice(start,pos)
    }while(pos===chunk.length&&await more())
    const value:unknown=JSON.parse(text)
    if(!finite(value))invalid()
    return value
  }
  let step=0,h:Int16Array<ArrayBuffer>|undefined,ground:Uint8Array<ArrayBuffer>|undefined
  let skyline:Record<string,SkylineCell>|undefined
  const crowns:PackedHorizon['crowns']=Object.create(null)
  try{
    await object(async key=>{
      switch(key){
        case 'version':await number();break
        case 'step':step=await number();break
        case 'h':h=new Int16Array((await binary()).buffer);break
        case 'ground':ground=await binary();break
        case 'skyline':{
          const cells:Record<string,SkylineCell>=Object.create(null)
          await object(async id=>{cells[id]=await skylineCell()})
          skyline=cells
          break
        }
        case 'crowns':await object(async id=>{crowns[id]=new Int16Array((await binary()).buffer)});break
        default:invalid()
      }
    })
    if(await peek()||step<=0||!h||!ground||!skyline)invalid()
    const pages=pageScenery&&typeof CompressionStream!=='undefined'?await pageHorizon(skyline,crowns):undefined
    return new PackedHorizon(step,h,ground,skyline,crowns,pages)
  }finally{await reader.cancel()}
}

// Eight cells per side. The release authenticates a single file, so keep
// independent, compressed local pages without introducing a second trust path.
type Entry={key:string,sky:number,trees:number}
type Page={entries:Entry[],body:Blob}
export type HorizonPages=Map<string,Page>

async function pageHorizon(skyline:PackedHorizon['skyline'],crowns:PackedHorizon['crowns']){
  const groups=new Map<string,Entry[]>(),pages:HorizonPages=new Map()
  for(const key of new Set([...Object.keys(skyline),...Object.keys(crowns)])){
    const [x,z]=key.split('_').map(Number)
    const id=Math.floor(x/8)+'_'+Math.floor(z/8)
    const entries=groups.get(id)??[]
    entries.push({key,sky:skyline[key]?.json.length??0,trees:crowns[key]?.byteLength??0})
    groups.set(id,entries)
  }
  const queue=groups.entries()
  async function pack(){
    for(const [id,entries] of queue){
      const parts:BlobPart[]=[]
      // Put all 16-bit spans first so odd UTF-8 lengths need no padding.
      for(const {key} of entries)if(crowns[key])parts.push(crowns[key])
      for(const {key} of entries)if(skyline[key])parts.push(skyline[key].json)
      const stream=new Blob(parts).stream().pipeThrough(new CompressionStream('gzip'))
      const body=await new Response(stream).blob()
      pages.set(id,{entries,body})
      for(const {key} of entries){
        if(skyline[key])release(skyline[key].json.buffer)
        if(crowns[key])release(crowns[key].buffer)
        delete skyline[key]
        delete crowns[key]
      }
    }
  }
  await Promise.all([pack(),pack()])
  return pages
}

export async function readPage(page:Page){
  const stream=page.body.stream().pipeThrough(new DecompressionStream('gzip'))
  const data=await new Response(stream).arrayBuffer()
  // The page lives and retires as a unit. Its skyline was validated on input.
  let treeOffset=0,skyOffset=page.entries.reduce((n,e)=>n+e.trees,0)
  return page.entries.map(({key,sky,trees})=>{
    const items=sky?new SkylineCell(new Uint8Array(data,skyOffset,sky)):undefined
    const payload=trees?new Int16Array(data,treeOffset,trees/2):undefined
    skyOffset+=sky
    treeOffset+=trees
    return {key,items,payload}
  })
}
