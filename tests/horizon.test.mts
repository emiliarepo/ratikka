import {colour,number} from '../web/render/gpu/nodes.js'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {Color,Group,Mesh} from 'three'
import {createHash,randomBytes} from 'node:crypto'
import {sha256} from '../web/core/sha256.js'
import {decodeHorizon,readPage,type HorizonPages,type HorizonTerrain} from '../web/town/ground/horizon.js'
import {openHorizon,streamHorizon,type HorizonReply} from '../web/town/ground/horizon-stream.js'
import {horizonData} from '../web/scene/scene-data.js'
import {skirtDrop,terrainKit} from '../web/town/ground/terrain.js'
import {makeHorizon} from '../web/town/buildings/index.js'
import type {HorizonData} from '../web/town/ground/distant.js'
import {calm} from './calm-sky.mjs'

const base64=(data:Uint8Array|Int16Array)=>Buffer.from(data.buffer,data.byteOffset,data.byteLength).toString('base64')
const encode=(value:unknown)=>new TextEncoder().encode(JSON.stringify(value)).buffer
const heights=Int16Array.from({length:193*193},(_,i)=>i%193<74&&Math.floor(i/193)<74?-10:i%500)
const ground=Uint8Array.from(heights,(_,i)=>i%24)
const city:HorizonData={
  skyline:{'0_0':[[1,8,'office',[0,0,10,0,10,10,0,10],'[Töölö]"\\]'.repeat(8000),1]]},
  crowns:{'0_0':base64(new Int16Array([500,310,400,687,2]))},
}
const pack={version:1,step:8,h:base64(heights),ground:base64(ground),...city}

test('raw and gzipped horizon preserve grids, nested skyline rows and trees across chunks',async()=>{
  for(const input of [encode(pack),Uint8Array.from(gzipSync(new Uint8Array(encode(pack)))).buffer]){
    const size=input.byteLength
    const data=await decodeHorizon(input)
    assert.equal(input.byteLength,size)
    assert.ok(horizonData(data))
    assert.deepEqual(data.h,heights)
    assert.deepEqual(data.ground,ground)
    assert.deepEqual(data.skyline['0_0'].rows(),city.skyline['0_0'])
    assert.deepEqual(data.crowns['0_0'],new Int16Array([500,310,400,687,2]))
  }
})

// The bit planes of scripts/compact_tiles.py: fold(grid)
function fold(grid:Int16Array,side:number){
  const stride=Math.ceil(grid.length/8),out=new Uint8Array(16*stride)
  const at=(i:number,k:number)=>i<0||k<0?0:grid[i*side+k]
  for(let n=0;n<grid.length;n++){
    const i=Math.floor(n/side),k=n%side
    const delta=(at(i,k)-at(i,k-1)-at(i-1,k)+at(i-1,k-1))<<16>>16
    const folded=(delta<<1^delta>>15)&65535
    for(let bit=0;bit<16;bit++)if(folded>>bit&1)out[bit*stride+(n>>3)]|=1<<(n&7)
  }
  return out
}

test('coarse far heights in bit planes read like a plain grid, streamed or whole',async()=>{
  const steps=heights.map(v=>Math.round(v/5)),{h:_,...rest}=pack
  const small={version:1,step:8,side:193,unit:5,planes:base64(fold(steps,193)),ground:rest.ground,...city}
  const data=await decodeHorizon(encode(small))
  assert.deepEqual(data.h,steps.map(v=>v*5))
  assert.ok(data.h.every((v,i)=>Math.abs(v-heights[i])<=2))
  assert.deepEqual(data.ground,ground)
  await assert.rejects(decodeHorizon(encode({...small,side:192})),/planes|padding/)
  await assert.rejects(decodeHorizon(encode({...small,unit:0})),/grid/)
  await assert.rejects(decodeHorizon(encode({version:1,step:8,planes:small.planes,side:193,unit:5,...city})),/grid/)
})

