import {clock as time} from '../../core/route.js'
import {el} from '../../ui/art.js'
import {caption} from '../../ui/caption.js'
import {tell} from '../../ui/title.js'
import type {Prompt} from '../../ui/prompt.js'
import type {JourneyInput,Session} from '../../travel/session.js'
import type {Stage} from '../stage.js'
import type {Underground} from '../metro-world.js'
import {Patrol,type Notice} from './patrol.js'
import {floorOf,openAir,standing} from './landing.js'
import {farDoor,shownOut,type FarDoor} from './far-door.js'
import {createShow,OFFICERS,type Actor,type Exit,type Show} from './show.js'
import {holdsTicket,inspectorsBoard,readWallet,VALID,type Wallet} from './ticket.js'
import {escort,metroVehicle,surfaceVehicle,type Vehicle} from './vehicle.js'

interface Host {
  readonly metro?:Underground
  readonly stage:Stage
  readonly game:Session
  readonly hud:{offered?:string}
  readonly settings:{inspectors:boolean;reduced:boolean;captions:boolean;season:string}
  transition():void
}
interface Storage {read():unknown;write(value:Wallet):void}

const lines:Record<Exclude<Notice,'caught'>|'launch'|'slide'|'landed'|'stone'|'sorry'|'indeed',readonly string[]>={
  hello:['Hyvää päivää. Matkalippujen tarkastus. / God dag. Biljettkontroll.'],
  ask:['Matkalippu, kiitos. / Biljetten, tack.'],
  pockets:[
    'Se oli ihan varmasti tässä taskussa. / Den var alldeles säkert i den här fickan.',
    'Ostin sen ihan varmasti. Toisella puhelimella. / Jag köpte den helt säkert. På den andra telefonen.',
    'Hetki vain. Tässä on kuitti viime kuulta. / Ett ögonblick. Här är ett kvitto från förra månaden.',
  ],
  thanks:[
    'Kiitos. Hyvää matkaa. / Tack. Trevlig resa.',
    'Kiitos. Kaikki kunnossa. / Tack. Allt i sin ordning.',
  ],
  goodbye:[
    'Kiitos. Hyvää päivänjatkoa. / Tack. Ha en bra dag.',
    'Kiitos. Jatkamme seuraavaan vaunuun. / Tack. Vi fortsätter till nästa vagn.',
  ],
  launch:[
    'Matkustaja poistuu vaunusta. / En passagerare lämnar vagnen.',
    'Matka päättyy tähän. Kaari on maksuton. / Resan slutar här. Bågen ingår.',
    'Matkustaja siirtyy jatkoyhteydelle. / En passagerare byter förbindelse.',
  ],
  slide:[
    'Varokaa matkustajaa. / Se upp för passageraren.',
    'Laituri on vapaa. Melkein. / Plattformen är fri. Nästan.',
    'Harjatkaa vasemmalta. / Sopa från vänster.',
  ],
  landed:[
    'Kiitos, että matkustitte kanssamme. / Tack för att ni reste med oss.',
    'Saapumisaika oli arvio. / Ankomsttiden var en uppskattning.',
    'Lippu on edelleen maksuton. / Biljetten är fortfarande gratis.',
  ],
  stone:[
    'Hyvä heitto. / Bra sten.',
    'Pisteet lasketaan vielä. / Poängen räknas fortfarande.',
    'Tarkka pysähtyminen. / Exakt stopp.',
  ],
  sorry:[
    'Tämä juna menee kauemmas kuin lippunne. / Det här tåget går längre än er biljett.',
    'Tähän junaan tarvitaan toinen lippu. Se ei ole ilmainen. / Det här tåget kräver en annan biljett. Den är inte gratis.',
  ],
  indeed:[
    'Lippunne on erinomainen. Se ei kelpaa tässä junassa. / Er biljett är utmärkt. Den gäller inte på det här tåget.',
    'Hieno lippu. Väärä juna. / Fin biljett. Fel tåg.',
  ],
}
const caughtLines=[
  'No ticket. The inspectors will see you out.',
  'No ticket. The inspectors will show you the door.',
  'No ticket. Paperwork first, then the exit.',
] as const
const escapedLines=[
  'Off the hook. This time.',
  'Just in time. The doors agree.',
  'They noticed. They just didn’t follow.',
] as const
// Watching a scene leaves the menus, the map and the sound switch working.
const allowed=new Set(['pause','escape','map','hud','mute','full','back','settings','help','home','continue'])

