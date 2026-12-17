import {eastAccess,eastPortal} from './east-access/contract.js'
import {legacyEastCabPreview,releasedEast} from './menu-mode.js'
import {approachCrossed,eastStation,HERTSI,type AccessRoute} from './east-access/geometry.js'
import {EastWalk,fitsEastLeg,readEastCheckpoint,type EastLift} from './east-access/walk.js'
import {siiliLiftMotion} from './siilitie/lift.js'
import {siiliStudyLevels} from './siilitie/survey.js'
import type {Point as XYZ} from './stations/frame.js'
import {passageView} from './passage/view.js'
import {passage} from './passage/layout.js'
import {PassageWalk} from './passage/walk.js'
import {clock} from '../core/route.js'
import {button,icon,requireNode as get,write} from '../ui/art.js'
import {tell} from '../ui/title.js'
import type {MetroData} from './data.js'
import {createEntrances,accessPoints} from './entrances/index.js'
import {underground,type Underground} from './world.js'
import {metroEastCabPractice,metroService} from './service.js'
import type {Player} from '../main.js'
import {metroResumeIssue,type MetroSave,type MetroStart} from './journey.js'

type Point=ReturnType<typeof accessPoints>[number]
const action=(a:string,label:string,key='')=>'<button data-do="'+a+'">'+label+(key?'<kbd>'+key+'</kbd>':'')+'</button>'
const top=(title:string)=>'<header><div class="over">Helsinki Metro · M300</div>'+button('back','Back','close')+
  '<h2 tabindex="-1" id="heading">'+title+'</h2></header>'
const safe=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function connectMetro(app:Player){
  const data=app.stage.metro
  if(!data)throw Error('Missing metro pack')
  if(data.stations.some(s=>eastStation(s.id))&&!eastAccess(data))throw Error('Unreviewed east access pack')
  if(data.stations.some(s=>s.id==='2000103')&&
     (data.experimental!=='tapiola-local-v1'&&!eastAccess(data)))throw Error('Tapiola is preview-only')
  return new MetroClient(app,data)
}

