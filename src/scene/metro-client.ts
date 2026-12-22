import {sourceTapiolaHInward,sourceTapiolaHOrigin,tapiolaHDepthRole} from '../stations/metro/tapiola/h-native-factory.js'
import {hApproachPavement} from '../stations/metro/tapiola/h-approach.js'
import {tapiolaH} from '../stations/metro/tapiola/h-route.js'
import {tapiolaPlaces} from '../stations/metro/tapiola/scenery.js'
import {deferKamppiNarinkka} from '../stations/metro/kamppi/west-policy.js'
import {hakaniemiAccess} from '../stations/metro/hakaniemi/access.js'
import type {StreetMapApproach} from '../stations/parts/access/street-portal.js'
import {ownsNativeStreetRenderer} from '../stations/metro/admission/native-renderer.js'
import {mountedNativeStreetEntry} from '../stations/metro/admission/native-room-owners.js'
import {works} from '../core/works.js'
import type {Prompt} from '../ui/prompt.js'
import {eastAccess,eastPortal} from '../stations/metro/admission/contract.js'
import {eastStation} from '../stations/metro/admission/geometry.js'
import type {Point as XYZ} from '../stations/parts/platforms/frame.js'
import {clock} from '../core/route.js'
import {button,icon,requireNode as get} from '../ui/art.js'
import type {MetroData} from '../travel/metro/data.js'
import {accessPoints} from '../stations/parts/entrances/index.js'
import {underground,type Underground} from './metro-world.js'
import {metroService} from '../travel/metro/service.js'
import {DriverShift} from '../travel/driver-shift.js'
import type {Player} from '../main.js'
import {isSessionSave,type JourneyInput} from '../travel/session.js'
import type {MetroSave,MetroStart} from '../travel/metro/journey.js'

type Walker=NonNullable<Player['game']['walker']>
const top=(title:string)=>'<header><div class="over">Helsinki Metro</div>'+button('back','Back','close')+
  '<h2 tabindex="-1" id="heading">'+title+'</h2></header>'
const safe=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function connectMetro(app:Player){
  const data=app.stage.metro
  if(!data)throw Error('Missing metro pack')
  return new MetroClient(app,data)
}

/** Moves the player between the street and the Metro, which share one city scene. */
export class MetroClient {
  readonly service
  private readonly network:Underground
  /** Set while the player is in the Metro. The trains run either way. */
  world?:Underground
  private streetApproach?:XYZ
  constructor(private readonly app:Player,readonly data:MetroData){
    const {stage}=app,atlas=eastAccess(data)
    if(!atlas)throw Error('Unreviewed east access pack')
    this.service=metroService(data)
    const portals=stage.streetAccess?.portals,west=new Set(stage.westRooms.map(room=>room.station))
    const points:StreetMapApproach[]=accessPoints(data.stations.filter(s=>!eastStation(s.id)&&!stage.eastScenery?.walks.has(s.id)&&!west.has(s.id)))
    for(const room of stage.westRooms)points.push(...room.points)
    for(const route of atlas.routes){
      if(points.some(p=>p.entrance===route.id))continue
      const gate=stage.sourceEast?.gates.find(g=>g.entrance===route.id)
      const [x,y,z]=gate?.threshold.point??route.street
      points.push({station:route.station,entrance:route.id,label:gate?.label??route.door,x,y,z,
        bearing:gate?.threshold.outward??route.outward,key:'12-0'})
    }
    // A public Narinkka pin requires its separately fitted physical east bank.
    const approaches=points.filter(p=>!deferKamppiNarinkka(p.station,p.entrance,portals)&&
      hakaniemiAccess(data.week,p.station,p.entrance,p.label)==='platform'&&
      (west.has(p.station)||stage.sourceEast?.canEnter(p.entrance)))
    const visible=(portals?.mapPoints(approaches)??approaches).filter(p=>west.has(p.station)||stage.eastScenery?.walks.has(p.station)||
      stage.sourceEast?.canEnter(p.entrance)||[...stage.joinedDoors].some(d=>d.entrance===p.entrance)||
      mountedNativeStreetEntry(portals,stage.scene,data,p.entrance))
    this.network=underground(data,this.service,app.settings,this.caption,Math.floor(Math.random()*0x1000000),stage)
    app.pages.installMetro(this,app.pages.map.setMetro(data,visible))
  }
  get cityJourney(){return this.network.journey}
  private get sourceEast(){
    const owner=this.app.stage.sourceEast
    return owner?.live()?owner:undefined
  }
  private sourceTapiolaH(id:string|undefined){
    const {stage}=this.app,{scene,joinedDoors}=stage,portals=stage.streetAccess?.portals
    return sourceTapiolaHOrigin(portals,scene,this.data,id,true,
      door=>joinedDoors.has(door)&&ownsNativeStreetRenderer(portals,scene,this.data,door,tapiolaHDepthRole))
  }
  private caption=(line:string|null)=>{
    const c=get('speech-caption')
    c.textContent=line??''
    c.hidden=!line||!this.app.settings.captions
    this.app.score.speech(line!==null)
  }

