/** Rides on a real iPhone by itself, over a cable. Read docs/phone-check.md first.
 *
 *   node qa/phone.mjs --device UDID [--url ADDRESS] [--runs 3] [--only ride,fast,map,reload,shadows]
 *
 * Everything it collects goes to .local/phone, which Git ignores. */
import {execFile,spawn} from 'node:child_process'
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {parseArgs,promisify} from 'node:util'
import {look,watch,type Look,type Report} from './page/phone.mjs'

/** The only models this may touch. It refuses every other one. */
const TEST_PHONES:Readonly<Record<string,string>>={'iPhone15,3':'iPhone 14 Pro Max','iPhone11,4':'iPhone XS Max','iPhone11,6':'iPhone XS Max'}
const sleep=(ms:number)=>new Promise(done=>setTimeout(done,ms))
const record=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value)

/** Every value with this name, however deep. Apple moves them between versions of its tool. */
function values(of:unknown,name:string):string[]{
  if(Array.isArray(of))return of.flatMap(one=>values(one,name))
  if(!record(of))return []
  return Object.entries(of).flatMap(([key,value])=>key===name&&typeof value==='string'?[value]:values(value,name))
}
/** Says which model this is, or throws unless it surely is one of the test phones. `list` is what `devicectl list devices` wrote. */
export function testPhone(list:unknown,device:string){
  const devices=record(list)&&record(list.result)&&Array.isArray(list.result.devices)?list.result.devices as unknown[]:[]
  const found=devices.filter(one=>values(one,'udid').includes(device))
  if(found.length!==1)throw Error('No single phone with this UDID is known to this Mac. Connect it, unlock it and trust the Mac.')
  const models=[...new Set(values(found[0],'productType'))]
  if(models.length!==1||!Object.hasOwn(TEST_PHONES,models[0]))throw Error('This model is not one of the test phones, so nothing was done.')
  return TEST_PHONES[models[0]]
}

export class DriverError extends Error{
  constructor(readonly code:string,message:string){super(code+': '+message.slice(0,200))}
}
/** The few WebDriver commands that this needs. */
export class Session{
  private constructor(private readonly base:string){}
  private static async ask(address:string,method:string,body?:object,ms=90000):Promise<unknown>{
    let answer:Response,said:unknown
    try{
      answer=await fetch(address,{method,signal:AbortSignal.timeout(ms),...body&&{body:JSON.stringify(body),headers:{'content-type':'application/json'}}})
      said=await answer.json()
    }catch(fault){throw new DriverError('no answer',String(fault))}
    const value=record(said)?said.value:undefined
    if(!answer.ok)throw new DriverError(record(value)?String(value.error):'HTTP '+answer.status,record(value)?String(value.message):'')
    return value
  }
  static async open(driver:string,capabilities:object){
    const made=await Session.ask(driver+'/session','POST',{capabilities:{alwaysMatch:capabilities}},180000)
    if(!record(made)||typeof made.sessionId!=='string')throw Error('safaridriver gave no session')
    return {session:new Session(driver+'/session/'+made.sessionId),got:made.capabilities}
  }
  private ask(method:string,path:string,body?:object,ms?:number){return Session.ask(this.base+path,method,body,ms)}
  go(url:string){return this.ask('POST','/url',{url})}
  reload(){return this.ask('POST','/refresh',{})}
  async run<A extends unknown[],R>(code:(...all:A)=>R,...args:A){
    return await this.ask('POST','/execute/sync',{script:`return (${code.toString()})(...arguments)`,args},30000) as R
  }
  async press(find:string){
    const found=await this.ask('POST','/element',{using:'css selector',value:find})
    const id=record(found)?Object.values(found)[0]:undefined
    if(typeof id!=='string')throw new DriverError('no such element',find)
    await this.ask('POST',`/element/${id}/click`,{})
  }
  async picture(){return Buffer.from(String(await this.ask('GET','/screenshot')),'base64')}
  async close(){await this.ask('DELETE','').catch(()=>undefined)}
}

