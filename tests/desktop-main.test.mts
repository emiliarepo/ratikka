import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {runInNewContext} from 'node:vm'

type Gone=(event:unknown,gone:{type:string;reason:string})=>void
const code=readFileSync(new URL('../desktop/main.cjs',import.meta.url),'utf8')

/** Start the app with this program and say which switches Chromium gets. */
function start(execPath:string,platform='win32',chdir=(_:string)=>{}){
  const switches=new Map<string,string|undefined>(),heard=new Map<string,unknown>()
  let started=0
  const app={
    on:(event:string,listener:unknown)=>{heard.set(event,listener)},quit(){},exit(){},
    commandLine:{appendSwitch:(name:string,value?:string)=>{switches.set(name,value)},removeSwitch:(name:string)=>{switches.delete(name)}}
  }
  const modules:Record<string,unknown>={electron:{app},'node:path':path.win32,'./shell.cjs':{start:async()=>{started++}}}
  runInNewContext(code,{exports:{},require:(name:string)=>modules[name],process:{execPath,platform,chdir},console:{error(){}}})
  assert.equal(started,1)
  return {switches,gone:heard.get('child-process-gone') as Gone|undefined}
}

test('on Windows the graphics process gets room for all shaders, from any folder',()=>{
  let folder=''
  const {switches,gone}=start('C:\\My Games\\RATIKKA.exe','win32',to=>{folder=to})
  assert.equal(folder,'C:\\My Games')
  assert.equal(switches.get('gpu-launcher'),'RATIKKA.exe --gpu-disk-cache-size-kb=262144')
  assert.equal(switches.get('gpu-disk-cache-size-kb'),'262144')
  assert.ok(gone)
  gone(null,{type:'GPU',reason:'crashed'})
  gone(null,{type:'Utility',reason:'launch-failed'})
  assert.ok(switches.has('gpu-launcher'))
  gone(null,{type:'GPU',reason:'launch-failed'})
  assert.equal(switches.has('gpu-launcher'),false)
})

test('the app starts in the ordinary way where the launcher could fail',()=>{
  const locked=()=>{throw Error('no such folder')}
  for(const {switches} of [start('C:\\Games\\RATIKKA (1).exe'),start('C:\\Games\\RATIKKA.exe','win32',locked),start('/opt/ratikka','linux'),start('/Applications/RATIKKA','darwin')])
    assert.deepEqual([...switches.keys()],['force_high_performance_gpu'])
})
