import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createServer} from 'node:http'
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import type {AddressInfo} from 'node:net'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Session,compare,duel,fate,memoryKill,pace,recoverStep,ride,table,testPhone,wanted} from '../qa/phone.mjs'
import {watch,type Look,type Report,type Timing} from '../qa/page/phone.mjs'

const ID='00000000-0000000000000001',listed=(productType:string|undefined,udid=ID)=>
  ({result:{devices:[{hardwareProperties:{udid,...productType&&{productType}}}]}})

test('only the two test phones may be driven',()=>{
  assert.equal(testPhone(listed('iPhone15,3'),ID),'iPhone 14 Pro Max')
  assert.equal(testPhone(listed('iPhone11,6'),ID),'iPhone XS Max')
  assert.throws(()=>testPhone(listed('iPhone17,1'),ID),/not one of the test phones/)
  assert.throws(()=>testPhone(listed('constructor'),ID),/not one of the test phones/)
  assert.throws(()=>testPhone(listed(undefined),ID),/not one of the test phones/)
  assert.throws(()=>testPhone(listed('iPhone15,3','another'),ID),/No single phone/)
  assert.throws(()=>testPhone({},ID),/No single phone/)
})

test('another phone is refused before anything but the list of phones is read',()=>{
  const folder=mkdtempSync(join(tmpdir(),'phone-'))
  try{
    // Stand-ins for Apple's tools. They write down how they were called.
    const calls=join(folder,'calls'),list=join(folder,'list')
    writeFileSync(join(folder,'xcrun'),`#!/bin/sh\necho "$2 $3" >>'${calls}'\nfor last;do :;done\ncp '${list}' "$last"\n`,{mode:0o755})
    writeFileSync(join(folder,'safaridriver'),`#!/bin/sh\necho safaridriver >>'${calls}'\nexit 1\n`,{mode:0o755})
    const calling=(model:string|undefined,error:RegExp)=>{
      writeFileSync(calls,'');writeFileSync(list,JSON.stringify(listed(model)))
      assert.throws(()=>execFileSync(process.execPath,['qa/phone.mjs','--device',ID,'--out',join(folder,'out')],{stdio:'pipe',env:{...process.env,PATH:folder+':/usr/bin:/bin'}}),error)
      return readFileSync(calls,'utf8').trim().split('\n')
    }
    for(const model of ['iPhone17,1','iPad14,1',undefined])assert.deepEqual(calling(model,/not one of the test phones/),['list devices'],String(model))
    assert.ok(calling('iPhone15,3',/safaridriver stopped/).includes('safaridriver'),'a test phone does get that far')
  }finally{rmSync(folder,{recursive:true,force:true})}
})

test('without a phone named, nothing starts',()=>{
  for(const args of [[],['--device','iPhone']])
    assert.throws(()=>execFileSync(process.execPath,['qa/phone.mjs',...args],{stdio:'pipe'}),/Name the phone/)
})

const report=(opened:string,ended:string,steps:string[]=[]):Report=>({opened,ended,steps,facts:{}})
test('a page that the system killed is told from one that failed',()=>{
  const after=(ended:string)=>({now:report('b','open'),past:[report('a',ended),report('0','error')]})
  assert.equal(fate(after('open'),'a'),'killed')
  assert.equal(fate(after('error'),'a'),'script error')
  assert.equal(fate(after('graphics lost'),'a'),'graphics lost')
  assert.equal(fate(after('closed'),'a'),'reloaded itself')
  // The new page has not got so far as to shelve the old record.
  assert.equal(fate({now:report('a','open'),past:[]},'a'),'killed')
  assert.equal(fate(after('open'),undefined),'gone, cause unknown')
})

test('reports about memory',()=>{
  const text='{"bug_type":"298"}\n'+JSON.stringify({memoryStatus:{pageSize:16384},processes:[
    {name:'com.apple.WebKit.WebContent',rpages:64000,lifetimeMax:96000,reason:'per-process-limit'},{name:'Mail',rpages:10}]})
  assert.deepEqual(memoryKill(text),[{name:'WebContent',mb:1000,most:1500,killed:'per-process-limit'}])
  assert.equal(memoryKill('no report'),undefined)
  assert.deepEqual(wanted({result:{files:[{name:'JetsamEvent-1.ips'},{name:'Mail-1.ips'},{relativePath:'Retired/com.apple.WebKit.WebContent-2.ips'}]}}),
    ['JetsamEvent-1.ips','Retired/com.apple.WebKit.WebContent-2.ips'])
})

