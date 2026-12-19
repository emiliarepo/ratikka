import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Pages} from '../web/ui/pages.js'
import {MetroClient} from '../web/metro/client.js'

type Expected=readonly [action:string,label:string,key?:string]
const resume=['back','Resume','Esc / P'] as const
const ride=['ride','Plan a ride'] as const
const city=['map','City map','M'] as const
const diagram=['map','Line diagram'] as const
const settings=['settings','Settings'] as const
const seats=['seats','Choose a seat','K'] as const
const take=['take','Take the controls','Q'] as const
const bird=['bird','Bird mode','G'] as const
const controls=['help','Controls'] as const
const metroHelp=['metro-help','Controls'] as const
const home=['home','Save and return to menu'] as const
const metroHome=['home','Return to main menu'] as const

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

function check(html:string,expected:readonly Expected[],skin:'desktop'|'touch'|'labeled'){
  const observed=inspect(html)
  assert.deepEqual(observed,expected.map(([action,label,key])=>({
    attrs:skin==='labeled'?{type:'button',class:'text','data-do':action,title:label,'aria-label':label}:{type:'button','data-do':action},
    label,key:skin==='desktop'?key:undefined,icon:true
  })))
}

const tramModes=[
  ['walk',[resume,ride,city,settings,bird,controls,home]],
  ['ride',[resume,ride,city,settings,seats,take,bird,controls,home]],
  ['drive',[resume,ride,city,settings,seats,bird,controls,home]]
] as const
for(const [mode,expected] of tramModes){
  for(const touch of [false,true])test(`tram ${mode==='walk'?'Explore':mode} pause preserves ${touch?'touch':'desktop'} button order, labels and hints`,()=>{
    const page={app:{},s:{touch},g:{mode,walking:mode==='walk',clock:43380,route:{line:'15',destination:'Itäkeskus'}}} as unknown as Pages
    const html=Pages.prototype.pause.call(page)
    assert.match(html,/id="heading">Paused<\/h2>/)
    assert(html.includes(mode==='walk'?'12:03 · Helsinki':'12:03 · 15  Itäkeskus'))
    check(html,expected,touch?'touch':'desktop')
  })
}
for(const touch of [false,true])test('City Metro pause shares tram actions and only offers Q at the cab · '+(touch?'touch':'desktop'),()=>{
  for(const canTakeOver of [false,true]){
    const journey={clock:43380,station:{fi:'Keilaniemi'},canTakeOver}
    const page={app:{metro:{shared:true,journey}},s:{touch}} as unknown as Pages
    const html=Pages.prototype.pause.call(page)
    assert(html.includes('12:03 · Keilaniemi'))
    check(html,[resume,ride,['map','Line diagram','M'],settings,...(canTakeOver?[take]:[]),controls,home],touch?'touch':'desktop')
  }
})
for(const mode of ['Scheduled Metro','separate Metro drive'])test(`${mode} pause keeps existing accessible actions and no keyboard hints`,()=>{
  const planRide=mode==='Scheduled Metro'
  let html=''
  const effects:string[]=[]
  const client={inPublicCabPractice:!planRide,world:{journey:{}},app:{
    save(){effects.push('save')},
    pages:{page:{querySelector(selector:string){
      assert.equal(selector,'.options button')
      return {focus(opt:FocusOptions){assert.deepEqual(opt,{preventScroll:true});effects.push('focus')}}
    }}}
  },page(markup:string){html=markup;effects.push('page')}} as unknown as MetroClient
  MetroClient.prototype.pause.call(client)
  assert.deepEqual(effects,['save','page','focus'])
  assert(html.includes(planRide?'>Paused</h2>':'>Cab Practice paused</h2>'))
  check(html,[resume,...(planRide?[ride]:[]),diagram,settings,metroHelp,metroHome],'labeled')
})
test('unmounted Metro pause leaves the menu and saved journey untouched',()=>{
  const client={app:{save(){assert.fail('saved an unmounted journey')}},page(){assert.fail('painted an unmounted journey')}} as unknown as MetroClient
  assert.equal(MetroClient.prototype.pause.call(client),undefined)
})
