import {step,tabStops} from './spatial.js'
import {isSection,type Sightings,type Section} from './sightings.js'
import {levels,maximum,recommended} from '../render/levels.js'
import {DOOR_DOCKING_METRES} from '../travel/driver-controls.js'
import {head} from './head.js'
import {tracks} from '../audio/score.js'
import {el,button,icon,write,fields,requireNode} from './art.js'
import {skyNames,tell} from './title.js'
import {roomy} from './map/roomy.js'
import {releases} from './releases.js'
import type {Season,Weather} from '../render/weather.js'
import type {Score} from '../audio/score.js'
import type {Settings} from './preferences.js'
import {clock} from '../core/clock.js'
import type {Session} from '../travel/session.js'

export type Dialog='screensaver'|'notebook'|'settings'|'about'|'changes'|'help'
export type Page=Dialog|'trip'|'pause'|'seats'|'shift'
type Tab='world'|'display'|'control'|'sound'
type Option=readonly [string|number,string]
export interface DialogHost {
  notebook:Sightings
  readonly lastSessions?:string
  hasMetro?:boolean
  readonly metro?:object
  settings:Settings
  score?:Pick<Score,'request'|'current'>
  readonly today:{label:string;season:Season;weather:Weather}
  setting(name:string,value:number|string|boolean|null):void
  stage?:{game:Session}
}
const tabName=(name:string):name is Tab=>name==='world'||name==='display'||name==='control'||name==='sound'

const months:readonly (readonly [Season,string])[]=[['spring','Spring'],['summer','Summer'],['autumn','Autumn'],['winter','Winter']]
const skies=Object.entries(skyNames) as [Weather,string][]
const graphicsText=(index:number)=>`${index+1} of ${maximum+1}${index===recommended?', recommended':''}. ${levels[index].description}`
function graphicsSlider(index:number){
  const marks=levels.slice(0,maximum+1).map((_,i)=>i===recommended?'<b>Recommended</b>':'<i></i>').join('')
  return `<div class="graphics">
    <label for="graphics">Graphics</label>
    <div class="ends"><span>Faster</span><span>Nicer</span></div>
    <input id="graphics" type="range" min="0" max="${maximum}" step="1" value="${index}" data-setting="graphics" aria-valuetext="${graphicsText(index)}">
    <div class="marks" aria-hidden="true">${marks}</div>
    <p id="graphics-description">${levels[index].description}</p>
  </div>`
}
const select=(id:string,label:string,pairs:readonly Option[],value:string|number,attr='')=>
  `<label class="choose"><span>${label}</span><div class="drop">
    <select id="${id}" aria-label="${label}" ${attr}>${fields(pairs,value)}</select>${icon('down')}</div></label>`
const toggle=(name:string,label:string,on:boolean|undefined)=>`<label class="switch"><span>${label}</span><input aria-label="${label}" type="checkbox" ${on?'checked':''} data-setting="${name}"><i></i></label>`
const slider=(name:string,label:string,min:number,max:number,step:number,value:number,unit='%')=>`<label class="slide"><span>${label}</span><output id="out-${name}">${value}${unit}</output>
  <input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-unit="${unit}" data-setting="${name}"></label>`
const env=(s:Pick<Settings,'season'|'weather'>)=>'<div class="split">'+select('season','Season',months,s.season,'data-setting="season"')+select('weather','Weather',skies,s.weather,'data-setting="weather"')+'</div>'
const fnTime=(id:string,value:number,label='Time')=>`<label class="choose"><span>${label}</span>
  <div class="drop"><input id="${id}" aria-label="${label}" type="text" inputmode="numeric" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" maxlength="5" autocomplete="off" placeholder="hh:mm" required value="${clock(value)}" ></div></label>`

