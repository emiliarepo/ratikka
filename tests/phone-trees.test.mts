import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync} from 'node:fs'
import {createRequire} from 'node:module'
import {runInThisContext} from 'node:vm'
import {phonePaintings,SEASONS} from './fixtures/phone-painting.mjs'

// The leaves were the largest picture on a phone's graphics card, 21.3 MB, and a page that takes too much there loses all of it.
const MOST=5.5*2**20,FILE=700_000
const web=(name:string)=>new URL('../web/'+name,import.meta.url)
// First of all, because it makes a phone of this page.
const painted=await phonePaintings()
const {CompressedTexture,DirectionalLight,HemisphereLight,InstancedMesh,PerspectiveCamera,RGBA_ETC2_EAC_Format,SRGBColorSpace,Scene}=await import('three')
const {WebGPURenderer}=await import('three/webgpu')
const {bePage,createCard}=await import('./fixtures/gpu-card.mjs')
const {createFlora}=await import('../web/town/flora/index.js'),{FloraMaterial}=await import('../web/town/flora/shader.js')
const {packedSheets}=await import('../web/town/flora/packed.js')
type Season=typeof SEASONS[number]

test('the packed trees are those that the painter paints now',()=>{
  assert.deepEqual(painted,JSON.parse(readFileSync(new URL('../scripts/tree_sheets.json',import.meta.url),'utf8')),
    'The painter or the models of the trees have changed. Run scripts/tree_sheets.py, look at the trees on a phone and commit what it writes')
})

interface Packed {isValid():boolean;startTranscoding():boolean;getWidth():number;getHeight():number;getLevels():number;getHasAlpha():number
  getImageTranscodedSizeInBytes(mip:number,layer:number,face:number,format:number):number
  transcodeImage(out:Uint8Array,mip:number,layer:number,face:number,format:number,...rest:number[]):number}
interface Kit {initializeBasis():void;KTX2File:new(data:Uint8Array)=>Packed}
test('the trees of a season take a quarter of the painted sheet on the card and well under a megabyte to load',async()=>{
  const load=runInThisContext(`(function(self,require,__filename,__dirname){${readFileSync(web('vendor/basis/basis_transcoder.js'),'utf8')};return BASIS})`) as (...page:unknown[])=>(kit:object)=>Promise<void>
  const kit={wasmBinary:readFileSync(web('vendor/basis/basis_transcoder.wasm'))}
  await load(globalThis,createRequire(import.meta.url),'','')(kit)
  const {initializeBasis,KTX2File}=kit as unknown as Kit
  initializeBasis()
  for(const season of SEASONS){
    const name=web(`materials/trees/${season}.ktx2`),file=new KTX2File(new Uint8Array(readFileSync(name)))
    assert.ok(statSync(name).size<=FILE,`${season}: ${statSync(name).size} bytes to load`)
    assert.ok(file.isValid()&&file.startTranscoding())
    assert.deepEqual([file.getWidth(),file.getHeight(),file.getLevels(),!!file.getHasAlpha()],[2048,2048,12,true])
    // ETC2, BC7 and ASTC.
    for(const format of [1,6,10]){
      let bytes=0
      for(let mip=0;mip<12;mip++)bytes+=file.getImageTranscodedSizeInBytes(mip,0,0,format)
      assert.ok(bytes<=MOST,`${season}: ${bytes} bytes on the card`)
    }
    // The sheet lies upside down, as the card holds a painted one. Bark fills its last column, and the lower left corner is empty.
    const side=16,small=new Uint8Array(4*side*side)
    assert.ok(file.transcodeImage(small,7,0,0,13,0,-1,-1))
    const alpha=(x:number,y:number)=>small[4*((side-1-y)*side+x)+3]
    assert.ok(alpha(14,5)>200&&alpha(14,13)>200&&alpha(1,13)<20,season+' stands on its head')
  }
})

