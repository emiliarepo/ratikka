import {isTrain} from '../core/train-type.js'
import {H_BEARING,H_DECK_START,tapiolaH} from '../metro/tapiola/h-route.js'
import {RollingStock,labels} from './rolling.js'
import {DOOR_DOCKING_METRES} from '../core/drive.js'
import {pauseNavigation} from './pause-rows.js'
import {lineBar} from '../linjat/index.js'
import {lineRows,reverse} from '../linjat/model.js'
import {Finder} from '../finder/index.js'
import {metroDirection} from '../finder/model.js'
import type {MetroLine} from '../kartta/index.js'
import {tracks} from '../audio/score.js'
import {el,button,icon,write,fields,requireNode,type IconName} from './art.js'
import {clock,clamp,lineKey,mod,type Pose} from '../core/route.js'
import {helsinkiTime} from '../core/session.js'
import {Ground} from '../core/spatial.js'
import {createMap} from '../kartta/index.js'
import {skyNames,tell} from './title.js'
import {releases} from './releases.js'
import {DriverShift,dutyLegs,nextDuty,shiftLengths} from '../core/driver-shift.js'
import {shiftPage,tripsLabel,type FinishedShift} from './shift-page.js'
import type {Session,StartOptions,JourneyMode} from '../core/session.js'
import type {DutyTable} from '../core/duties.js'
import type {Lens,CameraCar} from '../view/lens.js'
import type {Season,Weather} from '../view/weather.js'
import type {Score,ScoreSettings} from '../audio/score.js'
import type {FinderStage,FinderDirection} from '../finder/model.js'
import type {Appearance} from './appearance.js'
import type {MetroClient} from '../metro/client.js'
import {checkStop,type MapMeta,type Location} from '../kartta/data.js'
import type {CityMap,MapShow,StopSelection} from '../kartta/index.js'

type Page='drive'|'ride'|'walk'|'map'|'pause'|'settings'|'seats'|'about'|'changes'|'help'|'shift'
type JourneyPage=JourneyMode|'map'
type Form={mode:JourneyMode;key:string;index:number;point:Location|null;time?:number;real:boolean;trips:number}
type Tab='world'|'display'|'control'|'sound'
type Option=readonly [string|number,string]
type Settings=ScoreSettings & {
  appearance:Appearance
  season:Season;weather:Weather;live:boolean;time:number|null;quality:number;ultra:boolean;resolution:number;shadows:boolean;reflections:boolean
  optics:boolean;fps:boolean;fov:number;sensitivity:number;invert:boolean;touch:boolean;reduced:boolean
  gamepad?:boolean;padSpeed?:number;padInvert?:boolean;padSwap?:boolean;contrast:boolean
  muted:boolean;effects:number;calls:boolean;voices:boolean;captions:boolean;speech:number;inspectors:boolean
}
interface PagesStage extends FinderStage {
  meta:FinderStage['meta'] & MapMeta
  game:Session
  table:DutyTable
  fleet:{player:CameraCar|null}
  lens:Pick<Lens,'choose'>
}
interface PagesPlayer {
  readonly lastSessions?:string
  hasMetro?:boolean
  readonly metro?:MetroClient['world']
  stage:PagesStage
  settings:Settings
  playing:boolean
  score:Pick<Score,'request'|'current'>
  start(options:StartOptions):Promise<unknown>
  readonly today:{label:string;season:Season;weather:Weather}
  setting(name:string,value:number|string|boolean|null):void
  adjustClock(time:number):void
  play():void
  readonly bests:Record<string,unknown>
}
const travel=(type:Page|'metro'|''):type is JourneyPage=>type==='drive'||type==='ride'||type==='walk'||type==='map'
const tabName=(name:string):name is Tab=>name==='world'||name==='display'||name==='control'||name==='sound'


const months:readonly (readonly [Season,string])[]=[['spring','Spring'],['summer','Summer'],['autumn','Autumn'],['winter','Winter']]
const skies=Object.entries(skyNames) as [Weather,string][]
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const modes={drive:'Drive',ride:'Ride along',walk:'Explore on foot',map:'City map'}
const begin={drive:'Start driving',ride:'Take a seat',walk:'Start walking',map:'Walk here'}
const verbs={drive:'Leave from',ride:'Board at',walk:'Start near',map:'Go to'}
const touch=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches
const num=(x:number)=>Math.round(x).toLocaleString('fi')
function top(title:string,tag='Ratikka'){
  return `<header>${tag?'<div class="over">'+tag+'</div>':''}${button('back','Back','close')}
    <h2 tabindex="-1" id="heading">${title}</h2></header>`
}
const select=(id:string,label:string,pairs:readonly Option[],value:string|number,attr='')=>
  `<label class="choose"><span>${label}</span><div class="drop">
    <select id="${id}" aria-label="${label}" ${attr}>${fields(pairs,value)}</select>${icon('down')}</div></label>`
const split=(a:string,b:string)=>'<div class="split">'+a+b+'</div>'
const toggle=(name:string,label:string,on:boolean|undefined)=>`<label class="switch"><span>${label}</span><input aria-label="${label}" type="checkbox" ${on?'checked':''} data-setting="${name}"><i></i></label>`
const slider=(name:string,label:string,min:number,max:number,step:number,value:number,unit='%')=>`<label class="slide"><span>${label}</span><output id="out-${name}">${value}${unit}</output>
  <input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-unit="${unit}" data-setting="${name}"></label>`
