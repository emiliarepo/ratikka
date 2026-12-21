import {isolateNativeRoomCheckpointStorage} from './metro/access/native-room-pilot-storage.js'
import {localUniversityNativeDepth} from './metro/central/university-native-frame.js'
import {kalaContinueSlot} from './metro/kalasatama/checkpoint.js'
import {localCentralStreet} from './metro/central/street-runtime.js'
import {localCentralQNativeDepth} from './metro/central/railway-native-depth.js'
import {localLauttaBIncline,localLauttisJointNative,localLauttisMallNative} from './metro/west/lauttasaari-b-admission.js'
import {lauttisContinueSlot} from './metro/west/lauttasaari-b-checkpoint.js'
import {cabCheckpoint,eastCabPracticeSlot,eastJourneySlot,journeySlot,legacyCabJourney,legacyEastCabPreview,
  readCabCheckpoint,releasedEast} from './metro/menu-mode.js'
import {installCodes} from './ui/codes.js'
import {costumesEnabled,setCostumes} from './life/costumes.js'
import {Bird} from './lento/index.js'
import {makeStage,nextPaint,type Stage,type StageSettings} from './view/stage.js'
import {other,isSessionSave,type Session,type SessionSave} from './core/session.js'
import {releaseGraphics} from './view/recovery.js'
import {createFrameGuard,createStrain,relievable} from './core/strain.js'
import {cameras,names} from './view/lens.js'
import {clock,clamp} from './core/route.js'
import {Title,loading,reveal,failure,progress,tell} from './ui/title.js'
import {el,requireNode as get} from './ui/art.js'
import {Pages} from './ui/pages.js'
import {desktop,offerUpdate} from './ui/update.js'
import {Controls,type ControlSettings} from './ui/controls.js'
import {HUD} from './ui/hud.js'
import {Score,type ScoreSettings} from './audio/score.js'
import {journeyCommand} from './ui/journey-command.js'
import {finite,record} from './core/rc.js'
import {cityRevision} from './core/city-url.js'
import {nativeEastPilotSlot} from './metro/east-access/pilot-slot.js'
import {itisDSlot,readItisDOutdoorCheckpoint} from './metro/itakeskus/a-preview.js'
import {wholeMapNativeStreetRelease} from './metro/access/whole-map-native-roster.js'
import {readSiiliJointContinue,siiliJointCheckpoints,siiliJointContinueSlot,siiliJointSaveKind} from './metro/siilitie/joint-checkpoints.js'
import type {Inspector} from './ui/inspect.js'
import {isMetroSaveLike,type MetroSave} from './metro/journey.js'
import type {MetroClient} from './metro/client.js'
import {appearance, isAppearance, type Appearance} from './ui/appearance.js'

type Page=Parameters<Pages['show']>[0]
type Start=Parameters<Stage['prepare']>[0]
type Settings=StageSettings & ControlSettings & ScoreSettings & {
  effects:number; contrast:boolean; hints:boolean; updates:boolean; fps:boolean; appearance:Appearance
}
function pageAction(a:string):a is Page {
  return a==='drive'||a==='ride'||a==='walk'||a==='settings'||a==='about'||a==='changes'||a==='help'||a==='pause'||a==='map'||a==='seats'
}
const flags=['optics','shadows','reflections','muted','invert','contrast','reduced','touch','hints','fps','gamepad','padInvert','padSwap','calls','voices','captions','ultra','updates'] as const
const sizes=['resolution','fov','volume','effects','music','speech','sensitivity','padSpeed'] as const
function preference(out:Settings,name:string,value:unknown):boolean {
  if(name==='appearance'&&isAppearance(value)){out.appearance=value;return true}
  if(typeof value==='boolean')for(const key of flags)if(name===key){out[key]=value;return true}
  if(finite(value))for(const key of sizes)if(name===key){out[key]=value;return true}
  if(name==='quality'&&(value===0||value===1||value===2)){out.quality=value;return true}
  if(name==='season'&&(value==='spring'||value==='summer'||value==='autumn'||value==='winter')){out.season=value;return true}
  if(name==='weather'&&(value==='clear'||value==='clouds'||value==='overcast'||value==='mist'||value==='rain'||value==='snow')){out.weather=value;return true}
  if(name==='journeys'&&(value==='off'||value==='sparse'||value==='often')){out.journeys=value;return true}
  return false
}
declare global {
  interface Window {__ratikkaSmoke?:string;ratikka?:Player}
}
const message=(error:unknown)=>error instanceof Error?error.message:String(error)