export class Dialogs<Host extends DialogHost=DialogHost>{
  readonly settings:Settings
  readonly page:HTMLElement
  readonly screen:HTMLElement
  type:Page|'metro'|''=''
  /** Opened from Pause or a shift result, so Back leads there. */
  nested=false
  tab:Tab='world'
  constructor(public app:Host){
    this.settings=app.settings
    this.page=requireNode('page')
    this.screen=requireNode('screen')
    this.page.oninput=e=>{if(e.target instanceof HTMLInputElement)this.input(e.target)}
    this.page.onchange=e=>{
      const n=e.target
      if(n instanceof HTMLSelectElement||(n instanceof HTMLInputElement&&n.type!=='range'))this.change(n)
    }
  }
  showDialog(type:Dialog,nested=false){
    this.type=type
    this.nested=nested
    this.screen.hidden=false
    this.screen.dataset.page=type
    this.screen.className=this.page.className=''
    this.page.scrollTop=0
    this.page.innerHTML=type==='screensaver'?screensaverPage():type==='settings'?this.preferences():type==='notebook'?this.book():
      type==='about'?credits(nested):type==='changes'?historyPage():help(!!this.settings.padSwap,!!this.app.hasMetro,nested)
    this.sessionText()
    this.focus()
  }
  focus(){
    el('heading')?.focus({preventScroll:true})
  }
  back(){return false}
  hide(){
    this.type=''
    this.screen.hidden=true
  }
  scoreButtons(){
    const active=this.app.score?.request?.id||this.app.score?.current
    for(const b of Array.from(this.page.querySelectorAll('[data-track]'))){
      if(!(b instanceof HTMLButtonElement))continue
      b.disabled=!this.app.score
      const pressed=b.dataset.track===active
      if(b.getAttribute('aria-pressed')!==String(pressed)){
        b.setAttribute('aria-pressed',String(pressed))
        if(b.firstElementChild)b.firstElementChild.innerHTML=icon(pressed?'pause':'play')
      }
    }
  }
  private book(section?:Section){
    return this.app.notebook.page(this.nested,toggle('notebookNotes','Show new entries on Pause',this.settings.notebookNotes),section)
  }
  preferences(){
    const s=this.settings,game=this.app.stage?.game,live=!!this.app.metro||!!game&&game.mode!=='menu'
    const tabs={world:'City',display:'Graphics',control:'Controls',sound:'Sound'}
    const tab=Object.entries(tabs).map(([id,title])=>`<button data-tab="${id}" aria-pressed="${this.tab===id}">${title}</button>`).join('')
    const body={
      world:'<div class="when">'+toggle('live','Today’s season and weather',s.live)+(s.live?'<p class="hint">'+[this.app.today.season,this.app.today.label].filter(Boolean).join(' · ')+'</p>':'')+'</div>'+(s.live?'':env(s))+toggle('inspectors','Ticket inspectors',s.inspectors)+(live&&game&&!this.app.metro?fnTime('set-time',game.clock,'Local time')+
        (game.mode==='ride'?'<p class="explain">Changing time moves you to the next service at the closest stop.</p>':'')+
        button('now','Match Helsinki time','clock','text quiet'):
        ''),
      display:select('appearance','Interface theme',[['system','System'],['light','Light'],['dark','Dark']],s.appearance,'data-setting="appearance"')+
        graphicsSlider(s.graphics)+
        (roomy()?toggle('minimap','Minimap',s.minimap):'')+
        toggle('fps','Performance monitor',s.fps)+
        (this.app.lastSessions?`<details class="trace"><summary>Last sessions</summary><p class="explain">If the game stopped by itself, copy this into your report. It covers up to six sessions, newest first, and stays on this device.</p>${button('copy-session','Copy report','check','text quiet')}<pre id="last-session"></pre></details>`:''),
      control:slider('fov','Field of view',48,83,1,s.fov,'°')+
        slider('sensitivity','Look sensitivity',20,200,5,Math.round(s.sensitivity*100))+
        toggle('invert','Invert vertical look',s.invert)+toggle('touch','Touch controls',s.touch)+
        toggle('reduced','Reduce camera motion',s.reduced)+
        toggle('gamepad','Gamepad',s.gamepad!==false)+
        slider('padSpeed','Gamepad look speed',20,200,5,Math.round((s.padSpeed??1)*100))+
        toggle('padInvert','Invert gamepad vertical look',s.padInvert)+
        toggle('padSwap','Swap gamepad A and X in play',s.padSwap)+
        toggle('contrast','High contrast instruments',s.contrast),
      sound:toggle('muted','Mute audio',s.muted)+slider('volume','Master volume',0,100,1,Math.round(s.volume*100))+
        slider('effects','Tram and city',0,100,1,Math.round(s.effects*100))+
        slider('speech','Speech',0,100,1,Math.round(s.speech*100))+
        toggle('calls','Next stop in Finnish and Swedish',s.calls)+
        toggle('voices','Street conversations',s.voices)+
        toggle('captions','Show speech captions',s.captions)+
        slider('music','Music',0,100,1,Math.round(s.music*100))+
        select('score-period','Music on journeys',[['sparse','Now and then'],['often','Often'],['off','Off']],s.journeys,'data-setting="journeys"')+
        (live?'':
          '<div class="score"><h3>Original score</h3>'+Object.entries(tracks).map(([id,[title,duration]])=>
            `<button type="button" data-do="sample" ${this.app.score?'':'disabled'} data-track="${id}" aria-pressed="false"><span>${icon('play')}</span>${title}<small>${duration}</small></button>`).join('')+'</div>')
    }
    return head('Settings',{back:this.nested})+`<div class="tabs">${tab}</div><div class="scroll"><div class="prefs">${body[this.tab]}</div></div>`
  }
  private sessionText(){
    const text=this.page.querySelector('#last-session')
    if(text)text.textContent=this.app.lastSessions??''
  }
  private copySession(){
    const box=this.page.querySelector('#last-session'),text=this.app.lastSessions
    if(!box||!text)return
    // Without clipboard access, leave the text selected for the system's own copy.
    const byHand=()=>{getSelection()?.selectAllChildren(box);tell('Hold the selected text to copy it.')}
    if(!navigator.clipboard)return byHand()
    navigator.clipboard.writeText(text).then(()=>tell('Copied.'),byHand)
  }
  input(n:HTMLInputElement){
    if(n.id==='time'||n.id==='set-time'||n.id==='metro-time'){
      const v=n.value
      if(/^\d{3,4}$/.test(v)&&n.selectionStart===v.length)n.value=v.slice(0,2)+':'+v.slice(2)
      return
    }
    if(n.type!=='range')return
    const k=n.dataset.setting
    if(!k)return
    if(k==='graphics'){
      const index=n.valueAsNumber
      n.setAttribute('aria-valuetext',graphicsText(index))
      write('graphics-description',levels[index].description)
      this.app.setting(k,index)
      return
    }
    write('out-'+k,n.value+n.dataset.unit)
    this.app.setting(k,Number(n.value)/(k==='fov'?1:100))
  }
  change(n:HTMLInputElement|HTMLSelectElement){
    const k=n.dataset.setting
    if(k){
      if(n.type==='range')return
      this.app.setting(k,n instanceof HTMLInputElement&&n.type==='checkbox'?n.checked:n.value)
      if(k==='live'){
        this.page.innerHTML=this.preferences()
        this.page.querySelector<HTMLInputElement>('[data-setting=live]')?.focus({preventScroll:true})
      }
      return
    }
  }
  act(action:string,node:HTMLElement){
    if(action==='leaf'&&isSection(node.textContent)){
      this.page.innerHTML=this.book(node.textContent)
      this.page.querySelector<HTMLButtonElement>('.tabs [aria-pressed=true]')?.focus()
    }
    else if(action==='copy-session')this.copySession()
    else if(node.dataset.tab&&tabName(node.dataset.tab)){
      this.tab=node.dataset.tab
      this.page.innerHTML=this.preferences()
      if(this.tab==='sound')this.scoreButtons()
      this.sessionText()
      this.page.querySelector<HTMLButtonElement>('[data-tab="'+this.tab+'"]')?.focus()
    }else return false
    return true
  }
}