test('binary terrain, skyline and crowns match ordinary packs after a return trip',async()=>{
  const packed=await decodeHorizon(encode(pack))
  const run=(source:typeof packed|typeof pack)=>{
    const kit=terrainKit({bounds:[0,0,1536,1536]},source,calm())
    const canopies:unknown[]=[]
    const horizon=makeHorizon(source,{u:{skyMid:colour(),night:number(),snow:number()}},
      {makeTile(items){canopies.push(items);return new Group()}},true)
    function visit(x:number){
      kit.cull(x,x,2000)
      horizon.update(x,x,new Set(),1450,true)
      return [kit.distant,horizon.root].map(group=>group.children.map(mesh=>{
        assert.ok(mesh instanceof Mesh)
        return mesh.geometry.attributes.position.array
      }))
    }
    const first=visit(0)
    assert.equal(first[0].length,8)
    assert.equal(first[1].length,1)
    assert.deepEqual(visit(6000),[[],[]])
    assert.deepEqual(visit(0),first)
    assert.equal(canopies.length,2)
    return {first,canopies}
  }
  assert.deepEqual(run(packed),run(pack))
})

test('an opening beyond the last survey is cut out of the ground that is pulled outwards',()=>{
  // The outermost ground reaches 288 metres past the map. This hole lies out there.
  const kit=terrainKit({bounds:[0,0,1536,1536]},{...pack,h:heights,ground},calm(),undefined,'if(worldPos.x>1700.&&worldPos.x<1720.&&worldPos.z>1000.&&worldPos.z<1030.)discard;')
  kit.cull(1536,1015,2000)
  let covers=0,near=0
  for(const mesh of kit.distant.children){
    assert.ok(mesh instanceof Mesh)
    const p=mesh.geometry.attributes.position.array,{index}=mesh.geometry
    for(let f=0;f<index.count;f+=3){
      const [a,b,c]=[0,1,2].map(k=>3*index.getX(f+k))
      const over=(x:number,z:number)=>[[a,b],[b,c],[c,a]].every(([u,v])=>(p[v]-p[u])*(z-p[u+2])-(p[v+2]-p[u+2])*(x-p[u])<=0)
      if(over(1710.3,1015.7))covers++
      if(over(1725.3,1015.7))near++
    }
  }
  assert.deepEqual({covers,near},{covers:0,near:1})
})

test('the mobile reader rejects incomplete packs and invalid rows before drawing',async()=>{
  await assert.rejects(decodeHorizon(encode(pack).slice(0,-1)))
  await assert.rejects(decodeHorizon(encode({...pack,skyline:{'0_0':[[1,8,'office',{},'id']]}})))
  await assert.rejects(decodeHorizon(encode({...pack,step:0})))
  const short=await decodeHorizon(encode({...pack,ground:''}))
  assert.throws(()=>terrainKit({bounds:[0,0,1536,1536]},short,calm()),/dimensions/)
})

test('odd UTF-8 skyline spans share one page with aligned tree views',async()=>{
  const row=[1,8,'office',[0,0,10,0,10,10,0,10],'Töölö',1]
  if(encode([row]).byteLength%2===0)row[4]+='x'
  const trees=city.crowns!['0_0']
  const data=await decodeHorizon(encode({...pack,skyline:{'0_0':[row],'1_0':[]},
    crowns:{'0_0':trees,'2_0':trees}}),true)
  assert.ok(data.pages instanceof Map)
  const page=data.pages.get('0_0')
  assert.ok(page)
  const [both,sky,forest]=await readPage(page)
  assert.deepEqual(both.items?.rows(),[row])
  assert.deepEqual(sky.items?.rows(),[])
  assert.deepEqual(forest.payload,new Int16Array([500,310,400,687,2]))
  assert.equal(forest.payload?.buffer,both.items?.json.buffer)
  assert.equal(sky.payload,undefined)
  assert.equal(forest.items,undefined)
})

for(const mobile of [false,true])test(`restore evicted scenery after a cancelled visit (mobile=${mobile})`,async()=>{
  const data=await decodeHorizon(encode({...pack,skyline:{...city.skyline,'-16_-16':city.skyline['0_0']}}),true)
  assert.ok(data.pages instanceof Map)
  assert.equal(data.pages.size,2)
  const trees:unknown[]=[]
  const h=makeHorizon(data,{u:{skyMid:colour(),night:number(),snow:number()}},
    {makeTile(items){trees.push(items);return new Group()}},true,new Set(),mobile)
  const visit=(x:number)=>h.update(x,x,new Set(),400,mobile)
  visit(-3000)
  visit(0)
  await h.ready()
  h.pump(Infinity)
  assert.deepEqual([...h.byKey.keys()],['0_0'])
  assert.equal(trees.length,1)
  visit(-3000)
  await h.ready()
  assert.deepEqual([...h.byKey.keys()],['-16_-16'])
  visit(0)
  await h.ready()
  h.pump(Infinity)
  assert.deepEqual([...h.byKey.keys()],['0_0'])
  assert.equal(trees.length,2)
  assert.deepEqual(trees[1],trees[0])
})

