import {isSection,type Notebook,type Section} from './notebook.js'
import {levels,maximum,recommended} from '../render/levels.js'
import {isTrain} from '../vehicles/train-type.js'
import {labels} from './rolling.js'
import {DOOR_DOCKING_METRES} from '../travel/drive.js'
import {pauseNavigation} from './pause-rows.js'
import {lineRows} from './trip/lines.js'
import {head} from './head.js'
import {Trip} from './trip/index.js'
import {catalogue,metroDirection,type LineDirection} from './trip/catalogue.js'
import type {MetroLine} from './map/index.js'
import {tracks} from '../audio/score.js'
import {el,button,icon,write,fields,requireNode,type IconName} from './art.js'
import {clock,type Pose} from '../core/route.js'
import {helsinkiTime} from '../travel/session.js'
import {Ground} from '../town/ground/spatial.js'
import {createMap} from './map/index.js'
import {skyNames,tell} from './title.js'
import {roomy} from './map/roomy.js'
import {releases} from './releases.js'
import {shiftPage,type FinishedShift} from './shift-page.js'
import type {Session,StartOptions,JourneyMode} from '../travel/session.js'
import type {DutyTable} from '../travel/duties.js'
import type {Lens,CameraCar} from '../scene/lens.js'
import type {Season,Weather} from '../render/weather.js'
import type {Score,ScoreSettings} from '../audio/score.js'
import type {CatalogueStage} from './trip/catalogue.js'
import type {Appearance} from './appearance.js'
import type {MetroClient} from '../scene/metro-client.js'
import type {MapMeta,Location} from './map/data.js'
import type {CityMap,StopSelection} from './map/index.js'

type Page='more'|'notebook'|'screensaver'|'trip'|'pause'|'settings'|'seats'|'about'|'changes'|'help'|'shift'
type Tab='world'|'display'|'control'|'sound'
type Option=readonly [string|number,string]
type Settings=ScoreSettings & {
  notebookNotes:boolean
  appearance:Appearance
  season:Season;weather:Weather;live:boolean;time:number|null;graphics:number
  fps:boolean;minimap:boolean;fov:number;sensitivity:number;invert:boolean;touch:boolean;reduced:boolean
  gamepad?:boolean;padSpeed?:number;padInvert?:boolean;padSwap?:boolean;contrast:boolean
  muted:boolean;effects:number;calls:boolean;voices:boolean;captions:boolean;speech:number;inspectors:boolean
}
interface PagesStage extends CatalogueStage {
  meta:CatalogueStage['meta'] & MapMeta
  game:Session
  table:DutyTable
  fleet:{player:CameraCar|null}
  lens:Pick<Lens,'choose'>
}
interface PagesPlayer {
  notebook:Notebook
  readonly lastSessions?:string
  hasMetro?:boolean
  readonly metro?:MetroClient['world']
  stage:PagesStage
  settings:Settings
  playing:boolean
  score:Pick<Score,'request'|'current'>
  start(options:StartOptions):Promise<unknown>
  open(type:Page,mode?:JourneyMode):void
  /** The session report hears how far the map has come. */
  mapReached?(step:string):void
  readonly today:{label:string;season:Season;weather:Weather}
  setting(name:string,value:number|string|boolean|null):void
  adjustClock(time:number):void
  play():void
  readonly bests:Record<string,unknown>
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
const pill=(action:string,label:string,glyph:IconName='arrow')=>`<button class="confirm" data-do="${action}">${label}${icon(glyph)}</button>`
const sec=(t:string)=>t.split(':').reduce((n,x)=>60*n+Number(x),0)*60
const env=(s:Pick<Settings,'season'|'weather'>)=>'<div class="split">'+select('season','Season',months,s.season,'data-setting="season"')+select('weather','Weather',skies,s.weather,'data-setting="weather"')+'</div>'
export const fnTime=(id:string,value:number,label='Time')=>`<label class="choose"><span>${label}</span>
  <div class="drop"><input id="${id}" aria-label="${label}" type="text" inputmode="numeric" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" maxlength="5" autocomplete="off" placeholder="hh:mm" required value="${clock(value)}" ></div></label>`

export class Pages{
  readonly stage:PagesStage
  readonly g:Session
  readonly settings:Settings
  readonly page:HTMLElement
  readonly screen:HTMLElement
  type:Page|'metro'|''=''
  /** Opened from Pause or a shift result, so Back leads there. */
  nested=false
  /** Where Back leads from the stops of the Metro line. */
  caller:'pause'|'trip'='pause'
  transit?:MetroClient
  readonly trip:Trip
  private tab:Tab='world'
  readonly directions:LineDirection[]
  readonly map:CityMap
  finished?:FinishedShift