test('pace and table',()=>{
  assert.deepEqual(pace([10,10,10,70]),{frames:4,fps:40,middle:10,slow:70,worst:70})
  assert.equal(pace([]),undefined)
  const step=(name:string,verdict:string)=>({name,verdict,pace:undefined,errors:[],lines:[],about:''})
  assert.match(table([[step('open','ok'),step('ride','killed')],[step('open','ok')]]),/\| open \| ok \| ok \|\n\| ride \| killed \| – \|/)
})

/** A phone that is only a script: it answers as Safari would, and `strike` can take its page away. */
async function pretend(strike:(what:string,phone:{die():void;hangUp():void;fail(why:string):void;trace(line:string):void})=>void){
  let state:Look={here:true,url:'',graphics:'webgpu',loading:false,problem:'',menu:true,riding:false,map:false,saved:true,view:'',size:'',builds:[],held:[],waits:[],rate:'1×',errors:[],gaps:[16,17],now:null,past:[]}
  let mark='',pages=0,gone=false
  const page=()=>{
    state={...state,problem:'',menu:true,riding:false,map:false,rate:'1×',past:state.now?[state.now,...state.past]:[],now:report('page '+ ++pages,'open',['0.1 page opened'])}
    mark=''
  }
  const phone={die:page,trace(line:string){state.now?.steps.push(line)},hangUp(){gone=true},fail(why:string){state.problem=why}}
  const press:Record<string,()=>void>={
    '#journeys [data-do="trip"]'(){Object.assign(state,{map:true})},
    '[data-do="launch"][data-mode="ride"]'(){Object.assign(state,{menu:false,map:false,riding:true})},
    '#journeys [data-do="continue"]'(){Object.assign(state,{menu:false,riding:true})},
    '#rate'(){const was=parseInt(state.rate);state.rate=(was===8?1:was*2)+'×'},
    '#hud [data-do="trip"]'(){state.map=true},
    '#page [data-do="close"]'(){state.map=false},
  }
  const answer=(path:string,body:Record<string,unknown>):unknown=>{
    if(path==='/session')return {sessionId:'1',capabilities:{}}
    const what=path.replace('/session/1','')
    if(what===''){strike('close',phone);return null}
    if(gone)throw Error('invalid session id')
    if(what==='/url'||what==='/refresh'){
      if(state.now)state.now.ended='closed'
      page()
      state.url=String(body.url??state.url)
      strike(what+' '+state.url,phone)
      return null
    }
    if(what==='/screenshot')return Buffer.from('picture').toString('base64')
    const args=body.args as [string,boolean?],code=String(body.script)
    if(code.includes('.click()')){
      press[args[0]]()
      strike(args[0],phone)
      return true
    }
    if(code.includes('lay('))return null
    if(code.includes('clock('))return null
    if(code.includes('timing('))return timed(20,10)
    if(args.length===1){[mark]=args;return null}
    return {...state,here:mark===args[0]}
  }
  const server=createServer((ask,reply)=>{
    let text=''
    ask.on('data',part=>{text+=String(part)}).on('end',()=>{
      try{reply.end(JSON.stringify({value:answer(ask.url??'',(text?JSON.parse(text):{}) as Record<string,unknown>)}))}
      catch(fault){reply.writeHead(404).end(JSON.stringify({value:{error:(fault as Error).message,message:''}}))}
    })
  })
  await new Promise<void>(done=>server.listen(0,'127.0.0.1',done))
  const {session}=await Session.open('http://127.0.0.1:'+(server.address() as AddressInfo).port,{})
  return {session,stop(){server.closeAllConnections();server.close()}}
}
test('the game leaves the page before closing even if navigation fails',async()=>{
  for(const fails of [false,true]){
    const seen:string[]=[]
    const {session,stop}=await pretend(what=>{
      seen.push(what)
      if(fails&&what.startsWith('/url'))throw Error('invalid session id')
    })
    try{
      await session.close()
      assert.deepEqual(seen,['/url about:blank','close'])
    }finally{stop()}
  }
})