const coarse=matchMedia('(pointer:coarse)').matches
const defaults:Settings={
  calls:true,voices:true,captions:true,speech:.88,
  quality:coarse?0:1,ultra:false,optics:true,shadows:!coarse,reflections:!coarse,resolution:coarse?.91:1,fov:66,muted:false,
  volume:.68,effects:1,music:.67,journeys:'sparse',sensitivity:1,invert:false,contrast:false,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,
  touch:coarse,hints:true,updates:true,fps:false,season:'summer',weather:'clouds',appearance:'system'
}
const getItem=(k:string):unknown=>{try{const raw=localStorage.getItem('ratikka.v1.'+k);return raw===null?null:JSON.parse(raw)}catch{return null}}
const putItem=(k:string,v:unknown)=>{try{localStorage.setItem('ratikka.v1.'+k,JSON.stringify(v));return true}catch{return false}}
const settings={...defaults}
const strain=createStrain((()=>{try{return sessionStorage}catch{return undefined}})())
const graphics=relievable(settings,{quality:0,resolution:.75,shadows:false,reflections:false,optics:false})
if(coarse&&strain.crashes)graphics.ease()
const savedPreferences=getItem('preferences')
if(record(savedPreferences))for(const [name,value] of Object.entries(savedPreferences))preference(settings,name,value)
const theme=appearance(settings.appearance,matchMedia('(prefers-color-scheme: dark)'))
const fallbackTramSlot='session-rail-unavailable-tram'
const unavailableMetro=(s:Stage)=>'metroUnavailable' in s&&s.metroUnavailable===true
const hideMenu=()=>{get('menu').hidden=true;get('wash').style.opacity='0'}
const fatal=(e:unknown)=>{
  window.__ratikkaSmoke='FAIL '+message(e)
  failure(e)
}

export class Player{
  private readonly guard=createFrameGuard()
  stage:Stage
  game:Session
  settings:Settings
  score:Score
  unlockAudio:()=>void
  input:Controls
  hud:HUD
  title:Title
  pages:Pages
  saved:SessionSave|MetroSave|null
  savedCabPractice:MetroSave|null
  readonly savedLegacyCab:MetroSave|null
  private readonly nativeRoomStorage:ReturnType<typeof isolateNativeRoomCheckpointStorage>
  private cabReadOnly=false
  private surfaceAfterCab=false
  private metroRestart?:ReturnType<MetroClient['restartPlan']>
  loading:boolean
  hidden:boolean
  playing:boolean
  private opener:HTMLElement|null=null
  private pauseChild=false
  motionPaused:boolean
  last:number
  nextSave:number
  nextMap:number
  stale:boolean
  interrupted:boolean
  declare warned?:boolean
  declare recoveryTimer?:ReturnType<typeof setTimeout>
  declare hintUntil?:number
  declare inspector?:Inspector
  private subway?:MetroClient
  private connecting?:Promise<void>
  get metro(){return this.subway?.world}
  get streetLift(){return this.subway?.streetLift()}
  get hasMetro(){return !!this.stage.metro}
  private connectMetro(){
    return this.connecting??=import('./metro/client.js').then(m=>m.connectMetro(this)).then(client=>{
      this.subway=client
      this.stale=true
    }).catch(error=>{
      this.connecting=undefined
      console.warn('Metro unavailable',error)
      tell('The metro could not load. Check the connection and try again.')
    })
  }