function help(swap:boolean,metro:boolean,back:boolean){
  const list:readonly (readonly [string,readonly (readonly [string,string])[]])[]=[
    ['Gamepad',[['D-pad','Navigate menus · left/right to adjust'],['A / B','Select or go back in menus'],['Menu / View','Pause or map'],['Sticks','Move and look · click to run or centre'],['RT / LT','Power and brake · rise and descend in flight'],['B','Emergency brake'],[swap?'X':'A','Interact in play'],[swap?'A':'X','Doors, seats or wait'],[swap?'X / A':'A / X','Cruise or orbit in flight'],['Y','Change camera or leave flight'],['LB / RB','Reverse and bell · take over and ride speed'],['D-pad','Up/down zoom · left instruments · right flight']]],
    [metro?'Tram and Metro':'Tram',[['W / ↑','Power'],['S / ↓','Brake'],['F','Emergency brake'],['Space','Open or close doors'],['R','Change direction when stopped'],['B','Tram bell'],['Z','Tram wipers'],['E','Sand the rails when the wheels slip']]],
    ['Bird mode',[['G','Fly or return · journey stays paused'],['WASD','Fly · Shift fast · Alt slow'],['R / F','Rise or descend'],['Space','Cruise or hover'],['O','Orbit the tram or ground in view'],['V','Centre view']]],
    ['Photo mode',[['N','Start or return · flies like Bird mode'],['Space','Save the photo'],['H','Hide or show the controls']]],
    ['Journey',[['W A S D','Walk'],['Shift','Run'],['T',metro?'Wait for a tram or train · skip a shift wait':'Wait for the next tram · skip a shift wait'],['E','Board, sit, stand, drive or step out'],['L','Buy or show a ticket'],['K','Choose a seat'],['Q','Take the controls'],['X','Change ride speed']]],
    ['View',[['Drag','Look around'],['Scroll','Zoom'],['C','Change view'],['1 – 6','Driver, seat, aisle, chase, trackside, front'],['V','Reset the camera'],['M','Map'],['H','Hide instruments'],['Esc / P','Pause or go back']]]
  ]
  return head('Controls',{back})+`<div class="scroll guide" tabindex="0"><h3>Touch</h3><p>Drag to look around. Pinch to zoom. Tap Pause to change the trip or settings. Use the left pad to walk, or hold the driving controls for power and braking.</p><h3>Mouse and keyboard</h3><p>On foot, click the scene for mouse look and press P to pause. Esc also pauses when the browser releases the mouse. You can also drag to look or turn with the left and right arrows. Press 1 for first person or 2 to follow.</p>
    ${list.map(([name,items])=>'<h3>'+name+'</h3>'+items.map(([key,label])=>'<div><kbd>'+key+'</kbd><span>'+label+'</span></div>').join('')).join('')}
    ${metro?'<h3>Metro</h3><p>Follow the signs from the street. Press E to call a lift, then press E inside to ride. Stand by the track you want and press T to wait. Walk through an open door or press E beside it.</p><p>To drive, board the front car and press Q near the cab while the doors are open. Some trains have no passage between cars. Press Space to close the doors. Wait for departure and brake at the next platform marker. Open the doors and press E to step out.</p><p>On an M2 terminating at Tapiola, close the doors after the stop. Press R to enter the siding. At the change ends prompt, press R again. Walk through the train to the opposite cab and press Q.</p>':''}
    <h3>At the stop</h3><p>Stop within ${DOOR_DOCKING_METRES} m of the platform marker. Open the doors to let people board. Close them fully before applying power.</p>
    <p>On foot, stand on the platform and walk through an open door. Walk down the aisle and look down at a free seat to sit. Stand again to reach the active cab. If you leave your tram parked, you can board it again.</p></div>`
}