test('a session on another device is closed without navigating it',async()=>{
  const seen:string[]=[]
  const {session,stop}=await pretend(what=>seen.push(what))
  try{
    await session.close(false)
    assert.deepEqual(seen,['close'])
  }finally{stop()}
})

const quick={ride:.05,maps:3,pause:.01,settle:.01}

test('a ride goes on after the page was killed, and says when',async()=>{
  const out=mkdtempSync(join(tmpdir(),'phone-'))
  let opens=0
  const {session,stop}=await pretend((what,phone)=>{
    if(what==='#hud [data-do="trip"]'&&++opens===2)phone.die()
  })
  try{
    const steps=await ride(session,'https://beta.example/webgpu/',['ride','fast','map'],out,quick)
    assert.deepEqual(steps.map(one=>one.name+': '+one.verdict),['open: ok','start a ride: ok','ride at 1x: ok','ride at 8x: ok','back to 1x: ok',
      'open the map 1: ok','close the map 1: ok','open the map 2: killed','open: ok','start a ride: ok','open the map 3: ok','close the map 3: ok'])
    assert.equal(readdirSync(out).length,steps.length,'a picture of every step')
    assert.deepEqual(steps[0].lines,['0.1 page opened'])
    assert.equal(steps[2].lines.length,0,'each line of the log comes once')
  }finally{stop();rmSync(out,{recursive:true,force:true})}
})

test('a lost session ends the run',async()=>{
  const out=mkdtempSync(join(tmpdir(),'phone-'))
  const {session,stop}=await pretend((what,phone)=>{if(what==='#rate')phone.hangUp()})
  try{
    const steps=await ride(session,'https://beta.example/',['ride','fast','map'],out,quick)
    assert.equal(steps.at(-1)?.name,'ride at 8x')
    assert.equal(steps.at(-1)?.verdict,'session lost')
    assert.deepEqual(steps.at(-1)?.lines,['0.1 page opened'])
    assert.equal(steps.at(-1)?.lostPage,'page 1')
  }finally{stop();rmSync(out,{recursive:true,force:true})}
})

test('reopening a lost ride reads only its own trace and leaves the recovery page',async()=>{
  const seen:string[]=[]
  const {session,stop}=await pretend((what,phone)=>{
    seen.push(what)
    if(seen.length===1)phone.trace('8.3 loading 45%')
  })
  const url='https://beta.example/'
  const step={name:'start a ride',verdict:'session lost',pace:undefined,about:'',errors:[],lines:['0.1 page opened'],lostPage:'page 1'}
  try{
    await session.go(url)
    await recoverStep(step,async()=>session,url)
    assert.deepEqual(step.lines,['0.1 page opened','8.3 loading 45%','ended: closed'])
    assert.deepEqual(seen,['/url '+url,'/url '+url,'/url about:blank','close'])
    assert.equal(step.verdict,'session lost')
  }finally{stop()}
})

test('a fresh automation session without the original trace keeps the last live poll',async()=>{
  const {session,stop}=await pretend(()=>{})
  const step={name:'start a ride',verdict:'session lost',pace:undefined,about:'',errors:[],lines:['8.3 loading 45%'],lostPage:'other'}
  try{
    await recoverStep(step,async()=>session,'https://beta.example/')
    assert.deepEqual(step.lines,['8.3 loading 45%'])
  }finally{stop()}
})

