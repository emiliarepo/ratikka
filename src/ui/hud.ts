import {button,badge,requireNode as get,write,present} from './art.js'
import type {DriverShift,Wait} from '../travel/driver-shift.js'
import {shiftStatus,waits} from './shift-page.js'
import {troubleOrder,troublePrompt} from './trouble.js'
import type {Session} from '../travel/session.js'
import {surfaceTrip,metroTrip,type Trip} from './guidance.js'
import {surfacePrompt,metroPrompt,type DoorDuty,type Prompt} from './prompt.js'

interface Host {
  readonly metro?:import('../scene/metro-world.js').Underground
  /** A public lift within reach of the pavement. */
  streetPrompt?():Prompt|null
  readonly shift?:DriverShift|null
  /** The clock after skipping the wait at this stop, when there is one worth skipping. */
  readonly shiftSkip?:number|null
  /** Tickets. An urgent prompt replaces the usual one, and null hides both. */
  readonly tickets?:{prompt():{urgent:boolean;prompt:Prompt|null}|undefined}
  stage:{winter?:{prompt():{urgent:boolean;prompt:Prompt|null}|undefined},game:Session,lens:{free:unknown,bird:unknown},display:{info:{render:{drawCalls:number}}}}
  settings:{touch:boolean,contrast:boolean,fps:boolean}
  input:{draw():void,keyFor(action:Prompt['action'],device?:'current'|'keyboard'):string|undefined,readonly axes:{power:number}}
  playing:boolean
  hidden:boolean
}

// Prefer compound boundaries on narrow phones. A wbr leaves the exact HSL
// string intact for screen readers, copying and station matching.
function writeStop(name:string){
  const node=get('stop-title')
  if(node.textContent===name)return
  const part=name.match(/^(.{4,}?)(tori|katu|puisto|kallio|saaret|saari|portti|laakso|vuori|kulma|niemi|ranta|tie|lahti|sillan|linja|aukio)$/iu)
  if(part)node.replaceChildren(part[1],document.createElement('wbr'),part[2])
  else node.textContent=name
}

export class HUD{
  readonly node=get('hud')
  private readonly g:Session
  private readonly progress:HTMLElement
  private readonly prompt:HTMLElement
  private readonly key:HTMLElement
  private shown=''
  private readonly duty:DoorDuty={served:false,departing:false}
  private readonly times:number[]=[]
  private sum=0
  timer=0

  constructor(private readonly app:Host){
    this.g=app.stage.game
    this.node.innerHTML=`<div id="journey-sign">
      <div id="hud-station"><div id="stop-line">${badge}
        <div class="next-stop"><small id="stop-tag"></small><b id="stop-title" lang="fi"></b></div>
        <div id="to-next"><i id="stop-progress"></i></div></div></div>
      <section id="scorecard" aria-label="Line end scorecard" hidden>
        <b id="card-grade"></b><dl id="card-stats"></dl>
      </section><div id="shift" role="status" hidden></div></div>
      <div id="hud-tools"><button type="button" id="rate" data-do="rate"></button>${button('camera','Change view (C)','lens')}${button('trip','Map (M)','map')}${button('pause','Pause (Esc)','pause')}</div>
      <div id="gauge"><span id="drive-dir">D</span><b id="speed">0</b><span id="unit">km/h</span><span id="limit"></span>
        <div id="effort"><i id="brake"></i><i id="power"></i></div></div>
      <div id="context" aria-live="polite"><button type="button" id="prompt" hidden><kbd id="prompt-key" aria-hidden="true"></kbd><span><span id="prompt-label"></span><small id="prompt-detail"></small></span></button></div>
      <i id="aim" hidden></i><div id="performance"></div>`
    this.progress=get('stop-progress')
    this.prompt=get('prompt')
    this.key=get('prompt-key')
  }

  refresh(){
    const a=this.app
    this.node.hidden=!!(!a.playing||a.hidden||a.stage.lens.free||a.stage.lens.bird)
    this.node.classList.toggle('touch',a.settings.touch)
    this.node.classList.toggle('contrast',a.settings.contrast)
    this.timer=0
    a.input.draw()
    this.update(0)
  }

  private performance(dt:number){
    if(!(dt>0&&this.app.settings.fps))return
    const times=this.times
    times.push(dt*1000)
    if(times.length>300)times.shift()
    this.sum+=dt
    if(this.sum<.46)return
    this.sum=0
    const sorted=times.slice().sort((a,b)=>a-b)
    const p=(f:number)=>sorted[Math.floor((sorted.length-1)*f)].toFixed(1)
    const fps=Math.round(times.length*1000/times.reduce((t,v)=>t+v,0))
    write('performance',`${fps} fps · p95 ${p(.95)} · p99 ${p(.99)} ms · ${this.app.stage.display.info.render.drawCalls} draws`)
  }

  private scorecard(card:Trip['card']){
    const node=get('scorecard')
    present(node,!!card)
    if(!card)return
    node.dataset.grade=card.grade
    write('card-grade',card.grade)
    get('card-stats').innerHTML=[['Stops',card.stopsServed+'/'+card.totalStops],['Hard brakes',String(card.hardBrakes)],
      ['Overspeed',card.overspeedSeconds+' s']].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
  }

