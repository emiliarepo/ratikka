import {installCodes} from './ui/codes.js'
import {costumesEnabled,setCostumes} from './life/people/costumes.js'
import {Bird} from './ui/photo/index.js'
import {Photo} from './ui/photo/photo.js'
import {makeStage,nextPaint,type Stage} from './scene/stage.js'
import {other,isSessionSave,type JourneyMode,type Session,type SessionSave} from './travel/session.js'
import {COMPUTER,untilWhole} from './render/whole.js'
import {releasePage} from './render/recovery.js'
import {describe} from './core/trace.js'
import {part,started as ready} from './core/part.js'
import {browserOf,opening} from './core/browser.js'
import {createPace} from './core/pace.js'
import {createSlow} from './core/slow.js'
import {heldBy,weigh} from './render/held.js'
import {releases} from './ui/releases.js'
import {initialLevel,limitedMemory} from './render/levels.js'
import {createFitting} from './render/fitting.js'
import {createPoints} from './render/points.js'
import {createSteady,settled} from './render/steady.js'
import {createComeback} from './core/comeback.js'
import {avoidWebGPU} from './render/gpu/device.js'
import {createFrameGuard,createLessons,createStrain,relievable} from './core/strain.js'
import {cameras} from './scene/lens.js'
import {driver} from './vehicles/desk/driver.js'
import {Cab} from './travel/drive.js'
import type {Antics,Word} from './scene/antics/index.js'
import {clock,clamp} from './core/route.js'
import {Title,loading,reveal,failure,progress,tell} from './ui/title.js'
import {el,requireNode as get} from './ui/art.js'
import {Manners} from './travel/manner.js'
import {packTraces,traced,tracesRevision,unpackTraces} from './render/traces.js'
import {Remarks,asideLines,byTrain,helpLines,waitLines} from './core/remarks.js'
import {Pages} from './ui/pages.js'
import {desktop,offerUpdate} from './ui/update.js'
import {Controls} from './ui/controls.js'
import {HUD} from './ui/hud.js'
import {MinimapLoader} from './ui/map/roomy.js'
import {Score} from './audio/score.js'
import {PiecedSource} from './audio/pieces.js'
import {journeyCommand} from './ui/journey-command.js'
import {finite,record} from './core/rc.js'
import {DriverShift} from './travel/driver-shift.js'
import {TROUBLED,TroubleCase} from './travel/trouble/index.js'
import {troubleCall,troublePrompt} from './ui/trouble.js'
import {createTrouble} from './scene/trouble.js'
import {Today} from './render/helsinki.js'
import {LiveTrains,type Hub} from './travel/live-trains.js'
import {timetabled} from './stations/rail/departures.js'
import {LiveService} from './travel/live-service.js'
import {liveDepartures,onwardTowns} from './stations/rail/live-departures.js'
import {stationCodes} from './travel/live-stations.js'
import {wholeMapNativeStreetRelease} from './stations/metro/admission/whole-map-native-roster.js'
import type {Inspector} from './ui/inspect.js'
import {isMetroSaveLike,type MetroSave} from './travel/metro/journey.js'
import type {MetroClient} from './scene/metro-client.js'
import {Tickets} from './scene/inspectors/index.js'
import {lines as winterLines} from './life/winter/index.js'
import {captions as workCaptions} from './vehicles/workcars/index.js'
import {Notebook} from './ui/notebook.js'
import {caption} from './ui/caption.js'
import type {Kind,Screensaver} from './screensaver/index.js'
import type {Take} from './screensaver/part.js'
import {getItem,putItem,savePreference,preferences,type Settings} from './ui/preferences.js'
import {appearance} from './ui/appearance.js'
import {trace,type BootShell} from './main.js'
import {metroService} from './travel/metro/service.js'

type Page=Parameters<Pages['show']>[0]
type Start=Parameters<Stage['prepare']>[0]
function pageAction(a:string):a is Page {
  return a==='screensaver'||a==='trip'||a==='settings'||a==='about'||a==='notebook'||a==='changes'||a==='help'||a==='pause'||a==='seats'
}
declare global {
  interface Window {__ratikkaSmoke?:string;ratikka?:Player}
}
// Settings that rebuild pictures, buffers or the city, and so may end a page.
const heavy=new Set(['graphics','season','weather'])
const message=(error:unknown)=>error instanceof Error?error.message:String(error)

const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
// Checks need the same sky on every run.
const qa=(local||desktop)&&new URLSearchParams(location.search).has('qa')
const settings=preferences(qa)
const tab=(()=>{try{return sessionStorage}catch{return undefined}})()
const strain=createStrain(tab),comeback=createComeback(tab)
/** The log keeps only a few sessions, so how often the graphics were lost has its own note. */
const losses=()=>{const n=getItem('losses');return finite(n)&&n>0?n:0}
const markLoss=(what:string)=>{
  trace.step(what)
  trace.end('graphics lost')
  putItem('losses',losses()+1)
}
const reliefs:Parameters<typeof relievable<Settings>>[1]=[
  s=>({graphics:Math.max(0,s.graphics-1)}),
  ()=>({graphics:0}),
]
const graphics=relievable(settings,reliefs)
const lessons=createLessons(()=>getItem('lessons'),note=>{putItem('lessons',note)})
/** The step after the lightest graphics is WebGL 2. Losing WebGPU says nothing against that, so a new visit draws all again. */
const lastStep=reliefs.length+1
/** How many steps down this page started. */
const taken=limitedMemory?Math.max(strain.crashes,lessons.steps<lastStep?lessons.steps:0):0
/** A phone that lost its graphics can start once more with less than this page had. */
const lighter=()=>limitedMemory&&!!tab&&taken<reliefs.length
/** The graphics were lost in plain view, so this was too much for the phone. */
const learn=(api:string)=>{if(limitedMemory&&api==='WebGPU')lessons.learn(Math.min(lastStep,taken+1))}
let today=new Today()
const followToday=()=>{if(settings.live)Object.assign(settings,{season:today.season,weather:today.weather})}
followToday()
if(taken)graphics.ease(taken)
let theme:ReturnType<typeof appearance>
// The slot in use, then the ones older editions wrote.
const journeySlots=['session-east-both','session-east-trunk','session']
const fallbackTramSlot='session-rail-unavailable-tram'
const hideMenu=()=>{get('menu').hidden=true;get('wash').style.opacity='0'}
const fatal=(e:unknown)=>{
  window.__ratikkaSmoke='FAIL '+message(e)
  trace.step('error: '+message(e).slice(0,160))
  trace.end('error')
  failure(e)
}

function bests():Record<string,unknown>{
  const saved=getItem('shifts')
  return record(saved)?saved:{}
}
const NOTHING={mesh:0,picture:0,canvas:0}
/** On a phone the trains, crowds and screens of the Metro wait until somebody on foot is this near to a way in, in metres.
 * They cannot be seen from the street, and with the city they take nearly all the memory that a page may have. */
const METRO_NEAR=200
/** A trip that starts on board, and without saved doings of the Metro. */
const isTramTrip=(options:{readonly mode:string;readonly metroHolds?:unknown}|undefined)=>
  !!options&&(options.mode==='drive'||options.mode==='ride')&&options.metroHolds===undefined