const pill=(action:string,label:string,glyph:IconName='arrow')=>`<button class="confirm" data-do="${action}">${label}${icon(glyph)}</button>`
const sec=(t:string)=>t.split(':').reduce((n,x)=>60*n+Number(x),0)*60
const env=(s:Pick<Settings,'season'|'weather'>)=>split(select('season','Season',months,s.season,'data-setting="season"'),select('weather','Weather',skies,s.weather,'data-setting="weather"'))
export const fnTime=(id:string,value:number,label='Time')=>`<label class="choose"><span>${label}</span>
  <div class="drop"><input id="${id}" aria-label="${label}" type="text" inputmode="numeric" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" maxlength="5" autocomplete="off" placeholder="hh:mm" required value="${clock(value)}" ></div></label>`

export class Pages{
  readonly stage:PagesStage
  readonly g:Session
  private readonly s:Settings
  readonly page:HTMLElement
  readonly screen:HTMLElement
  type:Page|'metro'|''=''
  private readonly initialKey:string
  private transit?:MetroClient
  private readonly form:Form
  private readonly stock:RollingStock
  private tab:Tab='world'
  readonly finder:Finder
  readonly map:CityMap
  private preview:FinderDirection|{overview:true}|null=null
  private previous:JourneyMode|undefined
  private picked=false
  finished?:FinishedShift
  private draft:Pick<Settings,'season'|'weather'|'live'>|null=null

