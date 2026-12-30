import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const script=(file:string,mark:string)=>{
  const found=[...readFileSync(new URL('../web/'+file,import.meta.url),'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]!).find(s=>s.includes(mark))
  assert.ok(found,file+' has no such script')
  return found
}
const game=script('index.html','ratikka.hop'),body=script('index.html','ratikka-arrived'),away=script('again/index.html','location.replace')
const IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
const MAC='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'

const left=(ago=0)=>new Map([['ratikka.hop','left '+(Date.now()-ago)]])
/** Opens an address as a browser would, and follows where the pages send it. */
async function open({agent=IPHONE,touch=5,type='reload',tab=left(),broken=false,search='',hash='',tiny=async()=>({ok:true})}:{
  agent?:string,touch?:number,type?:string,tab?:Map<string,string>,broken?:boolean,search?:string,hash?:string,tiny?:()=>Promise<{ok:boolean}>}={}){
  const seen=['/play/'+search+hash],waits:number[]=[]
  let leave=()=>{}
  for(let at=seen[0]!,by=type;;by='navigate'){
    let next:string|undefined,written='',later:unknown
    leave=()=>{}
    const url=new URL(at,'https://game.test')
    const fail=()=>{throw Error('no storage')}
    const classes:string[]=[],load={hidden:false,classList:{add:(name:string)=>{classes.push(name)}}},page:Record<string,unknown>={
      navigator:{userAgent:agent,maxTouchPoints:touch},Date,
      setTimeout:(run:()=>void,ms:number)=>{waits.push(ms);later=run()},fetch:tiny,AbortSignal,addEventListener:(_:string,run:()=>void)=>{leave=run},
      sessionStorage:broken?{getItem:fail,setItem:fail,removeItem:fail}:
        {getItem:(k:string)=>tab.get(k)??null,setItem:(k:string,v:string)=>{tab.set(k,v)},removeItem:(k:string)=>{tab.delete(k)}},
      performance:{getEntriesByType:()=>[{type:by}]},matchMedia:()=>({matches:false}),
      location:{search:url.search,hash:url.hash,replace(to:string){next=new URL(to,url).href.slice(url.origin.length)},reload(){next=at}},
      document:{documentElement:{style:{}},getElementById:()=>load,write(text:string){written+=text}},
    }
    page.window=page
    runInNewContext(url.pathname==='/again/'?away:game,page)
    await later
    if(!next)return {seen,tab,waits,leave}
    if(url.pathname==='/play/'){
      runInNewContext(body,page)
      assert.deepEqual([written,load.hidden,classes],['<!--',false,['indeterminate']],'a page that only waits shows the loading picture and no game')
    }
    seen.push(at=next)
    assert.ok(seen.length<6,'it goes round: '+seen.join(' '))
  }
}

test('a second game in a tab on an iPhone or iPad goes through the tiny page once, with its whole address',async()=>{
  for(const agent of [IPHONE,IPHONE.replaceAll('iPhone','iPad'),MAC])for(const type of ['reload','navigate','back_forward']){
    const {seen,tab}=await open({agent,type,search:'?screensaver=ride',hash:'#a/b'})
    assert.deepEqual(seen,['/play/?screensaver=ride#a/b','/again/?screensaver=ride#a/b','/play/?screensaver=ride#a/b'])
    assert.match(tab.get('ratikka.hop')??'',RegExp('^back \\d+ '+type+'$'),'the game still learns how it was opened')
  }
})
test('the old game has two seconds to let go, and nobody waits longer than that',async()=>{
  const wait=async(ago:number)=>(await open({tab:left(ago)})).waits[0]!
  assert.ok(await wait(0)>1900&&await wait(0)<=2000)
  assert.ok(await wait(1500)>400&&await wait(1500)<=500)
  assert.equal(await wait(60_000),0)
  assert.ok(await wait(-3_600_000)<=2000,'also when the clock was set back')
})
test('nothing else takes the detour',async()=>{
  assert.equal((await open({tab:new Map()})).seen.length,1,'the first game of a tab')
  assert.equal((await open({agent:MAC,touch:0})).seen.length,1,'a Mac')
  for(const name of ['CriOS/140.0','FxiOS/140.0'])assert.equal((await open({agent:IPHONE.replace('Version/26.0',name)})).seen.length,1,name)
  assert.equal((await open({agent:'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'})).seen.length,1,'Android')
})
test('it never goes round, and without storage it stays where it is',async()=>{
  const tab=new Map<string,string>()
  for(let i=0;i<4;i++){
    const {seen,leave}=await open({tab})
    assert.equal(seen.length,i?3:1,'each game after the first goes once')
    leave()
    assert.match(tab.get('ratikka.hop')??'',/^left \d+$/)
  }
  // The way back failed, and the player reloads: this counts as the way back.
  tab.set('ratikka.hop','out 5 reload')
  assert.equal((await open({tab})).seen.length,1)
  assert.equal((await open({broken:true})).seen.length,1)
})
test('without the tiny page the game starts where it is',async()=>{
  for(const tiny of [async()=>({ok:false}),async()=>{throw Error('no network')}]){
    const {seen,tab}=await open({tiny,search:'?screensaver=ride',hash:'#a/b'})
    assert.deepEqual(seen,['/play/?screensaver=ride#a/b','/play/?screensaver=ride#a/b'])
    assert.match(tab.get('ratikka.hop')??'',/^back \d+ reload$/)
  }
})