const hex=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex')

test('the incremental digest matches at every block boundary and between updates',()=>{
  const data=randomBytes(70001)
  for(const size of [0,1,55,56,63,64,65,119,120,128,70001]){
    const hash=sha256()
    for(let at=0;at<size;at+=977)hash.update(data.subarray(at,Math.min(size,at+977)))
    assert.equal(hash.digest(),hex(data.subarray(0,size)),String(size))
    hash.update(data.subarray(size))
    assert.equal(hash.digest(),hex(data))
  }
})

test('terrain is released on its verified prefix and the skyline only on the whole file',async()=>{
  const file=Uint8Array.from(gzipSync(Buffer.from(JSON.stringify({...pack,
    skyline:Object.fromEntries(Array.from({length:40},(_,i)=>[i+'_0',[[1,8,'office',[0,0,10,0,10,10,0,10],randomBytes(4000).toString('hex'),1]]]))}))))
  // The two grids compress far better than the random skyline that follows.
  const bytes=Math.floor(file.length*.3),prefix={bytes,sha256:hex(file.subarray(0,bytes))}
  async function run(data:Uint8Array<ArrayBuffer>,sum=hex(file),lead:typeof prefix|undefined=prefix){
    const replies:HorizonReply[]=[]
    let read=0,release=()=>{}
    // With a prefix, keep the rest of the file back until the ground arrives.
    const ground=lead?.sha256===prefix.sha256?new Promise<void>(resolve=>{release=resolve}):undefined
    const body=new ReadableStream<Uint8Array<ArrayBuffer>>({async pull(c){
      if(read>data.length*.5)await ground
      if(read>=data.length)return c.close()
      c.enqueue(data.slice(read,read+=1500))
    }},{highWaterMark:0})
    const done=streamHorizon({url:'',sha256:sum,prefix:lead},body,r=>{
      if('progress' in r)return
      replies.push(r)
      release()
    })
    return {replies,error:await done.then(()=>undefined,String)}
  }
  const good=await run(file)
  assert.equal(good.error,undefined)
  const [first,last]=good.replies as [{terrain:HorizonTerrain},{pages:HorizonPages}]
  assert.deepEqual(first.terrain.h,heights)
  assert.deepEqual(first.terrain.ground,ground)
  assert.equal([...last.pages.values()].flat().flatMap(p=>p.entries).filter(e=>e.sky).length,40)
  const changed=file.slice()
  changed[changed.length-9]^=1
  const bad=await run(changed)
  assert.match(bad.error??'',/Changed|incorrect|invalid/i)
  assert.ok(!bad.replies.some(r=>'pages' in r))
  assert.equal((await run(file,hex(file),{bytes,sha256:hex(file)})).replies.length,0)
  const late=await run(file,hex(file),undefined)
  assert.equal(late.replies.length,2)
})

test('the skyline waits for the title to finish with the link',async()=>{
  const file=Uint8Array.from(gzipSync(Buffer.from(JSON.stringify({...pack,
    skyline:Object.fromEntries(Array.from({length:40},(_,i)=>[i+'_0',[[1,8,'office',[0,0,10,0,10,10,0,10],randomBytes(4000).toString('hex'),1]]]))}))))
  const bytes=Math.floor(file.length*.3),replies:string[]=[]
  let read=0,resume=()=>{},grounded=()=>{}
  const terrain=new Promise<void>(resolve=>{grounded=resolve})
  // Node inflates ahead of the parser, so arrive no faster than a network.
  const body=new ReadableStream<Uint8Array<ArrayBuffer>>({async pull(c){
    await new Promise(resolve=>setTimeout(resolve,2))
    if(read>=file.length)return c.close()
    c.enqueue(file.slice(read,read+=1500))
  }},{highWaterMark:0})
  const done=streamHorizon({url:'',sha256:hex(file),prefix:{bytes,sha256:hex(file.subarray(0,bytes))}},body,r=>{
    if('progress' in r)return
    replies.push(Object.keys(r)[0])
    grounded()
  },new Promise<void>(resolve=>{resume=resolve}))
  await terrain
  await new Promise(resolve=>setTimeout(resolve,20))
  assert.ok(read<bytes+4500,'read '+read+' of '+file.length)
  assert.deepEqual(replies,['terrain'])
  resume()
  await done
  assert.deepEqual(replies,['terrain','pages'])
})