  constructor(stage:Stage){
    this.stage=stage
    this.game=stage.game
    this.settings=settings
    this.score=new Score(settings)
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
    const product=!stage.metro?.easternBranch&&releasedEast(stage.metro),slot=nativeEastPilotSlot(stage)??journeySlot(stage.metro)
    const regular=(v:unknown)=>isSessionSave(v,stage.routes)?v:stage.metro&&isMetroSaveLike(v)&&(!v.itisA||stage.itisAPilot)&&(!v.siiliA||stage.siiliAPilot)&&(!v.kalaA||stage.kalaContinuePilot)&&(!v.lauttis||stage.lauttisContinuePilot)?v:null
    const checkpoint=this.nativeRoomStorage=isolateNativeRoomCheckpointStorage(stage.nativeRoomCheckpointQuarantine,getItem,putItem,
      stage.itisDPilot?itisDSlot:undefined)
    const ordinary=stage.itisDPilot?null:checkpoint.read('session')
    this.savedLegacyCab=product&&!stage.metroNetwork?legacyCabJourney(ordinary):null
    this.savedCabPractice=product&&!stage.metroNetwork&&!stage.itisDPilot?readCabCheckpoint(checkpoint.read(eastCabPracticeSlot)):null
    if(stage.nativeRoomCheckpointQuarantine){
      this.saved=null
    }else if(stage.itisDPilot){
      this.saved=readItisDOutdoorCheckpoint(checkpoint.read(itisDSlot),stage.routes)
    }else if(stage.siiliJointPilot){
      this.saved=readSiiliJointContinue(checkpoint.read,regular)
    }else if(stage.kalaContinuePilot){
      this.saved=regular(checkpoint.read(kalaContinueSlot))
    }else if(stage.lauttisContinuePilot){
      this.saved=regular(checkpoint.read(lauttisContinueSlot))
    }else if(stage.metroNetwork&&stage.metro?.easternBranch==='both'){
      this.saved=regular(checkpoint.read(slot))??regular(checkpoint.read(eastJourneySlot))??
        regular(ordinary)??readCabCheckpoint(checkpoint.read(eastCabPracticeSlot))
    }else if(stage.metro?.easternBranch){
      this.saved=regular(checkpoint.read(slot))
    }else if(stage.metroNetwork){
      this.saved=regular(checkpoint.read(slot))??regular(ordinary)??readCabCheckpoint(checkpoint.read(eastCabPracticeSlot))
    }else if(product){
      // A stale or missing new slot does not destroy a working legacy
      // checkpoint. Manual trains and held duties need explicit migration.
      const current=checkpoint.read(slot)
      this.saved=(legacyCabJourney(current)?null:regular(current))??
        (this.savedLegacyCab?null:regular(ordinary))
    }else if(unavailableMetro(stage)){
      this.saved=[checkpoint.read(fallbackTramSlot),checkpoint.read(eastJourneySlot),ordinary].find(
        (v):v is SessionSave=>isSessionSave(v,stage.routes))??null
    }else{
      const previous=checkpoint.read(slot)??(slot==='session'||legacyEastCabPreview(stage.metro)?null:ordinary)
      this.saved=regular(previous)
    }
    this.loading=false
    this.hidden=false
    this.playing=false
    this.motionPaused=false
    this.last=0;this.nextSave=0;this.nextMap=0
    installCodes({furrymode:()=>setCostumes(!costumesEnabled())})
    this.input=new Controls(this)
    this.hud=new HUD(this)
    this.title=new Title(this)
    this.pages=new Pages(this)
    this.menu()
    if(this.hasMetro)void this.connectMetro()
    // Start immediately when local policy allows playback. A browser that
    // suspends the context keeps the preference and unlocks on a gesture.
    if(!settings.muted&&settings.volume&&settings.music)this.unlockAudio()
    this.stale=true
    window.addEventListener('resize',()=>{stage.resize();this.stale=true})
    document.addEventListener('click',e=>{
      const b=e.target instanceof Element?e.target.closest('button[data-do],button[data-tab],button[data-seat]'):null
      if(!(b instanceof HTMLButtonElement)){if(e.target===el('screen'))this.back();return}
      if(b.matches('[disabled]'))return
      this.action(b.dataset.do,b)
      if(e.detail&&b.isConnected)b.blur()
    })
    document.addEventListener('visibilitychange',()=>{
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
      stage.marine.dispose()
      stage.city.jokeri.dispose()
      stage.city.hameentie.dispose()
      stage.city.kalasatama?.dispose()
      stage.city.kulosaari?.dispose()
      stage.city.east?.dispose()
      stage.city.eastTrack?.dispose()
      stage.city.eastLining?.dispose()
      stage.sound.dispose()?.catch(()=>{})
    })
    const canvas=get('world',HTMLCanvasElement)
    this.interrupted=false
    get('retry').addEventListener('click',()=>location.reload())
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      if(this.interrupted)return
      this.interrupted=true
      if(coarse)graphics.ease()
      this.metro?.silence()
      releaseGraphics(stage.scene)
      this.save()
      this.input.clear()
      stage.sound.suspend()?.catch(()=>{})
      get('recovery').hidden=false
      this.recoveryTimer=setTimeout(()=>{get('retry').hidden=false},12000)
    })
    // The renderer registered its restore handler before the player. Keep
    // the same session and tile buffers, and do not advance a missed frame.
    canvas.addEventListener('webglcontextrestored',()=>{
      if(!this.interrupted)return
      clearTimeout(this.recoveryTimer)
      get('recovery').hidden=get('retry').hidden=true
      this.interrupted=false
      this.last=0
      this.stale=true
      stage.resize()
      if(coarse)tell('Graphics are reduced for now to keep the game running.')
      if(this.playing&&!document.hidden)stage.sound.resume()?.catch(()=>{})
      else if(this.game.mode==='menu'&&!document.hidden)stage.sound.menu()?.catch(()=>{})
    })
  }
  describe(save:SessionSave|MetroSave,practice=false){
    const label=practice?'Metro cab practice':({drive:'Driving',ride:'On board',walk:'On foot'})[save.mode]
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
    if(this.stage.nativeRoomCheckpointQuarantine)return
    if(this.loading)return
    if(this.stage.itisDPilot){
      // D has no cold interior permit. Never promote it to a normal ride,
      // cab or Metro checkpoint; retain just its isolated outdoor walk.
      if(this.metro||!this.game.walking||this.surfaceAfterCab)return
      const outdoor=this.game.save()
      if(outdoor?.mode==='walk'){
        this.saved=outdoor
        this.checkpointItem(itisDSlot,outdoor)
      }
      return
    }
    if(this.stage.siiliJointPilot&&this.subway?.siiliJointContinueBlocked){
      this.saved=null
      if(getItem(siiliJointContinueSlot)!=='blocked-b')this.checkpointItem(siiliJointContinueSlot,'blocked-b')
      return
    }
    if(this.metro){
      const snap=this.subway?.save()
      if(!snap)return
      if(this.subway?.inPublicCabPractice){
        if(this.cabReadOnly)return
        this.savedCabPractice=snap
        this.checkpointItem(eastCabPracticeSlot,cabCheckpoint(snap))
        return
      }
      this.saved=snap
    }else{
      // Walking out of a practice station returns to the ordinary city,
      // but doesn't overwrite a different tram or scheduled Metro run.
      if(this.game.mode==='menu'||this.surfaceAfterCab)return
      const snapshot=this.game.save()
      if(!snapshot)return
      this.saved=this.subway?.cityJourney?.streetCheckpoint(snapshot)??snapshot
    }
    if(this.stage.siiliJointPilot){
      if(!this.saved)return
      const kind=siiliJointSaveKind(this.saved)
      if(kind==='blocked-b'){
        this.saved=null
        this.checkpointItem(siiliJointContinueSlot,kind)
      }else if(this.checkpointItem(siiliJointCheckpoints[kind],this.saved))this.checkpointItem(siiliJointContinueSlot,kind)
      return
    }
    const slot=this.stage.kalaContinuePilot?kalaContinueSlot:this.stage.lauttisContinuePilot?lauttisContinueSlot:nativeEastPilotSlot(this.stage)??
      (unavailableMetro(this.stage)?fallbackTramSlot:journeySlot(this.stage.metro))
    this.checkpointItem(slot,this.saved)
  }
  keepRegularCheckpoint(preserve:boolean){this.surfaceAfterCab=preserve}
  private checkpointItem(slot:string,value:unknown){
    if(this.stage.nativeRoomCheckpointQuarantine)return false
    const saved=this.nativeRoomStorage.write(slot,value)
    if(!saved&&!this.warned){
      this.warned=true
      tell('Storage unavailable. This session will stay in memory only.')
    }
    return saved
  }
  // The first animation callback still runs before paint. Wait through it
  // so synchronous scene construction cannot swallow the loading screen.
  async loadJourney(label:string,prepare:()=>void|Promise<void>,measured=false){
    if(this.loading)return
    this.loading=true
    loading(label,false,measured)
    try{
      await nextPaint()
      await nextPaint()
      await prepare()
      await nextPaint()
      reveal()
    }catch(error){fatal(error)}
    finally{this.loading=false}
  }
  private async continueMetro(saved:MetroSave,practice=false,migrate=false){
    // Stop title tile eviction while resolving an east access snapshot.
    if(this.loading||this.metro)return
    await this.loadJourney('Resuming your Metro journey',async()=>{
      const previous=this.cabReadOnly
      this.cabReadOnly=migrate&&this.savedCabPractice!==null
      let restored=false
      try{
        await this.connectMetro()
        const metro=this.subway
        restored=!!metro&&await metro.continueJourney(saved,practice)
        if(!restored&&saved.kalaA){
          tell('This Kalasatama walk can’t resume here. Your save is unchanged.',4800)
        }else if(!restored&&saved.lauttis){
          tell('This Lauttasaari walk can’t resume here. Your save is unchanged.',4800)
        }else if(!restored&&releasedEast(this.stage.metro)){
          this.metroRestart=metro?.restartPlan(saved)
          const reason=metro?.resumeIssue==='ride-timetable-mismatch'
            ?'This save doesn’t contain the delay needed to put the train back on its timetable.'
            :'This train can’t be put back at its saved position.'
          if(this.metroRestart){
            hideMenu()
            this.pages.metro('<header><h2 tabindex="-1" id="heading">Metro trip couldn’t resume</h2></header>'+
              '<div class="scroll"><p class="explain">'+reason+' Your original save is unchanged.</p>'+
              '<nav class="options"><button data-do="plan-metro-restart">Plan a new scheduled ride from <span id="metro-restart-station"></span></button>'+
              '<button data-do="back">Back to main menu</button></nav></div>')
            get('metro-restart-station').textContent=this.metroRestart.name
          }else tell(reason+' Your original save is unchanged.',4800)
        }else if(!restored)tell('Saved metro trip is no longer available.',4200)
        else{
          metro?.frame(performance.now(),0)
          if(this.cabReadOnly)tell('Playing your older Metro save without replacing your Cab Practice checkpoint.',4500)
        }
      }catch(error){
        console.warn('Saved metro journey unavailable',error)
        this.stale=true
        tell('The saved metro journey could not load. Try Continue again.')
      }finally{
        if(!restored)this.cabReadOnly=previous
      }
    })
    if(this.metro&&practice)this.save()
  }
  setting(name:string,value:unknown){
    // Ultra draws High's city and spends more on light, shadows and reflections.
    if(name==='quality'){settings.ultra=value===3;if(settings.ultra)value=2}
    if(!preference(settings,name,value))return
    graphics.choose(name)
    putItem('preferences',settings)
    if(name==='appearance')theme.set(settings.appearance)
    if(['volume','muted','journeys','music'].includes(name)){
      if(!settings.muted&&name==='muted')this.unlockAudio()
      this.score.configure()
    }
    if(name==='updates'&&desktop)void offerUpdate(get('update'),settings.updates)
    if(name==='reduced')document.documentElement.classList.toggle('reduce',settings.reduced)
    if(['quality','resolution','shadows','fov'].includes(name))this.stage.resize()
    this.stale=true
    this.title.update()
  }
  menu(){
    this.metroRestart=undefined
    this.loading=this.playing=false
    this.input.clear()
    this.pages.hide()
    get('menu').inert=false
    this.game.paused=this.motionPaused
    this.game.mode='menu'
    this.score.scene(true)
    this.stage.sound.menu()?.catch(()=>{})
    document.body.dataset.mode='menu'
    this.title.show()
    this.hud.refresh()
    this.last=0
    this.stale=true
  }
  play(keepWalking=false){
    if(!keepWalking)this.input.clear()
    this.input.mouse.hint(7500)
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
  open(type:Page){
    if(this.loading)return
    if(this.metro&&!this.metro.shared){this.subway?.pause();return}
    this.metro?.silence()
    if(this.stage.lens.bird)return this.stage.lens.bird.leave(type)
    if(this.stage.lens.free)this.inspect(false)
    if(this.playing)this.save()
    this.playing=false
    this.input.clear()
    this.game.paused=true
    if(this.game.mode!=='menu')this.stage.sound.suspend()?.catch(()=>{})
    this.hud.refresh()
    this.pauseChild=this.pages.type==='pause'
    const overlay=this.game.mode==='menu'&&['settings','help','about','changes'].includes(type)
    if(overlay){
      this.opener=get('menu').querySelector('[data-do="'+type+'"]')
      get('menu').inert=true
    }else hideMenu()
    this.pages.screen.className=''
    this.pages.show(type)
  }
  back(){
    if(this.subway?.back())return
    const t=this.pages.type
    if(this.game.mode==='menu'){
      if(!get('menu').inert)return this.menu()
      this.pages.hide()
      get('menu').inert=false
      this.game.paused=this.motionPaused
      this.title.update()
      this.opener?.focus({preventScroll:true})
      this.opener=null
      return
    }
    if(this.pauseChild||t==='help'||t==='settings'||t==='about'){
      this.open('pause')
      this.pages.page.querySelector<HTMLButtonElement>('.options [data-do="'+t+'"]')?.focus()
      return
    }
    this.play()
  }
  async start(options:Start){
    if(this.loading)return
    const former=this.game.mode
    const home=options.mode==='menu'
    const fromCab=this.subway?.inPublicCabPractice===true
    this.save()
    this.surfaceAfterCab=fromCab&&options.mode==='walk'
    this.cabReadOnly=false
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
    await this.loadJourney(label,async()=>{
      if(this.metro)this.subway?.end()
      this.playing=false
      this.input.clear()
      hideMenu()
      this.hud.refresh()
      this.pages.hide()
      const prev=this.saved&&!('kind' in this.saved)?this.saved:null
      try{
        if(this.stage.metroNetwork)await this.connectMetro()
        if(this.subway?.cityJourney&&!this.subway.cityJourney.loadStreet(options)){
          if(former!=='menu')await this.stage.prepare({mode:'menu'})
          this.menu()
          tell('This save uses a different Metro timetable. Your save is unchanged.',4800)
          return
        }
        await this.stage.prepare(options,n=>progress(.1+.78*n))
        await nextPaint()
        this.stage.frame(0,{})
        progress(.97)
        if(home)this.menu()
        else {this.hintUntil=performance.now()+8000;this.play();started=true}
      }catch(error){
        if(options.mode!=='walk'||!message(error).includes('closer'))throw error
        // Recovery uses the same cover while restoring the previous scene.
        if(former!=='menu'&&prev){
          this.subway?.cityJourney?.loadStreet(prev)
          await this.stage.prepare(prev)
          this.play()
          this.open('map')
        }else{
          await this.stage.prepare({mode:'menu'})
          this.menu();this.open('walk')
        }
        tell(message(error),3900)
      }
    },true)
    if(started)this.save()
  }
  adjustClock(t:number){
    const g=this.game
    if(g.mode==='ride'){
      const nearest=g.route.stops.reduce((best,p,i)=>Math.abs(p.s-g.train.s)<Math.abs(g.route.stops[best].s-g.train.s)?i:best,0)
      const idx=clamp(nearest,0,g.route.serviceCount-2)
      const entry=this.stage.table.ride(g.key,idx,t)
      g.clock=entry.time
      g.follow(entry,g.view)
      this.stage.lens.reset()
      tell('Boarded at '+g.route.stops[idx].name+' · '+clock(g.clock))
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
      const {Inspector}=await import('./ui/inspect.js')
      this.inspector=new Inspector(this)
    }
    if(!this.playing||this.stage.lens.bird)return
    this.inspector.show()
    this.hud.refresh()
  }
  action(a='',b?:HTMLButtonElement):void|Promise<void>|Bird{
    if(this.loading)return
    if(a==='lift-alternate'&&this.playing&&this.game.walking&&!this.subway?.world){
      const other=this.game.railLift()?.alternate
      if(other&&!this.stage.lens.bird&&!this.stage.lens.free){
        if(!b||b.isConnected&&!b.hidden&&b.textContent?.includes(other.label))other.action()
        return
      }
    }
    if(this.subway?.action(a,b))return
    const {game:g,stage:s}=this
    const w=this.metro?.shared?this.metro:undefined
    if(s.lens.bird)return s.lens.bird.action(a)
    if(a==='bird'&&!s.lens.free&&(this.playing||this.pages.type==='pause'))return new Bird(this)
    if(this.pages.type&&b&&this.pages.act(a,b))return
    if(a==='back')return this.back()
    if(a==='escape'&&s.lens.free)return this.inspect(false)
    if(a==='escape')a='pause'
    if(a==='plan-metro-restart'&&this.metroRestart){
      const {line,index,time}=this.metroRestart
      this.metroRestart=undefined
      this.open('ride')
      this.pages.planMetro(line,index,time,'ride',true)
      return
    }
    if(a==='continue-cab'||a==='continue-legacy-cab'){
      const migrate=a==='continue-legacy-cab',saved=migrate?this.savedLegacyCab:this.savedCabPractice
      if(saved&&releasedEast(this.stage.metro))return this.continueMetro(saved,true,migrate)
      return
    }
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
      this.input.mouse.hint(4500)
      if(a==='camera')s.lens.next(g)
      else s.lens.choose(g,g.walking?(a==='cam0'?'walk':'follow'):cameras[Number(a.slice(3))])
      if(!this.hidden)tell(names[g.view],1150)
    }else if(a==='reset'){
      s.lens.reset()
      if(g.walking&&g.walker)g.walker.pitch=-.055
      if(g.standing&&g.rider){g.rider.pitch=-.105;g.rider.bearing=g.train.flip?Math.PI:0}
    }else if(a==='bell'&&g.mode==='drive'){this.score.soften(2.9);s.sound.bell();g.lastBellTime=s.ctx.time}
    else if(a==='return'&&!w&&g.mode==='ride'&&g.atEnd)
      this.start({mode:g.mode,key:s.table.turns[g.key]?.to??other(g.key),stock:g.stock,index:0,time:g.clock,number:g.number})
    this.hud.timer=0
  }
  transition(){
    // Stay in first person across a threshold without dropping held movement or mouse lock.
    const mode=this.metro?.journey.mode??this.game.mode
    if(mode==='drive')this.input.clear()
    if(this.metro?.shared)this.metro.reset()
    else this.stage.lens.reset()
    document.body.dataset.mode=mode
    this.hud.refresh()
    this.save()
  }
  private checkpoint(now:number){
    if(now<=this.nextSave)return
    this.save()
    this.nextSave=now+12000
  }
  frame(now:number){
    try{
      if(!this.interrupted)this.step(now)
      this.guard.passed()
    }catch(error){
      const over=this.guard.failed()
      if(this.guard.first())reportError(error)
      if(over)return fatal(error)
    }
    requestAnimationFrame(t=>this.frame(t))
  }
  private step(now:number){
    const g=this.game
    const dt=this.last?clamp((now-this.last)/1000,0,.33):0
    this.last=now
    this.input.pad.poll(this,now,dt)
    if(this.metro&&!this.metro.shared){
      if(!document.hidden&&!this.loading){
        if(this.playing)this.score.update({night:0,watery:0})
        this.subway?.frame(now,dt)
        if(this.playing&&this.metro&&!this.metro.journey.access)this.checkpoint(now)
        this.stale=false
      }
      return
    }
    if(!this.loading&&!document.hidden&&(this.playing||g.mode==='menu')){
      const ctx=this.stage.ctx
      const doors=this.metro?.journey.train?.doors??g.train?.doors??0
      if(this.playing&&doors>0&&doors<1)this.score.soften(1.25)
      this.score.update({night:ctx?.night??0,watery:ctx?.watery??0,weather:ctx?.weather,season:ctx?.season})
    }
    if(!this.loading){
      if(this.playing){
        const input=this.input.sample(dt),m=this.metro?.journey
        if(m)this.subway?.frame(now,dt,input)
        else{
          const mode=g.mode
          this.stage.frame(dt,input)
          if(mode!==g.mode)this.transition()
          this.subway?.surface()
        }
        const active=m??g
        if(active.mode==='drive'&&Math.abs(active.train?.speed??0)>.3)this.hintUntil=0
        if(!this.stage.lens.bird)this.hud.update(dt)
        if(this.stage.lens.free)this.inspector?.update(dt)
        if(!this.stage.lens.free)this.checkpoint(now)
      }else if(this.pages.type){
        get('enter-metro').hidden=true
        if(now>this.nextMap){this.pages.update();this.nextMap=now+1000}
        if(this.stale){if(this.metro)this.subway?.frame(now,0);else this.stage.frame(0,{})}
      }else{
        if(this.stale||!g.paused&&!settings.reduced)this.stage.frame(dt,{})
        this.title.tick()
      }
      this.stale=false
    }
  }
}