export class Player{
  private readonly guard=createFrameGuard()
  readonly notebook:Notebook
  private noteTimer?:ReturnType<typeof setTimeout>
  stage:Stage
  game:Session
  settings:Settings
  readonly lastSessions=trace.past.map(describe).join('\n\n')
  score:Score
  unlockAudio:()=>void
  input:Controls
  hud:HUD
  readonly minimap=new MinimapLoader(this)
  title:Title
  pages:Pages
  readonly tickets:Tickets
  private readonly trouble:ReturnType<typeof createTrouble>
  /** Shifts where something goes wrong are not ready for players, so only checks have them. */
  readonly troubles=qa
  saved:SessionSave|MetroSave|null
  loading:boolean
  hidden:boolean
  playing:boolean
  /** The journey that is being prepared behind the loading cover. */
  private starting:Start|undefined
  private opener:HTMLElement|null=null
  private parent:Page|''=''
  motionPaused:boolean
  last:number
  nextSave:number
  private marks=[5,15,30]
  private weighing?:{step:string,work:ReturnType<typeof weigh>}
  private riding=0
  private nextPace=15
  private readonly pace=createPace()
  private readonly slow=createSlow()
  private changed=''
  private awake=0
  private tiles=0
  private rate=1
  private ratedAt=-Infinity
  private nextSeen=0
  // Phones slow down under load and heat, so only they trade detail for pace.
  /** How trams are driven. It stays on this device. */
  readonly manners=new Manners({read:()=>getItem('manners'),write:rides=>{putItem('manners',rides)}})
  private readonly points=initialLevel.passes===3?createPoints(share=>{this.stage.points(share);this.note(`points ${share.toFixed(2)}`,false)}):undefined
  private readonly steady=createSteady(steps=>this.stage.reduce(steps),line=>this.note(line,false),state=>putItem('steady',state))
  nextMap:number
  private nextSky=0
  stale:boolean
  private readonly fitting=createFitting(()=>[innerWidth,innerHeight,devicePixelRatio].join(),()=>this.stage.fits())
  /** The map covers the city of a phone, which has given its memory back. No frame may ask for it again until then. */
  resting=false
  interrupted:boolean
  declare warned?:boolean
  declare inspector?:Inspector
  private subway?:MetroClient
  private connecting?:Promise<void>
  private metroFailed:boolean
  readonly today=today
  get metro(){return this.subway?.world}
  /** The duty being driven. It stays after the last stop, until the vehicle moves on to something else. */
  get shift(){return this.game.duty}
  set shift(value:DriverShift|null){this.game.duty=value}
  private antics?:Antics
  private show?:Screensaver
  /** Counts journeys, so that a word typed in one does not start in the next. */
  private journeys=0
  get shiftSkip(){
    const due=this.metro?undefined:this.shift?.departure,g=this.game
    return due!==undefined&&g.mode==='drive'&&Math.abs(g.train.speed)<.02&&due-g.clock>45?due-20:null
  }
  /** Best score on each line. */
  get bests(){return bests()}
  /** The Metro trains, wherever the player is. */
  get trains(){return this.subway?.cityJourney}
  streetPrompt(){return this.subway?.streetPrompt()??null}
  get hasMetro(){return !!this.stage.metro}
  private metroNear(){
    const w=this.game.walker,{metro}=this.stage
    if(!w||!this.game.walking||!metro)return false
    const near=(x:number,z:number)=>Math.abs(x-w.x)<METRO_NEAR&&Math.abs(z-w.z)<METRO_NEAR
    return metro.stations.some(({entrances,platform})=>entrances.some(e=>near(e.x,e.z))||platform.some(([x,,z])=>near(x,z)))
  }
  private connectMetro(){
    return this.connecting??=part(import('./scene/metro-client.js')).then(m=>m.connectMetro(this)).then(client=>{
      this.subway=client
      this.metroFailed=false
      this.stale=true
    }).catch(error=>{
      this.connecting=undefined
      this.metroFailed=true
      console.warn('Metro unavailable',error)
      tell('Metro could not load. Check your connection and try again.')
    })
  }