  constructor(readonly app:PagesPlayer){
    this.stage=app.stage
    this.g=app.stage.game
    this.settings=app.settings
    this.page=requireNode('page')
    this.screen=requireNode('screen')
    const {meta,routes,network}=this.stage
    this.directions=catalogue(this.stage)
    this.trip=new Trip(this)
    const pick=(p:Location|StopSelection)=>this.pick(p)
    this.map=createMap(requireNode('atlas'),{meta,routes,network,offered:()=>lineRows(this.directions),onPick:pick,onStop:pick,
      covered:()=>this.covered(),
      onDeck:(x,z)=>this.g.ground instanceof Ground&&this.g.ground.surface(x,z).kind!=='water',
      onOutside:()=>tell('Map only · Choose a spot on land or on a bridge.'),
      onTram:e=>{if(this.type==='trip')this.trip.board(e)},
      onReached:step=>app.mapReached?.(step)})
    this.page.oninput=e=>{if(e.target instanceof HTMLInputElement)this.input(e.target)}
    this.page.onchange=e=>{
      const n=e.target
      if(n instanceof HTMLSelectElement||(n instanceof HTMLInputElement&&n.type!=='range'))this.change(n)
    }
  }
  installMetro(client:MetroClient,lines:MetroLine[]){
    this.transit=client
    this.directions.push(...lines.map(metroDirection))
    if(this.type==='trip')this.trip.render('keep')
  }
  get form(){return this.trip.form}
  /** How much of the map the trip panel hides, from the left and from below. */
  private covered(){
    const {page,screen}=this
    if(!screen.classList.contains('trip'))return {left:0,bottom:0}
    const beside=page.offsetWidth<screen.offsetWidth*.8
    return {left:beside?page.offsetLeft+page.offsetWidth:0,bottom:beside?0:18}
  }
  show(type:Page,mode?:JourneyMode,nested=false){
    this.type=type
    this.nested=nested
    this.screen.hidden=false
    this.screen.dataset.page=type
    this.page.className=''
    this.map.hide()
    requireNode('atlas').hidden=true
    this.page.scrollTop=0
    if(type==='trip'){
      this.trip.render(this.trip.begin(mode))
    }else{
      this.page.innerHTML=type==='shift'?this.finished?shiftPage(this.finished):'':type==='pause'?this.pause():type==='settings'?this.preferences():
        type==='more'?morePage():type==='notebook'?this.book():type==='seats'?this.seating():
        type==='about'?credits(!!this.app.hasMetro,nested):type==='changes'?historyPage(nested):type==='screensaver'?screensaverPage(nested):help(!!this.settings.padSwap,!!this.transit,nested)
    }
    this.sessionText()
    if(type==='pause')this.page.querySelector<HTMLButtonElement>('.options button')?.focus({preventScroll:true})
    else if(type==='trip')this.trip.start()
    else this.focus()
    if(type==='seats'){
      const scroll=this.page.querySelector('.scroll')
      const seat=scroll?.querySelector('.seat[aria-pressed=true]')
      if(scroll instanceof HTMLElement&&seat instanceof HTMLElement)scroll.scrollTop=seat.offsetTop-scroll.offsetTop-scroll.clientHeight*.44
    }
  }
  focus(){
    el('heading')?.focus({preventScroll:true})
  }
  hide(){
    this.type=''
    this.screen.hidden=true
    this.map.hide()
  }
  metro(html:string,diagram?:{key:string;player:Pick<Pose,'x'|'z'|'tx'|'tz'>}){
    this.caller=this.type==='trip'?'trip':'pause'
    this.hide()
    this.type='metro'
    this.screen.className=diagram?'mapped':''
    requireNode('atlas').hidden=!diagram
    this.screen.dataset.page='metro'
    this.page.className=''
    this.page.innerHTML=html
    this.page.scrollTop=0
    this.screen.hidden=false
    if(diagram){
      this.map.show({key:diagram.key})
      this.map.focus(diagram.player.x,diagram.player.z,2600)
      this.map.update(diagram)
    }
    this.focus()
  }
  /** One step back inside the open page. False when the page itself should close. */
  back(){return this.type==='trip'&&this.trip.back()}
  pick(p:Location|StopSelection){
    if(this.type==='metro')this.transit?.locate(p)
    else if(this.type==='trip')this.trip.pick(p)
  }
  scoreButtons(){
    const active=this.app.score.request?.id||this.app.score.current
    for(const b of Array.from(this.page.querySelectorAll('[data-track]'))){
      if(!(b instanceof HTMLButtonElement))continue
      const pressed=b.dataset.track===active
      if(b.getAttribute('aria-pressed')!==String(pressed)){
        b.setAttribute('aria-pressed',String(pressed))
        if(b.firstElementChild)b.firstElementChild.innerHTML=icon(pressed?'pause':'play')
      }
    }
  }
  /** Runs with every frame while a page is open. */
  tick(dt:number){
    if(this.type==='trip')this.trip.tick(dt)
  }
  update(){
    if(this.type==='settings'&&this.tab==='sound')this.scoreButtons()
    if(this.type==='trip')this.trip.update()
  }
  private book(section?:Section){
    return this.app.notebook.page(this.nested,toggle('notebookNotes','Show new entries on Pause',this.settings.notebookNotes),section)
  }
  pause(){
    const g=this.g,m=this.app.metro?.journey
    const here=m?m.train?.run.trip.fi??m.station.fi:g.walking?'Helsinki':g.route.line+'  '+g.route.destination
    return head('Paused',{over:clock(m?.clock??g.clock)+' · '+here})+
      pauseNavigation({display:{kind:'shortcuts',touch:this.settings.touch},changeTrip:true,diagram:!!m,
        choices:{seats:!m&&!g.walking,takeControls:m?m.canTakeOver:g.mode==='ride',bird:!m}})
  }
  seating(){
    const g=this.g,seats=this.stage.fleet.player?.seats??[],wide=isTrain(g.stock)
    type Seat=typeof seats[number] & {i:number;fold:boolean}
    const groups:Map<string,Seat[]>[]=[]
    for(let i=0;i<seats.length;i++){
      const s=seats[i],id=s.section
      const group=groups[id]??=new Map()
      const key=s.z.toFixed(2),row=group.get(key)??[]
      row.push({...s,i,fold:'fold' in s&&Boolean(s.fold)})
      group.set(key,row)
    }
    const compartment=(rows:Map<string,Seat[]>)=>[...rows.values()].map(row=>{
      const buttons=row.map(({x,facing,fold,i})=>{
        const slot=wide?(x<-.95?1:x<-.5?2:x<0?3:x<.95?5:6):(x<-.7?1:x<0?2:x<.7?4:5)
        const position=slot===1||slot===(wide?6:5)?'window':(g.stock==='sm2'||g.stock==='sm4'||g.stock==='sm5')&&slot===2?'middle':'aisle'
        const rear=g.stock!=='x54'?facing<0:facing>0
        const caption=`Seat ${i+1}, ${position}, ${fold?'side':rear?'rear':'forward'} facing`
        const taken=g.interior.occupied(g.number,i)?'Occupied':g.interior.blocked(g.number,i)?'Folded up':''
        return `<button ${taken?'disabled':''} data-seat="${i}" style="grid-column:${slot}" class="seat ${rear?'rev':''}" aria-label="${caption}${taken&&', '+taken.toLowerCase()}" title="${taken||caption}"
          aria-pressed="${g.seat===i&&g.view==='saloon'}">${i+1}</button>`
      }).join('')
      return '<div class="row">'+buttons+'</div>'
    }).join('')
    const start=groups.map(part=>'<div class="coach">'+compartment(part)+'</div>').join('')
    const model=labels[g.stock]
    return head('Choose a seat',{over:model+' · '+g.number,back:this.nested})+`<div class="scroll cabin-plan">
      <div class="seatplan${wide?' sm5':''}">${button('cab','Driver’s view','cabin','text')}${start}</div></div>
      <footer>${pill('stand','Stand in the aisle','walk')}</footer>`
  }
  preferences(){
    const s=this.settings,time=this.g.clock,live=!!this.app.metro||this.g.mode!=='menu'
    const tabs={world:'City',display:'Graphics',control:'Controls',sound:'Sound'}
    const tab=Object.entries(tabs).map(([id,title])=>`<button data-tab="${id}" aria-pressed="${this.tab===id}">${title}</button>`).join('')
    const body={
      world:'<div class="when">'+toggle('live','Today’s season and weather',s.live)+(s.live?'<p class="hint">'+[this.app.today.season,this.app.today.label].filter(Boolean).join(' · ')+'</p>':'')+'</div>'+(s.live?'':env(s))+toggle('inspectors','Ticket inspectors',s.inspectors)+(live&&!this.app.metro?fnTime('set-time',time,'Local time')+
        (this.g.mode==='ride'?'<p class="explain">Changing time moves you to the next service at the closest stop.</p>':'')+
        button('now','Match Helsinki time','clock','text quiet'):
        ''),
      display:select('appearance','Interface theme',[['system','System'],['light','Light'],['dark','Dark']],s.appearance,'data-setting="appearance"')+
        graphicsSlider(s.graphics)+
        (roomy()?toggle('minimap','Minimap',s.minimap):'')+
        toggle('fps','Performance monitor',s.fps)+
        (this.app.lastSessions?`<details class="trace"><summary>Last sessions</summary><p class="explain">If the game stopped by itself, copy this into your report. It covers up to three sessions, newest first, and stays on this device.</p>${button('copy-session','Copy the report','check','text quiet')}<pre id="last-session"></pre></details>`:''),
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
            `<button type="button" data-do="sample" data-track="${id}" aria-pressed="false"><span>${icon('play')}</span>${title}<small>${duration}</small></button>`).join('')+'</div>')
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
    if(this.type==='trip')return this.trip.change(n)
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
    if(n.id==='set-time'&&!n.checkValidity()){
      n.value=clock(this.g.clock)
      tell('Use 24-hour time, such as 17:30.')
      return
    }
    if(n.id==='set-time'&&n.value)this.app.adjustClock(Math.floor(this.g.clock/86400)*86400+sec(n.value))
  }
  act(action:string,node:HTMLElement){
    if(this.type==='trip')return this.trip.act(action,node)
    if(action==='leaf'&&isSection(node.textContent)){
      this.page.innerHTML=this.book(node.textContent)
      this.page.querySelector<HTMLButtonElement>('.tabs [aria-pressed=true]')?.focus()
    }
    else if(action==='another'){
      this.trip.another()
      this.app.open('trip','drive')
    }
    else if(action==='locate'){const p=this.g.pose;this.map.focus(p.x,p.z,730)}
    else if(action==='now'){
      const t=helsinkiTime();requireNode('set-time',HTMLInputElement).value=clock(t);this.app.adjustClock(t)
    }else if(action==='copy-session')this.copySession()
    else if(node.dataset.tab&&tabName(node.dataset.tab)){
      this.tab=node.dataset.tab
      this.page.innerHTML=this.preferences()
      if(this.tab==='sound')this.scoreButtons()
      this.sessionText()
      this.page.querySelector<HTMLButtonElement>('[data-tab="'+this.tab+'"]')?.focus()
    }else if(node.dataset.seat!=null||action==='cab'||action==='stand'){
      if(node.dataset.seat!=null)this.g.seat=Number(node.dataset.seat)
      this.stage.lens.choose(this.g,action==='cab'?'cab':action==='stand'?'aisle':'saloon')
      this.app.play()
    }else return false
    return true
  }
}