/** Trees beside a road, drawn on a card that holds nothing. */
async function street(packed?:Parameters<typeof createFlora>[1]){
  bePage()
  const card=createCard()
  card.plug()
  const device=await (await navigator.gpu.requestAdapter())!.requestDevice(),{createTexture}=device
  ;(device.features as Set<string>).add('texture-compression-etc2')
  const display=new WebGPURenderer({canvas:card.canvas,device}),pictures:string[]=[]
  await display.init()
  display.setSize(8,8,false)
  device.createTexture=how=>{
    const {width,height}=how.size as GPUExtent3DDict
    if(width>=1024)pictures.push([width,height,how.format,how.mipLevelCount].join(' '))
    return createTexture.call(device,how)
  }
  const flora=createFlora(undefined,packed),scene=new Scene(),eye=new PerspectiveCamera(60,1,.1,500)
  eye.position.set(0,2,12)
  const plants=[0,1,2,3].map(i=>[i*4-6,0,0,9,['birch','linden','pine','spruce'][i],i+3] as const)
  const tile=flora.makeTile(plants,2,true),near=flora.makeTile(plants,0,true)
  scene.add(tile,near,new HemisphereLight(),new DirectionalLight())
  const tints=()=>tile.children.flatMap(o=>o instanceof InstancedMesh?[...o.instanceColor!.array]:[]).join()
  return {flora,pictures,tints,draw:()=>{display.render(scene,eye)},worn:()=>near.children.flatMap(o=>o instanceof InstancedMesh&&o.material instanceof FloraMaterial?[o.material.atlas]:[])[0],
    end(){flora.dispose();display.dispose()}}
}
const sheet=(name:string)=>{
  const mips=Array.from({length:12},(_,i)=>({width:2048>>i||1,height:2048>>i||1,data:new Uint8Array(16*Math.ceil((2048>>i||1)/4)**2)}))
  const map=new CompressedTexture(mips,2048,2048,RGBA_ETC2_EAC_Format)
  return Object.assign(map,{name,colorSpace:SRGBColorSpace,needsUpdate:true})
}

test('a phone draws its trees from the packed sheet of the season and paints none',async()=>{
  const asked:Season[]=[],gone:string[]=[]
  let answer=()=>{}
  const {flora,pictures,tints,draw,worn,end}=await street(season=>{
    asked.push(season)
    return new Promise(done=>{answer=()=>{
      const map=sheet(season)
      map.addEventListener('dispose',()=>gone.push(season))
      done(map)
    }})
  })
  flora.update({season:'summer'})
  draw()
  assert.deepEqual(pictures,[],'nothing is painted while the sheet is on its way')
  answer()
  await flora.ready()
  draw()
  assert.deepEqual([worn().name,pictures],['summer',['2048 2048 etc2-rgba8unorm-srgb 12']])
  // The colours of a tree change together with its leaves, not a moment before.
  const green=tints()
  flora.update({season:'winter'})
  flora.update({season:'winter'})
  draw()
  assert.deepEqual([asked,worn().name,tints()===green],[['summer','winter'],'summer',true])
  answer()
  await flora.ready()
  draw()
  assert.deepEqual([worn().name,tints()===green,gone,pictures.length],['winter',false,['summer'],2])
  end()
})

test('a start does not wait long for trees that take their time',async()=>{
  let come=()=>{}
  const {flora,worn,end}=await street(season=>new Promise(done=>{come=()=>{done(sheet(season))}}))
  void flora.load('winter')
  await flora.ready(5)
  assert.equal(worn().name,'')
  come()
  await flora.ready(5_000)
  assert.equal(worn().name,'winter','they appear when they are here')
  end()
})

test('only the last season that was asked for appears',async()=>{
  const answers=new Map<Season,()=>void>(),{flora,worn,end}=await street(season=>new Promise(done=>answers.set(season,()=>{done(sheet(season))})))
  const first=flora.load('summer'),last=flora.load('autumn')
  answers.get('autumn')!()
  answers.get('summer')!()
  await Promise.all([first,last])
  assert.equal(worn().name,'autumn')
  end()
})

test('trees whose sheet does not come are painted as before',async()=>{
  const {warn}=console,said:unknown[]=[]
  console.warn=(...what:unknown[])=>{said.push(what[0])}
  const {flora,pictures,draw,end}=await street(()=>Promise.reject(Error('404')))
  try{
    await flora.load('winter')
    draw()
    assert.deepEqual(pictures,['2048 2048 rgba8unorm-srgb 12'])
    flora.update({season:'summer'})
    draw()
    assert.equal(said.length,1)
  }finally{
    console.warn=warn
    end()
  }
})

test('a card that cannot read packed pictures gets the painted sheet',()=>{
  const display=(api:string,...can:string[])=>({api,hasFeature:(name:string)=>can.includes(name),initTexture(){}})
  for(const kind of ['astc','etc2','bc'])assert.ok(packedSheets(display('WebGPU','texture-compression-'+kind)))
  assert.equal(packedSheets(display('WebGPU','float32-filterable')),undefined)
  assert.equal(packedSheets(display('WebGL','texture-compression-etc2')),undefined)
})
