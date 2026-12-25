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
  for(const name of ['colour','slope']){
    const file=new kit.KTX2File(new Uint8Array(readFileSync(${here('materials/')}+name+'.ktx2')))
    if(!file.isValid()||!file.startTranscoding())throw Error(name)
    const seen=[]
    for(let layer=0;layer<file.getLayers();layer++){
      const pixels=new Uint8Array(file.getImageTranscodedSizeInBytes(0,layer,0,6))
      if(!file.transcodeImage(pixels,0,layer,0,6,0,-1,-1))throw Error(name+layer)
      seen.push(new Set(pixels).size)
    }
    out[name]={width:file.getWidth(),height:file.getHeight(),levels:file.getLevels(),seen}
    file.close();file.delete()
  }
  console.log(JSON.stringify(out))
})`

test('the scans unpack where no code may come out of text, as in the desktop game',async()=>{
  const {stdout}=await promisify(execFile)(process.execPath,['--disallow-code-generation-from-strings','-e',unpack])
  const out=JSON.parse(stdout) as {banned:boolean}&Record<'colour'|'slope',{width:number;height:number;levels:number;seen:number[]}>
  assert.ok(out.banned)
  for(const [name,side,levels] of [['colour',1024,11],['slope',512,10]] as const){
    const {width,height,seen}=out[name]
    assert.deepEqual([width,height,out[name].levels,seen.length],[side,side,levels,5])
    assert.ok(seen.every(values=>values>100),name+' is not empty')
  }
})