/** Tickets, inspectors and what happens to people without a ticket. */
export class Tickets {
  readonly wallet:Wallet
  random:()=>number=Math.random
  patrol?:Patrol
  private vehicle:Vehicle|null=null
  private show?:Show
  private lastStop=-2
  private stopsSeen=0
  private since=0
  private failures=0
  private held=0
  private left:Actor[]=[]
  private nearStop=false
  private nextLook=0
  /** When the walker last came up to a stop. */
  private arrived=0
  private fined=false
  /** The long-distance train that has already said no. */
  private refused?:{uid:string;at:number}
  private far:FarDoor|null=null
  private nextFar=0
  /** For checks: bring the inspectors at the next open door. */
  summoned=false

  constructor(private readonly app:Host,private readonly store:Storage){
    this.wallet=readWallet(store.read())
    app.stage.act.play=(dt,light)=>this.draw(dt,light)
  }
  private get clock(){return this.app.metro?.journey.clock??this.app.game.clock}
  private get walking(){return this.app.metro?this.app.metro.journey.walking:this.app.game.walking}
  get valid(){return holdsTicket(this.wallet,this.clock)}
  private save(){this.store.write(this.wallet)}
  private pick(pool:readonly string[]){
    return pool[Math.floor(this.random()*pool.length)%pool.length]
  }
  private say(line:keyof typeof lines,seconds=4){
    if(this.app.settings.captions)caption(this.pick(lines[line]),seconds)
  }
  private tell(message:string,ms?:number){
    const node=el('speech-caption')
    if(node)node.hidden=true
    tell(message,ms)
  }
  /** A new journey starts without the people from the last one. */
  reset(){
    this.patrol=undefined;this.vehicle=null;this.left=[]
    this.lastStop=-2;this.stopsSeen=this.since=this.failures=0
    this.setFined(false)
    this.show?.clear()
  }
  private setFined(on:boolean){
    this.fined=on
    Object.assign(this.app.game,{fined:on})
  }