export class MetroClient {
  readonly entrances
  readonly points:Point[]
  private readonly defaultService:ReturnType<typeof metroService>
  private practiceService?:ReturnType<typeof metroEastCabPractice>
  readonly separateCabPractice:boolean
  resumeIssue?:ReturnType<typeof metroResumeIssue>
  // Each underground world holds its own dispatch and its immutable routing
  // service. The browser address and a planner repaint cannot change it.
  get service(){return this.world?.journey.service??this.defaultService}
  get inPublicCabPractice(){return this.separateCabPractice&&this.world?.journey.service.eastCabPractice===true}
  plannerService(mode:MetroStart['mode']){
    return this.separateCabPractice&&mode==='drive'?this.cabService():this.defaultService
  }
  private cabService(){return this.practiceService??=metroEastCabPractice(this.data)}
  world?:Underground
  private pickup?:Point
  private readonly hall=passageView()
  private path?:{point:Point;deck:0|1;route:ReturnType<typeof passage>}
  private preparing?:PassageWalk
  private preparingEntrance?:string
  private ready?:PassageWalk
  private refresh=0
  private buttons=''
  private eastApproach?:XYZ
  private eastLift?:EastLift
  private eastPrepare?:{walk:EastWalk;ready:boolean}
  private eastRoutes=()=>eastAccess(this.data)?.routes??[]
  private readonly sign=get('enter-metro')
  private readonly hud=get('underground')
  constructor(private readonly app:Player,readonly data:MetroData){
    const atlas=eastAccess(data)
    this.separateCabPractice=releasedEast(data)
    this.defaultService=!this.separateCabPractice&&legacyEastCabPreview(data)?this.cabService():metroService(data)
    const old=atlas?data.stations.filter(s=>!eastStation(s.id)):data.stations
    this.points=accessPoints(old)
    if(atlas)for(const route of atlas.routes){
      if(this.points.some(p=>p.entrance===route.id))continue
      const [x,y,z]=route.street
      this.points.push({station:route.station,entrance:route.id,label:route.door,x,y,z,bearing:route.outward,key:'12-0'})
    }
    app.pages.installMetro(this,app.pages.map.setMetro(data,this.points))
    this.entrances=createEntrances(old,app.settings.quality?'high':'light')
    app.stage.scene.add(this.entrances.group)
  }
  private mapLink(id:string){
    return this.app.pages.map.entrances().find(m=>m.entrance===id)
  }
  private exitName(id:string,label:string){
    return (this.mapLink(id)?.towards?'Via ':'Exit ')+label
  }
  surface(){
    const {app,sign}=this
    const {stage,game:g}=app
    this.entrances.update(stage.camera.position,stage.ctx.night)
    const p=g.walker
    const last=this.eastApproach
    const now=this.eastRoutes().length&&p&&app.playing&&g.walking&&!stage.lens.bird&&!stage.lens.free?[p.x,p.y,p.z] as XYZ:undefined
    this.eastApproach=now
    const entry=p&&app.playing&&g.walking&&!stage.lens.bird&&!stage.lens.free?
      this.points.find(q=>Math.abs(p.y-q.y)<((q.entrance==='n6901808975'||eastStation(q.station))?.18:2.1)&&Math.hypot(p.x-q.x,p.z-q.z)<4.5):undefined
    if(entry&&entry!==this.pickup){
      const station=this.data.stations.find(s=>s.id===entry.station)!
      const arrow=this.mapLink(entry.entrance)?.towards?' ↑ ':' '
      sign.textContent=station.fi+arrow+entry.label+(entry.entrance==='n6901808975'||eastStation(entry.station)?' · Walk into the entrance':' · Walk in or '+(app.settings.touch?'tap to skip':'press E to skip'))
    }
    sign.hidden=!entry||app.hidden
    this.pickup=entry
    if(!entry||!p){this.hall.clear();return}
    if(eastStation(entry.station)){
      this.hall.clear()
      if(last&&now&&g.pace>.1){
        // Default to the through/return side if this door actually serves
        // both sides. A one-sided door never creates a shortcut.
        const choices=this.eastRoutes().filter(r=>r.id===entry.entrance)
        const route=choices.find(r=>r.deck===1&&r.station==='1000111')??choices[0]
        if(route&&approachCrossed(route,last,now)){
          const shape=stage.city.east?.walker(route.station,route,stage.city.ground)
          if(shape&&shape.floor(now,p.x,p.z)!==undefined){
            const index=this.service.routes[route.deck].stations.findIndex(s=>s.id===route.station)
            if(index>=0)this.begin({mode:'walk',time:g.clock,direction:route.deck,index,entrance:route.id},p,route)
          }
        }
      }
      return
    }
    const i=this.data.stations.findIndex(s=>s.id===entry.station)
    const direction=i===this.data.stations.length-1?1:0
    if(Math.cos(p.bearing-entry.bearing)<0&&g.view==='walk')
      if(entry.entrance!=='n6901808975')this.hall.draw(stage.display,stage.camera,this.layout(entry,direction),!!app.settings.quality,g.clock,true,'street')
    if(g.pace<.1)return
    const dx=p.x-entry.x,dz=p.z-entry.z
    const forward=-(g.velocity.x*Math.sin(entry.bearing)-g.velocity.z*Math.cos(entry.bearing))
    const outward=dx*Math.sin(entry.bearing)-dz*Math.cos(entry.bearing)
    const lateral=dx*Math.cos(entry.bearing)+dz*Math.sin(entry.bearing)
    if(forward>.6*g.pace&&outward<=.11&&outward>-.5&&Math.abs(lateral)<.95&&Math.cos(p.bearing-entry.bearing)<-.4){
      this.begin({mode:'walk',time:g.clock,direction,index:direction?0:i,entrance:entry.entrance},p)
    }
  }
  private page(html:string,diagram?:Parameters<Player['pages']['metro']>[1]){
    const a=this.app
    a.input.clear()
    a.playing=false
    a.game.paused=true
    a.hud.refresh()
    this.hud.hidden=this.sign.hidden=true
    this.world?.silence()
    a.pages.metro(html,diagram)
  }
  eastStreetStart(id:string){
    const r=eastPortal(this.data,id)
    if(!r)return
    const [x,y,z]=r.outside
    return {x,y,z,bearing:r.outward+Math.PI}
  }
  save():MetroSave|null{
    return this.world?.journey.save()??null
  }
  private eastRestore(save:MetroSave){
    const snap=readEastCheckpoint(save.eastAccess),atlas=eastAccess(this.data)
    const route=snap&&eastPortal(this.data,snap.entrance,snap.deck)
    const p=save.person
    if(!snap||!atlas||snap.asset!==atlas.pack||!route||route.station!==save.station||
       snap.deck!==save.direction||save.mode!=='walk'||!!snap.liftAt!==!!route.lift||
       !fitsEastLeg(route,[p.x,p.y,p.z],snap.leg))return
    return {snap,route}
  }
  async prepareEastRestore(save:MetroSave){
    if(!this.eastRestore(save))return false
    const {x,z,bearing}=save.person
    // A cold title view streams the bridge, not the saved hall's apron.
    // Load the genuine city footing first; restore still checks the exact
    // level/floor and never substitutes the nearest walkable point.
    await this.app.stage.city.prepare({x,z,tx:Math.sin(bearing),tz:-Math.cos(bearing)})
    return true
  }
  restartPlan(save:MetroSave){
    if(!this.separateCabPractice)return
    const direction=save.direction,route=this.defaultService.routes[direction]
    const index=route.stations.findIndex(s=>s.id===save.station)
    if(index<0)return
    const kind=route.runs.find(r=>r.id===save.train?.runId)?.trip.line
    const choices=this.app.pages.finder.directions.flatMap(d=>d.metro?.id===direction?[d.metro]:[])
    const line=choices.find(l=>l.line===kind)??choices[0]
    if(!line)return
    const station=route.stations[index]
    return {line,index,time:save.time,name:station.fi}
  }
  restore(save:MetroSave,practice=false){
    this.resumeIssue=undefined
    if(practice&&!this.separateCabPractice)return false
    const service=practice?this.cabService():this.defaultService
    if(this.world&&(this.separateCabPractice||this.world.journey.service!==service))return false
    // Check the timetable/dispatch before creating or showing a world.
    if(this.separateCabPractice&&(this.resumeIssue=metroResumeIssue(save,service)))return false
    const a=this.app
    const east=save.eastAccess?this.eastRestore(save):undefined
    if(save.eastAccess&&!east)return false
    const fresh=!this.world
    this.rate=1
    const stage=a.stage
    a.input.clear()
    stage.sound.resetSpeech()
    stage.sound.menu()?.catch(()=>{})
    const ctx=stage.sound.context()??undefined
    if(ctx)a.score.attach(ctx)
    a.score.scene(false)
    this.world??=underground(this.data,service,a.settings,ctx,line=>{
      const c=get('speech-caption')
      c.textContent=line??''
      c.hidden=!line||!a.settings.captions
    },Math.floor(Math.random()*0x1000000),stage)
    const j=this.world.journey
    if(!j.restore(save,this.separateCabPractice)){if(fresh)this.end();return false}
    if(east){
      const {snap,route}=east
      const shape=this.world.east?.walker(route.station,route,stage.city.ground)
      const walk=shape&&EastWalk.restore(route,shape,snap,j.person)
      if(!walk){if(fresh)this.end();return false}
      j.eastWalk=walk
      if(walk.lift)this.eastLift=walk.lift
    }
    this.world.reset()
    this.resume(false)
    return true
  }
  launch(start:MetroStart){
    this.begin(start,undefined,undefined,this.separateCabPractice&&start.mode==='drive')
  }
  begin(start:MetroStart,walker?:{x:number;y:number;z:number;bearing:number;pitch:number},east?:AccessRoute,practice=false){
    if(practice&&(!this.separateCabPractice||start.mode!=='drive')||
       this.separateCabPractice&&start.mode==='drive'&&!practice){
      tell('Choose Drive from the main menu to start Metro Cab Practice.')
      return
    }
    const service=practice?this.cabService():this.defaultService
    if(this.world&&this.world.journey.service!==service){
      tell('Return to the main menu before changing Metro journeys.')
      return
    }
    const a=this.app
    if(!this.world)a.save()
    this.rate=1
    const stage=a.stage
    if(!walker)a.input.clear()
    stage.sound.resetSpeech()
    stage.sound.menu()?.catch(()=>{})
    const ctx=stage.sound.context()??undefined
    if(ctx)a.score.attach(ctx)
    a.score.scene(false)
    this.world??=underground(this.data,service,a.settings,ctx,line=>{
      const c=get('speech-caption')
      c.textContent=line??''
      c.hidden=!line||!a.settings.captions
    },Math.floor(Math.random()*0x1000000),stage)
    const j=this.world.journey
    j.start(start)
    if(walker&&east){
      const shape=this.world.east?.walker(east.station,east,stage.city.ground)
      if(!shape)throw Error('Missing reviewed east walk geometry')
      if(east.lift)this.eastLift??=siiliLiftMotion(siiliStudyLevels)
      Object.assign(j.person,walker)
      j.eastWalk=new EastWalk(east,true,shape,east.lift?this.eastLift:undefined)
      this.eastPrepare=undefined
    }else if(walker&&this.pickup){
      Object.assign(j.person,walker)
      this.passageAt(this.pickup,true)
    }
    this.world.reset()
    this.resume(!!walker)
  }
  private layout(point:Point,deck:0|1){
    if(this.path?.point===point&&this.path.deck===deck)return this.path.route
    const station=this.data.stations.find(s=>s.id===point.station)!
    const route=passage(station,point,deck)
    this.path={point,deck,route}
    return route
  }
  private passageAt(point:Point,inbound:boolean){
    const j=this.world!.journey
    const path=this.layout(point,j.direction)
    j.access=new PassageWalk(path,point.entrance,inbound,j.person)
    this.preparing=this.ready=inbound?j.access:undefined
    this.preparingEntrance=inbound?point.entrance:undefined
    this.refresh=0
  }
  private stepAccess(x:number,z:number){
    const j=this.world!.journey,p=j.person,walk=j.access
    if(j.eastWalk){
      this.stepEast(j.eastWalk)
      return
    }
    if(!walk){
      const gate=j.nearestExit()
      if(!gate||j.exitDistance()>1.1)return
      const [ex,,ez]=gate.landing
      if(Math.hypot(p.x-x,p.z-z)<.00001)return
      const point=this.points.find(e=>e.entrance===gate.id)!
      if(eastStation(point.station)){
        const route=eastPortal(this.data,point.entrance,j.direction)
        if(route&&Math.hypot(p.x-route.landing[0],p.z-route.landing[2])<.20)
          this.eastExit(route,x,z)
        return
      }
      const layout=this.layout(point,j.direction)
      const facing=layout.sample(layout.length).bearing+Math.PI
      const outward=(p.x-ex)*Math.sin(facing)-(p.z-ez)*Math.cos(facing)
      const cross=(p.x-ex)*Math.cos(facing)+(p.z-ez)*Math.sin(facing)
      const along=(p.x-x)*Math.sin(facing)-(p.z-z)*Math.cos(facing)
      if(Math.cos(p.bearing-facing)>.55&&along>0&&outward>=-.12&&outward<.5&&Math.abs(cross)<.95)
        this.passageAt(point,false)
      return
    }
    if(walk.reached==='platform'){
      j.access=undefined
      this.preparing=this.ready=undefined
      this.refresh=0
      return
    }
    const a=this.app,e=this.points.find(e=>e.entrance===walk.exitEntrance)!
    if((walk.s<28||walk.reached==='street')&&(this.preparing!==walk||this.preparingEntrance!==e.entrance)){
      this.preparing=walk
      this.preparingEntrance=e.entrance
      this.ready=undefined
      void a.stage.city.prepare(e).then(()=>{
        if(j.access===walk&&this.preparingEntrance===e.entrance&&walk.exitEntrance===e.entrance)this.ready=walk
      },()=>{
        if(j.access!==walk||this.preparingEntrance!==e.entrance||walk.exitEntrance!==e.entrance)return
        this.preparing=undefined
        tell('Waiting for the street to load.')
      })
    }
    if(walk.reached==='street'&&this.ready===walk&&this.preparingEntrance===e.entrance){
      const time=j.clock
      this.end(true)
      a.stage.emerge({mode:'walk',key:e.key,time,point:{...e,bearing:p.bearing,pitch:p.pitch}})
      a.play(true)
      a.save()
    }
  }
  private eastExit(route:AccessRoute,prevX?:number,prevZ?:number){
    const w=this.world!,j=w.journey,s=w.east?.walker(route.station,route,this.app.stage.city.ground)
    const p=j.person,leg=route.legs.at(-1)!
    const [x,,z]=leg.at(-2)!,[tx,,tz]=route.landing
    const ux=x-tx,uz=z-tz
    if(!s||Math.hypot(p.x-tx,p.z-tz)>.23||Math.abs(p.y-route.landing[1])>.10||
       prevX!==undefined&&prevZ!==undefined&&(p.x-prevX)*ux+(p.z-prevZ)*uz<=0)return false
    if(s.floor([p.x,p.y,p.z],p.x,p.z)===undefined)return false
    if(route.lift)this.eastLift??=siiliLiftMotion(siiliStudyLevels)
    // Keep this exact person and view. No teleport to a disconnected island.
    j.eastWalk=new EastWalk(route,false,s,route.lift?this.eastLift:undefined)
    this.eastPrepare=undefined;this.refresh=0
    return true
  }
  private stepEast(walk:EastWalk){
    const j=this.world!.journey,p=j.person,a=this.app
    if(walk.finished==='platform'){
      if(!j.move(p,0,0)){walk.finished=undefined;return}
      j.eastWalk=undefined;this.eastPrepare=undefined;this.refresh=0
      a.save()
    }else if(walk.finished==='street'){
      const point=this.points.find(e=>e.entrance===walk.route.id)!
      if(this.eastPrepare?.walk!==walk){
        const claim={walk,ready:false};this.eastPrepare=claim
        void a.stage.city.prepare(point).then(()=>{claim.ready=true},()=>{
          if(this.eastPrepare===claim)this.eastPrepare=undefined
        })
      }else if(this.eastPrepare.ready){
        const h=a.stage.city.ground.surface(p.x,p.z,p.y)
        if(h.blocked||(h.kind!=='metro-access'&&(walk.route.station!==HERTSI||h.kind==='water'||h.missing))||Math.abs(h.y-p.y)>.15){
          tell('The exact exit pavement is not loaded.')
          walk.finished=undefined
          return
        }
        const time=j.clock
        this.end(true)
        a.stage.emerge({mode:'walk',key:point.key,time,point:{x:p.x,y:h.y,z:p.z,bearing:p.bearing,pitch:p.pitch}})
        a.play(true);a.save()
      }
    }
  }
  private resume(keepWalking=false){
    const a=this.app
    get('menu').hidden=true
    get('wash').style.opacity='0'
    a.pages.hide()
    if(!keepWalking)a.input.clear()
    a.game.paused=true
    a.hidden=false
    a.playing=true
    a.last=0
    a.stage.sound.menu()?.catch(()=>{})
    this.refresh=0
    this.sign.hidden=true
    this.hud.innerHTML='<div class="metro-here"><strong class="line-no" id="metro-chip">M</strong><span class="next-stop"><small id="metro-route"></small><b id="metro-station" lang="fi"></b></span></div>'+
      '<div class="metro-tools"><time id="metro-clock"></time><button id="metro-rate" data-do="rate"></button>'+button('camera','Change view (C)','lens')+
      button('map','Line diagram (M)','map')+button('pause','Pause (Esc)','pause')+'</div>'+
      '<div class="metro-prompts"><div id="metro-hint"></div><nav id="metro-actions" aria-label="Journey controls"></nav></div>'
    this.buttons=''
    a.hud.refresh()
    get('hud').hidden=true
    get('world').focus({preventScroll:true})
    this.update()
  }
  pause(){
    const j=this.world?.journey
    if(!j)return
    this.app.save()
    const row=(id:string,label:string,glyph:Parameters<typeof icon>[0])=>button(id,label,glyph,'text')
    const buttons=row('back','Resume','play')+(this.inPublicCabPractice?'':row('ride','Plan a ride','drive'))+
      row('map','Line diagram','map')+row('settings','Settings','settings')+
      row('metro-help','Controls','key')+row('home','Return to main menu','alight')
    this.page(top(this.inPublicCabPractice?'Cab Practice paused':'Paused')+'<div class="scroll"><nav class="options">'+buttons+'</nav></div>')
    this.app.pages.page.querySelector<HTMLButtonElement>('.options button')?.focus({preventScroll:true})
  }
  back(){
    if(!this.world)return false
    const a=this.app
    if(a.pages.type!=='metro'||a.pages.page.querySelector('.metro-help'))this.pause()
    else this.resume()
    return true
  }
  end(keepWalking=false){
    if(keepWalking&&this.world)this.app.keepRegularCheckpoint(this.inPublicCabPractice)
    this.preparing=this.ready=undefined
    this.eastPrepare=undefined;this.eastApproach=undefined
    this.world?.dispose()
    this.world=undefined
    this.hall.clear()
    this.buttons=''
    this.hud.hidden=true
    this.hud.replaceChildren()
    const a=this.app
    a.playing=false
    a.hidden=false
    a.pages.hide()
    if(!keepWalking){a.input.clear();a.input.draw()}
    get('menu').inert=false
  }
  private role(){
    const j=this.world!.journey
    if(j.mode!=='ride')this.rate=1
    this.world!.reset()
    this.app.input.clear()
    this.app.save()
    this.update()
    if(j.arrived)tell(j.station.fi+' · End of the playable section')
  }
  action(name:string,b?:HTMLButtonElement){
    const a=this.app
    if(!this.world){
      if(name!=='transfer'&&name!=='enter-metro')return false
      const e=this.pickup
      if(!e||!a.playing||!a.game.walking||eastStation(e.station))return false
      const i=this.data.stations.findIndex(s=>s.id===e.station),d=i===this.data.stations.length-1?1:0
      if(e.entrance==='n6901808975'){
        const p=a.game.walker
        if(!p||Math.hypot(p.x-e.x,p.z-e.z)>.65||Math.abs(p.y-e.y)>.18)return false
        this.begin({mode:'walk',time:a.game.clock,direction:d,index:d?0:i,entrance:e.entrance},p)
      }else this.begin({mode:'walk',time:a.game.clock,direction:d,index:d?0:i,entrance:e.entrance})
      return true
    }
    const w=this.world,j=w.journey
    if(name==='back'||name==='escape'||name==='pause'){
      if(a.playing)this.pause()
      else this.back()
      return true
    }
    if(!a.playing){
      if(name==='home'){
        void a.start({mode:'menu'})
      }else if(name==='hall-exit'&&a.pages.page.querySelector('.hall-exits')){
        const point=this.points.find(e=>e.station===j.station.id&&e.entrance===b?.dataset.exit)
        if(point&&j.chooseHallExit(this.layout(point,j.direction),point.entrance)){
          this.preparing=this.ready=undefined
          this.resume()
        }
      }else if(name==='metro-exit'&&a.pages.page.querySelector('.metro-exits')){
        this.resume()
        this.exit(b?.dataset.exit)
      }else if(a.pages.type==='drive'||a.pages.type==='ride'||a.pages.type==='walk')return false
      else if(name==='ride'&&!this.inPublicCabPractice){
        const active=j.train?.run.trip.line
        const line=a.pages.finder.directions.find(d=>d.metro?.id===j.direction&&(!active||active===d.line))?.metro
        if(line)a.pages.planMetro(line,j.index(),j.clock)
      }else if(name==='map')this.diagram()
      else if(name==='metro-stop'&&b){
        const index=Number(b.dataset.index)
        const stop=j.route.stops[index]
        if(stop)this.locate({...j.route.pose(stop.s),index},true)
      }else if(name==='settings')a.pages.show('settings')
      else if(name==='metro-help')this.help()
      else if(a.pages.type==='settings')return false
      return true
    }
    if(j.eastWalk&&['east-lift','transfer','board','wait','doors','exits','reverse','take','metro-exit'].includes(name)){
      if(name==='reverse'){
        const walk=j.eastWalk,other=eastPortal(this.data,walk.route.id,walk.route.deck===0?1:0)
        if(other){
          const station=this.service.routes[other.deck].stations.find(s=>s.id===other.station)
          if(station&&walk.otherBank(other,j.person,true)){
            // Preserve the same player object, clock and gait in a common room.
            j.station=station;j.direction=other.deck
            a.save();this.refresh=0;this.update()
          }
        }
      }else if((name==='east-lift'||name==='transfer')&&j.eastWalk.useLift(j.person)){
        this.refresh=0
        this.update()
      }
      return true
    }
    if(j.access&&(name==='hall-choices'||name==='reverse')){
      this.hallChoices(j.access)
      return true
    }
    if(j.access&&(name==='tapiola-lift'||name==='transfer')&&j.access.route.lift){
      if(j.access.useLift()){this.refresh=0;this.update()}
      return true
    }
    if(j.access&&['transfer','board','wait','doors','exits','take'].includes(name)){
      if(name==='transfer'){
        const walk=j.access
        if(walk.inbound){
          const q=walk.route.sample(walk.route.length)
          Object.assign(j.person,{x:q.x,y:q.y,z:q.z,bearing:q.bearing,pitch:-.07})
          j.access=undefined
        }else walk.skipToStreet()
        this.refresh=0
      }
      return true
    }
    if(name==='camera'||name.startsWith('cam')){
      if(j.walking)tell('Drag to look around the station.')
      else w.choose(name==='cam0'?'cab':name==='cam1'?'saloon':name==='cam2'?'exterior':w.view==='cab'?'saloon':w.view==='saloon'?'exterior':'cab')
    }else if(name==='reset'){
      if(j.walking)j.person.pitch=-.07
      else w.choose(w.view)
    }else if(name==='wait'){
      if(!this.inPublicCabPractice&&j.wait())this.role()
    }else if(name==='reverse'){
      if(j.changePlatform())this.role()
    }else if(name==='transfer'||name==='board'){
      if(!this.inPublicCabPractice&&j.walking&&j.canBoard()){j.board();this.role()}
      else if(j.walking&&j.exitDistance()<=3)this.exit(j.nearestExit()?.id)
      else if(!j.walking&&j.alight())this.role()
      else tell(j.walking?'Move closer to an open door or exit.':'Wait for the doors to open.')
    }else if(name==='exits')this.exits()
    else if(name==='metro-exit')this.exit(b?.dataset.exit)
    else if(name==='doors'){
      if(!j.toggleDoors())tell('Stop at a platform to operate the doors.')
    }else if(name==='take'){
      if(this.separateCabPractice)tell('Metro Cab Practice is available from Drive in the main menu.')
      else if(j.takeOver())this.role()
      else tell(this.service.tapiola?'This private Metro preview uses the timetable. Manual driving is not enabled.':'Take the controls at a stop with the doors open.')
    }else if(name==='hud'){
      a.hidden=!a.hidden;a.input.draw()
    }else if(name==='map')this.diagram()
    else if(name==='rate'&&j.mode==='ride')this.rate=this.rate===1?2:this.rate===2?4:1
    this.update()
    return true
  }
  private rate=1
  private hallChoices(walk:PassageWalk){
    if(!walk.atExitChoice)return
    const j=this.world!.journey
    const buttons=this.points.filter(p=>p.station===j.station.id&&p.entrance!==walk.entrance&&
      walk.branch(this.layout(p,j.direction),p.entrance)).map(p=>{
        const street=this.mapLink(p.entrance)?.street??''
        return '<button data-do="hall-exit" data-exit="'+safe(p.entrance)+'">'+icon('walk')+
          '<span>'+safe(this.exitName(p.entrance,p.label))+'<small>'+safe(street)+'</small></span></button>'
      }).join('')
    if(!buttons)return
    this.page(top('Change exit')+'<div class="scroll"><p>Current exit: '+safe(walk.route.label)+
      '. Choose a different exit and walk towards the street. Turn around if you’re facing the platform.</p><nav class="options metro-exits hall-exits">'+buttons+'</nav></div>')
    this.app.pages.page.querySelector<HTMLButtonElement>('.hall-exits button')?.focus({preventScroll:true})
  }
  private exits(){
    const j=this.world!.journey,e=j.nearestExit()
    if(!j.walking||!e||j.exitDistance()>3)return
    const choices=this.points.filter(p=>p.station===j.station.id&&j.station.entrances.some(entry=>
      p.entrance===entry.id&&(!eastStation(p.station)||!!eastPortal(this.data,p.entrance,j.direction))&&Math.hypot(entry.landing[0]-e.landing[0],entry.landing[2]-e.landing[2])<.1))
    const buttons=choices.map(p=>{
      const twin=choices.find(q=>q!==p&&q.label===p.label)
      const side=twin?(p.z<twin.z?' north':' south'):''
      const street=this.mapLink(p.entrance)?.street??''
      return '<button data-do="metro-exit" data-exit="'+safe(p.entrance)+'">'+icon('walk')+
        '<span>'+safe(this.exitName(p.entrance,p.label))+side+'<small>'+safe(street)+'</small></span></button>'
    }).join('')
    this.page(top('Street exits')+'<div class="scroll"><nav class="options metro-exits">'+buttons+'</nav></div>')
  }
  private exit(id?:string){
    const j=this.world!.journey
    const e=this.points.find(e=>e.entrance===id&&e.station===j.station.id)
    if(!j.walking||!e)return
    if(j.exitDistance()>3)return tell('Follow the exit signs to street level.')
    if(eastStation(e.station)){
      const route=eastPortal(this.data,e.entrance,j.direction)
      if(!route||!this.eastExit(route))tell('Walk to the signed doorway on this platform.')
      return
    }
    if(e.entrance==='n6901808975'){
      if(j.exitDistance()>.33)return tell('Walk to the escalator marked Helmakuja.')
      this.passageAt(e,false)
      return
    }
    const time=j.clock
    void this.app.start({mode:'walk',key:e.key,point:e,time})
  }
  private help(){
    const stations=this.service.stations
    let transfer=''
    const eastern=!!eastAccess(this.data)
    if(eastern){
      transfer=' At Itäkeskus, A and B share a hall with signs to both platforms. C serves westbound; D serves eastbound.'
    }else if(stations.at(-1)?.platforms){
      transfer=' At Kalasatama, choose Change platforms or press T for the return train.'
    }else if(stations.some(s=>s.platforms)){
      transfer=' At Kalasatama, choose Other platform or press R to cross by the concourse. Then press T to wait for a train.'
    }
    const driving=this.inPublicCabPractice?
      'Space operates the doors. Hold W / Up for power, S / Down to brake, or F for emergency brake. Cab Practice ends at the passenger platform. No depot movements.':
      this.separateCabPractice?'Ride along follows the timetable. To drive, choose Metro Cab Practice from Drive in the main menu.':
      this.service.tapiola?' This private preview uses the timetable. Manual driving is not enabled.':
      ' Press Q at an open door to take the controls. Space opens or closes the doors. Hold W / Up for power, S / Down to brake into platforms manually, F for emergency brake. Automatic protection keeps a gap to the train ahead and stops at the end of the playable section.'+(this.service.eastCabPractice?' Cab practice ends on the passenger platform. To head the other way, step off and plan the other direction. No reversing or depot duty.':'')
    const walking=eastern?'Walk through the signed doorway. In Siilitie B, E calls the lift or rides it when you are inside. R can change the boarding side in Itäkeskus’s shared A/B hall.':
      'Keep right to ride. When Change exit appears inside a shared hall, press R or tap it to choose another way out. Use E for a quick transfer.'
    const boarding=this.inPublicCabPractice?' Follow the exit signs, or return to the main menu to plan a scheduled ride.':' Use E to board at an open door. T waits for the next train on your side of the platform.'
    this.page(top('Metro controls')+'<div class="scroll metro-help"><h3>On the platform</h3><p>Walk with WASD or the joystick. Look around by dragging. '+walking+boarding+'</p><h3>On the train</h3><p>Press C or 1–3 to change views, H to toggle the HUD, M for the line diagram.'+driving+'</p><h3>At the last stop</h3><p>Follow the exit signs to street level or wait for a train back.'+transfer+'</p></div>')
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
  private diagram(){
    const j=this.world!.journey,f=j.train
    const line=f?.run.trip.line??j.next()?.trip.line??'M1'
    const key=line+'-'+j.direction
    const {x,z,bearing}=j.person
    const player=f?j.route.pose(f.s):{x,z,tx:Math.sin(bearing),tz:-Math.cos(bearing)}
    const current=f?.stop??f?.next??j.index()
    const stops=j.route.stations.map((station,i)=>{
      const time=f?'<time>'+clock(j.clock+j.seconds(f,i))+'</time>':''
      const state=i===current?' aria-current="step"':''
      return '<button data-do="metro-stop" data-index="'+i+'" aria-pressed="false"'+state+'><span><strong lang="fi">'+safe(station.fi)+
        '</strong><small lang="sv">'+safe(station.sv)+'</small></span>'+time+'</button>'
    }).join('')
    const to=j.route.stations.at(-1)!
    this.page(top(line+' → '+safe(to.fi))+'<div class="scroll metro-schedule">'+stops+
      '</div><footer><button class="confirm" data-do="back">Resume'+icon('play')+'</button></footer>',{key,player})
    this.app.pages.page.querySelector('[aria-current=step]')?.scrollIntoView({block:'nearest'})
  }
  private update(){
    if(!this.world||!this.app.playing)return
    const a=this.app,j=this.world.journey,f=j.train
    const {touch}=a.settings
    const btn=(name:string,text:string,key:string)=>action(name,text,touch?'':key)
    const here=f?.stop,stop=here??f?.next??0
    const available=f&&here!==undefined&&f.doors>.94
    const station=f?j.route.stations[stop]??j.station:j.station
    const line=f?.run.trip.line??'M'
    const distance=f?Math.max(0,Math.round((j.route.stops[stop]?.s??f.s)-f.s)):0
    const speed=f?Math.round(f.speed*3.6):0
    const to=f?.run.trip.fi
    this.hud.hidden=a.hidden
    this.hud.dataset.mode=j.mode
    this.hud.classList.toggle('touch',touch)
    this.hud.classList.toggle('contrast',a.settings.contrast)
    this.hud.querySelector<HTMLButtonElement>('[data-do=camera]')!.hidden=j.walking
    a.input.draw()
    document.body.dataset.mode=j.mode
    write('metro-chip',line)
    write('metro-station',station.fi)
    write('metro-route',!f?station.sv:here===undefined?'Next · '+distance+' m':(to??'')+' · '+clock(j.clock+j.seconds(f,stop)))
    write('metro-clock',clock(j.clock))
    const rate=get('metro-rate')
    rate.hidden=j.mode!=='ride'
    if(j.mode==='ride'){
      write('metro-rate',this.rate+'×')
      rate.title='Playback speed · '+this.rate+'× (X)'
      rate.setAttribute('aria-label',rate.title)
      rate.classList.toggle('fast',this.rate>1)
    }
    let hint='',buttons=''
    if(j.eastWalk){
      const walk=j.eastWalk
      const end=walk.inbound?'Platform':this.exitName(walk.route.id,walk.route.door)
      write('metro-route',end)
      const cue=walk.prompt(j.person)
      if(cue)buttons=btn('east-lift',cue,'E')
      const other=eastPortal(this.data,walk.route.id,walk.route.deck===0?1:0)
      if(other&&walk.otherBank(other,j.person))buttons+=btn('reverse',other.deck===0?'Eastbound platform':'Westbound platform','R')
      hint=walk.finished==='street'?'Loading street':walk.lift?.state().phase==='moving'?'Lift moving':'Follow the signs'
    }else if(j.access){
      const walk=j.access
      const end=walk.inbound?'Platform':this.exitName(walk.exitEntrance,walk.exitLabel)
      write('metro-route',end+' · '+Math.ceil(walk.remaining)+' m')
      if(walk.atExitChoice)buttons=btn('hall-choices','Change exit','R')
      if(walk.route.lift){
        if(walk.liftPrompt)buttons=btn('tapiola-lift',walk.liftPrompt,'E')
        else hint=walk.liftGoing?'Lift moving':walk.inbound?'To ticket hall and platform':'To Helmakuja'
      }else buttons+=btn('transfer','Skip walk','E')
    }else if(!f&&this.inPublicCabPractice){
      if(j.exitDistance()<=3)buttons=btn('exits','Street exits','')
      hint='Cab Practice · Follow the exit signs or return to the main menu'
    }else if(!f){
      const dir=j.nearerTrack(),next=j.next(dir)??(eastStation(station.id)?undefined:j.next(dir?0:1))
      if(j.canBoard())buttons=btn('transfer','Board train','E')
      else if(j.exitDistance()<=3)buttons=btn('exits','Street exits','')
      if(next){
        if(!j.canBoard())buttons+=btn('wait',station.platforms&&!j.next(dir)?'Change platforms':'Wait for train','T')
        if(station.platforms&&!eastStation(station.id)&&j.next(dir)&&j.next(dir?0:1)&&j.exitDistance()>3)buttons+=btn('reverse','Other platform','R')
        hint=next.trip.line+' · '+next.trip.fi+' · '+clock(next.depart)
      }
    }else{
      if(j.mode==='drive'){
        const limit=Math.round(j.route.limit(f.s)*3.6)
        const wait=Math.ceil(j.seconds(f,stop))
        const last=here===j.route.stops.length-1
        const destination=station.id==='2000103'&&f.run.trip.tapiolaCall==='drop-off only'?'Service ends here':'End of playable line'
        const guidance=here===undefined||f.doors>0?'':last?this.service.eastCabPractice?destination+' · Open doors to step off':'End of section':wait>0?`Depart in ${wait} s`:''
        // Minimal HUD matching the trams: cab instruments carry speed/status; show compact readout only outside cab.
        hint=this.world.view==='cab'?(a.settings.hints?guidance:''):`${speed} / ${limit} km/h`+(guidance?' · '+guidance:'')
        if(here!==undefined)buttons+=btn('doors',f.doors>.5?'Close doors':'Open doors','Space')
      }else{
        if(!this.separateCabPractice&&!this.service.tapiola&&available&&stop<j.route.stops.length-1)buttons+=btn('take','Drive','Q')
        hint=''
      }
      if(available)buttons+=btn('transfer','Step off','E')
    }
    write('metro-hint',this.inPublicCabPractice&&f?
      'Cab Practice · no depot movements'+(hint?' · '+hint:''):
      hint||(((this.service.tapiolaCabPractice||this.service.eastCabPractice)&&j.mode==='drive')?'Cab practice · no depot movements':''))
    if(this.buttons!==buttons){
      get('metro-actions').innerHTML=buttons
      this.buttons=buttons
    }
  }
  frame(now:number,dt:number){
    const w=this.world
    if(!w)return
    const a=this.app
    if(a.playing){
      const {x,z}=w.journey.person
      const mode=w.journey.mode
      w.journey.advance(dt*(mode==='ride'?this.rate:1),a.input.sample(dt))
      if(mode==='walk'&&w.journey.walking)this.stepAccess(x,z)
      if(!this.world)return
      if(w.journey.mode!==mode)this.role()
      if(now>=this.refresh){this.update();this.refresh=now+100}
    }
    if(a.playing||a.stale){
      const j=w.journey,display=a.stage.display
      w.render(display,dt,!a.playing)
      if(j.eastWalk||eastStation(j.station.id))this.hall.clear()
      else if(j.access){
        const walk=j.access
        if(walk.route.lift)this.hall.clear()
        else this.hall.draw(display,w.camera,walk.route,!!a.settings.quality,j.clock,walk.s<8||walk.route.length-walk.s<=9)
      }else if(j.walking&&j.exitDistance()<4.5){
        const door=j.nearestExit()!
        const point=this.points.find(e=>e.entrance===door.id)!
        if(point.entrance==='n6901808975')this.hall.clear()
        else this.hall.draw(display,w.camera,this.layout(point,j.direction),!!a.settings.quality,j.clock,true,'platform')
      }else this.hall.clear()
    }
  }
  dispose(){
    this.world?.dispose()
    this.hall.dispose()
    this.entrances.dispose()
  }
}
