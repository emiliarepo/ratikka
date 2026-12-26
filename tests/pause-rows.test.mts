import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Pages} from '../web/ui/pages.js'

type Expected=readonly [action:string,label:string,key?:string]
const resume=['back','Resume','Esc / P'] as const
const trip=['trip','Change trip','M'] as const
const settings=['settings','Settings'] as const
const seats=['seats','Choose a seat','K'] as const
const take=['take','Take the controls','Q'] as const
const bird=['bird','Bird','G'] as const
const photo=['photo','Photo','N'] as const
const notebook=['notebook','Spotter’s notebook'] as const
const controls=['help','Controls'] as const
const home=['home','Save and return to menu'] as const

function inspect(html:string){
  const nav=html.match(/<div class="scroll"><nav class="options">([\s\S]+)<\/nav><\/div>$/)?.[1]
  assert(nav)
  const rows=[...nav.matchAll(/<button ([^>]+)>([\s\S]*?)<\/button>/g)]
  assert.equal((nav.match(/<button /g)??[]).length,rows.length)
  return rows.map(([,attrs,body])=>({
    attrs:Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([,k,v])=>[k,v])),
    label:body.match(/<span>([^<]+)<\/span>/)?.[1],
    key:body.match(/<kbd>([^<]+)<\/kbd>/)?.[1],
    icon:body.startsWith('<svg')&&body.includes('aria-hidden="true"')
  }))
}

function check(html:string,expected:readonly Expected[],skin:'desktop'|'touch'){
  const observed=inspect(html)
  assert.deepEqual(observed,expected.map(([action,label,key])=>({
    attrs:{type:'button','data-do':action},
    label,key:skin==='desktop'?key:undefined,icon:true
  })))
}

const tramModes=[
  ['walk',[resume,trip,settings,bird,photo,notebook,controls,home]],
  ['ride',[resume,trip,settings,seats,take,bird,photo,notebook,controls,home]],
  ['drive',[resume,trip,settings,seats,bird,photo,notebook,controls,home]]
] as const
for(const [mode,expected] of tramModes){
  for(const touch of [false,true])test(`tram ${mode==='walk'?'Explore':mode} pause preserves ${touch?'touch':'desktop'} button order, labels and hints`,()=>{
    const page={app:{},settings:{touch},g:{mode,walking:mode==='walk',clock:43380,route:{line:'15',destination:'Itäkeskus'}}} as unknown as Pages
    const html=Pages.prototype.pause.call(page)
    assert.match(html,/id="heading">Paused<\/h2>/)
    assert(html.includes(mode==='walk'?'12:03 · Helsinki':'12:03 · 15  Itäkeskus'))
    check(html,expected,touch?'touch':'desktop')
  })
}
for(const touch of [false,true])test('City Metro pause shares tram actions and only offers Q at the cab · '+(touch?'touch':'desktop'),()=>{
  for(const canTakeOver of [false,true]){
    const journey={clock:43380,station:{fi:'Keilaniemi'},canTakeOver}
    const page={app:{metro:{shared:true,journey}},settings:{touch}} as unknown as Pages
    const html=Pages.prototype.pause.call(page)
    assert(html.includes('12:03 · Keilaniemi'))
    check(html,[resume,trip,['metro','Stops and times'],settings,...(canTakeOver?[take]:[]),notebook,controls,home],touch?'touch':'desktop')
  }
})
