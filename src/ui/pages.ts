import {Dialogs,type DialogHost,type Page} from './dialogs.js'
import {isTrain} from '../vehicles/train-type.js'
import {labels} from './rolling.js'
import {pauseNavigation} from './pause-rows.js'
import {lineRows} from './trip/lines.js'
import {head} from './head.js'
import {Trip} from './trip/index.js'
import {catalogue,metroDirection,type LineDirection} from './trip/catalogue.js'
import type {MetroLine} from './map/index.js'
import {button,icon,requireNode,type IconName} from './art.js'
import {clock,helsinkiTime,type Pose} from '../core/route.js'
import {Ground} from '../town/ground/spatial.js'
import {createMap} from './map/index.js'
import {tell} from './title.js'
import {shiftPage,type FinishedShift} from './shift-page.js'
import type {Session,StartOptions,JourneyMode} from '../travel/session.js'
import type {DutyTable} from '../travel/duties.js'
import type {Lens,CameraCar} from '../scene/lens.js'
import type {CatalogueStage} from './trip/catalogue.js'
import type {MetroClient} from '../scene/metro-client.js'
import type {MapMeta,Location} from './map/data.js'
import type {CityMap,StopSelection} from './map/index.js'

interface PagesStage extends CatalogueStage {
  meta:CatalogueStage['meta'] & MapMeta
  game:Session
  table:DutyTable
}
interface PlannerHost extends DialogHost {
  stage:PagesStage
  readonly metro?:MetroClient['world']
  playing:boolean
  start(options:StartOptions):Promise<unknown>
  /** The session report hears how far the map has come. */
  mapReached?(step:string):void
  readonly bests:Record<string,unknown>
}
interface PagesPlayer extends PlannerHost {
  stage:PagesStage & {fleet:{player:CameraCar|null};lens:Pick<Lens,'choose'>}
  open(type:Page,mode?:JourneyMode):void
  adjustClock(time:number):void
  play():void
}
const pill=(action:string,label:string,glyph:IconName='arrow')=>`<button class="confirm" data-do="${action}">${label}${icon(glyph)}</button>`
const sec=(t:string)=>t.split(':').reduce((n,x)=>60*n+Number(x),0)*60

export class Pages extends Dialogs<PlannerHost>{
  private player?:PagesPlayer
  get stage(){return this.app.stage}
  get g(){return this.stage.game}
  attach(player:PagesPlayer){
    this.app=this.player=player
    return this
  }
  /** Where Back leads from the stops of the Metro line. */
  caller:'pause'|'trip'='pause'
  transit?:MetroClient
  readonly trip:Trip
  readonly directions:LineDirection[]
  readonly map:CityMap
  finished?:FinishedShift

  constructor(app:PlannerHost){
    super(app)
    const {meta,routes,network}=this.stage
    this.directions=catalogue(this.stage)
    this.trip=new Trip(this)
    const pick=(p:Location|StopSelection)=>this.pick(p)
    this.map=createMap(requireNode('atlas'),{meta,routes,network,offered:()=>lineRows(this.directions),onPick:pick,onStop:pick,
      covered:()=>this.covered(),
      onDeck:(x,z)=>this.g.ground instanceof Ground&&this.g.ground.surface(x,z).kind!=='water',
      onOutside:()=>tell('Map only · Choose a spot on land or on a bridge.'),
      onTram:e=>{if(this.type==='trip')this.trip.board(e)},
      onReached:step=>this.app.mapReached?.(step)})
  }
  installMetro(client:MetroClient,lines:MetroLine[]){
    this.transit=client
    this.directions.push(...lines.map(metroDirection))
    if(this.type==='trip')this.trip.addMetro()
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
    if(type==='settings'||type==='help'||type==='changes'||type==='about'||type==='notebook'){
      this.map.hide()
      requireNode('atlas').hidden=true
      return this.showDialog(type,nested)
    }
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
      this.page.innerHTML=type==='shift'?this.finished?shiftPage(this.finished):'':type==='pause'?this.pause():type==='seats'?this.seating():screensaverPage()
    }
    if(type==='pause')this.page.querySelector<HTMLButtonElement>('.options button')?.focus({preventScroll:true})
    else if(type==='trip')this.trip.start()
    else this.focus()
    if(type==='seats'){
      const scroll=this.page.querySelector('.scroll')
      const seat=scroll?.querySelector('.seat[aria-pressed=true]')
      if(scroll instanceof HTMLElement&&seat instanceof HTMLElement)scroll.scrollTop=seat.offsetTop-scroll.offsetTop-scroll.clientHeight*.44
    }
  }
  override hide(){
    super.hide()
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
  override back(){return this.type==='trip'&&this.trip.back()}
  pick(p:Location|StopSelection){
    if(this.type==='metro')this.transit?.locate(p)
    else if(this.type==='trip')this.trip.pick(p)
  }
  /** Runs with every frame while a page is open. */
  tick(dt:number){
    if(this.type==='trip')this.trip.tick(dt)
  }
  update(){
    if(this.type==='settings'&&this.tab==='sound')this.scoreButtons()
    if(this.type==='trip')this.trip.update()
  }
  pause(){
    const g=this.g,m=this.app.metro?.journey
    const here=m?m.train?.run.trip.fi??m.station.fi:g.walking?'Helsinki':g.route.line+'  '+g.route.destination
    return head('Paused',{over:clock(m?.clock??g.clock)+' · '+here})+
      pauseNavigation({display:{kind:'shortcuts',touch:this.settings.touch},changeTrip:true,diagram:!!m,
        choices:{seats:!m&&!g.walking,takeControls:m?m.canTakeOver:g.mode==='ride',bird:!m}})
  }
  seating(){
    const g=this.g,seats=this.player?.stage.fleet.player?.seats??[],wide=isTrain(g.stock)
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
  override change(n:HTMLInputElement|HTMLSelectElement){
    if(this.type==='trip')return this.trip.change(n)
    super.change(n)
    if(n.id==='set-time'&&!n.checkValidity()){
      n.value=clock(this.g.clock)
      tell('Use 24-hour time, such as 17:30.')
      return
    }
    if(n.id==='set-time'&&n.value)this.player?.adjustClock(Math.floor(this.g.clock/86400)*86400+sec(n.value))
  }
  override act(action:string,node:HTMLElement){
    if(this.type==='trip')return this.trip.act(action,node)
    if(action==='another'){
      this.trip.another()
      this.player?.open('trip','drive')
    }
    else if(action==='locate'){const p=this.g.pose;this.map.focus(p.x,p.z,730)}
    else if(action==='now'){
      const t=helsinkiTime();requireNode('set-time',HTMLInputElement).value=clock(t);this.player?.adjustClock(t)
    }else if(node.dataset.seat!=null||action==='cab'||action==='stand'){
      if(node.dataset.seat!=null)this.g.seat=Number(node.dataset.seat)
      this.player?.stage.lens.choose(this.g,action==='cab'?'cab':action==='stand'?'aisle':'saloon')
      this.player?.play()
    }else return super.act(action,node)
    return true
  }
}

/** The game by itself, for a screen that nobody plays on. Each part has a row once it can be started. */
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
