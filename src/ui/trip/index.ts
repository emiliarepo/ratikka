import {H_BEARING,H_DECK_START,tapiolaH} from '../../stations/metro/tapiola/h-route.js'
import {RollingStock,labels,portrait} from '../rolling.js'
import {reverse,runningDays,wayLabel} from './lines.js'
import {DriverShift,dutyLegs,nextDuty,shiftLengths} from '../../travel/driver-shift.js'
import {planTrouble,TroubleCase,TROUBLED} from '../../travel/trouble/index.js'
import {tripsLabel,type FinishedShift} from '../shift-page.js'
import {head} from '../head.js'
import {icon,write,fields,requireNode,type IconName} from '../art.js'
import {colour} from '../map/palette.js'
import {clean} from '../map/network.js'
import {clock,clamp,lineKey,mod} from '../../core/route.js'
import {nightLoop} from '../../vehicles/workcars/night-work.js'
import {Errand,errands} from '../../travel/errands.js'
import {helsinkiTime} from '../../travel/session.js'
import {skyNames,tell} from '../title.js'
import {finite,record} from '../../core/rc.js'
import {checkStop,type Location} from '../map/data.js'
import {boarding,find,lineGroups,nearest,places,type Call,type Place} from './places.js'
import {landing} from './landing.js'
import type {TileReader} from '../../town/ground/files.js'
import {outlook,rideOptions,search,vehicles,type VehicleRow} from './catalogue.js'
import {isTrain,trainNames,trainStock} from '../../vehicles/train-type.js'
import type {ActiveRun} from '../../travel/service.js'
import type {Pose} from '../../core/route.js'
import type {TrafficEntry} from '../../travel/separation.js'
import {Onward} from '../../travel/onward.js'
import {placed} from '../../travel/metro/service.js'
import type {MetroJourney} from '../../travel/metro/journey.js'
import type {Session,StartOptions,JourneyMode} from '../../travel/session.js'
import type {DutyTable} from '../../travel/duties.js'
import type {Routes} from '../../core/route.js'
import type {CityMap,MetroLine,StopSelection} from '../map/index.js'
import type {LineDirection} from './catalogue.js'
import type {Season,Weather} from '../../render/weather.js'
import type {MetroClient} from '../../scene/metro-client.js'

type Sub=''|'from'|'when'|'vehicle'|'shift'|'night'|'errand'
const tools=[['brush','Snow brush'],['grind','Rail grinder']] as const
/** Somewhere chosen by name or on the map. The point is set where only a walk can start exactly. */
export interface Spot {name:string; note:string; point:Location|null; lines:Map<string,Call[]>; from:string
  /** A vehicle on its way, to board where it is now. */
  car?:VehicleRow
  /** Safe ground beside the point, or null where nobody can stand. */
  ground?:(Location&{bearing?:number})|null
  /** Settles when the safe ground is known. */
  search?:Promise<void>
}
export interface Form {
  mode:JourneyMode; key:string; index:number; spot:Spot|null; time?:number; real:boolean; trips:number
  /** One thing goes wrong on the shift. */
  trouble:boolean
}
interface Sky {season:Season;weather:Weather;live:boolean}
export interface TripPages {
  readonly type:string
  /** The city opens its tiles in workers. */
  readonly stage:{game:Session;table:DutyTable;routes:Routes;city?:{reader:Pick<TileReader,'read'>}}
  readonly page:HTMLElement
  readonly nested:boolean
  readonly screen:HTMLElement
  readonly map:CityMap
  readonly directions:readonly LineDirection[]
  readonly transit?:Pick<MetroClient,'service'|'launch'> & Partial<Pick<MetroClient,'pose'|'approachStreetStart'>>
  readonly finished?:FinishedShift
  readonly settings:Sky & {time:number|null;reduced:boolean}
  readonly app:{
    /** The Metro trains, wherever the player is. */
    readonly trains?:MetroJourney
    readonly metro?:MetroClient['world']
    readonly today:{label:string;season:Season}
    readonly bests:Record<string,unknown>
    readonly playing:boolean
    /** Whether the player may ask for a shift with trouble. */
    readonly troubles?:boolean
    start(options:StartOptions):Promise<unknown>
    setting(name:string,value:number|string|boolean|null):void
  }
}

const seasons:readonly (readonly [Season,string])[]=[['spring','Spring'],['summer','Summer'],['autumn','Autumn'],['winter','Winter']]
const skies=Object.entries(skyNames) as [Weather,string][]
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const verbs:readonly (readonly [JourneyMode,string,IconName])[]=[['drive','Drive','drive'],['ride','Ride','ride'],['walk','Walk','walk']]
// Seconds between two pictures of the moving vehicles.
const PACE=.1
const esc=(s:unknown)=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const distance=(metres:number)=>metres<1000?Math.round(metres/10)*10+' m':(metres/1000).toFixed(1)+' km'
const day=(time:number)=>mod(Math.floor(time/86400),7)
const carName=(c:VehicleRow)=>(c.dir.vehicle?trainNames[isTrain(c.entry.stock)?c.entry.stock:trainStock(c.dir.line)]:'Tram')+' '+c.number
const model=(name:string)=>name.replace(' MLNRV II','')
const row=(sub:Sub,glyph:IconName,label:string,value:string)=>
  `<button type="button" class="trip-row" data-do="sub" data-sub="${sub}">${icon(glyph)}<span>${label}</span><b>${esc(value)}</b>${icon('next')}</button>`
const choice=(attrs:string,on:boolean,glyph:string,label:string,note='')=>
  `<button type="button" class="trip-row" ${attrs} aria-pressed="${on}">${on?icon('check'):glyph}<span>${esc(label)}</span>${note?'<small>'+esc(note)+'</small>':''}</button>`
const segment=(label:string,action:string,pairs:readonly (readonly [string|number,string])[],value:string|number,style='')=>
  `<h3>${label}</h3><div class="segment ${style}" role="group" aria-label="${label}">${pairs.map(([id,name])=>
    `<button type="button" data-do="${action}" data-value="${id}" aria-pressed="${String(id)===String(value)}">${name}</button>`).join('')}</div>`