  constructor(readonly app:PagesPlayer){
    this.stage=app.stage
    this.g=app.stage.game
    this.s=app.settings
    this.page=requireNode('page')
    this.screen=requireNode('screen')
    this.initialKey=Object.hasOwn(this.stage.routes,this.g.key)?lineKey(this.stage.routes,this.g.key):Object.keys(this.stage.routes)[0]
    this.form={mode:'drive',key:this.initialKey,index:0,point:null,real:true,trips:0}
    this.stock=new RollingStock(this.stage.routes,this.stage.table.turns)
    const {meta,routes,network}=this.stage
    this.finder=new Finder(this)
    const pick=(p:Location|StopSelection)=>this.live?this.finder.tap(p):this.pick(p)
    this.map=createMap(requireNode('atlas'),{meta,routes,network,offered:()=>lineRows(this.finder.directions,null),onPick:pick,onStop:pick,
      onDeck:(x,z)=>this.g.ground instanceof Ground&&this.g.ground.surface(x,z).kind!=='water',
      onOutside:()=>tell('Map only · Choose a spot on land or on a bridge.'),
      onTram:e=>this.finder.tap({entry:e})})
    this.page.oninput=e=>{if(e.target instanceof HTMLInputElement)this.input(e.target)}
    this.page.onchange=e=>{
      const n=e.target
      if(n instanceof HTMLSelectElement||(n instanceof HTMLInputElement&&n.type!=='range'))this.change(n)
    }
  }
  installMetro(client:MetroClient,lines:MetroLine[]){
    this.transit=client
    for(const line of lines){
      const direction=metroDirection(line)
      this.finder.directions.push(direction)
      this.finder.stops.push(...direction.stops)
    }
    if(travel(this.type)&&!this.live)this.journey('keep')
  }
  private line(key:string){return this.finder.directions.find(d=>d.key===key)}
  planMetro(line:MetroLine,index:number,time:number){
    const last=line.stops.length-1
    const key=index===last?this.finder.directions.find(d=>d.metro&&d.line===line.line&&d.key!==line.key)!.key:line.key
    Object.assign(this.form,{key,mode:'ride',index:key===line.key?index:0,time,real:false,point:null})
    this.previous='ride'
    this.type=''
    this.show('ride')
  }
  show(type:Page){
    const from=this.type
    this.draft=null
    if(this.g.mode==='menu')this.finder.previous=null
    this.preview=null
    this.type=type
    this.screen.hidden=false
    this.screen.dataset.page=type
    this.page.className=''
    this.map.hide()
    requireNode('atlas').hidden=true
    this.page.scrollTop=0
    if(type==='map'){
      this.form.key=lineKey(this.stage.routes,this.g.key)
      this.finder.open(top('City map','On the move'))
    }else if(travel(type)){
      const f=this.form
      if(this.g.mode==='menu'&&!this.app.metro){
        f.real=this.s.time===null
        f.time=this.s.time??undefined
      }
      f.mode=type
      f.point=null
      if(from==='map'||type!==this.previous){
        f.index=0
        f.key=this.initialKey
      }
      if(type==='ride'&&from==='pause'){
        const g=this.g,p=g.pose
        f.key=lineKey(this.stage.routes,g.key)
        f.real=false
        f.time=g.clock
        const platform=g.walking?g.nearby():null
        if(platform){f.key=lineKey(this.stage.routes,platform.key);f.index=platform.index}
        let distance=Infinity
        if(!platform)for(const [key,route] of Object.entries(this.stage.routes)){
          if(route.of||!g.walking&&key!==f.key||route.passing)continue
          for(let index=0;index<route.serviceCount-1;index++){
            const stop=route.stops[index]
            checkStop(stop)
            const d=g.walking?Math.hypot(p.x-stop.x,p.z-stop.z):Math.abs(g.train.s-stop.s)
            if(d<distance){distance=d;f.index=index;f.key=key}
          }
        }
        if(!g.walking&&Math.abs(g.train.s-g.route.last)<distance){
          const dirs=this.finder.directions,dir=dirs.find(d=>d.key===f.key)
          const opposite=dir&&reverse(dirs,dir)
          if(opposite){f.key=opposite.key;f.index=0}
        }
      }
      if(this.g.mode!=='menu'&&(from==='pause'||from==='shift'))
        this.draft={season:this.s.season,weather:this.s.weather,live:this.s.live}
      this.previous=type
      this.journey()
    }else{
      this.page.innerHTML=type==='shift'?this.finished?shiftPage(this.finished):'':type==='pause'?this.pause():type==='settings'?this.preferences():
        type==='seats'?this.seating():type==='about'?credits(!!this.app.hasMetro):type==='changes'?historyPage():help(!!this.s.padSwap,!!this.transit)
    }
    this.sessionText()
    if(type==='pause')this.page.querySelector<HTMLButtonElement>('.options button')?.focus({preventScroll:true})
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
      this.map.update(diagram)
    }
    this.focus()
  }
  private get sky(){return this.draft??this.s}
  /** Time, season and weather all follow Helsinki. */
  private get now(){return this.form.real&&this.sky.live}
  private get conditions(){
    const {label,season}=this.app.today
    return days[mod(Math.floor(this.time/86400),7)]+' '+[clock(this.time),season,label].filter(Boolean).join(' · ')
  }
  get time(){return this.form.real?helsinkiTime():this.form.time??helsinkiTime()}
  get live(){return this.type==='map'}
  get hasPoint(){return this.form.point&&(!this.live||this.picked)}
  pick(p:Location|StopSelection){
    if(this.type==='metro'){
      this.transit?.locate(p)
      return
    }
    const f=this.form
    if(this.preview)return
    if(!('key' in p)&&!['walk','map'].includes(this.type)){
      tell('Select a stop on the selected line.')
      this.map.show({key:f.key,frame:'keep',selection:this.selection()})
      return
    }
    if('key' in p){
      const count=this.line(p.key)?.metro?.stops.length??this.stage.routes[p.key]?.serviceCount
      if(!count)return
      if(this.type!=='map'&&this.type!=='walk'&&p.index>=count-1){
        const dirs=this.finder.directions,dir=dirs.find(d=>d.key===p.key)
        const opposite=dir&&reverse(dirs,dir)
        if(!opposite){tell('Choose an earlier stop.');this.journey('keep');return}
        f.key=opposite.key
        f.index=0
      }else{f.key=p.key;f.index=p.index}
      f.point=null
    }else{
      f.point=this.map.entrances().find(e=>e.x===p.x&&e.z===p.z)??{x:p.x,z:p.z}
    }
    this.picked=true
    this.journey('keep')
  }
  selection(){
    const {key,index,point}=this.form
    if(point)return point
    const stop=(this.line(key)?.metro??this.stage.routes[key]).stops[index]
    checkStop(stop)
    return {key,index,x:stop.x,z:stop.z}
  }
  journey(frame:MapShow['frame']=this.live?'local':'line'){
    const f=this.form,mode=this.type,live=this.live,free=mode==='walk'||live
    if(!travel(mode))return
    const metro=this.line(f.key)?.metro
    const route=metro??this.stage.routes[f.key],count=metro?.stops.length??this.stage.routes[f.key].serviceCount
    const first=free?0:metro?.firstBoarding??0
    const shifts=mode==='drive'?this.shifts():[]
    if(!shifts.some(o=>o[0]===f.trips))f.trips=0
    const trips=mode==='drive'?f.trips:0
    // A shift begins where the vehicle's trip does.
    const last=trips?first:free?route.stops.length-1:count-2
    f.index=clamp(f.index,first,last)
    const stop=route.stops[f.index],place=f.point
    checkStop(stop)
    const options=route.stops.slice(first,last+1).map<Option>((s,i)=>{checkStop(s);return [i+first,s.name]})
    const entrances=mode==='walk'?this.map.entrances():[]
    const entrance=place&&entrances.find(e=>e.x===place.x&&e.z===place.z)
    for(const e of entrances)options.push([e.entrance,e.name])
    if(place&&!entrance)options.unshift([-1,live&&!this.picked?'Current location':'Map pin'])
    const from=select('station',verbs[mode],options,entrance?.entrance??(place?-1:f.index))
    const time=this.time
    const choices='<div class="when">'+toggle('real','Now in Helsinki',this.now)+(this.now?'<p id="conditions" class="hint">'+this.conditions+'</p>':'')+'</div>'+
      (this.now?'':split(fnTime('time',time,mode==='ride'?'Depart after':'Start time'),
        select('day','Service day',days.map((s,i)=>[i,s]),mod(Math.floor(time/86400),7)))+env(this.sky))
    const models=free||metro?'':this.stock.picker(f.key)
    const fleet=mode==='drive'&&!metro?select('number','Fleet number',this.stock.list(f.key),this.stock.options(f.key).number):''
    const vehicle=models?'':fleet?split(`<div class="stock">${icon('drive')}<div><small>Rolling stock</small>${labels[this.stock.current(f.key)]}</div></div>`,fleet):''
    const stock=models?`<div class="select-stock">${models}${fleet}</div>`:''
    const shift=shifts.length?select('shift-trips','Shift',[[0,'Drive freely'],...shifts],trips):''
    const scheduled=trips||mode==='ride'||metro&&mode==='drive'
      ?'<div id="scheduled-departure">'+(this.scheduledHTML=this.scheduled(time))+'</div>':''
    const details=place?`<p class="hint">${live&&!this.picked?'Pick a stop, street or bridge to walk there.':num(25497000+place.x)+' E · '+num(6673000-place.z)+' N'}</p>`:''
    const geography=free?`<p class="explain">${metro&&!place?'Start on the platform or choose a street entrance.':'Choose an open entrance or tap a street, path or bridge on the map.'}</p>`:''
    const current=this.preview&&'overview' in this.preview?null:this.preview??this.finder.directions.find(d=>d.key===f.key)??null
    if(this.preview){
      this.page.innerHTML=top(modes[mode],'')+'<div id="route-bar"></div><div class="scroll"><p class="explain">Map only · Choose a playable line to start a journey.</p></div><footer>'+pill('return-line','Return to line '+route.line,'back')+'</footer>'
      this.map.mark(null)
      this.map.line(current?.line??'all',current?.key)
    }else{
      const old=frame==='keep'?this.page.querySelector('.scroll')?.scrollTop:0
      this.page.innerHTML=top(modes[mode],live?'On the move':'')+
        `<div id="route-bar"></div><div class="scroll"><div class="plan">${stock}${from}${details}
        ${live?`<div class="you">${icon('pin')}<span id="here">You are here</span>${button('locate','Locate me','map')}</div>`:
          shift+choices+vehicle+
          scheduled+geography}</div></div>
        <footer>${live&&!this.picked?pill('back','Back to journey','back'):pill('launch',trips?'Start shift':begin[mode])}</footer>`
      const scroll=this.page.querySelector('.scroll')
      if(scroll)scroll.scrollTop=old||0
      this.screen.className='mapped'
      requireNode('atlas').hidden=false
      this.map.show({key:f.key,selection:live&&!this.picked?null:this.selection(),point:live?this.g.pose:null,frame})
    }
    lineBar(requireNode('route-bar'),this.finder.directions,current,d=>{
      this.preview=d?.ride?null:d??{overview:true}
      if(d?.ride&&d.key!==f.key){
        Object.assign(f,{key:d.key,index:0,point:null})
      }
      this.journey()
      requireNode('route-dir').focus({preventScroll:true})
    })
    this.update()
  }
  /** The next vehicle on this line whose duty has this many trips left. */
  private duty(time:number,trips:number){
    const {key}=this.form,{table,routes}=this.stage
    const slot=nextDuty(table.next(key,0,time,24),trips)
    return slot&&{...slot,legs:dutyLegs(slot.run,slot.offset,trips,routes)}
  }
  private shifts():Option[]{
    const {time}=this
    if(this.line(this.form.key)?.metro){
      const slot=this.departure(time)
      return slot?[[1,tripsLabel(1,slot.end-slot.start)]]:[]
    }
    return shiftLengths.flatMap((n):Option[]=>{
      const legs=this.duty(time,n)?.legs
      return legs?[[n,tripsLabel(n,legs[n-1].arrive.at(-1)!-legs[0].depart[0])]]:[]
    })
  }
  private departure(time:number){
    const {key,index,trips}=this.form,metro=this.line(key)?.metro
    if(metro&&(this.type==='ride'||this.type==='drive')){
      const slot=this.transit?.service.forLine(metro.line)[metro.id].next(index,time,undefined,metro.line)
      return slot&&{kind:metro.line,stock:slot.run.stock,start:slot.depart,end:slot.run.calls.at(-1)!.arrive+slot.offset}
    }
    if(this.type==='drive'&&trips){
      const legs=this.duty(time,trips)?.legs
      return legs&&{kind:'tram',start:legs[0].depart[0],end:legs[trips-1].arrive.at(-1)!,legs}
    }
    if(this.type!=='ride')return
    const slot=this.stage.table.next(key,index,time,1)[0]
    return slot&&{kind:'tram',start:slot.departure,end:slot.run.arrive.at(-1)!+slot.offset}
  }
  private scheduledHTML=''
  private scheduled(time:number){
    const dep=this.departure(time)
    if(!dep)return this.type==='ride'?'<p class="hint">No departure on this line. Choose another line or walk the city.</p>':''
    const day=Math.floor(dep.start/86400)
    const dayLabel=day!==Math.floor(time/86400)?days[mod(day,7)]+' ':''
    const later=dep.start-time>=30*60
    const train=dep.stock?`<div class="stock">${icon('metro')}<div><small>Rolling stock</small>${dep.stock}</div></div>`:''
    return `${train}<div class="departure">${icon('clock')}<span>Scheduled ${dep.kind} <b>${dayLabel}${clock(dep.start)}</b></span>
      <span>Arrival <b>${clock(dep.end)}</b></span></div>
      <p class="hint">${later?'No departure in the next 30 minutes. ':''}${this.type==='drive'&&this.form.trips?this.shiftHint(dep.legs?.map(leg=>leg.line)):'The journey starts just before this scheduled departure.'}</p>`
  }
  private shiftHint(lines:string[]=[]){
    const line=this.line(this.form.key)?.line??'',best=this.app.bests[line]
    const others=[...new Set(lines)].filter(l=>l!==line)
    return [others.length?'Continues as line '+others.join(' and ')+'.':'',
      typeof best==='number'?`Best on ${line}: ${best}.`:'Scored on time, smoothness, doors and speed.'].filter(Boolean).join(' ')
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
  update(){
    if(this.type==='settings'&&this.tab==='sound')this.scoreButtons()
    if(!travel(this.type))return
    const live=this.live,game=this.g
    const t=live?game.clock:this.time
    this.map.update({key:this.form.key,player:live?game.pose:null,traffic:live?this.finder.cars.map(c=>c.entry):this.stage.table.at(t),live,clock:t})
    if(live)write('here',clock(t)+' · Locate me')
    else if(this.form.real){
      if(this.now)write('conditions',this.conditions)
      const time=el('time'),day=el('day'),schedule=el('scheduled-departure')
      const minute=clock(t),weekday=String(mod(Math.floor(t/86400),7))
      if(time instanceof HTMLInputElement&&day instanceof HTMLSelectElement&&(document.activeElement!==time&&time.value!==minute||day.value!==weekday)){
        time.value=minute
        day.value=weekday
      }
      if(schedule){
        const html=this.scheduled(t)
        if(this.scheduledHTML!==html){schedule.innerHTML=html;this.scheduledHTML=html}
      }
    }
  }
  launch(){
    if(this.preview||!travel(this.type))return
    const f=this.form
    const time=this.live?this.g.clock:this.time
    const def:StartOptions={mode:this.type==='map'?'walk':this.type,key:f.key,index:f.index,point:f.point,time}
    const metro=this.line(f.key)?.metro
    if((def.mode==='ride'||metro&&def.mode==='drive')&&!this.departure(time)){
      tell('No scheduled departure. Choose another line or walk the city.');return
    }
    const H=def.mode==='walk'&&f.point&&this.map.entrances().find(p=>p.entrance===tapiolaH&&p.x===f.point?.x&&p.z===f.point.z)
    if(H)def.point={x:H_DECK_START[0],y:H_DECK_START[1],z:H_DECK_START[2],bearing:H_BEARING+Math.PI}
    const door=def.mode==='walk'&&f.point&&this.map.entrances().find(p=>p.x===f.point?.x&&p.z===f.point.z)
    const approach=door&&this.transit?.approachStreetStart(door.entrance)
    if(approach)def.point=approach
    if(metro)def.key=this.initialKey
    else if(this.type==='drive'||this.type==='ride')Object.assign(def,this.stock.options(f.key))
    if(def.mode==='drive'&&f.trips&&!metro){
      const duty=this.duty(time,f.trips)
      if(duty){
        const {run,offset,legs}=duty
        // The player takes the scheduled vehicle's place for the whole duty.
        Object.assign(def,{index:0,time:Math.max(legs[0].depart[0]-40,run.arrive[0]+offset),
          displaced:run.vehicle,shift:new DriverShift(legs).save()})
      }
    }
    if(this.live&&this.g.parked){
      const save=this.g.save()
      if(save){def.parked=save.parked;def.displaced=save.displaced}
    }
    if(this.draft){
      if(this.draft.live)this.app.setting('live',true)
      else{
        this.app.setting('weather',this.draft.weather)
        this.app.setting('season',this.draft.season)
      }
    }
    if(metro&&!f.point){
      this.transit?.launch({mode:def.mode,direction:metro.id,index:f.index,time,line:metro.line,shift:def.mode==='drive'&&f.trips>0})
      return
    }
    this.app.start(def)
  }
  swap(){
    const f=this.form,dirs=this.finder.directions
    const dir=dirs.find(d=>d.key===f.key)
    const newKey=dir&&reverse(dirs,dir)?.key
    if(!newKey)return
    const src=dir?.metro??this.stage.routes[f.key],dst=this.line(newKey)?.metro??this.stage.routes[newKey]
    const name=src.stops[f.index].name
    const idx=dst.stops.findIndex(s=>s.name===name)
    f.key=newKey
    const count=this.line(newKey)?.metro?.stops.length??this.stage.routes[newKey].serviceCount
    f.index=idx>=0&&idx<count-1?idx:0
    this.journey()
    requireNode('route-dir').focus({preventScroll:true})
  }
  pause(){
    const g=this.g,m=this.app.metro?.journey
    const here=m?m.train?.run.trip.fi??m.station.fi:g.walking?'Helsinki':g.route.line+'  '+g.route.destination
    return top('Paused',clock(m?.clock??g.clock)+' · '+here)+
      pauseNavigation({display:{kind:'shortcuts',touch:this.s.touch},planRide:true,map:m?'diagram':undefined,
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
        const position=slot===1||slot===(wide?6:5)?'window':g.stock==='sm5'&&slot===2?'middle':'aisle'
        const rear=g.stock!=='x54'?facing<0:facing>0
        const caption=`Seat ${i+1}, ${position}, ${fold?'side':rear?'rear':'forward'} facing`
        const taken=g.interior.occupied(g.number,i)
        return `<button ${taken?'disabled':''} data-seat="${i}" style="grid-column:${slot}" class="seat ${rear?'rev':''}" aria-label="${caption}${taken?', occupied':''}" title="${taken?'Occupied':caption}"
          aria-pressed="${g.seat===i&&g.view==='saloon'}">${i+1}</button>`
      }).join('')
      return '<div class="row">'+buttons+'</div>'
    }).join('')
    const start=groups.map(part=>'<div class="coach">'+compartment(part)+'</div>').join('')
    const model=labels[g.stock]
    return top('Choose a seat',model+' · '+g.number)+'<p class="seat-hint">Front ↑ · Scroll for all '+seats.length+' seats</p>'+`<div class="scroll cabin-plan">
      <div class="seatplan${wide?' sm5':''}">${button('cab','Driver’s view','cabin','text')}${start}</div></div>
      <footer>${pill('stand','Stand in the aisle','walk')}</footer>`
  }
  preferences(){
    const s=this.s,time=this.g.clock,live=!!this.app.metro||this.g.mode!=='menu'
    const tabs={world:'City',display:'Graphics',control:'Controls',sound:'Sound'}
    const tab=Object.entries(tabs).map(([id,title])=>`<button data-tab="${id}" aria-pressed="${this.tab===id}">${title}</button>`).join('')
    const body={
      world:'<div class="when">'+toggle('live','Today’s season and weather',s.live)+(s.live?'<p class="hint">'+[this.app.today.season,this.app.today.label].filter(Boolean).join(' · ')+'</p>':'')+'</div>'+(s.live?'':env(s))+toggle('inspectors','Ticket inspectors',s.inspectors)+(this.app.metro?'<p class="explain">Trams and trains share the same clock. Choose the starting time when planning a trip.</p>':
        live?fnTime('set-time',time,'Local time')+
        (this.g.mode==='ride'?'<p class="explain">Changing time moves you to the next service at the closest stop.</p>':'')+
        button('now','Match Helsinki time','clock','text quiet'):
        '<p class="explain">Pick the starting time and day when you plan a journey.</p>'),
      display:select('appearance','Interface theme',[['system','System'],['light','Light'],['dark','Dark']],s.appearance,'data-setting="appearance"')+
        select('quality','Scenery',[[0,'Light'],[1,'Balanced'],[2,'High'],[3,'Ultra']],s.ultra?3:s.quality,'data-setting="quality"')+
        slider('resolution','Render scale',55,125,5,Math.round(s.resolution*100))+
        toggle('shadows','Sun shadows',s.shadows)+toggle('reflections','Scene reflections',s.reflections)+
        (s.quality>(touch?1:0)?toggle('optics','Sun shafts and contact shadows',s.optics):'')+
        toggle('fps','Performance monitor',s.fps)+
        '<p class="explain">'+(touch?'Sun shafts need High scenery on a phone or tablet, and sun shadows.':'Light skips atmospheric effects. Sun shafts need sun shadows.')+' Balanced and High render up to 2.1 and 4.4 megapixels. Ultra renders up to 8.3 with sharper shadows, wet-street reflections and longer views, and needs a very fast graphics card.</p>'+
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
        (live?'<p class="explain">Listen to the score from the title screen.</p>':
          '<div class="score"><h3>Original score</h3>'+Object.entries(tracks).map(([id,[title,duration]])=>
            `<button type="button" data-do="sample" data-track="${id}" aria-pressed="false"><span>${icon('play')}</span>${title}<small>${duration}</small></button>`).join('')+'</div>')
    }
    return top('Settings')+`<div class="tabs">${tab}</div><div class="scroll"><div class="prefs">${body[this.tab]}</div></div>
      <footer>${pill('back','Done','check')}</footer>`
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
    write('out-'+k,n.value+n.dataset.unit)
    this.app.setting(k,Number(n.value)/(k==='fov'?1:100))
  }
  private rememberTitleClock(){
    if(this.g.mode==='menu'&&!this.app.metro)this.app.setting('time',this.form.real?null:this.form.time??null)
  }
  change(n:HTMLInputElement|HTMLSelectElement){
    if(this.live)return
    const k=n.dataset.setting,f=this.form
    if(k){
      if(this.draft&&k==='season'){
        const season=months.find(([value])=>value===n.value)
        if(season)Object.assign(this.draft,{season:season[0],live:false})
        return
      }
      if(this.draft&&k==='weather'){
        const weather=skies.find(([value])=>value===n.value)
        if(weather)Object.assign(this.draft,{weather:weather[0],live:false})
        return
      }
      if(k==='real'&&n instanceof HTMLInputElement){
        if(n.checked)f.real=true
        if(this.draft)this.draft.live=n.checked
        else this.app.setting('live',n.checked)
        this.rememberTitleClock();this.journey('keep')
        this.page.querySelector<HTMLInputElement>('[data-setting=real]')?.focus({preventScroll:true})
        return
      }
      this.app.setting(k,n instanceof HTMLInputElement&&n.type==='checkbox'?n.checked:k==='quality'?Number(n.value):n.value)
      if(k==='live'){
        this.page.innerHTML=this.preferences()
        this.page.querySelector<HTMLInputElement>('[data-setting=live]')?.focus({preventScroll:true})
      }
      // The sun shaft switch shows only where it works.
      if(k==='quality'){
        const place=this.page.querySelector('.scroll')?.scrollTop??0
        this.page.innerHTML=this.preferences()
        this.page.querySelector('.scroll')?.scrollTo(0,place)
        this.sessionText()
        requireNode('quality').focus({preventScroll:true})
      }
      return
    }
    if((n.id==='time'||n.id==='set-time')&&!n.checkValidity()){
      n.value=clock(n.id==='time'?this.time:this.g.clock)
      tell('Use 24-hour time, such as 17:30.')
      return
    }
    if(n.id==='set-time'){
      if(n.value)this.app.adjustClock(Math.floor(this.g.clock/86400)*86400+sec(n.value))
      return
    }
    if(n.id==='number'){this.stock.number(f.key,Number(n.value));return}
    if(n.id==='station'&&Number(n.value)!==-1){
      const entrance=this.map.entrances().find(e=>e.entrance===n.value)
      if(entrance){
        this.pick(entrance)
        this.map.focus(entrance.x,entrance.z,360)
        el(n.id)?.focus({preventScroll:true})
        return
      }
      f.index=Number(n.value);f.point=null;this.picked=true
    }
    if(n.id==='time'||n.id==='day'){
      f.time=n.id==='day'?mod(this.time,86400)+Number(n.value)*86400:Math.floor(this.time/86400)*86400+sec(n.value)
      f.real=false
      this.rememberTitleClock()
    }
    if(n.id==='shift-trips')f.trips=Number(n.value)
    this.journey('keep')
    el(n.id)?.focus({preventScroll:true})
  }
  act(action:string,node:HTMLElement){
    if(action==='return-line'){this.preview=null;this.journey();this.focus()}
    else if(action==='swap')this.swap()
    else if(action==='vehicle'){
      this.stock.select(this.form.key,node.dataset.stock??'')
      this.journey('keep')
      this.page.querySelector<HTMLButtonElement>('.car-choice[aria-pressed=true]')?.focus({preventScroll:true})
    }
    else if(action==='launch')this.launch()
    else if(action==='another'){
      const g=this.g,m=this.app.metro?.journey
      const key=m?this.finder.directions.find(d=>d.metro?.id===m.direction&&d.line===m.train?.run.trip.line)?.key:undefined
      const line=this.finder.directions.find(d=>d.key===key)
      Object.assign(this.form,{key:line?reverse(this.finder.directions,line)?.key??line.key:lineKey(this.stage.routes,g.continuation()?.key??g.key),
        index:0,point:null,real:false,
        time:m?.clock??g.clock,trips:this.finished?.shift.legs.length??0})
      this.previous='drive'
      this.show('drive')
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

function help(swap:boolean,metro:boolean){
  const list:readonly (readonly [string,readonly (readonly [string,string])[]])[]=[
    ['Gamepad',[['D-pad','Navigate menus · left/right to adjust'],['A / B','Select or go back in menus'],['Menu / View','Pause or map'],['Sticks','Move and look · click to run or centre'],['RT / LT','Power and brake · rise and descend in flight'],['B','Emergency brake'],[swap?'X':'A','Interact in play'],[swap?'A':'X','Doors, seats or wait'],[swap?'X / A':'A / X','Cruise or orbit in flight'],['Y','Change camera or leave flight'],['LB / RB','Reverse and bell · take over and ride speed'],['D-pad','Up/down zoom · left instruments · right flight']]],
    [metro?'Tram and Metro':'Tram',[['W / ↑','Power'],['S / ↓','Brake'],['F','Emergency brake'],['Space','Open or close doors'],['R','Change direction when stopped'],['B','Tram bell'],['E','Sand the rails when the wheels slip']]],
    ['Bird mode',[['G','Fly or return · journey stays paused'],['WASD','Fly · Shift fast · Alt slow'],['R / F','Rise or descend'],['Space','Cruise or hover'],['O','Orbit the tram or ground in view'],['V','Centre view']]],
    ['Photo mode',[['N','Start or return · flies like Bird mode'],['Space','Save the photo'],['H','Hide or show the controls']]],
    ['Journey',[['W A S D','Walk'],['Shift','Run'],['T',metro?'Wait for a tram or train':'Wait for the next tram'],['E','Board, sit, stand, drive or step out'],['L','Buy or show a ticket'],['K','Choose a seat'],['Q','Take the controls'],['X','Change ride speed'],['T','Skip a long wait on a shift']]],
    ['View',[['Drag','Look around'],['Scroll','Zoom'],['C','Change view'],['1 – 6','Driver, seat, aisle, chase, trackside, front'],['V','Reset the camera'],['M','City map'],['H','Hide instruments'],['Esc / P','Pause or go back']]]
  ]
  return top('Controls')+`<div class="scroll guide" tabindex="0"><h3>Touch</h3><p>Drag to look around. Pinch to zoom. Tap Pause to plan a ride, open the map or change settings. Use the left pad to walk, or hold the driving controls for power and braking.</p><h3>Mouse and keyboard</h3><p>On foot, click the scene for mouse look and press P to pause. Esc also pauses when the browser releases the mouse. You can also drag to look or turn with the left and right arrows. Press 1 for first person or 2 to follow.</p>
    ${list.map(([name,items])=>'<h3>'+name+'</h3>'+items.map(([key,label])=>'<div><kbd>'+key+'</kbd><span>'+label+'</span></div>').join('')).join('')}
    ${metro?'<h3>Metro</h3><p>Follow the signs from the street. Press E to call a lift, then press E inside to ride. Stand by the track you want and press T to wait. Walk through an open door or press E beside it.</p><p>To drive, board the front car and press Q near the cab while the doors are open. Some trains have no passage between cars. Press Space to close them. Wait for departure and brake at the next platform marker. Open the doors and press E to step out.</p><p>On an M2 terminating at Tapiola, close the doors after the stop. Press R to enter the siding. At the change ends prompt, press R again. Walk through the train to the opposite cab and press Q.</p>':''}
    <h3>At the stop</h3><p>Bring the tram to rest within ${DOOR_DOCKING_METRES} m of the platform marker. Open the doors to let people board. Close them fully before applying power.</p>
    <p>On foot, stand on the platform and walk through an open door. Walk down the aisle and look down at a free seat to sit. Stand again to reach the active cab. If you leave your tram parked, you can board it again.</p></div>`
}

function historyPage(){
  const calendar=new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeZone:'UTC'})
  return top('What’s new')+`<div class="scroll releases" tabindex="0" role="region" aria-label="Release history">
    ${releases.map(({version,date,notes})=>`<article>
      <h3>Version ${version}</h3>
      <time datetime="${date}">${calendar.format(new Date(date))}</time>
      <ul>${notes.map(note=>`<li>${note}</li>`).join('')}</ul>
    </article>`).join('')}</div>`
}