  private occupy(fromStreet:boolean,surface?:MetroSave['surface']){
    const a=this.app,w=this.network,j=w.journey,ctx=a.stage.sound.context()
    if(ctx){w.attachAudio(ctx);a.score.attach(ctx)}
    this.streetApproach=undefined
    this.world=w
    w.reset()
    if(fromStreet)a.transition()
    else{
      a.game.startOnFoot(j.clock,j.person,surface)
      a.play()
    }
  }
  private enterStation(from:XYZ,p:Walker){
    const {stage}=this.app,portals=stage.streetAccess?.portals
    const door=portals?.crossing(from,p,true)
    const east=door?undefined:this.sourceEast?.crossing(from,[p.x,p.y,p.z],true)
    if(door&&!stage.eastScenery?.doors.includes(door)){
      if(door.entrance===tapiolaH){
        if(this.sourceTapiolaH(tapiolaH)!==door||!sourceTapiolaHInward(door,from,p))return
      }else if(mountedNativeStreetEntry(portals,stage.scene,this.data,door.entrance)?.portal!==door)return
    }
    const entrance=door?.entrance??east?.id,station=door?.station??east?.station
    if(!station||!entrance||!this.cityJourney.hasRoom(station))return
    this.enterRoom(p,station,entrance,east?.deck??0)
  }
  private enterRoom(p:Walker,station:string,entrance:string,direction:0|1){
    const {game}=this.app
    const index=this.service.corridors.map(pair=>pair[direction].stations.findIndex(s=>s.id===station)).find(i=>i>=0)
    if(index===undefined)return
    this.cityJourney.start({mode:'walk',time:game.clock,index,direction,entrance},{person:p,velocity:game.velocity})
    this.occupy(true)
  }
  private leaveStation(from:XYZ,w:Underground){
    const {stage,game}=this.app,j=w.journey,p=j.person,station=j.station.id
    if(!stage.westRooms.some(room=>room.station===station&&room.crossing(from,p,false))&&
       !stage.streetAccess?.portals.crossing(from,p,false,station)&&
       !this.sourceEast?.crossing(from,[p.x,p.y,p.z],false,station))return false
    if(!game.shareWalk(j.clock,p,j.walkVelocity))return false
    w.silence()
    this.world=undefined
    this.streetApproach=[p.x,p.y,p.z]
    this.app.transition()
    stage.frame(0,{})
    return true
  }
  /** A public lift reached straight from the pavement. */
  streetLift(apply=false){
    const {stage,game,playing}=this.app,portals=stage.streetAccess?.portals
    if(!portals||this.world||!playing||stage.lens.bird||stage.lens.free||!game.walking||!game.walker)return
    return portals.streetLift(game.walker,apply)
  }
  streetPrompt():Prompt|null{
    const label=this.streetLift()?.label
    return label?{action:'transfer',label}:null
  }
  /** Follow the walker on the street, and enter the station whose threshold they cross. */
  surface(){
    const {stage,game:g,playing}=this.app,p=g.walker,previous=this.streetApproach
    this.streetApproach=(stage.streetAccess||stage.westRooms.length)&&p&&playing&&g.walking&&!stage.lens.bird&&!stage.lens.free?[p.x,p.y,p.z]:undefined
    if(!previous||!this.streetApproach||!p)return
    for(const room of stage.westRooms){
      const door=room.crossing(previous,p,true)
      if(door)return this.enterRoom(p,room.station,door.id,0)
    }
    this.enterStation(previous,p)
  }
  approachStreetStart(id:string){
    if(id===tapiolaH&&tapiolaPlaces.get(this.app.stage.city.ground)?.deck.approach){
      const [x,y,z]=hApproachPavement
      return {x,y,z,bearing:1.32}
    }
    const r=eastPortal(this.data,id)
    if(!r)return
    const [x,y,z]=r.outside
    return {x,y,z,bearing:r.outward+Math.PI}
  }

  save():MetroSave|null{
    return this.world?.journey.checkpoint(this.app.game)??null
  }
  private preparePosition(){
    const j=this.cityJourney,t=j.train
    if(t)return this.app.stage.prepareEmergence((t.path??j.route).pose(t.s))
    const {x,z,bearing}=j.person
    return this.app.stage.prepareEmergence({x,z,tx:Math.sin(bearing),tz:-Math.cos(bearing)})
  }
  async continueJourney(save:MetroSave){
    const j=this.cityJourney,{surface}=save
    if(this.world||!j.hasRoom(save.station))return false
    if(surface&&(!isSessionSave(surface,this.app.stage.routes)||surface.mode!=='walk'||surface.time!==save.time))return false
    if(!j.restore(save))return false
    try{
      await this.preparePosition()
    }catch(error){
      j.leaveControl()
      throw error
    }
    this.occupy(false,surface)
    await this.settle()
    return true
  }
  /** Finish the station around the player. The loading cover must be up. */
  private settle(){
    const {app}=this,draw=()=>this.world?.render(app.stage.display,0,true)
    // Playing starts under the cover. Hold the clock until it lifts.
    app.loading=true
    draw()
    return works.settle(draw)
  }
  launch(start:MetroStart&{shift?:boolean}){
    const a=this.app
    if(a.loading)return
    if(!this.world)a.save()
    a.calm()
    void a.loadJourney('Preparing your Metro journey',async()=>{
      this.cityJourney.start(start)
      const leg=start.shift&&this.cityJourney.shiftLeg()
      a.shift=leg?new DriverShift([leg]):null
      await this.preparePosition()
      this.occupy(false)
      await this.settle()
    })
  }
  end(){
    this.streetApproach=undefined
    this.world?.silence()
    this.world?.journey.leaveControl()
    this.world=undefined
    const a=this.app
    a.playing=false
    a.hidden=false
    a.pages.hide()
    a.input.clear()
    a.input.draw()
    get('menu').inert=false
  }