  private stage(){
    const {stage,metro}=this.app
    this.show??=createShow()
    const parent=metro?stage.metroNetwork!.root:stage.scene
    if(this.show.root.parent!==parent)parent.add(this.show.root)
    this.show.indoors(!!metro)
    return this.show
  }
  /** One step of the game clock. Returns the input the player still controls. */
  update(dt:number,input:JourneyInput):JourneyInput{
    const {app}=this
    if(this.show?.playing)return {}
    const next=app.metro?metroVehicle(app.metro):surfaceVehicle(app.stage)
    if(!next){
      if(this.vehicle)this.stepOff()
      this.since+=dt
      // Paper only sticks for so long.
      if(this.fined&&this.since>120)this.setFined(false)
      return input
    }
    if(this.vehicle?.id!==next.id){
      if(this.vehicle)this.stepOff()
      this.vehicle=next
      this.lastStop=-2;this.stopsSeen=this.since=this.failures=0
    }
    const v=this.vehicle,now=v.now
    this.since+=dt
    if(now.open&&now.stop!==this.lastStop){
      const boarding=this.lastStop===-2
      this.lastStop=now.stop
      if(!boarding)this.stopsSeen++
      const forced=this.summoned&&app.settings.inspectors
      if(!this.patrol&&(forced||!boarding&&app.settings.inspectors)&&(forced||inspectorsBoard(this.wallet,v.stopsLeft,this.random))){
        this.summoned=false
        v.rate=1
        app.stage.stories?.action('inspectors',app.game.clock)
        this.patrol=new Patrol(v.cabin,now,now.stop,line=>this.hear(line),this.random)
        this.stage()
        this.save()
      }
    }else if(this.lastStop===-2&&!now.open)this.lastStop=-1
    const patrol=this.patrol
    if(!patrol||!dt)return input
    if(!app.settings.inspectors){this.patrol=undefined;this.show?.clear();return input}
    patrol.update(Math.min(dt,.1),now)
    if(patrol.phase==='gone'){this.patrol=undefined;this.show?.clear();return input}
    if(patrol.asking&&patrol.patience<=0)patrol.answer(this.valid)
    if(!patrol.holding)return input
    v.rise()
    // The form takes a while to fill in. Skip most of it.
    v.rate=now.open||v.speed<.5?1:8
    this.held+=dt/Math.max(1,v.rate)
    if(escort(v,dt)&&this.held>2.4){
      const exit=v.throwOut(app.settings.season)
      if(exit)this.leave(exit,exit.kind==='flight'?this.crew(v):[])
      // Without a platform or a dry pen, everyone agrees to forget about it.
      else if(++this.failures>90)patrol.release()
    }
    return {turn:input.turn}
  }
  private hear(line:Notice){
    if(line!=='caught')this.say(line,line==='hello'?5:4)
    else{
      this.vehicle?.rise()
      this.held=0
      this.tell(this.pick(caughtLines),2400)
    }
    if(line==='thanks')this.app.stage.sound.antic('ticket')
  }
  private stepOff(){
    if(this.stopsSeen>0||this.lastStop>=0){this.wallet.rides++;this.save()}
    if(this.patrol?.asking&&!this.valid)this.tell(this.pick(escapedLines),3200)
    this.patrol=undefined
    this.vehicle=null
    this.since=this.arrived=0
    if(!this.show?.playing)this.show?.clear()
  }
  private leave(exit:Exit,crew:Actor[]){
    const {app}=this,{sound,city:{ground}}=app.stage,show=this.stage()
    this.left=crew
    if(this.vehicle)this.stepOff()
    const reduced=app.settings.reduced
    show.begin(exit,exit.kind==='flight'?
      {clear:(x,y,z)=>openAir(ground,x,y,z),stand:(x,z,y)=>!!standing(ground,x,z,y),floor:floorOf(ground)}:
      {clear:()=>true,stand:(x,z,y)=>app.metro?!!app.metro.journey.mappedWalk||app.metro.journey.nativePlatformFoot(app.metro.journey.direction,app.metro.journey.index(),[x,y,z]):!ground.surface(x,z,y).blocked,
        // The platforms of the Metro are level.
        floor:app.metro?(_x,_z,y)=>y:floorOf(ground,'platform')},reduced)
    this.setFined(true)
    this.say(exit.kind==='flight'?'launch':'slide',Math.max(3,show.duration))
    if(!reduced)sound.antic(exit.kind==='flight'?'launch':'sweep',show.duration)
    this.landing=exit.kind==='flight'?exit.landing.kind==='sea'?'splash':'thump':undefined
    app.transition()
  }
  private landing?:'splash'|'thump'

  /** The patrol as people in the world. */
  private crew(v:Vehicle):Actor[]{
    return this.patrol?this.patrol.officers.map((o,i)=>({id:OFFICERS[i],...v.place(o,o.yaw),speed:o.speed,
      pose:o.speed>.2?'walk':'stand',aboard:true,officer:true,checking:o.checking})):[]
  }
  private draw(dt:number,light:{season?:string;night:number}){
    const {show,app}=this
    if(!show||!this.patrol&&!show.playing&&!this.fined)return
    this.stage()
    const {stage}=app,was=show.landed,lens=stage.lens
    const first=this.walking&&(app.metro||app.game.view==='walk')&&!lens.bird&&!lens.free
    const actors=show.playing?this.left:this.patrol&&this.vehicle&&!this.walking?this.crew(this.vehicle):[]
    const done=show.draw(dt,this.clock,light,actors,stage.camera,fov=>lens.frame(fov,0,0,.12),this.fined&&!!first)
    if(show.playing)stage.camera.updateMatrixWorld()
    if(!was&&show.landed){
      if(this.landing)stage.sound.antic(this.landing)
      this.say(this.landing?'landed':'stone',4.5)
    }
    if(done){
      show.clear()
      this.left=[]
      this.since=0
      lens.reset()
      app.transition()
    }
  }