  /** The action on the prompt now. */
  offered?:Prompt['action']
  /** Every mode offers its action through this one button. */
  private offer(next:Prompt|null){
    const touch=this.app.settings.touch
    // On touch the doors have their own button beside the pedals.
    const p=touch&&next?.action==='doors'?null:next
    const key=p?this.app.input.keyFor(p.action):undefined
    const show=!!p&&(touch||!!key)
    const id=show?p.action+p.label+(p.detail??'')+key+touch:''
    if(id===this.shown)return
    this.shown=id
    this.offered=show?p.action:undefined
    present(this.prompt,show)
    if(!show)return
    this.prompt.dataset.do=p.action
    this.key.textContent=touch?'':key??''
    this.key.hidden=touch
    const shortcut=this.app.input.keyFor(p.action,'keyboard')
    if(shortcut)this.prompt.setAttribute('aria-keyshortcuts',shortcut)
    else this.prompt.removeAttribute('aria-keyshortcuts')
    write('prompt-label',p.label)
    write('prompt-detail',p.detail??'')
  }

  private waitsSince=0
  /** Why the tram stands. A stop of a second or two needs no explanation. */
  private explain(wait:Wait|undefined){
    const {clock,train}=this.g
    if(!wait||Math.abs(train.speed)>.05||clock<this.waitsSince)this.waitsSince=clock
    return wait&&clock-this.waitsSince>=3?waits[wait]:''
  }

  update(dt:number){
    if(this.node.hidden)return
    this.performance(dt)
    this.timer-=dt
    if(this.timer>0)return
    this.timer=.048
    const g=this.g,s=this.app.settings
    const w=this.app.metro,m=w?.journey
    const mode=m?.mode??g.mode,view=w?.view??g.view,walk=mode==='walk',drive=mode==='drive'
    const standing=m?!!m.rider:g.standing
    if(this.node.dataset.mode!==mode)this.node.dataset.mode=mode
    if(this.node.dataset.view!==view)this.node.dataset.view=view
    this.node.classList.toggle('standing',standing)
    this.node.classList.toggle('cycling',!!g.bicycle)
    this.node.classList.toggle('metro',!!m)
    present(get('performance'),s.fps)

    const trouble=!m&&drive?this.app.shift?.trouble:undefined,closed=trouble?.closed
    const trip=walk?null:m?metroTrip(m):surfaceTrip(g,closed&&closed.leg===this.app.shift?.trip?closed.stop:undefined)
    const duty=this.duty
    if(!trip?.here)duty.served=duty.departing=false
    else{
      if(trip.doorOpen||trip.locking)duty.served=true
      if(!trip.doorOpen)duty.departing=false
      else if(drive&&this.app.input.axes.power>.1)duty.departing=true
    }
    const work=drive&&!m?g.work:undefined
    const ticket=g.hire?.active?undefined:this.app.tickets?.prompt()??(m?undefined:this.app.stage.winter?.prompt())
    if(work)this.offer({action:'transfer',label:work.done?'End shift':(work.on?'Switch off ':'Switch on ')+work.name})
    else if(g.errand?.report)this.offer({action:'transfer',label:'Finish errand'})
    else this.offer(ticket?.urgent?ticket.prompt:(trouble&&troublePrompt(trouble,g.train.s,Math.abs(g.train.speed)))??(m?metroPrompt(m,duty):surfacePrompt(g,duty,walk?this.app.streetPrompt?.():null,this.app.shiftSkip!=null))??ticket?.prompt??null)
    present(get('aim'),standing&&!m?.crossing)

    // Cab and saloon displays already show the trip. Only outside cameras need it.
    const outside=!!trip&&!['cab','saloon','aisle'].includes(view)
    present(get('hud-station'),outside&&!!trip.name)
    present(get('gauge'),!!work||outside&&drive)
    const shift=this.app.shift
    this.scorecard(shift||work?null:trip?.card??null)
    const wait=m?m.drivenCar()?.held?'traffic':undefined:g.waiting
    const status=work?work.status:g.errand?g.errand.status:shift&&drive&&!shift.done?shiftStatus(shift,m?.clock??g.clock,wait,trouble&&troubleOrder(trouble,g.train.s)):
      !outside&&trip?.last?'Last stop':m?'':this.explain(wait)
    present(get('shift'),!!status)
    if(status)write('shift',status)
    const rate=m?.rate??g.rate,button=get('rate')
    present(button,mode==='ride'&&(s.touch||rate>1))
    write('rate',rate+'×')
    button.title=`Ride speed · ${rate}× (X)`
    button.setAttribute('aria-label',button.title)
    const doors=document.getElementById('touch-doors')
    if(doors instanceof HTMLButtonElement&&trip){
      present(doors,!work&&trip.here)
      doors.disabled=trip.locking&&!trouble?.jammed
      doors.setAttribute('aria-label',trouble?.jammed?'Open doors':trip.doorLabel)
      doors.setAttribute('aria-pressed',String(trip.doorOpen))
    }
    if(!outside)return
    write('hud-route',(work?g.route.line:trip.line)??'')
    write('stop-tag',work?'Night work':trip.warning||trip.status)
    writeStop(work?'Nihti':trip.name??'')
    this.node.classList.toggle('alert',!!trip.warning)
    this.progress.style.transform='scaleX('+(work?work.covered/work.marks.length:trip.progress)+')'
    if(!drive)return
    const t=g.train
    this.node.classList.toggle('fast',trip.over)
    write('speed',trip.speed)
    write('limit',trip.limit)
    write('drive-dir',trip.gear)
    get('power').style.transform='scaleX('+(m?.handle.power??t.traction)+')'
    get('brake').style.transform='scaleX('+(m?.handle.brake??t.brake)+')'
  }
}