  constructor(stage:Stage,shell?:BootShell){
    this.stage=stage
    // The stage reads this set on every frame, and the guard keeps it current.
    this.game=stage.game
    this.settings=settings
    this.score=new Score(settings)
    const trains=new LiveTrains(),stored=timetabled(stage.table),live=liveDepartures(trains,stored,onwardTowns(stage.table))
    // Boards draw themselves again when they get a new source.
    trains.onNews=()=>stage.showDepartures((...at)=>(settings.live?live:stored)(...at))
    trains.onNews()
    const service=new LiveService(stage.table,stationCodes)
    const places=()=>[this.game.pose,stage.camera.position]
    let asked=NaN,hub:Hub|undefined
    this.game.beforeTraffic=clock=>{
      const g=this.game,present=settings.live&&g.mode!=='menu'&&trains.present(clock)
      if(present&&!(Math.abs(clock-asked)<5)){
        asked=clock
        const near=places().map(p=>service.hub(p.x,p.z))
        hub=near.includes('PSL')?'PSL':near.find(Boolean)
      }
      service.update(clock,!present?null:hub?trains.through(hub,clock):undefined,{
        carriages:present&&hub==='PSL'&&service.far?trains.carriages(clock):undefined,
        seen:(x,z,reach)=>places().some(p=>Math.hypot(p.x-x,p.z-z)<reach),
        own:uid=>uid===g.controlled||uid===g.displaced||uid===g.assignment?.uid,
        local:uid=>(g.separation.held.get(uid)??g.separation.staged.get(uid))?.local},hub)
    }
    this.unlockAudio=()=>{
      if(document.hidden||this.game.mode!=='menu')return
      try{
        const ctx=stage.sound.context()
        if(!ctx)return
        this.score.attach(ctx)
        this.title.update()
        if(ctx.state!=='running')ctx.resume()?.catch(()=>{})
      }catch{ /* Controls and travel stay usable without an audio device. */ }
    }
    const unlock=(e:MouseEvent|KeyboardEvent)=>{
      if(!e.isTrusted||e.metaKey||e.ctrlKey||e.altKey||('repeat' in e&&e.repeat)||
        (e.target instanceof Element&&e.target.closest('[data-do="mute"]'))||settings.muted)return
      if(this.score.ctx?.state!=='running')this.unlockAudio()
    }
    document.addEventListener('pointerdown',unlock,true)
    document.addEventListener('keydown',unlock,true)
    document.addEventListener('click',unlock,true)
    this.metroFailed=stage.metroUnavailable
    const regular=(v:unknown)=>isSessionSave(v,stage.routes)||stage.metro&&isMetroSaveLike(v)?v:null
    this.saved=null
    for(const slot of this.metroFailed?[fallbackTramSlot,...journeySlots]:journeySlots)this.saved??=regular(getItem(slot))
    this.loading=false
    this.hidden=false
    this.playing=false
    this.motionPaused=false
    this.last=0;this.nextSave=0;this.nextMap=0
    installCodes({
      furrymode:()=>setCostumes(!costumesEnabled()),
      sauna:()=>void this.antic('sauna'),lokki:()=>void this.antic('lokki'),curling:()=>void this.antic('curling'),
    })
    this.input=new Controls(this)
    this.tickets=new Tickets(this,{read:()=>getItem('ticket'),write:value=>{putItem('ticket',value)}})
    this.trouble=createTrouble(stage)
    this.hud=new HUD(this)
    stage.winter.on=cue=>{
      if(cue==='seen')tell('A car is parked too close to the track. Slow down.',4200)
      else if(cue==='stopped')tell('The car blocks the track. Ring the bell, then report it.',4200)
      else if(cue!=='away'&&settings.captions)caption(winterLines[cue],4.5)
    }
    stage.yard.on=stock=>{if(settings.captions)caption(workCaptions[stock],4)}
    const remark=(line:string|undefined)=>{
      if(!line)return
      const node=el('speech-caption')
      if(node)node.hidden=true
      tell(line,4200)
    }
    if(traced)unpackTraces(getItem('traces'))
    this.manners.onSigh=()=>{if(settings.captions)caption('Taas tuo.',3)}
    this.manners.onBell=()=>stage.sound.bell()
    const aside=new Remarks(asideLines),wait=new Remarks(waitLines),help=new Remarks(helpLines,0)
    stage.game.onAside=maker=>{
      const line=aside.next(stage.game.elapsed)
      remark(line&&maker.train?byTrain(line):line)
    }
    stage.game.onCourtesy=does=>{
      if(does!=='help')stage.sound.bell()
      if(does!=='ring'&&!stage.game.hire.active)remark((does==='wait'?wait:help).next(stage.game.elapsed))
    }
    stage.game.onSignal=()=>tell('That signal said stop.',2600)
    stage.talk.on=talking=>this.score.speech(talking)
    stage.scenes.on=line=>{if(settings.captions)caption(line,4)}
    this.title=new Title(this)
    this.notebook=new Notebook(getItem('notebook'),stage.routes)
    this.pages=(shell?.dialogs instanceof Pages?shell.dialogs:new Pages(this)).attach(this)
    if(shell?.dialogs)this.pages.tab=shell.dialogs.tab
    if(!shell?.launch)this.menu(shell?.dialogs?.type||undefined)
    if(this.hasMetro){
      if(!limitedMemory||!isTramTrip(shell?.departure))void this.connectMetro()
      // The planner came before the city, and still asks the start page for its journeys.
      else if(this.pages.transit)this.pages.transit={service:this.pages.transit.service,launch:options=>void this.startMetro(options)}
    }
    else if(this.metroFailed)tell('Metro could not load. Check your connection and reload the game.',6000)
    // Start immediately when local policy allows playback. A browser that
    // suspends the context keeps the preference and unlocks on a gesture.
    if(!settings.muted&&settings.volume&&settings.music)this.unlockAudio()
    this.stale=true
    window.addEventListener('resize',()=>{
      if(limitedMemory)return this.fitting.moved(performance.now())
      stage.resize()
      this.stale=true
    })
    document.addEventListener('click',e=>{
      const b=e.target instanceof Element?e.target.closest('button[data-do],button[data-tab],button[data-seat]'):null
      if(!(b instanceof HTMLButtonElement)){if(e.target===el('screen'))this.back();return}
      if(b.matches('[disabled]'))return
      this.action(b.dataset.do,b)
      if(e.detail&&this.playing&&b.isConnected)b.blur()
    })
    document.addEventListener('visibilitychange',()=>{
      if(this.show)(document.hidden?stage.sound.suspend():stage.sound.resume())?.catch(()=>{})
      if(document.hidden&&this.playing){this.input.clear();this.save();this.open('pause')}
      if(!document.hidden&&!this.score.ctx&&!settings.muted)this.unlockAudio()
      if(this.game.mode==='menu'&&this.score.ctx){
        if(document.hidden)stage.sound.suspend()?.catch(()=>{})
        else stage.sound.menu()?.catch(()=>{})
      }
      this.last=0
    })
    window.addEventListener('pagehide',e=>{
      this.save()
      if(e.persisted)return
      this.subway?.dispose()
      this.score.dispose()
      stage.hetki.dispose()
      stage.scenes.dispose()
      stage.marine.dispose()
      stage.city.jokeri.dispose()
      stage.city.hameentie.dispose()
      for(const station of stage.city.scenery)station.dispose?.()
      stage.city.east?.dispose()
      stage.city.eastTrack?.dispose()
      stage.city.eastLining?.dispose()
      stage.sound.dispose()?.catch(()=>{})
      stage.city.reader.close()
      // Losing the context on purpose is no failure to recover from.
      this.interrupted=true
      releasePage(stage.display,stage.scene)
    })
    const canvas=get('world',HTMLCanvasElement)
    this.interrupted=false
    get('retry').addEventListener('click',()=>location.reload())
    // Three cannot move its renderer to a new device. A phone may take the old
    // one in the background. Keep the journey and start the page again.
    let complaints=0
    // A card that runs out of memory says so here, and can go on complaining in every frame.
    stage.display.complained=what=>{if(++complaints<4)trace.step('graphics: '+what.slice(0,200))}
    stage.display.lost=(why,api)=>{
      if(this.interrupted)return
      this.interrupted=true
      markLoss('graphics lost, '+why)
      // Lost in plain view, so it was too much. The next page draws less.
      if(limitedMemory&&!document.hidden){
        strain.fail()
        learn(api)
      }
      const to=this.starting?'start':this.loading||this.game.mode==='menu'&&!this.metro?'menu':this.playing?'journey':'paused'
      this.steady.choose(graphics.view.graphics)
      this.metro?.silence()
      this.save()
      this.input.clear()
      stage.sound.suspend()?.catch(()=>{})
      get('recovery').hidden=false
      // The system may take the card from a page in the background. That says nothing against WebGPU.
      const seen=!document.hidden
      const change=()=>{
        if(!seen)return false
        if(lighter())return true
        if(api!=='WebGPU'||!avoidWebGPU(tab))return false
        trace.step('lost again, so WebGL 2 in this tab')
        return true
      }
      const again=()=>{
        // A journey that could not be saved would be gone.
        if(!this.warned&&comeback.leave(to,change,this.starting))location.reload()
        else get('retry').hidden=false
      }
      // A page in the background may not load, so wait for the player.
      if(document.hidden)document.addEventListener('visibilitychange',again,{once:true})
      else again()
    }
  }
  describe(save:SessionSave|MetroSave){
    const shift=DriverShift.restore(save.shift)
    const label=shift?'Shift · Trip '+(shift.trip+1)+' of '+shift.legs.length:({drive:'Driving',ride:'On board',walk:'On foot'})[save.mode]
    if('kind' in save){
      return [label,'Metro · '+save.stationName,clock(save.time)].join(' · ')
    }
    const r=this.stage.routes[save.key]
    const point=save.point
    let at=r.stops[0],distance=Infinity
    for(const s of r.stops){
      const d=point?Math.hypot((s.x??NaN)-point.x,(s.z??NaN)-point.z):Math.abs(s.s-save.s)
      if(d<distance){at=s;distance=d}
    }
    return [label,at.name,clock(save.time)].join(' · ')
  }
  save(){
    // The journey that a screensaver films is not the player's.
    if(this.loading||this.show||this.game.work||this.game.errand)return
    if(this.metro){
      const snap=this.subway?.save()
      if(!snap)return
      this.saved=snap
    }else{
      if(this.game.mode==='menu')return
      const snapshot=this.game.save()
      if(!snapshot)return
      this.saved=this.subway?.cityJourney.streetCheckpoint(snapshot)??snapshot
    }
    if(this.shift&&!this.shift.done)this.saved={...this.saved,shift:this.shift.save()}
    // Without the Metro, a tram trip must not replace a Metro checkpoint.
    const slot=this.metroFailed?fallbackTramSlot:journeySlots[0]
    if(putItem(slot,this.saved)||this.warned)return
    this.warned=true
    tell('Storage unavailable. This session will stay in memory only.')
  }
  // The first animation callback still runs before paint. Wait through it
  // so synchronous scene construction cannot swallow the loading screen.
  /** True once it has all worked. */
  async loadJourney(label:string,prepare:()=>void|Promise<void>,measured=false){
    if(this.loading)return false
    this.loading=true
    loading(label,false,measured)
    try{
      await nextPaint()
      await nextPaint()
      await prepare()
      await nextPaint()
      await untilWhole(this.stage.display,()=>{if(this.show)this.show.frame(0);else if(this.metro)this.subway?.still();else this.stage.frame(0,{})},this.stage.display.gathers?COMPUTER:undefined)
      reveal(limitedMemory)
      return true
    }catch(error){fatal(error)}
    finally{this.loading=false}
    return false
  }
  /** Switch one of the typed words on or off. Its code loads with the first word. */
  private async antic(word:Word){
    if(!this.playing||this.loading)return
    const {journeys}=this
    try{
      const {createAntics}=await part(import('./scene/antics/index.js'))
      if(journeys===this.journeys)(this.antics??=createAntics(this)).toggle(word)
    }catch(error){
      console.warn('Typed word unavailable',error)
    }
  }
  /** The whole city from high above, while the journey goes on. Without the houses of the region, and on a phone, the camera only flies over the roofs. */
  async riseAbove(){
    const {journeys,stage}=this
    if(this.loading||this.metro)return
    if(limitedMemory||!stage.city.meta.extras?.includes('houses.rc')||!stage.skyAbove())return void new Bird(this)
    try{
      const {Above}=await part(import('./scene/above/index.js'))
      if(journeys===this.journeys&&!this.loading&&!stage.lens.bird)new Above(this)
    }catch(error){
      console.warn('The view from above is unavailable',error)
    }
  }
  /** The city from dusk to dawn above the place where the player is, and back. Below the ground there is no way up. */
  async watchNight(){
    const {journeys,stage}=this,{bird}=stage.lens
    if(this.loading||this.metro||!stage.skyAbove())return
    try{
      const {Night}=await part(import('./scene/hours/index.js'))
      if(journeys===this.journeys&&!this.loading&&stage.lens.bird===bird&&!bird?.hours)new Night(this,bird??undefined)
    }catch(error){
      console.warn('Time-lapse unavailable',error)
    }
  }
  /** A whole year over an avenue near the player. */
  async watchYear(){
    const {journeys,stage}=this,{bird}=stage.lens
    if(this.loading||this.metro||!stage.skyAbove())return
    try{
      const {YearFilm}=await part(import('./scene/year/index.js'))
      if(journeys===this.journeys&&!this.loading&&stage.lens.bird===bird&&!bird?.hours&&!YearFilm.at(this,bird??undefined))tell('No stop near here.')
    }catch(error){
      console.warn('Time-lapse unavailable',error)
    }
  }
  /** The years of the city backwards and forwards, from the tram or beside it. */
  async watchAges(aboard=false){
    const {journeys,stage}=this,{bird}=stage.lens
    if(this.loading||this.metro||!stage.skyAbove())return
    try{
      const {AgesFilm}=await part(import('./scene/ages/index.js'))
      if(journeys===this.journeys&&!this.loading&&stage.lens.bird===bird&&!bird?.hours&&!AgesFilm.at(this,bird??undefined,aboard))tell('No tram line near here.')
    }catch(error){
      console.warn('Time-lapse unavailable',error)
    }
  }
  /** Go on where the page before this one lost its graphics. */
  async comeBack({to,start}:ReturnType<typeof comeback.arrive>){
    if(to==='start'){
      if(!this.canStart(start))return
      trace.step('starting the same journey again')
      await this.start(start)
    }else{
      if(to!=='journey'&&to!=='paused'||!this.saved)return
      trace.step('coming back')
      await this.action('continue')
    }
    if(!this.playing)return
    if(to==='paused')return this.open('pause')
    // Browsers keep a page silent until it is touched.
    for(const touch of ['pointerup','keydown'])document.addEventListener(touch,()=>{
      if(this.playing)this.stage.sound.resume()?.catch(()=>{})
    },{once:true})
  }
  private canStart(trip:unknown):trip is Start{
    return record(trip)&&['drive','ride','walk'].includes(String(trip.mode))&&typeof trip.key==='string'&&trip.key in this.stage.routes
  }
  /** Every journey starts without what the last one gathered. The cover can also come up in the middle of one,
   * and then the inspectors stay. */
  private traced={wait:0,revision:0}
  /** The player's prints in the snow stay on this device, for the next ride. */
  private keepTraces(dt:number){
    const {traced}=this
    if((traced.wait-=dt)>0||traced.revision===tracesRevision())return
    traced.wait=20
    traced.revision=tracesRevision()
    putItem('traces',packTraces())
  }
  calm(){
    this.journeys++
    this.tickets.reset()
    this.antics?.reset()
  }
  private async continueMetro(saved:MetroSave){
    // Stop title tile eviction while resolving an east access snapshot.
    if(this.loading||this.metro)return
    this.calm()
    await this.loadJourney('Resuming your Metro journey',async()=>{
      try{
        await this.connectMetro()
        const metro=this.subway
        if(!metro)return
        if(await metro.continueJourney(saved)){
          const shift=DriverShift.restore(saved.shift)
          this.shift=shift?.leg.key===metro.cityJourney.train?.run.id?shift:null
          metro.frame(performance.now(),0)
        }
        else tell('This train can’t be put back at its saved position. Your original save is unchanged.',4800)
      }catch(error){
        console.warn('Saved metro journey unavailable',error)
        this.stale=true
        tell('The saved Metro journey could not load. Try Continue again.')
      }
    })
  }
  setting(name:string,value:unknown){
    const before=settings[name as keyof Settings]
    if(!savePreference(settings,name,value,today))return
    // Name the change before the work it causes, in case that ends the page.
    if(heavy.has(name)&&this.game.mode!=='menu'&&before!==settings[name as keyof Settings]){
      this.changed=`${name} ${before} to ${settings[name as keyof Settings]}`
      this.note('changing '+this.changed)
    }
    if(['live','season','time','weather'].includes(name))this.stage.releaseMenuLight()
    if(name==='live'&&settings.live)void this.askWeather()
    graphics.choose(name)
    if(name==='appearance')theme.set(settings.appearance)
    if(['volume','muted','journeys','music'].includes(name)){
      if(!settings.muted&&name==='muted')this.unlockAudio()
      this.score.configure()
    }
    if(name==='graphics'){
      // WebGL 2 stays: the player chose a picture, not another way to draw it.
      if(lessons.steps<lastStep)lessons.forget()
      this.steady.choose(graphics.view.graphics)
    }
    if(['graphics','fov'].includes(name))this.stage.resize()
    this.stale=true
    this.title.update()
  }
  /** A new sky appears at once on the title or while a trip loads. During a trip it turns slowly. */
  async askWeather(){
    if(!settings.live)return
    await today.refresh()
    if(this.playing){
      // Without an answer the sky stays. A new season waits for the next trip.
      if(settings.live&&today.label)settings.weather=today.weather
      return
    }
    followToday()
    this.stale=true
    this.title.update()
  }
  menu(open?:Pages['type']){
    this.calm()
    this.loading=this.playing=false
    this.input.clear()
    this.mapNote()
    // Keep an open page in place. Replacing it would discard scroll, selection and focus.
    if(open){
      this.pages.type=open
      this.pages.scoreButtons()
      this.opener=get('menu').querySelector('[data-do="'+open+'"]')
    }else this.pages.hide()
    get('menu').inert=!!open&&open!=='trip'
    this.game.paused=!!open||this.motionPaused
    this.game.mode='menu'
    this.score.scene(true)
    this.stage.sound.menu()?.catch(()=>{})
    document.body.dataset.mode='menu'
    this.awake=this.nextSeen=0
    this.marks=[5,15,30]
    this.title.show()
    if(open==='trip'){
      hideMenu()
      this.resting=this.stage.rest()
    }
    this.hud.refresh()
    this.last=0
    this.stale=true
    void this.askWeather()
  }
  play(keepWalking=false){
    if(!keepWalking)this.input.clear()
    this.mapNote()
    hideMenu()
    this.pages.hide()
    this.game.paused=false
    this.score.scene(false)
    this.loading=false
    this.playing=true
    this.hidden=false
    this.last=0
    document.body.dataset.mode=this.metro?.journey.mode??this.game.mode
    this.hud.refresh()
    get('world').focus({preventScroll:true})
    this.stage.sound.resume()?.catch(()=>{})
  }
  open(type:Page,mode?:JourneyMode){
    if(this.loading)return
    this.metro?.silence()
    if(this.stage.lens.bird)return this.stage.lens.bird.leave(type)
    if(this.stage.lens.free)this.inspect(false)
    if(this.playing)this.save()
    this.playing=false
    this.input.clear()
    this.game.paused=true
    if(this.game.mode!=='menu')this.stage.sound.suspend()?.catch(()=>{})
    this.hud.refresh()
    const from=this.pages.type
    this.parent=from==='pause'?from:type==='trip'&&from==='shift'?from:''
    this.mapNote(type)
    // Before the page, so that the map finds the room.
    this.resting=type==='trip'&&this.stage.rest()
    const overlay=this.game.mode==='menu'&&['settings','help','about','notebook','changes','screensaver'].includes(type)
    if(overlay){
      this.opener=get('menu').querySelector('[data-do="'+type+'"]')
      get('menu').inert=true
    }else hideMenu()
    this.pages.screen.className=''
    this.pages.show(type,mode,!!this.parent)
  }
  /** One step back: inside the page, to the page that opened it, or to the trip. */
  back(){
    if(this.pages.back())return
    const t=this.pages.type
    if(this.game.mode==='menu'){
      if(!get('menu').inert)return this.leaveTrip()
      this.pages.hide()
      get('menu').inert=false
      this.game.paused=this.motionPaused
      this.title.update()
      this.opener?.focus({preventScroll:true})
      this.opener=null
      return
    }
    if(this.parent==='shift')return this.open(this.parent)
    if(this.parent||t==='metro'){
      this.open(t==='metro'?this.pages.caller:'pause')
      this.pages.page.querySelector<HTMLButtonElement>('.options [data-do="'+t+'"]')?.focus()
      return
    }
    this.play()
  }
  /** The game runs by itself until the player touches anything. Only from the title, where no journey is under way. */
  async screensaver(kind:Kind){
    if(this.show||this.game.mode!=='menu')return
    this.calm()
    await this.loadJourney(kind!=='lights'?'Finding a tram':'Lighting the city',async()=>{
      const {Screensaver}=await part(import('./screensaver/index.js'))
      this.input.clear()
      this.pages.hide()
      hideMenu()
      if(kind!=='lights'){
        this.score.scene(false)
        this.stage.sound.resume()?.catch(()=>{})
        this.stage.sound.start().then(()=>this.score.attach(this.stage.sound.context())).catch(()=>{})
      }
      try{
        this.show=await Screensaver.open(kind,{stage:this.stage,settings,subway:this.subway},take=>void this.endScreensaver(take))
      }catch(error){
        console.warn('The screensaver could not start',error)
        await this.stage.prepare({mode:'menu'})
        this.menu()
        tell('The screensaver could not start. Try again in a moment.')
      }
    })
    this.last=0
  }
  private async endScreensaver(take?:Take){
    if(!this.show||this.loading)return
    const metro=this.subway?.cityJourney
    if(take&&metro?.train){
      const below=metro.checkpoint(this.game)
      await this.closeShow()
      if(below)await this.continueMetro(below)
      if(take==='drive'&&this.playing)this.action('take')
      return
    }
    if(take&&this.game.mode==='ride'){
      // The street, the vehicle and its passengers are all here. Only the player gets in.
      await this.closeShow()
      const here=this.game.save()
      if(here)metro?.loadStreet(here)
      this.endShift()
      this.stage.lens.cutTo(this.game,'saloon')
      this.play()
      this.underWay()
      if(take==='drive')this.action('take')
      this.save()
      return
    }
    await this.loadJourney('Helsinki',async()=>{
      await this.closeShow()
      await this.stage.prepare({mode:'menu'})
      this.menu()
      get('journeys').querySelector<HTMLButtonElement>('[data-do=screensaver]')?.focus({preventScroll:true})
    })
  }
  /** Begin to measure a journey that has just started. */
  private underWay(){
    this.note('under way')
    this.steady.choose(graphics.view.graphics,getItem('steady'))
    this.riding=0
    this.nextPace=15
    this.pace.reset()
    this.stage.display.tally?.read()
    this.marks=[2,5,10,15,20,30,60,180,600]
    this.weighing=undefined
    this.rate=1
    this.ratedAt=-Infinity
    this.nextSeen=0
  }
  private async closeShow(){
    const {loading}=this
    this.loading=true
    await this.show?.dispose()
    this.show=undefined
    this.loading=loading
  }
  private leaveTrip(){
    this.menu()
    get('journeys').querySelector<HTMLButtonElement>('[data-do=trip]')?.focus({preventScroll:true})
  }
  async startMetro(options:NonNullable<BootShell['metroDeparture']>){
    await this.connectMetro()
    if(this.subway)this.subway.launch(options)
    else {await this.stage.prepare({mode:'menu'});this.menu();reveal()}
  }
  async start(options:Start){
    if(this.loading)return
    this.calm()
    void this.askWeather()
    const former=this.game.mode
    // The early map knows the named entrance. Once the station is built,
    // start at its fitted threshold just as the in-game planner would.
    const point=options.mode==='walk'&&!this.subway&&options.point
    const entrance=point&&this.pages.map.entrances().find(e=>e.x===point.x&&e.z===point.z)?.entrance
    const home=options.mode==='menu'
    this.save()
    this.game.errand=home?undefined:options.errand
    if(!home){
      this.score.scene(false)
      this.stage.sound.resume()?.catch(()=>{})
      this.stage.sound.start().then(()=>this.score.attach(this.stage.sound.context()))
        .catch(()=>tell('Audio is unavailable in this browser.'))
    }
    // Capture the active journey above, before disposing the subway. Its
    // surface session can still describe a much earlier street entrance.
    // Block further checkpoints until the destination is ready.
    const label=({drive:options.mode==='drive'&&this.stage.routes[options.key]?.vehicle==='sm5'?'Preparing train':'Preparing tram',ride:'Finding departure',walk:'Arriving in Helsinki',menu:'Helsinki'})[options.mode]
    let started=false
    if(!home)this.starting=options
    this.note(home?'menu asked for':'start '+options.mode+' '+options.key+' stop '+(options.index??'-'),false)
    const ready=await this.loadJourney(label,async()=>{
      if(this.metro)this.subway?.end()
      this.playing=false
      this.input.clear()
      hideMenu()
      this.hud.refresh()
      this.mapNote()
      this.pages.hide()
      this.note('old trip closed',false)
      const prev=this.saved&&!('kind' in this.saved)?this.saved:null
      try{
        if(this.hasMetro&&!(limitedMemory&&!this.connecting&&isTramTrip(options))){
          await this.connectMetro()
          if(entrance&&options.mode==='walk'){
            await this.stage.openDoor(entrance)
            const start=this.subway?.approachStreetStart(entrance)??this.pages.map.entrances().find(e=>e.entrance===entrance)
            if(start)options.point=start
          }
          this.note('Metro at hand',false)
        }
        if(this.subway&&!this.subway.cityJourney.loadStreet(options)){
          if(former!=='menu')await this.stage.prepare({mode:'menu'})
          this.menu()
          tell('This save uses a different Metro timetable. Your save is unchanged.',4800)
          return
        }
        this.endShift()
        await this.stage.prepare(options,n=>progress(.1+.78*n),false,step=>this.note(step,step==='shaders'))
        this.resumeShift(home?undefined:options.shift)
        progress(.97)
        if(home)this.menu()
        else {this.play();started=true;this.underWay()}
      }catch(error){
        if(options.mode!=='walk'||!message(error).includes('closer'))throw error
        // Recovery uses the same cover while restoring the previous scene.
        if(former!=='menu'&&prev){
          this.subway?.cityJourney.loadStreet(prev)
          await this.stage.prepare(prev)
          this.play()
          this.open('trip','walk')
        }else{
          await this.stage.prepare({mode:'menu'})
          this.menu();this.open('trip','walk')
        }
        tell(message(error),3900)
      }
    },true)
    // A start that failed because the graphics went is tried again by the next page.
    if(ready)this.starting=undefined
    if(started)this.save()
  }
  private resumeShift(saved:unknown){
    const g=this.game,shift=DriverShift.restore(saved),key=g.parked?.key??g.key
    const fits=shift?.leg.key===key&&shift.legs.every(leg=>this.stage.routes[leg.key]?.serviceCount===leg.depart.length)
    this.shift=fits?shift:null
    if(this.troubles&&fits&&record(saved))shift.trouble=TroubleCase.restore(saved.trouble,shift.legs.map(leg=>leg.line===TROUBLED?this.stage.routes[leg.key]:undefined))
  }
  /** Follow the driven vehicle through its duty. Stepping out keeps the shift while the vehicle waits. */
  private followShift(dt:number){
    const {shift,game:g,metro}=this
    if(!shift)return
    const j=metro?.journey,car=(j??g).drivenCar()
    if(!car){
      if(j||!g.parked)this.endShift()
      return
    }
    if(!j&&g.key!==shift.leg.key)return this.endShift()
    if(shift.done)return
    const {trouble}=shift,{news,lost}=j?{news:undefined,lost:0}:this.trouble.update(shift,dt,car.held),call=trouble&&news&&troubleCall(trouble,news)
    if(call){
      this.stage.sound.antic('radio')
      const spoken=el('speech-caption')
      if(spoken)spoken.hidden=true
      tell(call,9000,true)
    }
    shift.observe(dt,(j??g).clock,{...car,lost})
    if(!shift.done)return
    const {score}=shift.result(),bests=this.bests,best=bests[shift.line]
    const previous=finite(best)?best:null
    if(previous===null||score>previous)putItem('shifts',{...bests,[shift.line]:score})
    this.pages.finished={shift,previous}
    this.open('shift')
  }
  private endShift(){
    this.trouble.clear()
    this.shift=null
  }
  adjustClock(t:number){
    if(this.shift&&!this.shift.done)tell('The shift ended because the clock changed.')
    this.endShift()
    const g=this.game
    if(g.mode==='ride'){
      const nearest=g.route.stops.reduce((best,p,i)=>Math.abs(p.s-g.train.s)<Math.abs(g.route.stops[best].s-g.train.s)?i:best,0)
      const idx=clamp(nearest,0,g.route.serviceCount-2)
      const entry=this.stage.table.ride(g.key,idx,t)
      g.clock=entry.time
      g.follow(entry,g.view)
      this.stage.lens.reset()
    }else g.clock=t
    g.refresh()
    this.stale=true
  }
  async inspect(enable:boolean){
    this.input.clear()
    if(!enable){
      this.stage.lens.free=null
      this.stage.lens.reset()
      this.inspector?.hide()
      this.hud.refresh()
      return
    }
    if(!this.inspector){
      const file=await part(import('./ui/inspect.js')).catch(()=>undefined)
      if(!file)return
      this.inspector=new file.Inspector(this)
    }
    if(!this.playing||this.stage.lens.bird)return
    this.inspector.show()
    this.hud.refresh()
  }
  action(a='',b?:HTMLButtonElement):void|Promise<void>|Bird{
    if(this.loading)return
    if(this.playing&&this.game.work&&!this.metro&&!this.stage.lens.bird&&!this.stage.lens.free){
      const work=this.game.work
      if(a==='transfer'){
        if(work.done)return this.start({mode:'menu'})
        work.on=!work.on
        return
      }
      if(a==='doors'||a==='leave')return
    }
    if(this.playing&&this.game.errand?.report&&a==='transfer'){
      this.game.errand=undefined
      return
    }
    if(this.playing&&!this.game.hire.active&&!this.stage.lens.bird&&this.tickets.action(a))return
    const trouble=this.playing&&!this.metro&&!this.stage.lens.bird&&!this.stage.lens.free?this.shift?.trouble:undefined
    if(trouble&&this.game.mode==='drive'&&troublePrompt(trouble,this.game.train.s,Math.abs(this.game.train.speed))?.action===a&&a==='transfer')return this.trouble.call()
    if(this.playing&&!this.metro&&!this.stage.lens.bird&&!this.stage.lens.free&&this.stage.winter.action(a))return
    if(this.subway?.action(a,b))return
    const {game:g,stage:s}=this
    const w=this.metro
    if(s.lens.bird)return s.lens.bird.action(a)
    if((a==='bird'||a==='photo')&&!s.lens.free&&(this.playing||this.pages.type==='pause'))return a==='bird'?void this.riseAbove():new Photo(this)
    if(a==='night'&&!s.lens.free&&(this.playing||this.pages.type==='pause'))return void this.watchNight()
    if(this.pages.type&&b&&this.pages.act(a,b))return
    if(a==='back')return this.back()
    if(a==='close')return this.game.mode!=='menu'||this.metro?this.play():get('menu').inert?this.back():this.leaveTrip()
    if(a==='escape'&&s.lens.free)return this.inspect(false)
    if(a==='escape')a='pause'
    if(a==='film-ride')return this.screensaver('ride')
    if(a==='film-miniature')return this.screensaver('miniature')
    if(a==='film-retro')return this.screensaver('retro')
    if(a==='film-lights')return this.screensaver('lights')
    if(a==='continue'){
      const saved=this.saved
      if(!saved)return
      if('kind' in saved)return this.continueMetro(saved)
      return this.start(saved)
    }
    if(a==='home')return this.start({mode:'menu'})
    if(a==='full'){
      const op=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
      op?.catch(()=>tell('Full screen is unavailable.'))
      return
    }
    if(a==='motion'){
      if(settings.reduced)this.setting('reduced',false)
      else this.motionPaused=!this.motionPaused
      g.paused=this.motionPaused
      this.title.update()
      return
    }
    if(a==='sample'){
      if(settings.muted||!settings.music||!settings.volume)return tell('Turn up music and master volume to listen.')
      this.unlockAudio()
      this.score.preview(b?.dataset.track)
      this.pages.scoreButtons()
      return
    }
    if(a==='mute')return this.setting('muted',!settings.muted)
    if(a==='seats'&&g.walking)return
    const skip=a==='wait'&&this.playing?this.shiftSkip:null
    if(skip!==null){
      if(g.skipTo(skip))tell(clock(g.clock),1500)
      this.hud.timer=0
      return
    }
    if(pageAction(a))return this.open(a)
    const effect=this.playing||a==='take'?journeyCommand(a,g,w):undefined
    if(effect){
      if(effect.message)tell(effect.message,effect.duration)
      if(effect.transition){
        if(!this.playing)this.play()
        return this.transition()
      }
      if(effect.cab||effect.save)this.input.clear()
      if(effect.cab){
        if(w)w.choose('cab')
        else s.lens.choose(g,'cab')
      }
      if(effect.save)this.save()
      if((a==='doors'||a==='reverse')&&(w?.journey??g).mode==='drive')driver.press(a)
      this.hud.timer=0
      return
    }
    if(!this.playing||!a)return
    if(a==='inspect')return this.inspect(!s.lens.free)
    if(a==='hud'){
      this.hidden=!this.hidden
      this.hud.refresh()
      this.inspector?.toggle()
    }else if(a==='camera'||a.startsWith('cam')){
      this.input.clear()
      if(a==='camera')s.lens.next(g)
      else s.lens.choose(g,g.walking?(a==='cam0'?'walk':'follow'):cameras[Number(a.slice(3))])
    }else if(a==='reset'){
      s.lens.reset()
      if(g.walking&&g.walker)g.walker.pitch=-.055
      if(g.standing&&g.rider){g.rider.pitch=-.105;g.rider.bearing=g.train.flip?Math.PI:0}
    }else if(a==='bell'&&g.bicycle&&g.walker){
      g.bicycle.ring(g.walker,g.clock)
      s.sound.bell(true)
    }else if(a==='bell'&&g.mode==='drive'){
      driver.press(a)
      this.score.soften(2.9)
      s.sound.bell()
      g.lastBellTime=s.ctx.time
    }else if(a==='wiper'&&!w&&g.mode==='drive'&&g.train instanceof Cab&&!g.train.stock){
      driver.press(a)
      g.train.switchWipers(s.ctx.weather)
    }else if(a==='bell'&&w)this.antics?.water()
    else if(a==='reverse'&&!w&&g.mode==='ride'&&g.atEnd)
      this.start({mode:g.mode,key:s.table.turns[g.key]?.to??other(g.key),stock:g.stock,index:0,time:g.clock,number:g.number})
    this.hud.timer=0
  }
  transition(){
    // Stay in first person across a threshold without dropping held movement or mouse lock.
    const mode=this.metro?.journey.mode??this.game.mode
    if(mode==='drive')this.input.clear()
    if(this.metro)this.metro.reset()
    else this.stage.lens.reset()
    document.body.dataset.mode=mode
    this.hud.refresh()
    this.save()
  }
  /** The map and the trip under it are in memory together. */
  private mapNote(next?:Page){
    const {type}=this.pages
    if(type!=='trip'&&next==='trip')this.note('map opened')
    else if(type==='trip'&&next!=='trip')this.note('map closed',false)
  }
  /** A phone that closes the page on the map leaves its last step in the report. */
  mapReached(step:string){trace.extend(', '+step)}
  /** Record what is about to happen, and with `weigh` what the scene now holds. */
  note(step:string,weighed=true,{mesh,picture,canvas}=weighed?heldBy(this.stage.scene):NOTHING){
    const {display,city}=this.stage,size=display.domElement
    if(!weighed)return trace.step(step)
    const {geometries,textures}=display.info.memory
    trace.step(`${step} · ${mesh} MB shapes, ${picture} MB pictures (${canvas} MB drawn here), ${this.music()} MB music, ${geometries}/${textures} on the graphics chip, ${city.active.size} tiles`,{
      'peak shapes MB':mesh,'peak pictures MB':picture,screen:innerWidth+'×'+innerHeight+' at '+devicePixelRatio,picture:size.width+'×'+size.height,
      graphics:settings.graphics,reduced:graphics.eased,level:this.stage.level.description,
      sky:settings.season+', '+settings.weather+', '+Math.floor(this.game.clock/3600%24)+' h'})
  }
  private music(){
    const source=this.score.cue?.source,buffer=source?.buffer
    return Math.round((source instanceof PiecedSource?source.held:buffer?buffer.length*buffer.numberOfChannels*4:0)/1e6)
  }
  /** Name each change of the speed button when it happens, and keep one line on
   * the last second of play. A phone that kills the page leaves no other mark. */
  private track(){
    const {rate}=this.metro?.journey??this.game
    if(rate!==this.rate){
      if(this.riding-this.ratedAt<3)trace.extend(', '+rate+'x')
      else trace.step(`speed ${this.rate}x to ${rate}x${this.where()}`)
      this.rate=rate
      this.ratedAt=this.riding
      this.nextSeen=this.riding
    }
    if(this.riding<this.nextSeen)return
    this.nextSeen=this.riding+1
    const {info}=this.stage.display,{active,pending,loadQueue}=this.stage.city
    trace.latest(`${Math.round(this.riding)} s into the journey, ${rate}x${this.where()}, `+
      `${info.memory.geometries}/${info.memory.textures} on the graphics chip, ${info.memory.programs} shaders, ${active.size} tiles and ${pending.size+loadQueue.length} to come`,this.slow.facts())
  }
  /** The menu still loads tiles and the far skyline, and a phone can end it. */
  private idle(dt:number){
    this.awake+=dt
    const {info}=this.stage.display,{active,pending,loadQueue}=this.stage.city,todo=pending.size+loadQueue.length
    if(!todo&&active.size!==this.tiles){
      this.tiles=active.size
      trace.step(this.tiles+' tiles ready')
    }
    if(this.awake>=this.nextSeen){
      this.nextSeen=this.awake+1
      trace.latest(`${Math.round(this.awake)} s in the menu, ${info.memory.geometries}/${info.memory.textures} on the graphics chip, `+
        `${info.memory.programs} shaders, ${active.size} tiles and ${todo} to come`)
    }
    if(this.marks.length&&this.awake>=this.marks[0])this.note(`${this.marks.shift()} s in the menu`)
  }
  private where(){
    const s=this.metro?this.metro.journey.train?.s:this.game.train?.s
    return s===undefined?'':` at ${Math.round(s)} m`
  }
  /** What the last stretch cost, and what its final frame drew. */
  private speed(){
    const {info:{render,memory},tally}=this.stage.display,pace=this.pace.read(),asked=tally?.read()
    return pace&&` · ${pace}, ${render.drawCalls} draws, ${(render.triangles/1e6).toFixed(2)} million triangles, ${memory.programs} shaders${asked?', '+asked:''}`
  }
  private follow(){
    if(this.weighing){
      const {step,work}=this.weighing,held=work.next()
      if(held.done){this.weighing=undefined;this.note(step,true,held.value)}
    }
    const at=(s:number)=>Math.round(s)+' s into the journey'
    if(this.marks.length&&this.riding>=this.marks[0]){
      this.weighing={step:at(this.marks.shift()??0)+this.speed(),work:weigh(this.stage.scene)}
      while(this.nextPace<=this.riding)this.nextPace+=15
    }else if(this.riding>=this.nextPace){
      this.note(at(this.nextPace)+this.speed(),false)
      this.nextPace+=15
    }
  }
  private checkpoint(now:number){
    if(now<=this.nextSave)return
    this.save()
    this.nextSave=now+12000
  }
  frame(now:number){
    // The journey goes by the clock, so a picture that is left out does not slow it down.
    const queue=this.stage?.display.queue
    if(this.loading)queue?.owe()
    if(queue?.full(performance.now())){
      requestAnimationFrame(t=>this.frame(t))
      return
    }
    try{
      const gap=now-this.last,began=performance.now(),riding=this.playing&&this.last>0
      if(!this.interrupted)this.step(now)
      queue?.add(performance.now())
      const work=performance.now()-began
      if(riding&&this.playing)this.pace.frame(gap,work)
      if(riding&&this.playing&&!this.loading&&!this.interrupted&&!this.metro&&!document.hidden){
        const {info}=this.stage.display,{city,spent}=this.stage
        this.slow.frame(gap,work,spent,{shaders:info.memory.programs,pictures:info.memory.textures,shapes:info.memory.geometries,tiles:city.budget.tiles},
          `${this.where()}, ${this.game.rate}x`,this.stage.display.built)
      }else this.slow.pause()
      const {free,bird}=this.stage.lens
      if(riding&&this.playing&&!this.loading&&!this.interrupted&&!document.hidden&&!free&&!bird){
        this.steady.frame(gap)
        this.points?.frame(gap)
      }else{
        this.steady.pause()
        this.points?.pause()
      }
      this.guard.passed()
    }catch(error){
      const over=this.guard.failed()
      if(this.guard.first())reportError(error)
      if(over)return fatal(error)
    }
    requestAnimationFrame(t=>this.frame(t))
  }
  private step(now:number){
    if(this.fitting.ready(performance.now())){
      this.stage.resize()
      this.stale=true
    }
    const g=this.game
    const dt=this.last?clamp((now-this.last)/1000,0,.33):0
    this.last=now
    if(this.show){
      if(!this.loading)this.show.frame(dt)
      return
    }
    this.input.pad.poll(this,now,dt)
    if(!this.loading&&!document.hidden&&(this.playing||g.mode==='menu')){
      const ctx=this.stage.ctx
      const doors=this.metro?.journey.train?.doors??g.train?.doors??0
      if(this.playing&&doors>0&&doors<1)this.score.soften(1.25)
      this.score.update({night:ctx?.night??0,watery:ctx?.watery??0,weather:ctx?.weather,season:ctx?.season,
        below:!!this.metro||this.stage.city.cover(this.stage.camera.position)>2,
        train:!g.walking&&this.stage.routes[g.key]?.vehicle==='sm5'})
    }
    if(!this.loading){
      if(!this.playing&&g.mode==='menu')this.idle(dt)
      if(this.playing){
        this.riding+=dt
        if(this.hasMetro&&!this.connecting&&!this.metroFailed&&this.metroNear())void this.connectMetro()
        if(now>this.nextSky){this.nextSky=now+60e3;void this.askWeather()}
        this.follow()
        this.track()
        const m=this.metro?.journey,free=this.stage.lens.bird||this.stage.lens.free
        const held=this.input.sample(dt),input=free?held:this.tickets.update(dt,held)
        if(m)this.subway?.frame(now,dt,input)
        else{
          const mode=g.mode
          this.stage.frame(dt,input)
          if(mode!==g.mode)this.transition()
          this.manners.update(dt,g)
          this.keepTraces(dt)
          this.subway?.surface()
        }
        g.errand?.check(m?.clock??g.clock,!m&&g.walking?g.walker:null)
        if(!this.stage.lens.bird&&!this.stage.lens.free)this.followShift(dt)
        if(!this.stage.lens.bird)this.hud.update(dt)
        const added=free?0:this.notebook.observe(now,this.stage,m)
        if(added){
          putItem('notebook',[...this.notebook.found])
          if(settings.notebookNotes){
            const pause=this.hud.node.querySelector<HTMLElement>('[data-do=pause]')
            if(pause){
              clearTimeout(this.noteTimer)
              pause.dataset.added='+'+added
              this.noteTimer=setTimeout(()=>delete pause.dataset.added,3000)
            }
          }
        }
        if(!this.hud.node.hidden)this.minimap.update(dt)
        if(this.stage.lens.free)this.inspector?.update(dt)
        if(!this.stage.lens.free)this.checkpoint(now)
      }else if(this.pages.type){
        this.pages.tick(dt)
        if(now>this.nextMap){this.pages.update();this.nextMap=now+1000}
        if(this.stale&&!this.resting){if(this.metro)this.subway?.frame(now,0);else this.stage.frame(0,{})}
      }else{
        if(this.stale||!g.paused&&!settings.reduced)this.stage.frame(dt,{})
        this.title.tick()
      }
      this.stale=this.stage.hold.busy||this.stage.display.missed>0||this.stage.level.shadows&&this.stage.shadows.starting
      if(this.changed){
        this.note('changed '+this.changed)
        this.changed=''
        this.marks=[this.riding+2,this.riding+5,...this.marks.filter(s=>s>this.riding+5)]
      }
    }
  }
}