async function boot(){
  strain.foreground(!document.hidden)
  document.addEventListener('visibilitychange',()=>strain.foreground(!document.hidden))
  window.addEventListener('pagehide',()=>strain.foreground(false))
  window.addEventListener('pageshow',()=>strain.foreground(!document.hidden))
  // The renderer cannot be rebuilt half made. Start over once by itself.
  const canvas=get('world',HTMLCanvasElement)
  let halted=false
  const lost=(event:Event)=>{
    event.preventDefault()
    halted=true
    if(strain.crashes)return fatal(Error('This device ran out of graphics memory. Close other tabs and reload.'))
    strain.fail()
    location.reload()
  }
  canvas.addEventListener('webglcontextlost',lost)
  document.documentElement.classList.toggle('reduce',settings.reduced)
  loading('Preparing Helsinki',true)
  const flags=new URLSearchParams(location.search)
  const pilot=['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&flags.has('qa')
  const lauttisJoint=localLauttisJointNative(cityRevision,location.hostname,location.search)
  const [central,koivu,lautta,haka,ruoho,university,kala,kamppi,kamppiD]=await Promise.all([
    localCentralStreet()?import('./metro/central/street-portals.js'):undefined,
    pilot&&flags.has('koivusaari-street')?import('./metro/west/koivusaari-street.js'):undefined,
    pilot&&flags.has('lauttasaari-street')&&(!flags.has('lauttis-joint-b-qa')||lauttisJoint)?import('./metro/west/lauttasaari-street.js'):undefined,
    pilot&&flags.has('hakaniemi-north')?import('./metro/east/hakaniemi-north-portal.js'):undefined,
    pilot&&flags.has('ruoholahti-street')?import('./metro/west/ruoholahti-street.js'):undefined,
    pilot&&flags.has('university-street')?import('./metro/central/university-public-portal.js'):undefined,
    pilot&&cityRevision==='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'&&
      flags.has('kalasatama-street-a')?import('./metro/kalasatama/street-a.js'):undefined,
    pilot&&cityRevision==='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'&&
      flags.has('kamppi-west-street')?import('./metro/kamppi/west-street.js'):undefined,
    pilot&&cityRevision==='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'&&
      flags.has('kamppi-east-street')?import('./metro/kamppi/east-street.js'):undefined,
  ])
  const stage=await makeStage(canvas,graphics.view,progress,(central||koivu||lautta||haka||ruoho||university||kala||kamppi||kamppiD)?(quality,stations,artwork)=>{
    const publicDoors=central?[...central.createCentralStreetPortals(quality,
      flags.has('central-kaivotalo'),flags.has('central-tram-island'),flags.has('central-sokos'),flags.has('central-lasipalatsi'),flags.has('central-simonkatu'),flags.has('central-east-k'),flags.has('central-forum-gh'),flags.has('central-east-l'),flags.has('central-east-j'),localCentralQNativeDepth(cityRevision,location))]:[]
    const koivus=koivu&&stations.find(s=>s.id===koivu.koivusaariStation)
    if(koivu&&koivus)publicDoors.push(koivu.createKoivusaariStreet(quality,koivus).portal)
    const lauttas=lautta&&stations.find(s=>s.id===lautta.lauttasaariStation)
    if(lautta&&lauttas){
      const {a,b}=lautta.createLauttasaariStreet(quality,lauttas,lauttisJoint||flags.has('lauttis-upper-qa'),
        lauttisJoint||localLauttaBIncline(cityRevision,location.hostname,location.search),
        lauttisJoint||localLauttisMallNative(cityRevision,location.hostname,location.search))
      publicDoors.push(a.portal,b.portal,...b.mallPortals)
    }
    if(haka&&stations.some(s=>s.id==='1000105'))publicDoors.push(...haka.createHakaniemiNorthPortals(quality,
      flags.has('hakaniemi-b-street-lift')&&cityRevision===haka.hakaniemiLiftArchive,
      flags.has('hakaniemi-north-deep-lifts')&&cityRevision===haka.hakaniemiLiftArchive))
    const harbour=ruoho&&stations.find(s=>s.id===ruoho.ruoholahtiStreetStation)
    if(ruoho&&harbour)publicDoors.push(...ruoho.createRuoholahtiStreet(quality,harbour,flags.has('ruoholahti-lifts')).doors)
    const campus=university&&stations.find(s=>s.id==='1000104')
    if(university&&campus)publicDoors.push(...university.createUniversityPublicPortals(quality,campus,flags.has('university-kaisa'),flags.has('university-vuori')&&artwork.vuorikatuCover,
      flags.has('university-opintoputki')&&cityRevision===university.opintoputkiArchive,
      flags.has('university-kaisaniemenkatu-east')&&cityRevision===university.opintoputkiArchive,
      flags.has('university-fennia')&&cityRevision===university.opintoputkiArchive,localUniversityNativeDepth(cityRevision,location)))
    const fish=kala&&stations.find(s=>s.id===kala.kalaStreetStation)
    if(kala&&fish)publicDoors.push(...kala.createKalasatamaStreetA(quality,fish,flags.has('kalasatama-north-lift'),flags.has('kalasatama-south-lift')).doors)
    const west=kamppi&&stations.find(s=>s.id===kamppi.kamppiStation)
    if(kamppi&&west)publicDoors.push(...kamppi.createKamppiWestStreet(quality,west,!!kamppiD&&flags.has('kamppi-east-lift')))
    const eastKamppi=kamppiD&&stations.find(s=>s.id===kamppiD.kamppiStation)
    if(kamppiD&&eastKamppi)publicDoors.push(...kamppiD.createKamppiEastStreet(quality,eastKamppi,flags.has('kamppi-east-lift')))
    return publicDoors
  }:undefined,wholeMapNativeStreetRelease)
  if(halted)return
  canvas.removeEventListener('webglcontextlost',lost)
  const player=new Player(stage)
  if(['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&new URLSearchParams(location.search).has('qa'))
    window.ratikka=player
  player.frame(performance.now())
  await nextPaint()
  reveal()
  if(desktop)void offerUpdate(get('update'),settings.updates)
  await new Promise(resolve=>setTimeout(resolve,560))
  window.__ratikkaSmoke='PASS title · '+stage.meta.cells.length+' tiles · '+stage.fleet.player.seats.length+' passenger seats'
  if(graphics.eased)tell('The last session ended unexpectedly. Graphics are reduced for now.',5400)
  if(unavailableMetro(stage))tell('Metro could not load. Trams still work, and your existing saves are unchanged.',5400)
}

boot().catch(fatal)