/** Codes after which there is no page left to ask. */
const GONE=new Set(['invalid session id','no such window','no answer','session not created'])
/** How a page ended that is no longer the one we marked. `opened` names its session in the game's own record. */
export function fate(after:Pick<Look,'now'|'past'>,opened:string|undefined){
  const was=[after.now,...after.past].find(one=>one?.opened===opened&&opened!==undefined)
  if(!was)return 'gone, cause unknown'
  // A script that can still write says why. The system kills a page without a word.
  return ({error:'script error','graphics lost':'graphics lost',closed:'reloaded itself'} as Record<string,string|undefined>)[was.ended]??'killed'
}
export function pace(gaps:readonly number[]){
  if(!gaps.length)return undefined
  const sorted=[...gaps].sort((a,b)=>a-b),at=(share:number)=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*share))]
  return {frames:sorted.length,fps:Math.round(sorted.length*1000/sorted.reduce((sum,one)=>sum+one,0)),middle:at(.5),slow:at(.95),worst:at(1)}
}
/** What a report of the system about lack of memory says about the page. Undefined if it is about something else. */
export function memoryKill(text:string){
  const cut=text.indexOf('\n')
  let body:unknown
  try{body=JSON.parse(text.slice(cut+1))}catch{return undefined}
  if(!record(body)||!Array.isArray(body.processes))return undefined
  const size=record(body.memoryStatus)&&typeof body.memoryStatus.pageSize==='number'?body.memoryStatus.pageSize:16384
  return (body.processes as unknown[]).filter(record).filter(one=>String(one.name).startsWith('com.apple.WebKit'))
    .map(one=>({name:String(one.name).replace('com.apple.WebKit.',''),mb:Math.round(Number(one.rpages)*size/1048576),
      most:Math.round(Number(one.lifetimeMax)*size/1048576),killed:typeof one.reason==='string'?one.reason:''}))
}

interface Step {name:string;verdict:string;pace:ReturnType<typeof pace>;errors:string[];lines:string[];about:string}
class Trouble extends Error{}
/** One run through the chosen parts, each a list of steps. */
export async function ride(session:Session,url:string,parts:readonly string[],out:string,times={ride:60,shadows:125,maps:5,pause:3}){
  const steps:Step[]=[],heard=new Set<string>()
  let mark='',opened:string|undefined,marks=0
  const lines=(all:readonly (Report|null)[])=>all.flatMap(one=>one?[...one.steps,...one.ended==='open'?[]:['ended: '+one.ended]].map(line=>[one.opened,line] as const):[])
    .filter(([when,line])=>!heard.has(when+line)&&heard.add(when+line)).map(([,line])=>line)
  const see=async(take=false)=>{
    for(let tries=0;;tries++)try{
      const at=await session.run(look,mark,take)
      if(at.here&&at.now)opened=at.now.opened
      return at
    }catch(fault){
      if(!(fault instanceof DriverError)||GONE.has(fault.code))throw fault
      // The page may be between two documents just now.
      if(tries===5)throw new Trouble('the page does not answer, '+fault.message)
      await sleep(1000)
    }
  }
  const alive=(at:Look)=>{
    if(!at.here)throw new Trouble(fate(at,opened))
    if(at.problem)throw new Trouble('script error')
    return at
  }
  const until=async(what:string,ready:(at:Look)=>boolean,seconds:number)=>{
    for(const end=Date.now()+seconds*1000;;await sleep(700)){
      const at=alive(await see())
      if(ready(at))return at
      if(Date.now()>end)throw new Trouble('waited in vain for '+what)
    }
  }
  const stay=async(seconds:number)=>{
    for(const end=Date.now()+seconds*1000;Date.now()<end;await sleep(Math.min(5000,Math.max(0,end-Date.now()))))alive(await see())
  }
  const arrive=async(go:()=>Promise<unknown>)=>{
    mark='page '+ ++marks
    opened=undefined
    await go()
    await session.run(watch,mark)
    return until('the menu',at=>at.menu&&!at.loading,180)
  }
  const begin=async()=>{
    await session.press('#journeys [data-do="trip"]')
    await until('the trip page',at=>at.map,30)
    await session.press('[data-do="launch"][data-mode="ride"]')
    await until('the ride',at=>at.riding&&!at.loading&&!at.map,180)
  }
  const speed=async(want:number)=>{
    for(let tries=0;tries<8;tries++){
      if((await see()).rate===want+'×')return
      await session.press('#rate')
      await sleep(400)
    }
    throw new Trouble('speed '+want+'× did not come')
  }
  let lost=false,ready=false
  const step=async(name:string,run:()=>Promise<unknown>)=>{
    if(lost)return false
    const own:Step={name,verdict:'ok',pace:undefined,errors:[],lines:[],about:''}
    try{await run()}
    catch(fault){
      lost=fault instanceof DriverError&&GONE.has(fault.code)
      own.verdict=lost?'session lost':fault instanceof Trouble?fault.message:fault instanceof DriverError?'could not press, '+fault.message:'tool fault, '+String(fault)
      ready=false
    }
    if(!lost)try{
      const at=await see(true)
      Object.assign(own,{pace:pace(at.gaps),errors:[...at.errors,...at.problem?[at.problem]:[]],lines:lines([...[...at.past].reverse(),at.now]),about:at.graphics})
      if(own.verdict==='ok'&&own.errors.length)own.verdict='errors on the page'
      writeFileSync(join(out,`${String(steps.length+1).padStart(2,'0')}-${name.replace(/\W+/g,'-')}.png`),await session.picture())
    }catch(fault){
      if(fault instanceof DriverError&&GONE.has(fault.code))lost=true
      if(own.verdict==='ok')own.verdict=lost?'session lost':String(fault)
    }
    steps.push(own)
    console.log(`  ${name}: ${own.verdict}${own.pace?`, ${own.pace.fps} fps, slow frames ${own.pace.slow} ms, longest ${own.pace.worst} ms`:''}`)
    return own.verdict==='ok'||own.verdict==='errors on the page'
  }
  /** On a ride at the asked address. After a fault, start over there. */
  const riding=async(address=url)=>{
    if(ready)return true
    return ready=await step('open',()=>arrive(()=>session.go(address)))&&await step('start a ride',begin)
  }
  for(const part of parts){
    if(part==='ride'&&await riding())await step('ride at 1x',async()=>{await speed(1);await see(true);await stay(times.ride)})
    if(part==='fast'&&await riding()){
      await step('ride at 8x',async()=>{await speed(8);await see(true);await stay(times.ride)})
      if(ready)await step('back to 1x',()=>speed(1))
    }
    if(part==='map')for(let i=1;i<=times.maps&&await riding();i++){
      await step('open the map '+i,async()=>{await session.press('#hud [data-do="trip"]');await until('the map',at=>at.map,30);await sleep(times.pause*1000);alive(await see())})
      if(ready)await step('close the map '+i,async()=>{await session.press('#page [data-do="close"]');await until('the ride',at=>at.riding&&!at.map,60);await stay(times.pause)})
    }
    if(part==='reload'&&await riding()){
      // The game saves every 12 seconds.
      ready=await step('wait for a save',()=>stay(14))&&await step('reload',()=>arrive(()=>session.reload()))&&await step('continue the ride',async()=>{
        await session.press('#journeys [data-do="continue"]')
        await until('the ride',at=>at.riding&&!at.loading,180)
        await stay(20)
      })
    }
    if(part==='shadows'){
      const address=new URL(url)
      address.searchParams.set('shadowturns','')
      ready=false
      if(await riding(address.href))await step('ride with ?shadowturns',()=>stay(times.shadows))
      ready=false
    }
  }
  return steps
}