export function start(shell?:BootShell){
  return boot(shell).catch(error=>{
    if(shell?.failed(error)){
      trace.end('error')
      return
    }
    shell?.clearStill()
    get('menu').hidden=true
    fatal(error)
  })
}

async function boot(shell?:BootShell){
  if(shell){today=shell.today;followToday()}
  if(limitedMemory&&lessons.steps===lastStep)avoidWebGPU(tab)
  strain.foreground(!document.hidden)
  document.addEventListener('visibilitychange',()=>{
    strain.foreground(!document.hidden)
  })
  window.addEventListener('pagehide',()=>strain.foreground(false))
  trace.step('loading routes',{version:releases[0].version,browser:browserOf(navigator.userAgent),city:document.querySelector<HTMLMetaElement>('meta[name="ratikka-city"]')?.content.slice(0,8)??'local',
    'starts cut short':strain.crashes,'graphics lost before':losses(),'steps down':taken})
  // Only the page that follows such an end by itself, not a visit the next day.
  const restarted=trace.past[0]?.ended==='graphics lost'&&opening().type==='reload'
  const unopened=getItem('unopened')
  if(finite(unopened)&&unopened>0){
    trace.step(`the page had to say ${unopened}x that the game did not start`,{'did not start':unopened})
    putItem('unopened',0)
  }
  window.addEventListener('pageshow',()=>strain.foreground(!document.hidden))
  // The renderer cannot be rebuilt half made. Start over once by itself.
  const canvas=get('world',HTMLCanvasElement)
  let halted=false
  const lost=(why:string,api:string)=>{
    halted=true
    shell?.detach()
    shell?.clearStill()
    if(!document.hidden)learn(api)
    markLoss('graphics lost while loading, '+why)
    if(lighter())trace.step('starting again with lighter graphics')
    // The least was still too much, but WebGL 2 may work.
    else if(avoidWebGPU(tab))trace.step('starting again with WebGL 2 in this tab')
    else if(strain.crashes)return fatal(Error('The graphics stopped again while loading. Close other tabs, restart the browser and try again.'))
    strain.fail()
    location.reload()
  }
  document.documentElement.classList.toggle('reduce',settings.reduced)
  let travelling=()=>false
  if(!shell)loading('Preparing Helsinki',true)
  if(settings.live)void today.refresh().then(()=>{if(!travelling())followToday()})
  // Every tenth of the bar is enough to tell the loading stages apart.
  let tenth=-1
  const load=(share:number)=>{
    if(Math.floor(share*10)>tenth){tenth=Math.floor(share*10);trace.step('loading '+Math.round(share*100)+'%')}
    if(shell)shell.share=share
    progress(share)
  }
  const stage=await makeStage(canvas,graphics.view,load,wholeMapNativeStreetRelease,lost,trace,
    data=>shell?.planner(host=>{
      const pages=new Pages({
        ...host,metro:undefined,stage:{...data,game:data.preview()},playing:false,bests:bests(),
        start:async options=>shell.depart(options),
      })
      const metro=data.subway
      if(metro){
        const points=metro.stations.flatMap(station=>station.entrances.map(({id,label,x,y,z,landing})=>({
          station:station.id,entrance:id,label,x,y,z,bearing:Math.atan2(x-landing[0],landing[2]-z),key:'12-0'
        })))
        pages.installMetro({service:metroService(metro),launch:options=>shell.departMetro(options)},pages.map.setMetro(metro,points))
      }
      return pages
    }),shell?.launch,shell?.light,shell?.planning,taken>0,shell?.begins,
    ()=>shell?.begins()?.key??(isTramTrip(shell?.departure)?shell?.departure?.key:undefined))
  if(halted)return
  // Checks and their pictures choose every weather themselves.
  if(qa){
    stage.passing.chance=0
    stage.days.fixed=stage.photoDays.fixed=true
    stage.spells.fixed=0
  }
  stage.damp.before=()=>settings.live?today.wet:0
  stage.spells.outside=()=>today.degrees
  stage.thunder.lots.outside=()=>today.label==='thunder'
  trace.step('controls')
  shell?.detach()
  if(shell){
    settings.muted=shell.muted
    settings.reduced=shell.reduced
  }
  if(shell?.graphicsChanged){
    graphics.choose('graphics')
    if(lessons.steps<lastStep)lessons.forget()
    stage.resize()
  }
  theme=appearance(settings.appearance,matchMedia('(prefers-color-scheme: dark)'))
  const player=new Player(stage,shell)
  if(shell?.motionPaused){
    player.motionPaused=true
    player.game.paused=true
    player.title.update()
  }
  travelling=()=>player.playing
  if(local&&qa)
    window.ratikka=player
  const pending=shell?.pending
  const continuing=pending==='continue'&&player.saved
  if(shell?.metroDeparture)await player.startMetro(shell.metroDeparture)
  else if(shell?.departure)void player.start(shell.departure)
  else if(shell?.launch&&pending==='continue'&&!continuing){
    await stage.prepare({mode:'menu'})
    player.menu()
    tell('This saved journey is no longer available. Choose a new trip.')
  }
  else if(pending)void player.action(pending)
  else if(shell?.requested)player.open(shell.requested)
  player.frame(performance.now())
  await nextPaint()
  trace.step('cover off')
  shell?.revealWorld()
  if(!shell||pending&&!continuing&&!shell.departure&&!shell.metroDeparture&&!pending.startsWith('film-'))reveal()
  ready(()=>{get('missing').hidden=false})
  get('later').addEventListener('click',()=>{get('missing').hidden=true})
  if(!shell?.launch){trace.step('counting');player.note('menu')}
  const back=pending?Promise.resolve():player.comeBack(comeback.arrive())
  // A screen on a wall can start with it.
  const asked=new URLSearchParams(location.search).get('screensaver')
  if(!pending&&(asked==='lights'||asked==='ride'))void back.then(()=>player.screensaver(asked))
  if(desktop)void offerUpdate(get('update'))
  await new Promise(resolve=>setTimeout(resolve,560))
  window.__ratikkaSmoke='PASS title · '+stage.meta.cells.length+' tiles · '+stage.fleet.player.seats.length+' passenger seats'
  if(restarted)void back.then(()=>tell('The graphics stopped, so the game started again.'+(graphics.eased?' Graphics are reduced for now.':''),5400))
  else if(strain.crashes&&graphics.eased)tell('The last session ended unexpectedly. Graphics are reduced for now.',5400)
  const ride=getItem('steady')
  if(settled(ride)&&ride.poor){
    putItem('steady',{...ride,poor:false})
    if(!restarted&&!graphics.eased&&settings.graphics)tell('The last ride ran slowly. Move Graphics toward Faster in Settings.',5400)
  }
  if(stage.metroUnavailable)tell('Metro could not load. Trams still work, and your existing saves are unchanged.',5400)
}