function help(swap:boolean,metro:boolean,back:boolean){
  const list:readonly (readonly [string,readonly (readonly [string,string])[]])[]=[
    ['Gamepad',[['D-pad','Navigate menus · left/right to adjust'],['A / B','Select or go back in menus'],['Menu / View','Pause or map'],['Sticks','Move and look · click to run or centre'],['RT / LT','Power and brake · rise and descend in flight'],['B','Emergency brake'],[swap?'X':'A','Interact in play'],[swap?'A':'X','Doors, seats or wait'],[swap?'X / A':'A / X','Cruise or orbit in flight'],['Y','Change camera or leave flight'],['LB / RB','Reverse and bell · take over and ride speed'],['D-pad','Up/down zoom · left instruments · right flight']]],
    [metro?'Tram and Metro':'Tram',[['W / ↑','Power'],['S / ↓','Brake'],['F','Emergency brake'],['Space','Open or close doors'],['R','Change direction when stopped'],['B','Tram bell'],['E','Sand the rails when the wheels slip']]],
    ['Bird mode',[['G','Fly or return · journey stays paused'],['WASD','Fly · Shift fast · Alt slow'],['R / F','Rise or descend'],['Space','Cruise or hover'],['O','Orbit the tram or ground in view'],['V','Centre view']]],
    ['Photo mode',[['N','Start or return · flies like Bird mode'],['Space','Save the photo'],['H','Hide or show the controls']]],
    ['Journey',[['W A S D','Walk'],['Shift','Run'],['T',metro?'Wait for a tram or train':'Wait for the next tram'],['E','Board, sit, stand, drive or step out'],['L','Buy or show a ticket'],['K','Choose a seat'],['Q','Take the controls'],['X','Change ride speed'],['T','Skip a long wait on a shift']]],
    ['View',[['Drag','Look around'],['Scroll','Zoom'],['C','Change view'],['1 – 6','Driver, seat, aisle, chase, trackside, front'],['V','Reset the camera'],['M','Map'],['H','Hide instruments'],['Esc / P','Pause or go back']]]
  ]
  return head('Controls',{back})+`<div class="scroll guide" tabindex="0"><h3>Touch</h3><p>Drag to look around. Pinch to zoom. Tap Pause to change the trip or settings. Use the left pad to walk, or hold the driving controls for power and braking.</p><h3>Mouse and keyboard</h3><p>On foot, click the scene for mouse look and press P to pause. Esc also pauses when the browser releases the mouse. You can also drag to look or turn with the left and right arrows. Press 1 for first person or 2 to follow.</p>
    ${list.map(([name,items])=>'<h3>'+name+'</h3>'+items.map(([key,label])=>'<div><kbd>'+key+'</kbd><span>'+label+'</span></div>').join('')).join('')}
    ${metro?'<h3>Metro</h3><p>Follow the signs from the street. Press E to call a lift, then press E inside to ride. Stand by the track you want and press T to wait. Walk through an open door or press E beside it.</p><p>To drive, board the front car and press Q near the cab while the doors are open. Some trains have no passage between cars. Press Space to close them. Wait for departure and brake at the next platform marker. Open the doors and press E to step out.</p><p>On an M2 terminating at Tapiola, close the doors after the stop. Press R to enter the siding. At the change ends prompt, press R again. Walk through the train to the opposite cab and press Q.</p>':''}
    <h3>At the stop</h3><p>Bring the tram to rest within ${DOOR_DOCKING_METRES} m of the platform marker. Open the doors to let people board. Close them fully before applying power.</p>
    <p>On foot, stand on the platform and walk through an open door. Walk down the aisle and look down at a free seat to sit. Stand again to reach the active cab. If you leave your tram parked, you can board it again.</p></div>`
}