function historyPage(){
  const calendar=new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeZone:'UTC'})
  return head('What’s new')+`<div class="scroll releases" tabindex="0" role="region" aria-label="Release history">
    ${releases.map(({version,date,notes})=>`<article>
      <h3>Version ${version}</h3>
      <time datetime="${date}">${calendar.format(new Date(date))}</time>
      <ul>${notes.map(note=>`<li>${note}</li>`).join('')}</ul>
    </article>`).join('')}</div>`
}

function credits(back:boolean){
  return head('Credits',{back})+`<div class="scroll guide" tabindex="0">
    <p><a class="data-link" target="_blank" rel="noopener noreferrer" href="https://github.com/emiliarepo/ratikka">RATIKKA on GitHub ↗</a></p>
    <p><a class="data-link" target="_blank" rel="noopener" href="../data.html">Map sources, licences and data download ↗</a></p>
    <h3>City and landscape</h3>
    <p>Expanded city buildings adapted from Helsinki Region Environmental Services (HSY) and the contributing municipalities via <a href="https://hri.fi/data/fi/dataset/paakaupunkiseudun-rakennukset" target="_blank" rel="noopener">Helsinki Region Infoshare</a>, 13 December 2026. CC BY 4.0.</p>
    <p>City of Helsinki, Urban Environment Division. Building register, 3D city models, terrain, streets, street lamps, parking bays, litter bins, bollards, trees and sea areas. CC BY 4.0. Geometry, colour and land cover adapted for real-time rendering.</p>
    <p>City of Espoo. Roof heights from the 3D city model. CC BY 4.0. Averaged for each building.</p>
    <p>Grass along line 15 was measured from <a href="https://avoindata.suomi.fi/data/fi/dataset/helsingin-ortoilmakuvat" target="_blank" rel="noopener">2026 aerial imagery</a> © Helsingin kaupunki, kaupunkimittauspalvelut, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>
    <p>National Land Survey of Finland. Elevation model 2 m. CC BY 4.0.</p>
    <h3>Network and timetable</h3>
    <p>© HSL 2026-12-12, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Timetables are simulated from the week beginning 14 December 2026. Routes, dwell times and running times have been adjusted.</p>
    <p>City bike stations: <a href="https://hri.fi/data/en_GB/dataset/hsl-n-kaupunkipyoraasemat" target="_blank" rel="noopener">HSL</a> and the City of Vantaa, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Racks are placed to fit the street, and the number of bikes is simulated.</p>
    <p>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>. Map data and adaptations available under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">Open Database Licence 1.0</a>.</p>
    <h3>Weather</h3>
    <p>Current weather from the <a href="https://en.ilmatieteenlaitos.fi/open-data" target="_blank" rel="noopener">Finnish Meteorological Institute</a> open data, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, simplified to one of six skies.</p>
    <h3>Train times</h3>
    <p>Source: <a href="https://www.digitraffic.fi/en/railway-traffic/" target="_blank" rel="noopener">Fintraffic / digitraffic.fi</a>, license <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC 4.0 BY</a>. The boards at train stations show it and the trains run by it while the game follows Helsinki.</p>
    <h3>Typography and software</h3>
    <p>Stop names adapted from © HSL 2026-12-12, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. The street dialogue is fictional.</p>
    <p>Stop announcements use a synthetic voice, generated with <a href="https://huggingface.co/Supertone/supertonic-3/blob/3cadd1ee6394adea1bd021217a0e650ede09a323/LICENSE" target="_blank" rel="noopener">Supertonic 3 (OpenRAIL-M)</a>. They are not original HSL recordings.</p>
    <p>Finlandica and Manrope, SIL Open Font License 1.1. Three.js © Three.js authors, MIT licence.</p>
    <p>This independent simulation is unaffiliated with the transit operator. For real journeys use current HSL travel information.</p>
    </div>`
}