/** One table over all runs: what happened, and the frame rate. */
export function table(runs:readonly (readonly Step[])[]){
  const names=[...new Set(runs.flatMap(steps=>steps.map(one=>one.name)))]
  const cell=(steps:readonly Step[],name:string)=>{
    const all=steps.filter(one=>one.name===name),last=all.at(-1)
    if(!last)return '–'
    const bad=all.find(one=>one.verdict!=='ok')
    return [bad?.verdict??'ok',...last.pace?[`${last.pace.fps} fps, ${last.pace.slow} / ${last.pace.worst} ms`]:[],...all.length>1?[all.length+' times']:[]].join(', ').replaceAll('|','/')
  }
  return ['| Step | '+runs.map((_,i)=>'Run '+(i+1)).join(' | ')+' |','| --- |'+' --- |'.repeat(runs.length),
    ...names.map(name=>`| ${name} | ${runs.map(steps=>cell(steps,name)).join(' | ')} |`),'','Frames: per second, then the slowest one in twenty and the longest gap.'].join('\n')
}

const execute=promisify(execFile)
/** Run Apple's tool for one device and read what it wrote. */
async function devicectl(args:readonly string[]):Promise<unknown>{
  const folder=mkdtempSync(join(tmpdir(),'phone-')),file=join(folder,'answer.json')
  try{
    await execute('xcrun',['devicectl',...args,'--timeout','60','--json-output',file])
    return JSON.parse(readFileSync(file,'utf8')) as unknown
  }finally{rmSync(folder,{recursive:true,force:true})}
}
const strings=(of:unknown):string[]=>typeof of==='string'?[of]:Array.isArray(of)?of.flatMap(strings):record(of)?Object.values(of).flatMap(strings):[]
/** Reports about memory and about WebKit. The rest of what the phone keeps is nobody's business. */
export const wanted=(list:unknown)=>[...new Set(strings(record(list)?list.result:undefined).filter(name=>/(^|\/)(JetsamEvent|com\.apple\.WebKit)[^/]*\.ips$/.test(name)))]
const reports=async(device:string)=>wanted(await devicectl(['device','info','files','--device',device,'--domain-type','systemCrashLogs']))