  /** Close enough to a stop or a platform to buy a ticket. */
  private atStop(){
    const {metro,game}=this.app
    if(metro)return !metro.journey.aboveMappedPlatform
    const now=performance.now()
    if(now>=this.nextLook){
      this.nextLook=now+300
      const near=!!game.nearby(11)?.stop.code
      if(near&&!this.nearStop)this.arrived=this.since
      this.nearStop=near
    }
    return this.nearStop
  }
  /** The open door of a train that HSL tickets are not valid on. */
  private besideFar(){
    const {metro,game,settings}=this.app
    if(metro||!this.walking||!settings.inspectors)return this.far=null
    const now=performance.now()
    if(now>=this.nextFar){
      this.nextFar=now+150
      this.far=farDoor(game)
    }
    return this.far
  }
  /** Once, they explain. After that, they show the way. */
  private board({uid}:FarDoor){
    const {app}=this,{game}=app,again=this.refused?.uid===uid&&this.since-this.refused.at<60
    this.refused={uid,at:this.since}
    const door=again?farDoor(game):null
    const exit=door&&shownOut(door,game,app.stage.city.ground)
    if(!exit||exit.kind!=='slide'){
      this.say(this.valid?'indeed':'sorry',5)
      this.tell('HSL tickets are not valid on long-distance trains.',4000)
      return
    }
    this.refused=undefined
    game.leaveCar({...exit.at(exit.length)})
    this.leave(exit,[])
  }
  prompt():{urgent:boolean;prompt:Prompt|null}|undefined{
    const p=this.patrol,v=this.vehicle
    if(this.show?.playing||p?.holding)return {urgent:true,prompt:null}
    const offer=(label:string,urgent=false)=>({urgent,prompt:{action:'ticket' as const,label}})
    if(p?.asking&&v){
      if(this.valid)return offer('Show ticket',true)
      return p.canSearch?offer('Search pockets',!v.now.open):undefined
    }
    if(this.fined&&this.walking)return offer('Peel off the fine',this.since<10)
    const far=this.besideFar()
    if(far)return offer(this.refused?.uid===far.uid?'Insist':'Step inside',true)
    if(!this.app.settings.inspectors||this.valid)return
    if(v&&!this.walking)return this.since<25?offer('Buy ticket'):undefined
    if(!this.walking||!this.atStop())return
    // Offer it first on arrival, then make way for the next departure.
    const boarding=this.app.metro?this.app.metro.journey.canBoard():!!this.app.game.boardable()
    return offer('Buy ticket',!boarding&&this.since-this.arrived<8)
  }

  /** Returns true when a command has been dealt with here. */
  action(name:string){
    if(this.show?.playing){
      if(name==='transfer')this.show.skip()
      return !allowed.has(name)
    }
    const p=this.patrol
    if(p?.holding&&!allowed.has(name)&&!name.startsWith('cam')&&name!=='camera')return true
    // Nobody takes the controls while a check is under way.
    if(p&&(name==='take'||name==='transfer'&&(this.app.metro?.journey.facingControls||!this.app.metro&&this.app.game.interaction()==='take')))return true
    // The main button does whatever the prompt offers, which also serves gamepads.
    if(name!=='ticket'&&(name!=='transfer'||this.app.hud.offered!=='ticket'))return false
    if(p?.asking){
      if(this.valid)p.answer(true)
      else p.search()
    }else if(this.fined&&this.walking){
      this.setFined(false)
      this.show?.clear()
    }else if(this.besideFar())this.board(this.far!)
    else if(this.app.settings.inspectors&&(this.vehicle||this.walking&&this.atStop())){
      const {wallet}=this
      if(!this.valid){
        wallet.bought=this.clock
        this.save()
        this.app.stage.sound.antic('ticket')
      }
      this.tell('Ticket valid until '+time(wallet.bought!+VALID))
    }
    return true
  }
}
