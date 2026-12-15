import {clock} from '../core/route.js'
import {button,icon,requireNode as get,write} from '../ui/art.js'
import {tell} from '../ui/title.js'
import {fnTime} from '../ui/pages.js'
import type {MetroData} from './data.js'
import {createEntrances,accessPoints} from './entrances/index.js'
import {underground,type Underground} from './world.js'
import {metroService} from './service.js'
import type {Player} from '../main.js'
import type {MetroStart,DirectionId,MetroRole} from './journey.js'

type Point=ReturnType<typeof accessPoints>[number]
const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
const names={drive:'Drive',ride:'Ride',walk:'Explore'}
const action=(a:string,label:string,key='')=>'<button data-do="'+a+'">'+label+(key?'<kbd>'+key+'</kbd>':'')+'</button>'
const top=(title:string)=>'<header><div class="over">Helsinki Metro · M300</div>'+button('back','Back','close')+
  '<h2 tabindex="-1" id="heading">'+title+'</h2></header>'
const select=(id:string,label:string,rows:readonly string[],index:number)=>
  '<label class="choose"><span>'+label+'</span><div class="drop"><select id="'+id+'" aria-label="'+label+'">'+
  rows.map((name,i)=>'<option value="'+i+'"'+(i===index?' selected':'')+'>'+safe(name)+'</option>').join('')+
  '</select>'+icon('down')+'</div></label>'