async function main(){
  const {values:given}=parseArgs({options:{device:{type:'string'},url:{type:'string',default:'https://beta.ratikka.pages.dev/webgpu/'},
    runs:{type:'string',default:'3'},only:{type:'string',default:'ride,fast,map,reload,shadows'},out:{type:'string',default:'.local/phone'},port:{type:'string',default:'4723'}}})
  const {device,url}=given,runs=Number(given.runs),parts=given.only.split(',')
  if(!device||!/^[0-9A-Fa-f-]{24,40}$/.test(device))throw Error('Name the phone with --device UDID. This never picks one by itself.')
  if(!Number.isInteger(runs)||runs<1||parts.some(one=>!['ride','fast','map','reload','shadows'].includes(one)))throw Error('Check --runs and --only.')
  if(new URL(url).protocol!=='https:')throw Error('Give a https address.')
  const model=testPhone(await devicectl(['list','devices','--filter',`Identifier = '${device}'`]),device)
  const out=resolve(given.out,new Date().toISOString().slice(0,19).replaceAll(':','-'))
  mkdirSync(out,{recursive:true})
  console.log(model+', '+runs+' runs of '+parts.join(', ')+' at '+url)
  const known=await reports(device).catch((fault:unknown)=>{console.log('Reports about memory cannot be read: '+String(fault).slice(0,300));return undefined})
  const driver=spawn('safaridriver',['--port',given.port],{stdio:'inherit'}),address='http://localhost:'+given.port
  let ended=false
  driver.once('exit',()=>{ended=true})
  const all:Step[][]=[]
  try{
    // Another driver on this port would answer in its place, so give this one time to say that it cannot start.
    await sleep(1500)
    for(let tries=0;tries<20&&!ended&&!await fetch(address+'/status').then(answer=>answer.ok,()=>false);tries++)await sleep(500)
    if(ended)throw Error('safaridriver stopped. Try another --port.')
    for(let i=1;i<=runs;i++){
      console.log('Run '+i)
      const folder=join(out,'run-'+i)
      mkdirSync(folder)
      const {session,got}=await Session.open(address,{browserName:'Safari',platformName:'iOS','safari:deviceUDID':device,'safari:useSimulator':false})
      try{
        const at=record(got)?got['safari:deviceUDID']:undefined
        if(typeof at==='string'&&at.toLowerCase()!==device.toLowerCase())throw Error('safaridriver opened another device, so this stops here.')
        const steps=await ride(session,url,parts,folder)
        all.push(steps)
        writeFileSync(join(folder,'steps.json'),JSON.stringify(steps,null,1))
        writeFileSync(join(folder,'log.txt'),steps.map(one=>[`== ${one.name}: ${one.verdict}`,...one.lines,...one.errors.map(line=>'! '+line)].join('\n')).join('\n'))
      }finally{await session.close()}
    }
  }finally{
    driver.kill()
    if(all.length){
      const text=table(all)
      writeFileSync(join(out,'table.md'),text+'\n')
      console.log('\n'+text)
    }
  }
  if(known){
    // The phone takes a moment to write them.
    await sleep(5000)
    const fresh=(await reports(device)).filter(name=>!known.includes(name)),folder=join(out,'reports')
    mkdirSync(folder)
    for(const name of fresh)await devicectl(['device','copy','from','--device',device,'--domain-type','systemCrashLogs','--source',name,'--destination',folder])
    console.log(fresh.length+' new reports about memory or WebKit')
    for(const name of readdirSync(folder)){
      const killed=memoryKill(readFileSync(join(folder,name),'utf8'))
      for(const one of killed??[])console.log(`  ${one.name} held ${one.mb} MB, at most ${one.most} MB${one.killed?', killed: '+one.killed:''}`)
    }
  }
  console.log('Everything is in '+out)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main().catch((fault:unknown)=>{
  console.error(fault instanceof Error?fault.message:fault)
  process.exitCode=1
})
