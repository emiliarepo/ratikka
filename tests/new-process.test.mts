import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const script=(file:string,mark:string)=>{
  const found=[...readFileSync(new URL('../web/'+file,import.meta.url),'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]!).find(s=>s.includes(mark))
  assert.ok(found,file+' has no such script')
  return found
}
const game=script('index.html','ratikka.hop'),tiny=script('again/index.html','location.replace')
const IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
const MAC='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'

/** Opens an address as a browser would, and follows where the pages send it. */
function open({agent=IPHONE,touch=5,type='reload',tab=new Map<string,string>(),broken=false,search='',hash=''}){
  const seen=['/play/'+search+hash]
  for(let at=seen[0]!,by=type;;by='navigate'){
    let next:string|undefined,written=''
    const url=new URL(at,'https://game.test')
    const fail=()=>{throw Error('no storage')}
    runInNewContext(url.pathname==='/again/'?tiny:game,{
      navigator:{userAgent:agent,maxTouchPoints:touch},Date,
      sessionStorage:broken?{getItem:fail,setItem:fail,removeItem:fail}:
        {getItem:(k:string)=>tab.get(k)??null,setItem:(k:string,v:string)=>{tab.set(k,v)},removeItem:(k:string)=>{tab.delete(k)}},
      performance:{getEntriesByType:()=>[{type:by}]},matchMedia:()=>({matches:false}),
      location:{search:url.search,hash:url.hash,replace(to:string){next=new URL(to,url).href.slice(url.origin.length)}},
      document:{documentElement:{style:{}},write(text:string){written+=text}},
    })
    if(!next)return {seen,tab}
    if(url.pathname==='/play/')assert.equal(written,'<!--','the game must not start in a page that is being left')
    seen.push(at=next)
    assert.ok(seen.length<6,'it goes round: '+seen.join(' '))
  }
}

test('a reload on an iPhone or iPad goes through the tiny page once, with its whole address',()=>{
  for(const agent of [IPHONE,IPHONE.replaceAll('iPhone','iPad'),MAC])
    assert.deepEqual(open({agent,search:'?screensaver=ride',hash:'#a/b'}).seen,
      ['/play/?screensaver=ride#a/b','/again/?screensaver=ride#a/b','/play/?screensaver=ride#a/b'])
})
test('nothing else takes the detour',()=>{
  assert.equal(open({type:'navigate'}).seen.length,1)
  assert.equal(open({type:'back_forward'}).seen.length,1)
  assert.equal(open({agent:MAC,touch:0}).seen.length,1,'a Mac')
  for(const name of ['CriOS/140.0','FxiOS/140.0'])assert.equal(open({agent:IPHONE.replace('Version/26.0',name)}).seen.length,1,name)
  assert.equal(open({agent:'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'}).seen.length,1,'Android')
})
test('it never goes round, and without storage it stays where it is',()=>{
  const tab=new Map<string,string>()
  for(let i=0;i<3;i++)assert.equal(open({tab}).seen.length,3,'each reload goes once')
  assert.match(tab.get('ratikka.hop')??'',/^back \d+$/)
  // The way back failed, and the player reloads: this counts as the way back.
  tab.set('ratikka.hop','out 5')
  assert.equal(open({tab}).seen.length,1)
  assert.equal(open({tab,type:'navigate'}).tab.has('ratikka.hop'),false,'an ordinary visit forgets it')
  assert.equal(open({broken:true}).seen.length,1)
})