function morePage(){
  return head('More')+'<nav class="scroll more" aria-label="More">'+
    button('changes','What’s new','bell','quiet text')+button('help','Controls','key','quiet text')+
    button('about','Credits','info','quiet text')+button('screensaver','Screensaver','screen','quiet text')+
    '<a id="tramdle" class="quiet" href="https://tramdle.emiliarepo.dev/" target="_blank" rel="noopener noreferrer" aria-label="Play Tramdle, Helsinki’s daily transit puzzle">Tramdle <span aria-hidden="true">↗</span></a></nav>'
}

/** The game by itself, for a screen that nobody plays on. Each part has a row once it can be started. */
function screensaverPage(back:boolean){
  const rows:readonly (readonly [action:string,name:string,what:string,print:string])[]=[
    ['film-ride','Cinematic ride','The game rides through Helsinki and films itself','tori'],
    ['film-lights','City of lights','Every tram and train as a light in the night','valot'],
  ]
  return head('Screensaver',{back})+'<div class="scroll"><nav class="options shows">'+rows.map(([action,name,what,print])=>
    `<button type="button" data-do="${action}"><img src="../prints/${print}.svg" alt=""><span>${name}<small>${what}</small></span></button>`+
    (action==='film-ride'?'<div class="looks"><button data-do="film-miniature">Miniature<small>A model railway in soft focus</small></button>'+
    '<button data-do="film-retro">Retro<small>Pixel clouds and starry lamps</small></button></div>':'')).join('')+
    '</nav><p class="hint">The ride uses your season, light and sound. Touch the screen or press any key to stop.</p></div>'
}