  /** Returns true when the Metro has dealt with the command. */
  action(name:string,b?:HTMLButtonElement){
    const a=this.app,w=this.world
    if(!w)return name==='transfer'&&!!this.streetLift(true)
    const j=w.journey
    if(name==='map')this.diagram(w)
    else if(name==='metro-stop'&&b){
      const index=Number(b.dataset.index),stop=j.route.stops[index]
      if(stop)this.locate({...j.route.pose(stop.s),index},true)
    }else if(name==='inspect'||name==='bird'||name==='photo')return true
    else if(!a.playing)return false
    else if(name==='camera'||name.startsWith('cam')){
      if(!j.walking)w.choose(name==='cam0'?'cab':name==='cam1'?'saloon':name==='cam2'?'exterior':w.view==='cab'?'saloon':w.view==='saloon'?'exterior':'cab')
      a.hud.refresh()
    }else if(name==='reset'){
      if(j.walking)j.person.pitch=-.07
      else w.choose(w.view)
      a.hud.refresh()
    }else return false
    return true
  }
  locate(p:{x:number;z:number;index?:number},focus=false){
    const j=this.world?.journey
    if(!j)return
    const {pages}=this.app
    const index=p.index??j.route.stops.reduce((best,s,i)=>{
      const distance=(s:number)=>{
        const q=j.route.pose(s)
        return Math.hypot(p.x-q.x,p.z-q.z)
      }
      return distance(s.s)<distance(j.route.stops[best].s)?i:best
    },0)
    const stop=j.route.stops[index]
    const row=pages.page.querySelector<HTMLElement>('.metro-schedule [data-index="'+index+'"]')
    if(!row||!stop)return
    pages.page.querySelector('.metro-schedule [aria-pressed=true]')?.setAttribute('aria-pressed','false')
    row.setAttribute('aria-pressed','true')
    row.scrollIntoView({block:'nearest'})
    const {x,z}=j.route.pose(stop.s)
    pages.map.show({frame:'keep',selection:{x,z,index}})
    if(focus)pages.map.focus(x,z,850)
  }
  private diagram(w:Underground){
    const a=this.app,j=w.journey,f=j.train
    const line=f?.run.trip.line??j.next()?.trip.line??'M1'
    const key=(j.routes===j.service.routes?'M2':line)+'-'+j.direction
    const {x,z,bearing}=j.person
    const player=f?(f.path??j.route).pose(f.s):{x,z,tx:Math.sin(bearing),tz:-Math.cos(bearing)}
    const current=j.turning?j.index():f?.stop??f?.next??j.index()
    const stops=j.route.stations.map((station,i)=>{
      if(f&&(i<f.run.first||i>f.run.last))return ''
      const time=f?'<time>'+clock(j.clock+j.seconds(f,i))+'</time>':''
      const state=i===current?' aria-current="step"':''
      return '<button data-do="metro-stop" data-index="'+i+'" aria-pressed="false"'+state+'><span><strong lang="fi">'+safe(station.fi)+
        '</strong><small lang="sv">'+safe(station.sv)+'</small></span>'+time+'</button>'
    }).join('')
    const to=f?.run.trip??j.route.stations.at(-1)!
    a.input.clear()
    a.playing=false
    a.game.paused=true
    a.hud.refresh()
    w.silence()
    a.pages.metro(top(line+' → '+safe(to.fi))+'<div class="scroll metro-schedule">'+stops+
      '</div><footer><button class="confirm" data-do="back">Resume'+icon('play')+'</button></footer>',{key,player})
    a.pages.page.querySelector('[aria-current=step]')?.scrollIntoView({block:'nearest'})
  }
  frame(now:number,dt:number,input:JourneyInput={}){
    const w=this.world,a=this.app
    if(!w)return
    if(a.playing){
      const j=w.journey,mode=j.mode,crossing=j.crossing,{x,y,z}=j.person
      w.advance(dt,input)
      if(mode==='walk'&&j.walking&&this.leaveStation([x,y,z],w))return
      if(mode!==j.mode)a.transition()
      else if(crossing&&!j.crossing){
        a.input.draw()
        a.save()
      }
    }
    if(w.render(a.stage.display,dt,!a.playing)===false&&!a.loading)
      void a.loadJourney('Preparing the station',()=>this.settle())
  }
  dispose(){
    this.network.dispose()
    for(const room of this.app.stage.westRooms)room.dispose()
  }
}
