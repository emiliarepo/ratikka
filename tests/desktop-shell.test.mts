import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import {runInNewContext} from 'node:vm'

const cjs=(name:string)=>readFileSync(new URL('../desktop/'+name+'.cjs',import.meta.url),'utf8')

test('desktop shell keeps its offline protocol and sandbox with emitted CommonJS',async()=>{
  let sandbox=false,schemes:unknown,requestHandler:unknown,permission:unknown,network:unknown
  let creditsRequested=false,frameHandler:unknown,openHandler:unknown
  let options:unknown,load=''
  const policy="default-src 'none'; script-src 'self'"
  const root='ratikka://app/'
  const ses={
    protocol:{handle:(scheme:string,handle:unknown)=>{assert.equal(scheme,'ratikka');requestHandler=handle}},
    webRequest:{onBeforeRequest:(handle:unknown)=>{network=handle}},
    setPermissionCheckHandler:(fn:unknown)=>{permission=fn},
    setPermissionRequestHandler:(fn:unknown)=>{assert.equal(typeof fn,'function')}
  }
  class Window{
    readonly webContents={
      on:(event:string,fn:unknown)=>{if(event==='will-frame-navigate')frameHandler=fn},
      setWindowOpenHandler:(fn:unknown)=>{if(!openHandler)openHandler=fn},
      getURL:()=>load
    }
    constructor(settings:unknown){options??=settings}
    async loadURL(url:string){
      if(url===root+'data.html')creditsRequested=true
      else load=url
    }
  }
  const electron={
    app:{enableSandbox(){sandbox=true},whenReady:async()=>{}},
    protocol:{registerSchemesAsPrivileged:(value:unknown)=>{schemes=value}},
    session:{defaultSession:ses},Menu:{setApplicationMenu:(value:unknown)=>assert.equal(value,null)},
    BrowserWindow:Window,
    shell:{openExternal:()=>{throw Error('An offscreen fixture must not open an external window')}}
  }
  const readFile=async(name:string)=>{
    const file=path.basename(name)
    if(file==='index.html')return Buffer.from('local index')
    if(file==='data.html')return Buffer.from('local credits')
    throw Error('missing fixture')
  }
  const files={'play/index.html':'fixture','data.html':'fixture','unavailable.js':'fixture'}
  const module={exports:{}}
  const exports:Record<string,unknown>={}
  module.exports=exports
  function requireMock(name:string):unknown {
    if(name==='electron')return electron
    if(name==='node:path')return path.posix
    if(name==='node:fs/promises')return {readFile}
    if(name==='./update.cjs')return {findUpdate:async()=>{throw Error('A test run must stay offline')}}
    if(name==='./assets.json')return {files,policy}
    throw Error('Unexpected mocked module '+name)
  }
  runInNewContext(cjs('shell'),{module,exports,require:requireMock,__dirname:'/offline-app',Response})
  assert.equal(sandbox,true)
  assert.equal(JSON.stringify(schemes),JSON.stringify([{scheme:'ratikka',privileges:{
    standard:true,secure:true,supportFetchAPI:true,corsEnabled:true
  }}]))
  const {start}=exports
  assert.ok(typeof start==='function')
  assert.ok(await start(true) instanceof Window)
  assert.equal(load,root+'play/index.html?qa')
  assert.equal(JSON.stringify(options),JSON.stringify({width:1280,height:800,show:false,backgroundColor:'#102e32',icon:'/offline-app/icon.png',
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,nodeIntegrationInWorker:false,
      webSecurity:true,devTools:true,offscreen:true,backgroundThrottling:false}}))
  assert.ok(typeof requestHandler==='function')
  const response:unknown=await requestHandler({url:root+'play/index.html?qa',method:'GET'})
  assert.ok(response instanceof Response)
  assert.equal(await response.text(),'local index')
  assert.equal(response.headers.get('Content-Type'),'text/html; charset=utf-8')
  assert.equal(response.headers.get('Content-Security-Policy'),policy)
  assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff')
  for(const [url,method] of [[root+'play/index.html','POST'],[root+'unavailable.js','GET'],['ratikka://other/index.html','GET'],[root,'GET'],[root+'index.html','GET']]){
    const rejected:unknown=await requestHandler({url,method})
    assert.ok(rejected instanceof Response)
    assert.equal(rejected.status,404)
  }
  const update:unknown=await requestHandler({url:root+'update.json',method:'GET'})
  assert.ok(update instanceof Response)
  assert.equal(update.status,204)
  assert.ok(typeof permission==='function')
  assert.equal(permission({getURL:()=>root+'play/index.html?qa'},'pointerLock'),true)
  assert.equal(permission({getURL:()=>root+'play/index.html'},'fullscreen'),true)
  assert.equal(permission(null,'pointerLock'),false)
  assert.equal(permission({getURL:()=>root+'data.html'},'pointerLock'),false)
  assert.equal(permission({getURL:()=>root+'play/index.html?qa'},'clipboard-read'),false)
  assert.ok(typeof openHandler==='function')
  assert.equal(JSON.stringify(openHandler({url:root+'data.html'})),JSON.stringify({action:'deny'}))
  assert.equal(creditsRequested,true)
  assert.ok(typeof frameHandler==='function')

  // The game itself may only ask for today's weather and the real trains, whether it reads or posts a question.
  const stopped=(url:string,method:string)=>{
    let cancel:boolean|undefined
    assert.ok(typeof network==='function')
    network({url,method},(answer:{cancel:boolean})=>{cancel=answer.cancel})
    return cancel
  }
  const trains='https://rata.digitraffic.fi/api/'
  assert.equal(stopped(trains+'v2/graphql/graphql','POST'),true)
  await start(false)
  for(const method of ['OPTIONS','POST'])assert.equal(stopped(trains+'v2/graphql/graphql',method),false)
  assert.equal(stopped(trains+'v1/live-trains/station/PSL?version=0','GET'),false)
  for(const url of [trains+'v1/trains/latest','https://rata.digitraffic.fi.example/api/v2/graphql/graphql'])assert.equal(stopped(url,'POST'),true)
})

test('CommonJS launcher wires close before starting the shell',()=>{
  const flow:string[]=[]
  const host={app:{on(event:string,_listener:unknown){flow.push(event)},exit(){throw Error('unexpected exit')},
    commandLine:{appendSwitch(name:string){flow.push(name)}}}}
  function requireMock(name:string):unknown {
    if(name==='electron')return host
    if(name==='node:path')return path.posix
    if(name==='./shell.cjs'){
      flow.push('load shell')
      return {async start(){flow.push('start')}}
    }
    throw Error('Unexpected mocked module '+name)
  }
  runInNewContext(cjs('main'),{exports:{},require:requireMock,console,process:{platform:'linux',execPath:'/opt/ratikka'}})
  assert.deepEqual(flow,['window-all-closed','force_high_performance_gpu','load shell','start'])
})