function historyPage(back:boolean){
  const calendar=new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeZone:'UTC'})
  return head('What’s new',{back})+`<div class="scroll releases" tabindex="0" role="region" aria-label="Release history">
    ${releases.map(({version,date,notes})=>`<article>
      <h3>Version ${version}</h3>
      <time datetime="${date}">${calendar.format(new Date(date))}</time>
      <ul>${notes.map(note=>`<li>${note}</li>`).join('')}</ul>
    </article>`).join('')}</div>`
}

function credits(metro:boolean,back:boolean){
  return head('Credits',{back})+`<div class="scroll guide" tabindex="0">
    <p>Drive a tram to Laajasalo or walk through Helsinki from the harbour to the station. ${metro?'Follow a red M to the platforms and catch an orange train. ':''}The map also shows lines outside the playable city.</p>
    <p><a class="data-link" target="_blank" rel="noopener noreferrer" href="https://github.com/emiliarepo/ratikka">RATIKKA on GitHub ↗</a></p>
    <p><a class="data-link" target="_blank" rel="noopener" href="../data.html">Map sources, licences and data download ↗</a></p>
    <h3>City and landscape</h3>
    <p>Expanded city buildings adapted from Helsinki Region Environmental Services (HSY) and the contributing municipalities via <a href="https://hri.fi/data/fi/dataset/paakaupunkiseudun-rakennukset" target="_blank" rel="noopener">Helsinki Region Infoshare</a>, 13 December 2026. CC BY 4.0.</p>
    <p>City of Helsinki, Urban Environment Division. Building register, 3D city models, terrain, streets, street lamps, parking bays, litter bins, bollards, trees and sea areas. CC BY 4.0. Geometry, colour and land cover adapted for real-time rendering.</p>
    <p>City of Espoo. Roof heights from the 3D city model. CC BY 4.0. Averaged for each building.</p>
    <p>National Land Survey of Finland. Elevation model 2 m. CC BY 4.0.</p>
    <h3>Network and timetable</h3>
    <p>© HSL 2026-12-12, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Timetables are simulated from the week beginning 14 December 2026. Routes, dwell times and running times have been adjusted.</p>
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
