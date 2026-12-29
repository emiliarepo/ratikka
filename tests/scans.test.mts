import test from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'

const here=(name:string)=>JSON.stringify(fileURLToPath(new URL('../web/'+name,import.meta.url)))
// The same calls as in the worker of KTX2Loader. BC7 is what most computers get.
const unpack=`
const {readFileSync}=require('node:fs')
const BASIS=require('node:vm').runInThisContext('(function(self,require,__filename,__dirname){'+readFileSync(${here('vendor/basis/basis_transcoder.js')},'utf8')+';return BASIS})')(globalThis,require,'','')
let banned=false
try{Function('return 1')()}catch{banned=true}
const kit={wasmBinary:readFileSync(${here('vendor/basis/basis_transcoder.wasm')})}
BASIS(kit).then(()=>{
  kit.initializeBasis()
  const out={banned}
  for(const name of ['colour','slope','phone/colour','phone/slope']){
    const file=new kit.KTX2File(new Uint8Array(readFileSync(${here('materials/')}+name+'.ktx2')))
    if(!file.isValid()||!file.startTranscoding())throw Error(name)
    const seen=[]
    let bytes=0
    for(let layer=0;layer<file.getLayers();layer++){
      for(let mip=0;mip<file.getLevels();mip++){
        bytes+=file.getImageTranscodedSizeInBytes(mip,layer,0,6)
      }
      const pixels=new Uint8Array(file.getImageTranscodedSizeInBytes(0,layer,0,6))
      if(!file.transcodeImage(pixels,0,layer,0,6,0,-1,-1))throw Error(name+layer)
      seen.push(new Set(pixels).size)
    }
    out[name]={width:file.getWidth(),height:file.getHeight(),levels:file.getLevels(),bytes,seen}
    file.close();file.delete()
  }
  console.log(JSON.stringify(out))
})`

test('the scans unpack where no code may come out of text, as in the desktop game',async()=>{
  const {stdout}=await promisify(execFile)(process.execPath,['--disallow-code-generation-from-strings','-e',unpack])
  const out=JSON.parse(stdout) as {banned:boolean}&Record<string,{width:number;height:number;levels:number;bytes:number;seen:number[]}>
  assert.ok(out.banned)
  // Six BC7 layers, including the 4x4 blocks of the smallest mips, plus an RG8 map of wheel and foot traffic.
  assert.equal(out['phone/colour'].bytes+out['phone/slope'].bytes+512*512*2,3_146_048)
  for(const [name,side,levels] of [['colour',1024,11],['slope',512,10],['phone/colour',512,10],['phone/slope',256,9]] as const){
    const {width,height,seen}=out[name]
    assert.deepEqual([width,height,out[name].levels,seen.length],[side,side,levels,6])
    assert.ok(seen.every(values=>values>100),name+' is not empty')
  }
})

test('only the last requested bank appears and every discarded texture is released',async()=>{
  const {scanBanks}=await import('../web/render/materials.js')
  const {Texture}=await import('three')
  const released:string[]=[],shown:string[]=[],reads:string[]=[]
  function map(name:string){
    const t=new Texture()
    t.name=name
    t.addEventListener('dispose',()=>{released.push(name)})
    return t
  }
  const banks=scanBanks(async set=>{
    reads.push(set)
    return {colour:map(set),slope:map(set+' slope')}
  },maps=>shown.push(maps?.colour.name??'none'))
  const choose=(set:'none'|'small'|'full')=>banks(set,()=>{})
  const slow=choose('full')
  await Promise.all([slow,choose('small'),choose('small')])
  assert.deepEqual(reads,['full','small'])
  assert.deepEqual(shown,['small'])
  assert.deepEqual(released,['full','full slope'])
  await choose('full')
  await choose('none')
  assert.deepEqual(shown,['small','none','full','none'])
  assert.deepEqual(released,['full','full slope','small','small slope','full','full slope'])
  const late=choose('small')
  choose('none')
  await late
  assert.equal(shown.length,4)
  assert.equal(released.length,8)
})

test('a change of the graphics setting lays the scans on the walls once, not twice as strong',async()=>{
  const {scanEdition,scanned,showScans}=await import('../web/render/materials.js')
  const {Texture}=await import('three')
  const pair=()=>({colour:new Texture(),slope:new Texture()})
  showScans(pair())
  const first=scanEdition.value
  assert.equal(scanned.value,1)
  showScans(undefined)
  assert.equal(scanned.value,0)
  showScans(pair())
  assert.equal(scanned.value,1)
  assert.notEqual(scanEdition.value,first,'a parked material sees that the scans changed')
  showScans(undefined)
})