const stepper=(action:string,label:string,field:string)=>
  `<div class="stepper"><button type="button" class="tool" data-do="${action}" data-value="-1" aria-label="${label} down">${icon('minus')}</button>${field}
    <button type="button" class="tool" data-do="${action}" data-value="1" aria-label="${label} up">${icon('plus')}</button></div>`

/** Choose a line, a stop or any place on the map, then drive, ride or walk from there. */
export class Trip{
  readonly form:Form
  private readonly initialKey:string
  private readonly stock:RollingStock
  private sub:Sub=''
  private job?:StartOptions & {time:number}
  private query=''
  private draft:Sky|null=null
  private before:Pick<Form,'key'|'index'|'trips'>|null=null
  private plan:Pick<Form,'key'|'index'|'trips'>&{time:number}|null=null
  private all:{count:number;places:Place[]}={count:0,places:[]}
  private next=''
  private card=''
  /** The vehicles go on from the paused trip on this map alone, for so many seconds until now. */
  private onward?:Onward
  private passed=0
  private wait=0
  private offered?:ReadonlySet<string>
  private rows?:{time:number;cars:VehicleRow[]}
  private left:(Location&{bearing:number})|null=null

  constructor(private readonly pages:TripPages){
    const {game,routes,table}=pages.stage
    this.initialKey=Object.hasOwn(routes,game.key)?lineKey(routes,game.key):Object.keys(routes)[0]
    this.form={mode:'drive',key:this.initialKey,index:0,spot:null,real:true,trips:0,trouble:false}
    this.stock=new RollingStock(routes,table.turns)
  }
  private get g(){return this.pages.stage.game}
  private get troubled(){return !!this.pages.app.troubles&&this.direction.line===TROUBLED}
  private get running(){return this.g.mode!=='menu'||!!this.pages.app.metro}
  private get person():Pick<Pose,'x'|'z'|'tx'|'tz'>|null{
    return !this.running?null:this.pages.app.metro?this.pages.transit?.pose??null:this.g.pose
  }
  private get paused(){return this.pages.app.metro?.journey.clock??this.g.clock}
  /** The map goes on from the paused trip until the player picks another time. */
  private get following(){return !this.job&&this.running&&!this.form.real&&this.form.time===this.paused}
  private get live(){return this.following&&!this.pages.app.metro}
  /** Trams and trains in service around the paused trip, where the map shows them now. */
  private get cars(){
    if(!this.live||!this.onward)return []
    const {time,g}=this
    if(this.rows?.time!==time)
      this.rows={time,cars:vehicles(this.pages.directions,{routes:g.routes,controlled:g.controlled,traffic:this.traffic.map(t=>g.dress(t))})}
    return this.rows.cars
  }
  private get traffic(){
    const {time}=this
    if(!this.live||!this.onward)return this.pages.stage.table.at(time) as TrafficEntry[]
    this.offered??=new Set(this.pages.directions.flatMap(d=>d.ride?[d.key]:[]))
    return this.onward.at(time).filter(t=>t.active&&this.offered!.has(lineKey(this.g.routes,t.key)))
  }
  private get metro(){
    const {app,transit}=this.pages
    // A phone knows the timetable before it has built the Metro.
    return app.trains?.onward(this.time)??(transit?placed(transit.service,this.time):[])
  }
  private get sky():Sky{return this.draft??this.pages.settings}
  /** Time, season and weather all follow Helsinki. */
  private get now(){return this.form.real&&this.sky.live}
  private get direction(){return this.pages.directions.find(d=>d.key===this.form.key)!}
  private get places(){
    const {directions}=this.pages
    if(this.all.count!==directions.length)this.all={count:directions.length,places:places(directions)}
    return this.all.places
  }
  get time(){
    if(this.job)return this.job.time
    return this.form.real||this.form.time===undefined?helsinkiTime():this.form.time+(this.following?this.passed:0)
  }

  /** Start the page from a known stop, such as the platform of a Metro line. */
  private from(line:MetroLine,index:number,time:number){
    const last=line.stops.length-1
    const back=index===last?this.pages.directions.find(d=>d.metro&&d.line===line.line&&d.key!==line.key):undefined
    this.plan={key:back?.key??line.key,index:back?0:index,time,trips:0}
  }
  /** The same line back after a finished shift. */
  another(){
    const g=this.g,m=this.pages.app.metro?.journey,dirs=this.pages.directions
    const line=m&&dirs.find(d=>d.metro?.id===m.direction&&d.line===m.train?.run.trip.line)
    this.plan={key:line?reverse(dirs,line)?.key??line.key:lineKey(this.pages.stage.routes,g.continuation()?.key??g.key),index:0,time:m?.clock??g.clock,
      trips:this.pages.finished?.shift.legs.length??0}
  }
  /** Returns what the map shows first: the player during a trip, the line otherwise. */
  begin(mode?:JourneyMode){
    const f=this.form,{settings,app}=this.pages,{plan}=this
    const {g}=this
    this.passed=this.wait=0
    this.rows=this.offered=undefined
    this.onward=this.running&&!app.metro?new Onward(this.pages.stage.table,g.clock,g.separation,[g.controlled,g.displaced]):undefined
    if(!this.running)this.left=null
    this.sub='';this.job=undefined;this.query='';this.before=null;this.plan=null;this.draft=null
    f.spot=null
    if(!this.running){
      f.real=settings.time===null
      f.time=settings.time??undefined
    }else{
      const {season,weather,live}=settings,m=app.metro?.journey
      this.draft={season,weather,live}
      f.real=false
      f.trips=0
      if(plan)Object.assign(f,plan)
      else if(m){
        const active=m.routes===m.service.routes?'M2':'M1'
        const line=this.pages.directions.find(d=>d.metro?.id===m.direction&&active===d.line)?.metro
        if(line){this.from(line,m.index(),m.clock);Object.assign(f,this.plan);this.plan=null}
        mode??=m.mode
      }else this.here()
    }
    f.mode=mode??(this.running&&this.g.mode!=='menu'?this.g.mode:f.mode)
    return this.running&&!plan?'local':'line'
  }
  /** The stop closest to the player, in the direction of travel. */
  private here(){
    const f=this.form,g=this.g,p=g.pose,{routes}=this.pages.stage
    f.time=g.clock
    f.index=0
    f.key=Object.hasOwn(routes,g.key)?lineKey(routes,g.key):this.initialKey
    const platform=g.walking?g.nearby():null
    if(platform){f.key=lineKey(routes,platform.key);f.index=platform.index;return}
    let best=Infinity
    for(const [key,route] of Object.entries(routes)){
      // Variants belong to their line, and passing trains have no stops to choose.
      if(route.of||route.passing||!g.walking&&key!==f.key)continue
      for(let index=0;index<route.serviceCount-1;index++){
        const stop=route.stops[index]
        checkStop(stop)
        const d=g.walking?Math.hypot(p.x-stop.x,p.z-stop.z):Math.abs(g.train.s-stop.s)
        if(d<best){best=d;f.index=index;f.key=key}
      }
    }
    if(!g.walking&&Math.abs(g.train.s-g.route.last)<best){
      const opposite=reverse(this.pages.directions,this.direction)
      if(opposite){f.key=opposite.key;f.index=0}
    }
  }