function credits(metro:boolean){
  return top('RATIKKA',metro?'Helsinki trams & metro':'Helsinki tram simulator')+`<div class="scroll guide" tabindex="0">
    <p>Drive a tram to Laajasalo or walk through Helsinki from the harbour to the station. ${metro?'Follow a red M to the platforms and catch an orange train. ':''}The map also shows lines outside the playable city.</p>
    <p><a class="data-link" target="_blank" rel="noopener noreferrer" href="https://github.com/emiliarepo/ratikka">RATIKKA on GitHub ↗</a></p>
    <p><a class="data-link" target="_blank" rel="noopener" href="./data.html">Map sources, licences and data download ↗</a></p>
    <h3>City and landscape</h3>
    <p>Expanded city buildings adapted from Helsinki Region Environmental Services (HSY) and the contributing municipalities via <a href="https://hri.fi/data/fi/dataset/paakaupunkiseudun-rakennukset" target="_blank" rel="noopener">Helsinki Region Infoshare</a>, 13 December 2026. CC BY 4.0.</p>
    <p>City of Helsinki, Urban Environment Division. Building register, 3D city models, terrain, streets, trees and sea areas. CC BY 4.0. Geometry, colour and land cover adapted for real-time rendering.</p>
    <p>National Land Survey of Finland. Elevation model 2 m. CC BY 4.0.</p>
    <h3>Network and timetable</h3>
    <p>© HSL 2026-12-12, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Timetables are simulated from the week beginning 14 December 2026. Routes, dwell times and running times have been adjusted.</p>
    <p>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>. Map data and adaptations available under the <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">Open Database Licence 1.0</a>.</p>
    <h3>Weather</h3>
    <p>Current weather from the <a href="https://en.ilmatieteenlaitos.fi/open-data" target="_blank" rel="noopener">Finnish Meteorological Institute</a> open data, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, simplified to one of six skies.</p>
    <h3>Train times</h3>
    <p>Source: <a href="https://www.digitraffic.fi/en/railway-traffic/" target="_blank" rel="noopener">Fintraffic / digitraffic.fi</a>, license <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC 4.0 BY</a>. The boards at train stations show it while the game follows Helsinki.</p>
    <h3>Typography and software</h3>
    <p>Stop names adapted from © HSL 2026-12-12, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. The street dialogue is fictional.</p>
    <p>Stop announcements use a synthetic voice, generated with <a href="https://huggingface.co/Supertone/supertonic-3/blob/3cadd1ee6394adea1bd021217a0e650ede09a323/LICENSE" target="_blank" rel="noopener">Supertonic 3 (OpenRAIL-M)</a>. They are not original HSL recordings.</p>
    <p>Finlandica and Manrope, SIL Open Font License 1.1. Three.js © Three.js authors, MIT licence.</p>
    <p>This independent simulation is unaffiliated with the transit operator. For real journeys use current HSL travel information.</p>
    </div>`
}