const safe=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const dirs=[0,1] as const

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
  private day=0
  private hour='12:00'
  private origin=0
  private direction:DirectionId=0
  private choice:MetroRole='ride'
  private planning=false
  private previousMenu=false
  private refresh=0
  private buttons=''
  private readonly sign=get('enter-metro')
  private readonly hud=get('underground')
  constructor(private readonly app:Player,readonly data:MetroData){
    this.service=metroService(data)
    this.points=accessPoints(data.stations)
    app.pages.map.setMetro(data,this.points)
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
  private page(html:string){
    const a=this.app
    a.input.clear()
    a.playing=false
    a.game.paused=true
    a.hud.refresh()
    this.hud.hidden=this.sign.hidden=true
    this.world?.silence()
    a.pages.metro(html)
  }
  plan(){
    const a=this.app
    this.previousMenu=a.game.mode==='menu'
    if(!this.world&&a.game.mode!=='menu'){
      a.save()
      this.day=Math.floor(a.game.clock/86400)%7
      this.hour=clock(a.game.clock)
      const p=a.game.pose
      const distances=this.points.map(e=>({e,d:Math.hypot(e.x-p.x,e.z-p.z)})).sort((u,v)=>u.d-v.d)
      this.origin=this.data.stations.findIndex(s=>s.id===distances[0].e.station)
    }
    this.planning=true
    get('menu').inert=true
    this.planner()
  }
  private planner(focus?:string){
    const stations=this.data.stations
    const last=stations.length-1
    if(this.origin===last)this.direction=1
    if(this.origin===0)this.direction=0
    const dir=this.direction,i=dir?last-this.origin:this.origin
    const time=this.time(),route=this.service.routes[dir]
    const slot=route.next(i,time)
    const trip=slot.trip
    const chooser=select('metro-from','Board at',stations.map(s=>s.fi),this.origin)
    const day=select('metro-day','Day',days,this.day)
    const hour=fnTime('metro-time',time,false)
    const line=stations.map((s,k)=>'<button data-do="metro-stop" data-index="'+k+'" aria-pressed="'+(k===this.origin)+'"><i></i>'+
      '<span>'+safe(s.fi)+'<small>'+safe(s.sv)+'</small></span></button>').join('')
    const edge=route.stations[last]
    const controls=dirs.map(d=>'<button data-do="metro-dir" data-index="'+d+'" aria-pressed="'+(d===dir)+'" '+
      ((d===0?this.origin===last:this.origin===0)?'disabled':'')+'>'+safe(stations[d?0:last].fi)+'</button>').join('')
    const roles=(['ride','drive','walk'] as const).map(mode=>'<button data-do="metro-mode" data-mode="'+mode+
      '" aria-pressed="'+(this.choice===mode)+'">'+icon(mode)+names[mode]+'</button>').join('')
    const next=days[Math.floor(slot.depart/86400)%7]
    const train='<div class="metro-train"><strong>'+trip.line+'</strong><span>'+safe(trip.fi)+'<small>'+safe(trip.sv)+'</small></span><b>'+
      (next===days[this.day]?'':next.slice(0,3)+' ')+clock(slot.depart)+'</b></div>'
    const detail=this.choice==='walk'?'Start on the platform. Follow the signs to street level, or wait for the next train.':
      'This section ends at '+safe(edge.fi)+'. The train shows its full destination.'
    const name=this.choice==='walk'?'Explore the station':this.choice==='drive'?'Take the controls':'Board the train'
    this.page(top('Metro')+'<div class="scroll metro-plan"><div class="metro-strip">'+roles+'</div><div class="metro-line">'+line+'</div>'+
      chooser+'<div class="split">'+day+hour+'</div><div class="metro-towards">Travel towards</div><div class="metro-strip">'+controls+'</div>'+
      train+'<p class="explain">'+detail+'</p></div><footer><button class="confirm" data-do="metro-go">'+name+icon('arrow')+'</button></footer>')
    const input=get('metro-time',HTMLInputElement)
    input.onchange=()=>{
      if(!input.checkValidity()){
        input.value=this.hour
        tell('Use 24-hour time, such as 17:30.')
        return
      }
      this.hour=input.value;this.planner('metro-time')
    }
    const start=get('metro-from',HTMLSelectElement)
    start.onchange=()=>{this.origin=start.selectedIndex;this.planner('metro-from')}
    const weekday=get('metro-day',HTMLSelectElement)
    weekday.onchange=()=>{this.day=weekday.selectedIndex;this.planner('metro-day')}
    if(focus)get(focus).focus({preventScroll:true})
  }
  private time(){
    const [h,m]=this.hour.split(':').map(Number)
    return this.day*86400+h*3600+m*60
  }
  private begin(start:MetroStart){
    const a=this.app
    if(!this.world)a.save()
    this.planning=false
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
    this.hud.innerHTML='<div class="metro-here"><strong id="metro-chip">M</strong><span><small id="metro-route"></small><b id="metro-station"></b></span></div>'+
      '<div class="metro-tools"><time id="metro-clock"></time>'+button('camera','Change view (C)','lens')+
      button('map','Line diagram (M)','map')+button('pause','Pause (Esc)','pause')+'</div>'+
      '<div class="metro-prompts"><div id="metro-hint"></div><div class="metro-actions" id="metro-actions"></div></div>'
    this.buttons=''
    a.hud.refresh()
    get('hud').hidden=true
    get('world').focus({preventScroll:true})
    this.update()
  }
  pause(){
    const j=this.world?.journey
    if(!j)return
    this.planning=false
    const row=(id:string,label:string)=>action(id,label)
    const buttons=row('back','Resume')+row('metro','Plan a metro trip')+row('settings','Settings')+
      row('metro-help','Metro controls')+row('home','Return to main menu')
    this.page(top('Paused')+'<div class="scroll"><nav class="options metro-options">'+buttons+'</nav></div>')
    this.app.pages.page.querySelector('button[data-do="back"]:not(.tool)')?.setAttribute('autofocus','')
  }
  back(){
    const a=this.app
    if(this.world){
      if(this.planning||a.pages.type==='settings'||a.pages.page.querySelector('.metro-help'))this.pause()
      else this.resume()
      return true
    }
    if(!this.planning)return false
    this.planning=false
    a.pages.hide()
    get('menu').inert=false
    if(this.previousMenu){
      a.game.paused=a.motionPaused
      get('menu').querySelector<HTMLButtonElement>('[data-do="metro"]')?.focus()
    }else a.open('pause')
    return true
  }
  private end(){
    this.world?.dispose()
    this.world=undefined
    this.planning=false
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
    if(name==='metro'){
      this.plan()
      return true
    }
    if(this.planning){
      if(name==='metro-dir'){
        this.direction=b?.dataset.index==='1'?1:0
        this.planner()
      }else if(name==='metro-stop'){
        this.origin=Number(b?.dataset.index)
        this.planner()
      }else if(name==='metro-mode'){
        const mode=b?.dataset.mode
        if(mode==='drive'||mode==='walk'||mode==='ride')this.choice=mode
        this.planner()
      }else if(name==='metro-go'){
        const d=this.direction
        this.begin({time:this.time(),mode:this.choice,direction:d,index:d?this.data.stations.length-this.origin-1:this.origin})
      }else if(name==='back'||name==='escape')this.back()
      return true
    }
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
    }else if(name==='metro-exit')this.exit(b?.dataset.exit)
    else if(name==='doors'){
      if(!j.toggleDoors())tell('Stop at a platform to operate the doors.')
    }else if(name==='take'){
      if(j.takeOver())this.role()
      else tell('Take the controls at a stop with the doors open.')
    }else if(name==='hud'){
      a.hidden=!a.hidden;a.input.draw()
    }else if(name==='map')this.diagram()
    else if(name==='rate')this.rate=this.rate===1?2:this.rate===2?4:1
    this.update()
    return true
  }
  private rate=1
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
  private diagram(){
    const j=this.world!.journey
    const stops=j.route.stations.map((s,i)=>'<p class="'+(s===j.station?'metro-current':'')+'"><strong>'+safe(s.fi)+'</strong><br>'+safe(s.sv)+
      (j.train?' · '+clock(j.clock+j.seconds(j.train,i)):'')+'</p>').join('')
    this.page(top('Metro line')+'<div class="scroll metro-schedule">'+stops+'</div><footer>'+action('back','Resume')+'</footer>')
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
    a.input.draw()
    document.body.dataset.mode=j.mode
    write('metro-chip',line)
    write('metro-station',station.fi)
    write('metro-route',!f?station.sv:here===undefined?'Next · '+distance+' m':(to??'')+' · '+clock(j.clock+j.seconds(f,stop)))
    write('metro-clock',clock(j.clock))
    let hint='',buttons=''
    if(!f){
      const dir=j.nearerTrack(),next=j.next(dir)??j.next(dir?0:1)
      if(j.canBoard())buttons=btn('transfer','Board train','E')
      else if(j.exitDistance()<=3){
        const near=j.nearestExit()
        const entries=j.station.entrances.filter(e=>near&&Math.hypot(e.landing[0]-near.landing[0],e.landing[2]-near.landing[2])<.1)
        const exits=entries.map(e=>{
          const label=entries.some(q=>q!==e&&q.label===e.label)
            ?e.label+(e.z===Math.min(...entries.map(q=>q.z))?' north':' south'):e.label
          return '<button data-do="metro-exit" data-exit="'+e.id+'">Exit '+safe(label)+(e===near&&!touch?'<kbd>E</kbd>':'')+'</button>'
        }).join('')
        buttons='<div class="metro-exits" role="group" aria-label="Street exits">'+exits+'</div>'
      }
      if(next){
        buttons+=btn('wait',station.platforms&&!j.next(dir)?'Change platforms':'Wait for train','T')
        if(station.platforms&&j.next(dir)&&j.next(dir?0:1))buttons+=btn('reverse','Other platform','R')
        hint=next.trip.line+' · '+next.trip.fi+' · '+clock(next.depart)
      }
    }else{
      if(j.mode==='drive'){
        const limit=Math.round(j.route.limit(f.s)*3.6)
        const wait=Math.ceil(j.seconds(f,stop))
        const guidance=here===undefined?'Limit '+limit+' km/h':f.doors>0?'Doors open':here===j.route.stops.length-1?'End of section':wait>0?'Depart in '+wait+' s':'Ready'
        hint=speed+' km/h · '+guidance
        if(here!==undefined)buttons+=btn('doors',f.doors>.5?'Close doors':'Open doors','Space')
      }else{
        if(available&&stop<j.route.stops.length-1)buttons+=btn('take','Drive','Q')
        hint=to??''
      }
      if(available)buttons+=btn('transfer','Step off','E')
      buttons+=btn('rate',this.rate+'×','X')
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