test('only the terrain is requested before the title, with or without range support',async()=>{
  const file=Uint8Array.from({length:1000},(_,i)=>i*7),prefix={bytes:300,sha256:''}
  for(const mode of ['ranges','whole','whole later']){
    const asked:(string|null)[]=[]
    const get:typeof fetch=async(_,init)=>{
      const range=new Headers(init?.headers).get('range')
      asked.push(range)
      const honour=mode==='ranges'||mode==='whole later'&&asked.length===1
      return new Response(!honour||!range?file:range==='bytes=0-299'?file.slice(0,300):file.slice(300),{status:honour?206:200})
    }
    let resume=()=>{}
    const reader=(await openHorizon({url:'',sha256:'',prefix},new Promise<void>(resolve=>{resume=resolve}),get)).getReader()
    const got:number[]=[]
    const drained=(async()=>{for(;;){const {value,done}=await reader.read();if(done)return;got.push(...value)}})()
    await new Promise(resolve=>setTimeout(resolve,5))
    if(mode!=='whole')assert.deepEqual([asked.length,got.length],[1,300])
    resume()
    await drained
    assert.deepEqual(Uint8Array.from(got),file,mode)
    assert.deepEqual(asked,mode==='whole'?['bytes=0-299']:['bytes=0-299','bytes=300-'])
  }
})

test('a slow skyline leaves the first view usable and joins the last eye',async()=>{
  const {pages,...rest}=await decodeHorizon(encode(pack),true)
  let settle=(_:HorizonPages)=>{}
  const later=new Promise<HorizonPages>(resolve=>{settle=resolve})
  const h=makeHorizon({...rest,pages:later},{u:{skyMid:colour(),night:number(),snow:number()}},
    {makeTile:()=>new Group()},true)
  h.update(0,0,new Set(),1450)
  await h.ready()
  await h.ready(5)
  assert.equal(h.root.children.length,0)
  assert.ok(pages instanceof Map)
  settle(pages)
  await later
  await h.ready(5)
  h.pump(Infinity)
  assert.equal(h.root.children.length,1)
})

test('lost page storage leaves a gap without stopping the game',async()=>{
  const data=await decodeHorizon(encode(pack),true)
  assert.ok(data.pages instanceof Map)
  for(const page of data.pages.values())for(const part of page)part.body=new Blob(['lost'])
  const h=makeHorizon(data,{u:{skyMid:colour(),night:number(),snow:number()}},{makeTile:()=>new Group()},true)
  const warn=console.warn
  console.warn=()=>{}
  try{
    h.update(0,0,new Set(),1450)
    await h.ready()
    assert.equal(h.pump(Infinity),false)
    h.update(60,0,new Set(),1450)
  }finally{console.warn=warn}
})

test('terrain skirts close every gap between detail steps without hanging into rooms below',()=>{
  const field=(height:(x:number,z:number)=>number)=>Int16Array.from({length:193*193},(_,i)=>Math.round(height(i%193,Math.floor(i/193))*100))
  const flat=field(()=>12),slope=field((x,z)=>12+x*.1+z*.05)
  for(const edge of [0,1,2,3]){
    assert.equal(skirtDrop(flat,edge),.05)
    assert.ok(skirtDrop(slope,edge)<.1)
  }
  const rough=field(x=>12+(x%7)*.4)
  const line=(step:number,x:number)=>{
    const a=x-x%step
    return x===a?rough[x]:rough[a]+(rough[a+step]-rough[a])*(x-a)/step
  }
  let gap=0
  for(let x=0;x<=192;x++){
    const levels=[1,2,4].map(step=>line(step,x)/100)
    gap=Math.max(gap,Math.max(...levels)-Math.min(...levels))
  }
  assert.ok(gap>.5&&skirtDrop(rough,0)>=gap)
  assert.equal(skirtDrop(rough,1),.05)
})