  /** One step back inside the page. False when the page itself should close. */
  back(){
    if(this.sub){
      const from=this.sub
      this.sub=''
      const frame=this.job?'line':'keep'
      this.job=undefined
      this.render(frame)
      this.pages.page.querySelector<HTMLElement>('[data-sub="'+from+'"]')?.focus()
      return true
    }
    if(this.query){
      this.query=''
      this.render('keep')
      requireNode('trip-find').focus({preventScroll:true})
      return true
    }
    if(!this.form.spot)return false
    Object.assign(this.form,this.before,{spot:null})
    this.before=null
    this.render('line')
    this.start()
    return true
  }
  /** The stop on the streets where the chosen journey would begin, if that is known before it starts. */
  get begins(){
    const {key,index,spot,trips}=this.form
    return this.job||spot||trips||this.direction.metro?undefined:{key,index}
  }
  /** The choice and the view as plain data, for a page that starts again. */
  get kept(){
    const {mode,key,index,time,real,trips,trouble,spot}=this.form,{sub,query,before}=this
    return {mode,key,index,time,real,trips,trouble,query,before,sub:sub==='night'||sub==='errand'?'':sub,
      spot:spot&&{name:spot.name,point:spot.point&&{x:spot.point.x,z:spot.point.z},car:spot.car?.entry.uid},
      scroll:this.pages.page.querySelector('.scroll')?.scrollTop??0,map:this.pages.map.seen()}
  }
  /** Go back to what `kept` held on the page before. The timetable or the city may have changed since, so check all of it. */
  resume(kept:unknown){
    if(!record(kept))return
    const f=this.form,{spot,map,before}=kept
    const chosen=(o:unknown)=>{
      const d=record(o)&&this.pages.directions.find(d=>d.key===o.key)
      return d&&record(o)&&finite(o.index)&&Number.isInteger(o.index)&&d.stops[o.index]?{key:d.key,index:o.index,trips:finite(o.trips)?o.trips:0}:undefined
    }
    if(record(spot)){
      const {name,point,car}=spot,place=this.places.find(p=>p.name===name)
      if(typeof car==='string')this.board({uid:car})
      else if(record(point)&&finite(point.x)&&finite(point.z)){
        const {x,z}=point,door=this.pages.map.entrances().find(e=>e.x===x&&e.z===z)
        if(door)this.enter(door.entrance,'keep')
        else this.spot(typeof name==='string'?name:'This spot',{x,z},'keep')
      }else if(place)this.visit({name:place.name,note:'',point:null,lines:place.lines,from:''},undefined,'keep')
      if(f.spot)this.before=chosen(before)??this.before
    }
    Object.assign(f,chosen(kept))
    if(kept.mode==='drive'||kept.mode==='ride'||kept.mode==='walk')f.mode=kept.mode
    if(typeof kept.real==='boolean'){f.real=kept.real;f.time=finite(kept.time)?kept.time:undefined}
    f.trouble=kept.trouble===true
    const sub=(['from','when','vehicle','shift'] as const).find(name=>name===kept.sub)
    if(sub)this.sub=sub
    this.render('keep')
    if(typeof kept.query==='string'&&kept.query){
      const input=this.pages.page.querySelector<HTMLInputElement>('#trip-find')
      if(input){input.value=kept.query;this.search(kept.query)}
    }
    const scroll=this.pages.page.querySelector('.scroll')
    if(scroll&&finite(kept.scroll))scroll.scrollTop=kept.scroll
    if(record(map)&&finite(map.x)&&finite(map.z)&&finite(map.k))this.pages.map.look({x:map.x,z:map.z,k:map.k})
  }
  /** Focus where the choice begins, so one press of an arrow reaches a neighbouring line. */
  start(){
    const {page}=this.pages
    const node=page.querySelector<HTMLElement>('.scroll [aria-pressed=true]')??page.querySelector<HTMLElement>('.scroll button,.scroll input')??page.querySelector<HTMLElement>('[data-main]')
    node?.focus({preventScroll:true})
    node?.scrollIntoView({block:'nearest'})
  }
  render(frame:'line'|'local'|'keep'='line'){
    const {page,screen,map}=this.pages,f=this.form,d=this.direction,{spot}=f
    const [first,last]=boarding(d)
    const shifts=this.shifts()
    if(!this.job&&!shifts.some(([n])=>n===f.trips))f.trips=0
    if(!f.trips||!this.troubled)f.trouble=false
    // A shift begins where the vehicle's trip does.
    f.index=f.trips?first:clamp(f.index,first,last)
    screen.className='mapped trip'
    requireNode('atlas').hidden=false
    page.classList.toggle('deep',!!this.sub)
    page.classList.toggle('spot',!!spot&&!this.sub||this.sub==='night'||this.sub==='errand')
    page.innerHTML=this.sub?this.subpage(shifts):this.head(spot?spot.name:this.running?'Change trip':'Choose a trip',spot?.note??'',!spot)+
      '<div class="scroll">'+this.main(shifts)+'</div>'+this.footer()
    const input=page.querySelector('#trip-find')
    if(input instanceof HTMLInputElement){
      input.value=this.query
      input.oninput=()=>this.search(input.value)
      input.onkeydown=e=>{
        if(e.key!=='Enter'||e.isComposing)return
        // The result takes the focus, and the same key press must not start the trip there.
        e.preventDefault()
        if(!e.repeat)page.querySelector<HTMLButtonElement>('.trip-found button')?.click()
      }
    }
    const selection=this.selection()
    map.show({key:this.job?.key??f.key,selection,point:this.job?selection:spot?.point??(spot?null:this.person)??selection,frame,network:true})
    this.update()
  }
  private head(title:string,over:string,searching=false){
    return head(esc(title),{over:esc(over),back:this.pages.nested||!!this.sub||!!this.form.spot,
      extra:searching?`<label class="trip-search">${icon('search')}<input type="search" id="trip-find" autocomplete="off" spellcheck="false" aria-label="Find a line, stop or place" placeholder="Line, stop or place"></label>`:''})
  }
  private tiles(lines:readonly string[],named=''){
    return lines.map(line=>`<button type="button" class="line-tile" data-do="line" data-line="${line}" style="--line:${colour(line)}"
      aria-pressed="${line===this.direction.line}" aria-label="${named}Line ${line}">${line}</button>`).join('')
  }
  private groups(metroOnly=false){
    const groups=lineGroups(this.pages.directions)
    return groups.filter(g=>!metroOnly||g.title==='Metro').map(({title,lines})=>
        `<div class="line-group" role="group" aria-label="${title}"><h3>${title}</h3><div class="line-tiles">${this.tiles(lines)}</div></div>`).join('')
  }
  /** The Metro can connect after the page opened. Keep the search field, subpage and selected line intact. */
  addMetro(){
    if(this.form.spot||this.sub||this.query)return
    const groups=this.pages.page.querySelector('.line-groups')
    if(groups?.querySelector('[aria-label="Metro"]'))return
    const trains=groups?.querySelector('[aria-label="Trains"]')
    if(trains)trains.insertAdjacentHTML('beforebegin',this.groups(true))
    else groups?.insertAdjacentHTML('beforeend',this.groups(true))
  }
  private main(shifts:readonly (readonly [number,string])[]){
    if(this.query)return this.results()
    if(this.form.spot?.car)return this.card=this.vehicle(this.form.spot.car)
    const f=this.form,d=this.direction,{spot}=f
    const top=spot
      ?spot.lines.size?`<h3>${spot.from?'Ride and drive from '+esc(spot.from):'Lines here'}</h3><div class="line-tiles">${this.tiles([...spot.lines.keys()])}</div>`:''
      :this.groups()
    if(spot&&!spot.lines.size)return top
    const night=!spot&&nightLoop(this.pages.stage.routes['13-1'])?row('night','clock','Night work','Off'):''
    const jobs=!spot&&errands(this.pages.stage.routes).length?row('errand','walk','Errand','Off'):''
    const left=this.left&&!spot?`<button type="button" class="trip-row" data-do="previous">${icon('reset')}<span>Previous location</span></button>`:''
    const plan=this.pages.app.metro&&!spot?`<button type="button" class="trip-row" data-do="metro">${icon('metro')}<span>This trip</span><b>Stops and times</b>${icon('next')}</button>`:''
    const ways=this.pages.directions.filter(o=>o.ride&&o.line===d.line&&(!spot||spot.lines.get(d.line)?.some(c=>c.key===o.key)))
    const disc=`<span class="route-disc" style="background:${colour(d.line)}">${d.line}</span>`
    const way=ways.length>1?`<div class="segment" role="group" aria-label="Direction">${ways.map(o=>
      `<button type="button" data-do="way" data-value="${o.key}" aria-pressed="${o.key===d.key}">${esc(wayLabel(o))}</button>`).join('')}</div>`:
      `<strong>${esc(wayLabel(d))}</strong>`
    const {stock,number}=this.stock.options(f.key)
    return `<div class="line-groups">${top}</div><div class="trip-way">${disc}${way}</div><div class="trip-rows">`+
      (spot?'':row('from','pin','From',clean(d.stops[f.index].name)))+
      row('when','clock','When',this.when())+
      (d.metro?'':row('vehicle','drive','Vehicle',model(labels[stock])+' '+number))+
      (shifts.length?row('shift','check','Shift',f.trips?shifts.find(([n])=>n===f.trips)![1]+(f.trouble?' · trouble':''):'Off'):'')+plan+left+night+jobs+
      `</div><p id="trip-next" class="hint">${this.next=this.departures()}</p>`
  }
  private vehicle(car:VehicleRow){
    const {stops,seats,taken}=outlook(car,this.pages.stage.routes),{line,destination}=car.dir
    return `<div class="trip-way"><span class="route-disc" style="background:${colour(line)}">${line}</span><strong>${esc(destination)}</strong></div>`+
      (stops.length?'<h3>Next stops</h3><ol class="trip-stops">'+stops.map(s=>`<li><span>${esc(clean(s.name))}</span><time>${clock(s.time)}</time></li>`).join('')+'</ol>':'')+
      (seats?`<p class="hint">${taken} of ${seats} seats taken</p>`:'')
  }
  private footer(jobMode?:'drive'|'walk'){
    if(this.query)return ''
    const f=this.form,{spot}=f
    const offer=verbs.filter(([mode])=>jobMode?mode===jobMode:
      spot?.car?mode==='ride':mode==='walk'?spot?.ground!==null:!spot||spot.lines.size>0)
    if(!offer.length)return ''
    const wish=f.trips?'drive':f.mode,main=offer.some(([mode])=>mode===wish)?wish:offer[0][0]
    const disabled=jobMode&&!this.job?'disabled':''
    return '<div class="trip-go">'+offer.map(([mode,label,glyph])=>
      `<button type="button" data-do="launch" data-mode="${mode}" ${mode===main?'data-main':''} ${disabled}>${icon(glyph)}${!jobMode&&mode==='drive'&&f.trips?'Start shift':label}</button>`).join('')+'</div>'
  }
  private when(){
    const {time}=this
    return this.now?'Now, '+clock(time):days[day(time)].slice(0,3)+' '+clock(time)+', '+skyNames[this.sky.weather].toLowerCase()
  }
  private subpage(shifts:readonly (readonly [number,string])[]){
    const f=this.form,d=this.direction,over='Line '+d.line
    if(this.sub==='night'||this.sub==='errand'){
      const night=this.sub==='night'
      const options=night?tools.map(([id,name])=>choice(`data-do="night" data-value="${id}"`,this.job?.work===id,icon('drive'),name)):
        errands(this.pages.stage.routes).map(task=>{
          const selected=this.job?.key===task.key
          return `<button class="trip-row" type="button" data-do="errand" data-value="${task.key}" aria-pressed="${selected}">${icon(selected?'check':'walk')}<span>${esc(task.item)} · ${task.minutes} min<small>${esc(task.from)} → ${esc(task.to)}</small></span></button>`
        })
      return this.head(night?'Night work':'Errand',night?'Line 13 · Nihti · 02:00':'On foot · 12:00')+
        '<div class="scroll">'+choice('data-do="off"',!this.job,icon('reset'),'Off')+options.join('')+'</div>'+this.footer(night?'drive':'walk')
    }
    if(this.sub==='from'){
      const [first,last]=boarding(d)
      return this.head('Start from',over+' '+wayLabel(d))+'<div class="scroll">'+
        (f.trips?'<p class="hint">A shift starts at the first stop. Another stop turns it off.</p>':'')+
        d.stops.slice(first,last+1).map((s,i)=>choice(`data-do="stop" data-value="${first+i}"`,first+i===f.index,'<i class="stop-dot"></i>',clean(s.name))).join('')+'</div>'
    }
    if(this.sub==='vehicle'){
      const {stock,number}=this.stock.options(f.key),list=this.stock.list(f.key)
      return this.head('Vehicle',over)+'<div class="scroll">'+this.stock.models(f.key).map(kind=>
        choice(`data-do="model" data-value="${kind}"`,kind===stock,icon('drive'),labels[kind]).replace('</span>','</span>'+portrait(kind))).join('')+
        `<h3>Fleet number, ${list[0][0]} to ${list.at(-1)![0]}</h3>`+
        stepper('number','Fleet number',`<select id="number" aria-label="Fleet number">${fields(list,number)}</select>`)+'</div>'
    }
    if(this.sub==='shift')return this.head('Shift',over)+'<div class="scroll"><p class="hint">For driving. Follow the timetable and get a score.</p>'+
      ([[0,'Off, drive freely'],...shifts] as const).map(([n,label])=>{
        const [name,time='']=label.split(' · ')
        return choice(`data-do="trips" data-value="${n}"`,n===f.trips,icon('clock'),name,time)
      }).join('')+(this.troubled?`<label class="switch"><span>Something goes wrong<small>One trouble on the way. The control centre calls you.</small></span>
        <input aria-label="Something goes wrong" type="checkbox" id="trouble" ${f.trouble?'checked':''}><i></i></label>`:'')+'</div>'
    const {time,sky,now}=this
    return this.head('When','')+'<div class="scroll">'+
      `<label class="switch"><span>Now in Helsinki<small ${now?'id="conditions"':''}>${now?this.conditions:'Real time, season and weather'}</small></span>
        <input aria-label="Now in Helsinki" type="checkbox" id="real" ${now?'checked':''}><i></i></label>`+
      (now?'':'<h3>Time</h3>'+stepper('minutes','Time',`<input id="time" aria-label="Time" type="text" inputmode="numeric" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" maxlength="5" autocomplete="off" required value="${clock(time)}">`)+
        segment('Day','day',days.map((name,i)=>[i,`<span>${name.slice(0,2)}<i>${name[2]}</i></span>`]),day(time))+
        segment('Season','season',seasons,sky.season)+
        segment('Weather','weather',skies,sky.weather,'three'))+'</div>'
  }
  private get conditions(){
    const {label,season}=this.pages.app.today
    return days[day(this.time)]+' '+[clock(this.time),season,label].filter(Boolean).join(' · ')
  }
  private search(text:string){
    const {page}=this.pages,was=!!this.query
    this.query=text.trim()
    const scroll=page.querySelector('.scroll')
    if(scroll){scroll.innerHTML=this.main(this.shifts());scroll.scrollTop=0}
    if(was===!!this.query)return
    page.querySelector('.trip-go')?.remove()
    page.insertAdjacentHTML('beforeend',this.footer())
  }
  private results(){
    const all=lineGroups(this.pages.directions).flatMap(g=>g.lines),entrances=this.pages.map.entrances()
    const found=find(this.query,all,this.places,entrances)
    const lines=found.lines.length?`<h3>Lines</h3><div class="line-tiles">${this.tiles(found.lines)}</div>`:''
    const stops=found.places.slice(0,30).map(p=>{
      const names=[...p.lines.keys()]
      return `<button type="button" class="trip-row" data-do="place" data-value="${this.places.indexOf(p)}">${icon('pin')}<span>${esc(p.name)}</span>
        <span class="route-discs" aria-label="Lines ${names.join(', ')}">${names.slice(0,4).map(l=>`<i class="route-disc" style="background:${colour(l)}">${l}</i>`).join('')}${names.length>4?'+'+(names.length-4):''}</span></button>`
    }).join('')
    const doors=found.entrances.slice(0,20).map(e=>`<button type="button" class="trip-row" data-do="entrance" data-value="${esc(e.entrance)}">${icon('metro')}
      <span>${esc(e.fi+' '+(e.towards?'↑ ':'')+e.label)}${e.street?'<small>'+esc(e.street)+'</small>':''}</span></button>`).join('')
    const cars=this.live&&(/\d/.test(this.query)||!found.places.length)?search(this.cars,this.query,null,this.g.pose).slice(0,8).map(c=>c.entry?
      `<button type="button" class="trip-row" data-do="car" data-value="${esc(c.entry.uid)}"><i class="route-disc" style="background:${colour(c.dir.line)}">${esc(c.dir.line)}</i>
      <span>${esc(carName(c)+' → '+c.dir.destination)}<small>${esc((c.entry.stop>=0?'At ':'Next ')+clean(c.stop.name))}</small></span></button>`:'').join(''):''
    return `<div class="trip-found">${lines}${cars?'<h3>In service now</h3>'+cars:''}${stops?'<h3>Stops and stations</h3>'+stops:''}${doors?'<h3>Metro entrances</h3>'+doors:''}
      ${lines||cars||stops||doors?'':'<p class="hint" role="status">Nothing found. Try a line number or a stop name.</p>'}</div>`
  }

