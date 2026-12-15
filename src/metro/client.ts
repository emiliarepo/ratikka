import {clock} from '../core/route.js'
import {button,icon,requireNode as get,write} from '../ui/art.js'
import {tell} from '../ui/title.js'
import type {MetroData} from './data.js'
import {createEntrances,accessPoints} from './entrances/index.js'
import {underground,type Underground} from './world.js'
import {metroService} from './service.js'
import type {Player} from '../main.js'
import type {MetroStart} from './journey.js'

type Point=ReturnType<typeof accessPoints>[number]
const action=(a:string,label:string,key='')=>'<button data-do="'+a+'">'+label+(key?'<kbd>'+key+'</kbd>':'')+'</button>'
const top=(title:string)=>'<header><div class="over">Helsinki Metro · M300</div>'+button('back','Back','close')+
  '<h2 tabindex="-1" id="heading">'+title+'</h2></header>'
const safe=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
export function connectMetro(app:Player){
  if(!app.stage.metro)throw Error('Missing metro pack')
  return new MetroClient(app,app.stage.metro)
}

export class MetroClient {
  readonly entrances
  readonly points
  readonly service
  world?:Underground
  private pickup?:Point
  private refresh=0
  private buttons=''
  private readonly sign=get('enter-metro')
  private readonly hud=get('underground')
  constructor(private readonly app:Player,readonly data:MetroData){
    this.service=metroService(data)
    this.points=accessPoints(data.stations)
    app.pages.installMetro(this,app.pages.map.setMetro(data,this.points))
    this.entrances=createEntrances(data.stations,app.settings.quality?'high':'light')
    app.stage.scene.add(this.entrances.group)
  }
  surface(){
    const {app,sign}=this
    const {stage,game:g}=app
    this.entrances.update(stage.camera.position,stage.ctx.night)
    const p=g.walker
    const entry=p&&app.playing&&g.walking&&!stage.lens.bird&&!stage.lens.free?
      this.points.find(q=>Math.abs(p.y-q.y)<2.1&&Math.hypot(p.x-q.x,p.z-q.z)<4.5):undefined
    if(entry&&entry!==this.pickup){
      const station=this.data.stations.find(s=>s.id===entry.station)!
      sign.textContent='Enter '+station.fi+' · '+entry.label+(app.settings.touch?'':'  (E)')
    }
    sign.hidden=!entry||app.hidden
    this.pickup=entry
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
  begin(start:MetroStart){
    const a=this.app
    if(!this.world)a.save()
    this.rate=1
    const stage=a.stage
    a.input.clear()
    stage.sound.resetSpeech()
    stage.sound.menu()?.catch(()=>{})
    const ctx=stage.sound.context()??undefined
    if(ctx)a.score.attach(ctx)
    a.score.scene(false)
    this.world??=underground(this.data,this.service,a.settings,ctx,line=>{
      const c=get('speech-caption')
      c.textContent=line??''
      c.hidden=!line||!a.settings.captions
    },Math.floor(Math.random()*0x1000000),stage)
    this.world.journey.start(start)
    this.world.reset()
    this.resume()
  }
  private resume(){
    const a=this.app
    get('menu').hidden=true
    get('wash').style.opacity='0'
    a.pages.hide();a.input.clear()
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
    const row=(id:string,label:string,glyph:Parameters<typeof icon>[0])=>button(id,label,glyph,'text')
    const buttons=row('back','Resume','play')+row('ride','Plan a ride','drive')+
      row('map','Line diagram','map')+row('settings','Settings','settings')+
      row('metro-help','Controls','key')+row('home','Return to main menu','alight')
    this.page(top('Paused')+'<div class="scroll"><nav class="options">'+buttons+'</nav></div>')
    this.app.pages.page.querySelector<HTMLButtonElement>('.options button')?.focus({preventScroll:true})
  }
  back(){
    if(!this.world)return false
    const a=this.app
    if(a.pages.type!=='metro'||a.pages.page.querySelector('.metro-help'))this.pause()
    else this.resume()
    return true
  }
  end(){
    this.world?.dispose()
    this.world=undefined
    this.buttons=''
    this.hud.hidden=true
    this.hud.replaceChildren()
    const a=this.app
    a.playing=false
    a.hidden=false
    a.pages.hide()
    a.input.clear()
    a.input.draw()
    get('menu').inert=false
  }
  private role(){
    const j=this.world!.journey
    this.world!.reset()
    this.app.input.clear()
    this.update()
    if(j.arrived)tell(j.station.fi+' · End of the playable section')
  }
  action(name:string,b?:HTMLButtonElement){
    const a=this.app
    if(!this.world){
      if(name!=='transfer'&&name!=='enter-metro')return false
      const e=this.pickup
      if(!e||!a.playing||!a.game.walking)return false
      const i=this.data.stations.findIndex(s=>s.id===e.station),d=i===this.data.stations.length-1?1:0
      this.begin({mode:'walk',time:a.game.clock,direction:d,index:d?0:i,entrance:e.entrance})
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
        this.end()
        void a.start({mode:'menu'})
      }else if(name==='metro-exit'&&a.pages.page.querySelector('.metro-exits')){
        this.resume()
        this.exit(b?.dataset.exit)
      }else if(a.pages.type==='drive'||a.pages.type==='ride'||a.pages.type==='walk')return false
      else if(name==='ride'){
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
    if(name==='camera'||name.startsWith('cam')){
      if(j.walking)tell('Drag to look around the station.')
      else w.choose(name==='cam0'?'cab':name==='cam1'?'saloon':name==='cam2'?'exterior':w.view==='cab'?'saloon':w.view==='saloon'?'exterior':'cab')
    }else if(name==='reset'){
      if(j.walking)j.person.pitch=-.07
      else w.choose(w.view)
    }else if(name==='wait'){
      if(j.wait())this.role()
    }else if(name==='reverse'){
      if(j.changePlatform())this.role()
    }else if(name==='transfer'||name==='board'){
      if(j.walking&&j.canBoard()){j.board();this.role()}
      else if(j.walking&&j.exitDistance()<=3)this.exit(j.nearestExit()?.id)
      else if(!j.walking&&j.alight())this.role()
      else tell(j.walking?'Move closer to an open door or exit.':'Wait for the doors to open.')
    }else if(name==='exits')this.exits()
    else if(name==='metro-exit')this.exit(b?.dataset.exit)
    else if(name==='doors'){
      if(!j.toggleDoors())tell('Stop at a platform to operate the doors.')
    }else if(name==='take'){
      if(j.takeOver())this.role()
      else tell('Take the controls at a stop with the doors open.')
    }else if(name==='hud'){
      a.hidden=!a.hidden;a.input.draw()
    }else if(name==='map')this.diagram()
    else if(name==='rate'&&!j.walking)this.rate=this.rate===1?2:this.rate===2?4:1
    this.update()
    return true
  }
  private rate=1
  private exits(){
    const j=this.world!.journey,e=j.nearestExit()
    if(!j.walking||!e||j.exitDistance()>3)return
    const choices=this.points.filter(p=>p.station===j.station.id&&j.station.entrances.some(entry=>
      p.entrance===entry.id&&Math.hypot(entry.landing[0]-e.landing[0],entry.landing[2]-e.landing[2])<.1))
    const links=this.app.pages.map.entrances()
    const buttons=choices.map(p=>{
      const twin=choices.find(q=>q!==p&&q.label===p.label)
      const side=twin?(p.z<twin.z?' north':' south'):''
      const street=links.find(m=>m.entrance===p.entrance)?.street??''
      return '<button data-do="metro-exit" data-exit="'+p.entrance+'">'+icon('walk')+
        '<span>Exit '+safe(p.label)+side+'<small>'+safe(street)+'</small></span></button>'
    }).join('')
    this.page(top('Street exits')+'<div class="scroll"><nav class="options metro-exits">'+buttons+'</nav></div>')
  }
  private exit(id?:string){
    const j=this.world!.journey
    const e=this.points.find(e=>e.entrance===id&&e.station===j.station.id)
    if(!j.walking||!e)return
    if(j.exitDistance()>3)return tell('Follow the exit signs to street level.')
    const time=j.clock
    this.end()
    void this.app.start({mode:'walk',key:e.key,point:e,time})
  }
  private help(){
    const stations=this.service.stations
    let transfer=''
    if(stations.at(-1)?.platforms){
      transfer=' At Kalasatama, choose Change platforms or press T for the return train.'
    }else if(stations.some(s=>s.platforms)){
      transfer=' At Kalasatama, choose Other platform or press R to cross by the concourse. Then press T to wait for a train.'
    }
    this.page(top('Metro controls')+'<div class="scroll metro-help"><h3>On the platform</h3><p>Walk with WASD or the joystick. Look around by dragging. At an open door or exit, press E. T waits for the next train on your side of the platform.</p><h3>On the train</h3><p>Press C to change views. Press Q at an open door to take the controls. Space opens or closes the doors. Hold W for power, S for brake, F for an emergency stop. Automatic braking protects the end of each run.</p><h3>At the last stop</h3><p>Follow the exit signs to street level or wait for a train back.'+transfer+'</p></div>')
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
    rate.hidden=j.walking
    if(!j.walking){
      write('metro-rate',this.rate+'×')
      rate.title='Playback speed · '+this.rate+'× (X)'
      rate.setAttribute('aria-label',rate.title)
      rate.classList.toggle('fast',this.rate>1)
    }
    let hint='',buttons=''
    if(!f){
      const dir=j.nearerTrack(),next=j.next(dir)??j.next(dir?0:1)
      if(j.canBoard())buttons=btn('transfer','Board train','E')
      else if(j.exitDistance()<=3)buttons=btn('exits','Street exits','')
      if(next){
        if(!j.canBoard())buttons+=btn('wait',station.platforms&&!j.next(dir)?'Change platforms':'Wait for train','T')
        if(station.platforms&&j.next(dir)&&j.next(dir?0:1)&&j.exitDistance()>3)buttons+=btn('reverse','Other platform','R')
        hint=next.trip.line+' · '+next.trip.fi+' · '+clock(next.depart)
      }
    }else{
      if(j.mode==='drive'){
        const limit=Math.round(j.route.limit(f.s)*3.6)
        const wait=Math.ceil(j.seconds(f,stop))
        const guidance=here===undefined?'Limit '+limit+' km/h':f.doors>0?'Doors open':here===j.route.stops.length-1?'End of section':wait>0?'Depart in '+wait+' s':'Ready'
        hint=this.world.view==='cab'?(here===undefined?'':guidance):speed+' km/h · '+guidance
        if(here!==undefined)buttons+=btn('doors',f.doors>.5?'Close doors':'Open doors','Space')
      }else{
        if(available&&stop<j.route.stops.length-1)buttons+=btn('take','Drive','Q')
        hint=to??''
      }
      if(available)buttons+=btn('transfer','Step off','E')
    }
    write('metro-hint',hint)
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
      const mode=w.journey.mode
      w.journey.advance(dt*(mode==='walk'?1:this.rate),a.input.sample(dt))
      if(w.journey.mode!==mode)this.role()
      if(now>=this.refresh){this.update();this.refresh=now+100}
    }
    if(a.playing||a.stale)w.render(a.stage.display,dt,!a.playing)
  }
  dispose(){
    this.world?.dispose()
    this.entrances.dispose()
  }
}