const timed=(gap:number,work:number,more:Partial<Timing>={}):Timing=>({frames:100,gap,work,width:390,height:844,left:[],graphics:'',riding:true,...more})
test('two versions are told apart by the middle of their rounds, and only with the same picture',()=>{
  const text=duel(['https://a','https://b'],[[timed(30,20),timed(20,12),timed(25,15)],[timed(18,9,{graphics:'webgpu'}),timed(22,11)]])
  assert.match(text,/\| https:\/\/a \| 25\.0 \(20\.0–30\.0\) \| 15\.0 \(12\.0–20\.0\) \| not said \| 3 \|/)
  assert.match(text,/\| https:\/\/b \| 20\.0 \(18\.0–22\.0\) \| 10\.0 \(9\.0–11\.0\) \| webgpu \| 2 \|/)
  assert.doesNotMatch(text,/not all of one size|left parts|kept up/)
  assert.match(duel(['a','b'],[[timed(30,20)],[timed(18,9,{width:300})]]),/not all of one size/)
  assert.match(duel(['a','b'],[[timed(30,20,{left:['reload']})],[timed(18,9)]]),/left parts/)
  assert.match(duel(['a','b'],[[timed(16.7,9)],[timed(16.7,5)]]),/kept up/)
})

test('a comparison needs two secure addresses, and still refuses other phones',()=>{
  const start=(compare:string)=>()=>execFileSync(process.execPath,['qa/phone.mjs','--device',ID,'--compare',compare],{stdio:'pipe',env:{...process.env,PATH:'/nowhere'}})
  assert.throws(start('https://a.example'),/two https addresses/)
  assert.throws(start('https://a.example,http://b.example'),/two https addresses/)
  assert.throws(start('https://a.example,https://b.example'),/xcrun/)
})

test('versions take turns in both orders, and one that does not start leaves the others their turns',async()=>{
  const out=mkdtempSync(join(tmpdir(),'phone-')),visited:string[]=[]
  const {session,stop}=await pretend(what=>{if(what.startsWith('/url'))visited.push(what.slice(-1))})
  const times={settle:0,ride:0,wait:5}
  try{
    const {rows,failed}=await compare(session,['https://a','https://b'],3,out,times)
    assert.equal(visited.join(''),'abbaab')
    assert.deepEqual([rows.map(row=>row.length),failed],[[3,3],[]])
    assert.equal(readdirSync(out).length,6)
  }finally{stop();rmSync(out,{recursive:true,force:true})}
  const second=await pretend((what,phone)=>{if(what.endsWith('https://b'))phone.fail('No WebGPU')})
  const again=mkdtempSync(join(tmpdir(),'phone-'))
  try{
    const {rows,failed}=await compare(second.session,['https://a','https://b'],2,again,times)
    assert.deepEqual(rows.map(row=>row.length),[2,0])
    assert.match(duel(['a','b'],rows,failed),/https:\/\/b says: No WebGPU/)
  }finally{second.stop();rmSync(again,{recursive:true,force:true})}
})

test('for a first ride every shader is new to the phone, and otherwise none is touched',()=>{
  const sent:string[]=[],names=['window','GPUDevice','requestAnimationFrame','setInterval','addEventListener','document','navigator'],before=names.map(name=>Object.getOwnPropertyDescriptor(globalThis,name)),say=console.error
  const set=(name:string,value:unknown)=>Object.defineProperty(globalThis,name,{configurable:true,writable:true,value})
  const vertex='fn main() {\n\n\treturn varyings;\n\n}',fragment='fn main() {\n\n\treturn output;\n\n}'
  try{
    for(const news of [0,417]){
      class Card{createShaderModule({code}:{code:string}){sent.push(code);return {}}createRenderPipelineAsync(){}createBuffer(){}createTexture(){}}
      set('window',{addEventListener(){},requestAnimationFrame(){}})
      set('GPUDevice',Card)
      set('requestAnimationFrame',()=>0)
      set('setInterval',()=>0)
      set('addEventListener',()=>{})
      set('document',{addEventListener(){}})
      set('navigator',{})
      watch('page',news)
      for(const code of [vertex,fragment])new Card().createShaderModule({code})
    }
  }finally{
    console.error=say
    names.forEach((name,i)=>{const was=before[i];if(was)Object.defineProperty(globalThis,name,was);else Reflect.deleteProperty(globalThis,name)})
  }
  assert.deepEqual(sent.slice(0,2),[vertex,fragment])
  assert.match(sent[2],/varyings\.builtinClipSpace = varyings\.builtinClipSpace \+ vec4<f32>\( 417e-24 \);\n\treturn varyings;/)
  assert.match(sent[3],/output\.color = output\.color \+ vec4<f32>\( 417e-24 \);\n\treturn output;/)
})