  private selection(){
    if(this.job){
      const {key}=this.job,{stops}=this.pages.stage.routes[key]
      const index=this.job.index??stops.length-2,stop=stops[index]
      checkStop(stop)
      return {key,index,x:stop.x,z:stop.z}
    }
    const {key,index,spot}=this.form
    if(spot?.point)return spot.point
    const stop=this.direction.stops[index]
    return {key,index,x:stop.x,z:stop.z}
  }
  /** A tap on the map. A stop on the chosen line only moves the start. */
  pick(p:Location|StopSelection){
    const f=this.form
    this.sub='';this.job=undefined;this.query=''
    if('key' in p){
      const d=this.pages.directions.find(o=>o.key===p.key)
      if(!d?.ride)return
      const [first,last]=boarding(d)
      if(!f.spot&&p.key===f.key&&p.index>=first&&p.index<=last){
        if(f.trips&&p.index!==first)f.trips=0
        f.index=p.index
        this.render('keep')
        return
      }
      const {name}=d.stops[p.index]
      const place=this.places.filter(o=>o.name===clean(name)).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0]
      if(place)this.visit({name:place.name,note:'',point:null,lines:place.lines,from:''},d.line,'keep')
      return
    }
    const entrance=this.pages.map.entrances().find(e=>e.x===p.x&&e.z===p.z)
    if(entrance){this.enter(entrance.entrance,'keep');return}
    this.spot('This spot',p,'keep')
  }
  /** Somewhere without a name, with the lines of the nearest stop. */
  private spot(name:string,p:Location,frame:'local'|'keep'){
    const near=nearest(this.places,p)
    this.visit({name,note:near?'Nearest stop '+distance(near.metres)+' away':'',point:p,
      lines:near?.place.lines??new Map(),from:near?.place.name??''},undefined,frame)
    const {spot}=this.form
    if(spot)spot.search=this.ground(spot,near?.place)
  }
  /** Look for safe ground at the chosen point before anyone starts to walk there. */
  private async ground(spot:Spot,stop?:Place){
    if(!spot.point)return
    let ground:Spot['ground']
    // Without city data the trip itself reports the problem.
    const reader=this.pages.stage.city?.reader
    try{ground=await landing({...spot.point},this.g,stop,reader&&(key=>reader.read(key)))}catch{return}
    if(this.form.spot!==spot||this.pages.type!=='trip')return
    spot.ground=ground
    if(ground)return
    spot.note='No safe place to stand here'
    if(this.sub)return
    this.render('keep')
    const {page}=this.pages
    const target=page.querySelector<HTMLElement>('[data-main]')??page.querySelector<HTMLElement>('#heading')
    target?.focus({preventScroll:true})
  }
  /** A tram or train on the map, or found by its number. */
  board({uid}:Pick<ActiveRun,'uid'>,frame:'local'|'keep'='keep'){
    const car=this.cars.find(c=>c.entry.uid===uid)
    if(!car)return
    this.sub='';this.job=undefined;this.query=''
    this.visit({...this.spotOf(car),lines:new Map(),from:''},undefined,frame)
  }
  private enter(id:string,frame:'local'|'keep'='local'){
    const e=this.pages.map.entrances().find(o=>o.entrance===id)
    if(!e)return
    const station=this.places.filter(p=>p.name===clean(e.fi)&&[...p.lines.keys()].some(l=>l.startsWith('M')))[0]
    this.visit({name:e.fi+' '+(e.towards?'↑ ':'')+e.label,note:['Metro entrance',e.street].filter(Boolean).join(' · '),point:e,
      lines:new Map([...station?.lines??[]].filter(([l])=>l.startsWith('M'))),from:station?.name??''},undefined,frame)
  }
  private visit(spot:Spot,line:string|undefined,frame:'local'|'keep'){
    const f=this.form
    if(!f.spot)this.before={key:f.key,index:f.index,trips:f.trips}
    f.spot=spot
    const calls=spot.lines.get(line&&spot.lines.has(line)?line:spot.lines.has(this.direction.line)?this.direction.line:spot.lines.keys().next().value??'')
    if(calls)this.call(calls)
    f.trips=0
    // A door or a spot on the street is where a walk starts.
    if(spot.point&&!spot.car&&!spot.lines.size)f.mode='walk'
    this.render(frame)
    this.pages.page.querySelector<HTMLElement>('[data-main]')?.focus({preventScroll:true})
  }
  private call(calls:readonly Call[]){
    const same=calls.find(c=>c.key===this.form.key)??calls[0]
    Object.assign(this.form,{key:same.key,index:same.index})
  }

  /** The next vehicle on this line whose duty has this many trips left. */
  private duty(time:number,trips:number){
    const {table,routes}=this.pages.stage
    const slot=nextDuty(table.next(this.form.key,0,time,24),trips,table.turns)
    return slot&&{...slot,legs:dutyLegs(slot.run,slot.offset,trips,routes)}
  }
  private shifts():[number,string][]{
    const {time}=this
    if(this.direction.metro){
      const slot=this.departure(time)
      return slot?[[1,tripsLabel(1,slot.end-slot.start)]]:[]
    }
    return shiftLengths.flatMap((n):[number,string][]=>{
      const legs=this.duty(time,n)?.legs
      return legs?[[n,tripsLabel(n,legs[n-1].arrive.at(-1)!-legs[0].depart[0])]]:[]
    })
  }
  private departure(time:number){
    const {key,index}=this.form,{metro}=this.direction
    if(metro){
      const slot=this.pages.transit?.service.forLine(metro.line)[metro.id].next(index,time,undefined,metro.line)
      return slot&&{stock:slot.run.stock,start:slot.depart,end:slot.run.calls.at(-1)!.arrive+slot.offset}
    }
    const slot=this.pages.stage.table.next(key,index,time,1)[0]
    return slot&&{stock:'',start:slot.departure,end:slot.run.arrive.at(-1)!+slot.offset}
  }
  /** What the timetable offers from here, or how the chosen shift runs. */
  private departures(){
    const f=this.form,{line,vehicle,metro}=this.direction,{time}=this
    const at=(t:number)=>'<b>'+(day(t)===day(time)?'':days[day(t)].slice(0,3)+' ')+clock(t)+'</b>'
    const duty=f.trips&&!metro?this.duty(time,f.trips):undefined
    if(duty){
      const {legs}=duty,others=[...new Set(legs.map(leg=>leg.line))].filter(l=>l!==line)
      return `Leaves ${at(legs[0].depart[0])}, ends ${at(legs.at(-1)!.arrive.at(-1)!)}.`+
        (others.length?' Continues as line '+others.join(' and ')+'.':'')+this.best(line)
    }
    const dep=this.departure(time)
    if(!dep)return 'No departure from here. Choose another line, or walk.'
    if(f.trips)return `Leaves ${at(dep.start)}, ends ${at(dep.end)}. ${dep.stock}.`+this.best(line)
    const running=runningDays(line)
    return `Next ${vehicle||metro?'train':'tram'} ${at(dep.start)}, at the last stop ${at(dep.end)}.${dep.stock?' '+dep.stock+'.':''}${running?' Runs '+running+'.':''}`
  }
  private best(line:string){
    const best=this.pages.app.bests[line]
    return typeof best==='number'?` Best on ${line}: ${best}.`:''
  }

  /** Move the vehicles on the map, ten times a second. */
  tick(dt:number){
    if(this.pages.settings.reduced||!this.following)return
    this.passed+=dt
    this.wait-=dt
    if(this.wait>0)return
    this.wait=Math.max(this.wait+PACE,0)
    this.pages.map.move(this.traffic,this.metro)
  }
  update(){
    const t=this.time,{live}=this
    this.drive()
    this.pages.map.update({key:this.job?.key??this.form.key,delivery:this.job?this.job.errand?.task.target:this.g.errand?.task.target,player:this.person,dock:this.person&&this.g.hire?.destination(this.person)?.station||undefined,traffic:this.traffic,metro:this.metro,live,clock:t,follow:live?this.form.spot?.car?.entry.uid:undefined})
    if(this.now)write('conditions',this.conditions)
    const when=this.pages.page.querySelector('[data-sub=when] b'),next=this.pages.page.querySelector('#trip-next')
    if(when&&when.textContent!==this.when())when.textContent=this.when()
    if(next){
      const html=this.departures()
      if(this.next!==html)next.innerHTML=this.next=html
    }
  }
  /** The card of a chosen vehicle, as far as it has come. */
  private drive(){
    const {spot}=this.form,{page}=this.pages
    if(!spot?.car||this.sub||this.query)return
    const {uid}=spot.car.entry,car=this.cars.find(c=>c.entry.uid===uid)
    if(!car)return
    Object.assign(spot,this.spotOf(car))
    const card=page.querySelector('.scroll'),over=page.querySelector('.over'),html=this.vehicle(car)
    if(over)over.textContent=spot.note
    if(card&&this.card!==html)card.innerHTML=this.card=html
  }
  private spotOf(car:VehicleRow){
    return {name:carName(car),note:car.entry.stop>=0?'At '+clean(car.stop.name):'In service',point:{x:car.x,z:car.z},car}
  }
  private rememberClock(){
    if(!this.running)this.pages.app.setting('time',this.form.real?null:this.form.time??null)
  }
  private setTime(time:number){
    this.form.time=mod(time,7*86400)
    this.form.real=false
    this.rememberClock()
  }
  private setSky(change:Partial<Sky>){
    if(this.draft)Object.assign(this.draft,{live:false},change)
    else for(const [name,value] of Object.entries(change))this.pages.app.setting(name,value)
  }

  /** A field that holds its own value. */
  change(n:HTMLInputElement|HTMLSelectElement){
    if(n.id==='real'&&n instanceof HTMLInputElement){
      if(n.checked)this.form.real=true
      else if(this.form.real)this.form.time=this.time
      this.setSky({live:n.checked})
      this.rememberClock()
    }else if(n.id==='trouble'&&n instanceof HTMLInputElement){
      this.form.trouble=n.checked
      this.form.trips||=shiftLengths[0]
    }else if(n.id==='number')this.stock.number(this.form.key,Number(n.value))
    else if(n.id==='time'){
      if(!n.checkValidity()){
        n.value=clock(this.time)
        tell('Use 24-hour time, such as 17:30.')
        return
      }
      const [h,m]=n.value.split(':').map(Number)
      this.setTime(Math.floor(this.time/86400)*86400+h*3600+m*60)
      // Changing focus commits the time just before the next button receives its click.
      return this.update()
    }else return
    this.again(n.id)
  }
  /** Draw the page again and leave the player where they were. */
  private again(id:string,frame:'keep'|'local'='keep'){
    const {page}=this.pages,place=page.querySelector('.scroll')?.scrollTop??0
    this.render(frame)
    page.querySelector('.scroll')?.scrollTo(0,place)
    page.querySelector<HTMLElement>(id.startsWith('[')?id:'#'+id)?.focus({preventScroll:true})
  }
  act(action:string,node:HTMLElement){
    const f=this.form,value=node.dataset.value??'',same=`[data-do="${action}"][data-value="${value}"]`
    if(action==='night'&&(value==='brush'||value==='grind')){
      const key='13-1',loop=nightLoop(this.pages.stage.routes[key])
      if(loop)this.job={key,mode:'drive',view:'chase',work:value,s:loop.from,time:2*3600}
      this.again(same,'local')
    }else if(action==='errand'){
      const task=errands(this.pages.stage.routes).find(t=>t.key===value)
      if(task){
        const errand=new Errand(task)
        this.job={mode:'walk',key:task.key,index:task.index,time:errand.time,errand}
        this.again(same,'local')
      }
    }else if(action==='off')this.back()
    else if(action==='sub'){
      this.sub=node.dataset.sub as Sub
      this.render('keep')
      this.start()
    }else if(action==='line'){
      const line=node.dataset.line??'',calls=f.spot?.lines.get(line)
      this.query=''
      if(calls)this.call(calls)
      else if(line!==this.direction.line){
        const d=this.pages.directions.find(o=>o.ride&&o.line===line)
        if(!d)return true
        const stop=d.stops.findIndex(s=>clean(s.name)===clean(this.direction.stops[f.index].name)),[first,last]=boarding(d)
        Object.assign(f,{key:d.key,index:f.index&&stop>=first&&stop<=last?stop:first})
      }
      this.render(f.spot?'keep':'line')
      this.pages.page.querySelector<HTMLElement>('[data-line="'+line+'"]')?.focus()
    }else if(action==='way'){
      const from=this.direction,to=this.pages.directions.find(d=>d.key===value),call=f.spot?.lines.get(from.line)?.find(c=>c.key===value)
      if(!to)return true
      const [first,last]=boarding(to),stop=call?.index??to.stops.findIndex(s=>s.name===from.stops[f.index].name)
      Object.assign(f,{key:to.key,index:stop>=first&&stop<=last?stop:first})
      this.again(same)
      if(!f.spot)this.pages.map.fit()
    }else if(action==='stop'){
      f.index=Number(value)
      if(f.index!==boarding(this.direction)[0])f.trips=0
      this.back()
    }else if(action==='place'){
      const place=this.places[Number(value)]
      this.query=''
      this.visit({name:place.name,note:'',point:null,lines:place.lines,from:''},undefined,'local')
    }else if(action==='entrance'){this.query='';this.enter(value)}
    else if(action==='car'){
      const car=this.cars.find(c=>c.entry.uid===value)
      if(car)this.board(car.entry,'local')
    }else if(action==='previous'&&this.left)this.spot('Previous location',this.left,'local')
    else if(action==='model'){this.stock.select(f.key,value);this.again(same)}
    else if(action==='number'){
      const list=this.stock.list(f.key),i=list.findIndex(([n])=>n===this.stock.options(f.key).number)
      this.stock.number(f.key,list[mod(i+Number(value),list.length)][0])
      this.again(same)
    }else if(action==='trips'){f.trips=Number(value);this.back()}
    else if(action==='minutes'){
      this.setTime((Math.floor(this.time/300)+(Number(value)>0?1:this.time%300>=60?0:-1))*300)
      this.again(same)
    }else if(action==='day'){this.setTime(mod(this.time,86400)+Number(value)*86400);this.again(same)}
    else if(action==='season'){
      const season=seasons.find(([id])=>id===value)
      if(season)this.setSky({season:season[0]})
      this.again(same)
    }else if(action==='weather'){
      const weather=skies.find(([id])=>id===value)
      if(weather)this.setSky({weather:weather[0]})
      this.again(same)
    }else if(action==='launch'){
      const mode=verbs.find(([id])=>id===node.dataset.mode)
      if(mode)this.launch(mode[0])
    }else return false
    return true
  }
  private launch(mode:JourneyMode){
    const f=this.form,{transit,map,app}=this.pages,{metro}=this.direction,g=this.g
    const left=this.running&&!app.metro?{x:g.pose.x,z:g.pose.z,bearing:Math.atan2(g.pose.tx,-g.pose.tz)}:null
    const go=async(options:StartOptions)=>{
      await app.start(options)
      if(app.playing)this.left=left
    }
    if(this.job){void go(this.job);return}
    const car=f.spot?.car
    if(car){
      const {uid}=car.entry,clock=this.time,now=this.cars.find(c=>c.entry.uid===uid)
      // The trip starts at the map's time, so the vehicle is where the player sees it.
      const options=now&&rideOptions({table:g.table,meters:g.meters,seat:g.seat,clock,traffic:[now.entry]},now)
      if(options)void go({...options,queue:this.onward?.queue(clock)})
      else tell('This service has ended. Choose another.')
      return
    }
    const {spot}=f
    if(mode==='walk'&&spot?.search&&spot.ground===undefined){
      // Pressed before the ground was read. Nobody should start against a wall for being quick.
      void spot.search.then(()=>{
        if(!spot.search)return
        delete spot.search
        if(this.pages.type==='trip'&&!this.sub&&this.form.spot===spot&&spot.ground!==null)this.launch(mode)
      })
      return
    }
    const {time}=this,point=mode==='walk'?f.spot?.ground??f.spot?.point??null:null
    if((mode==='ride'||metro&&mode==='drive')&&!this.departure(time)){
      tell('No departure from here. Choose another line, or walk.')
      return
    }
    f.mode=mode
    const def:StartOptions={mode,key:f.key,index:f.index,point,time}
    const door=point&&map.entrances().find(p=>p.x===point.x&&p.z===point.z)
    if(door?.entrance===tapiolaH)def.point={x:H_DECK_START[0],y:H_DECK_START[1],z:H_DECK_START[2],bearing:H_BEARING+Math.PI}
    const approach=door&&transit?.approachStreetStart?.(door.entrance)
    if(approach)def.point=approach
    if(metro)def.key=this.initialKey
    else if(mode!=='walk')Object.assign(def,this.stock.options(f.key))
    const duty=mode==='drive'&&f.trips&&!metro?this.duty(time,f.trips):undefined
    if(duty){
      const {run,offset,legs}=duty,shift=new DriverShift(legs),lines=legs.map(leg=>leg.line===TROUBLED?this.pages.stage.routes[leg.key]:undefined)
      const trouble=f.trouble?planTrouble(lines):undefined
      if(trouble)shift.trouble=new TroubleCase(trouble,lines[trouble.leg]!)
      // The player takes the scheduled vehicle's place for the whole duty.
      Object.assign(def,{key:run.key,index:0,time:Math.max(legs[0].depart[0]-40,run.arrive[0]+offset),
        displaced:run.vehicle,shift:shift.save()})
    }
    if(mode==='walk'&&this.live)def.meters=g.meters
    if(mode==='walk'&&this.running&&g.parked){
      const save=g.save()
      if(save){def.parked=save.parked;def.displaced=save.displaced}
    }
    if(this.draft){
      if(this.draft.live)app.setting('live',true)
      else{
        app.setting('weather',this.draft.weather)
        app.setting('season',this.draft.season)
      }
    }
    if(metro&&!point){
      transit?.launch({mode,direction:metro.id,index:f.index,time,line:metro.line,shift:mode==='drive'&&f.trips>0})
      return
    }
    void go(def)
  }
}