export function pageKey(e:KeyboardEvent){
  const c=e.code,target=e.target instanceof Element?e.target:null
  if(c==='Tab'){
    const nodes=tabStops(requireNode('screen'))
    if(!nodes.length)return true
    const first=nodes[0],last=nodes[nodes.length-1],cur=document.activeElement
    if(e.shiftKey&&(cur===first||!(cur instanceof HTMLElement)||!nodes.includes(cur))){last.focus();e.preventDefault()}
    else if(!e.shiftKey&&cur===last){first.focus();e.preventDefault()}
    return true
  }
  const way=({ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'} as const)[c]
  if(way&&target?.matches('button,a,summary,input[type=checkbox],#heading')){
    step(requireNode('page'),way)
    e.preventDefault()
    return true
  }
  return false
}

function screensaverPage(){
  const rows:readonly (readonly [action:string,name:string,what:string,print:string])[]=[
    ['film-ride','Cinematic ride','The game rides through Helsinki and films itself','tori'],
    ['film-lights','City of lights','Every tram and train as a light in the night','valot'],
  ]
  return head('Screensaver')+'<div class="scroll"><nav class="options shows">'+rows.map(([action,name,what,print])=>
    `<button type="button" data-do="${action}"><img src="../prints/${print}.svg" alt=""><span>${name}<small>${what}</small></span></button>`+
    (action==='film-ride'?'<div class="looks"><button data-do="film-miniature">Miniature<small>A model railway in soft focus</small></button>'+
    '<button data-do="film-retro">Retro<small>Pixel clouds and starry lamps</small></button></div>':'')).join('')+
    '</nav><p class="hint">The ride uses your season, light and sound. Touch the screen or press any key to stop.</p></div>'
}
