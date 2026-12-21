import {button,icon,badge,requireNode as get,write,present,type IconName} from './art.js'
import {clock} from '../core/route.js'
import type {Session} from '../core/session.js'
import {journey,metroGuidance} from './guidance.js'

interface Host {
  readonly metro?:import('../metro/world.js').Underground
  readonly streetLift?:import('../metro/access/walk-surface.js').StationCue
  stage:{game:Session,lens:{free:unknown,bird:unknown},display:{info:{render:{calls:number}}}}
  settings:{hints:boolean,touch:boolean,contrast:boolean,fps:boolean}
  input:{draw():void,mouse:{readonly locked:boolean,tip(touch:boolean):string}}
  playing:boolean
  hidden:boolean
  hintUntil?:number
}

const choices=[
  ['doors','Space','Open doors','door'],['return','R','Return trip','swap'],
  ['take','Q','Drive','drive'],['board','E','Board','board'],['wait','T','Wait for tram','clock'],
  ['transfer','E','Step out','alight'],['lift-alternate','L','Other floor','alight'],['rate','X','1×','forward']
] as const satisfies readonly (readonly [string,string,string,IconName])[]
type Choice=typeof choices[number][0]

function control([key,cap,name,sign]:typeof choices[number]){
  const pointer=key==='board'?'<i id="to-door" aria-hidden="true"><i></i></i>':''
  return `<button type="button" id="hot-${key}" data-do="${key}">
    ${cap?'<kbd>'+cap+'</kbd>':''}${icon(sign)}${pointer}<span id="label-${key}">${name}</span></button>`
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
  private readonly compass:HTMLElement
  private readonly buttons:ReadonlyArray<readonly [Choice,HTMLButtonElement]>
  private readonly times:number[]=[]
  private sum=0
  timer=0

  constructor(private readonly app:Host){
    this.g=app.stage.game
    this.node.innerHTML=`<div id="journey-sign">
      <div id="hud-station"><div id="stop-line">${badge}
        <div class="next-stop"><small id="stop-tag"></small><b id="stop-title" lang="fi"></b></div>
        <span id="cab-limit" aria-label="Speed limit in kilometres per hour"></span>
        <div id="to-next"><i id="stop-progress"></i></div></div></div>
      <section id="scorecard" aria-label="Line end scorecard" hidden>
        <div class="card-head"><b id="card-grade"></b><div><small>End of line</small><strong id="card-title"></strong></div></div>
        <dl id="card-stats"></dl>
        <button type="button" id="card-next" data-do="return"><span id="card-how"></span><b id="card-to"></b></button>
      </section>
      <div id="context"><div id="tip"></div><nav id="hot" aria-label="Journey controls">${choices.map(control).join('')}</nav></div>
      </div>
      <div id="hud-tools"><time id="clock"></time>${button('camera','Change view (C)','lens')}${button('map','City map (M)','map')}${button('pause','Pause (Esc)','pause')}</div>
      <div id="gauge"><span id="drive-dir">D</span><b id="speed">0</b><span id="unit">km/h</span><span id="limit"></span>
        <div id="effort"><i id="brake"></i><i id="power"></i></div></div>
      <i id="aim" hidden></i><div id="performance"></div>`
    this.progress=get('stop-progress')
    this.compass=get('to-door')
    this.buttons=choices.map(([key])=>[key,get('hot-'+key,HTMLButtonElement)] as const)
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
    write('performance',`${fps} fps · p95 ${p(.95)} · p99 ${p(.99)} ms · ${this.app.stage.display.info.render.calls} draws`)
  }

  private scorecard(j:ReturnType<typeof journey>|ReturnType<typeof metroGuidance>){
    const {card,onward:next}=j,node=get('scorecard')
    present(node,!!card&&j.terminal)
    if(!card||!j.terminal)return
    node.dataset.grade=card.grade
    write('card-grade',card.grade)
    write('card-title',card.summaryLine)
    get('card-stats').innerHTML=[['Stops',card.stopsServed+'/'+card.totalStops],['Hard brakes',String(card.hardBrakes)],
      ['Overspeed',card.overspeedSeconds+' s'],['Wheel slip',card.slipSeconds+' s']].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
    const button=get('card-next',HTMLButtonElement)
    button.hidden=!next
    if(next){
      write('card-how',next.how)
      write('card-to',next.line+' · '+next.destination)
    }
  }

  update(dt:number){
    if(this.node.hidden)return
    this.performance(dt)
    this.timer-=dt
    if(this.timer>0)return
    this.timer=.048
    const g=this.g,s=this.app.settings,t=g.train
    const w=this.app.metro?.shared?this.app.metro:undefined,m=w?.journey
    const j=m?metroGuidance(m):journey(g,this.app.streetLift)
    const mode=m?.mode??g.mode,rateValue=m?.rate??g.rate
    const view=w?.view==='platform'?'walk':w?.view??g.view
    const standing=m?!!m.rider:g.standing
    const {drive,ride,walk,here,doors,terminal,action,warning,boarding}=j
    if(this.node.dataset.mode!==mode)this.node.dataset.mode=mode
    if(this.node.dataset.view!==view)this.node.dataset.view=view
    this.node.classList.toggle('standing',standing)
    this.node.classList.toggle('metro',!!m)
    present(get('performance'),s.fps)
    present(get('hud-station'),!!j.name)
    write('hud-route',j.line)
    write('clock',clock(m?.clock??g.clock))
    write('stop-tag',warning||j.status)
    writeStop(j.name??'')
    this.node.classList.toggle('alert',!!warning)
    this.node.classList.toggle('stopped',here)
    this.progress.style.transform='scaleX('+j.progress+')'

    const cab=view==='cab'
    present(get('gauge'),drive&&!cab&&!m?.changingEnds)
    present(get('cab-limit'),drive&&s.touch&&cab)
    if(drive){
      this.node.classList.toggle('fast',j.over)
      write('speed',j.speed)
      write('cab-limit',j.limit)
      write('limit',j.limit)
      write('drive-dir',m?m.doorOpen||m.train?.doors?'P':'D':t.direction===-1?'R':t.open||t.doors>.01?'P':'D')
      get('power').style.transform='scaleX('+(m?.handle.power??t.traction)+')'
      get('brake').style.transform='scaleX('+(m?.handle.brake??t.brake)+')'
    }
    const lift='lift' in j?j.lift:j.railLift
    const show:Record<Choice,boolean>={
      doors,'lift-alternate':!!lift?.alternate,take:'take' in j&&j.take,transfer:action!==null,board:!!j.board,wait:walk&&!j.board&&j.nearby,rate:ride,return:terminal&&!j.card
    }
    write('label-doors',j.doorLabel)
    write('label-transfer',j.transfer)
    get('hot-transfer').dataset.do='lift' in j&&lift?'station-lift':'transfer'
    if(lift?.alternate)write('label-lift-alternate',lift.alternate.label)
    const railway='near' in j&&j.near&&g.routes[j.near.key].vehicle==='sm5'
    write('label-wait',m||railway?'Wait for train':'Wait for tram')
    write('label-return',m?m.canChangeCab?'Leave cab':'Turn back':'Return trip')
    write('label-rate',rateValue+'×')
    write('label-board',boarding?'Board · '+boarding.distance:'Board')
    if(boarding)this.compass.style.transform='rotate('+boarding.angle+'deg)'
    present(this.compass,!!boarding)
    const rate=get('hot-rate')
    rate.title=`Playback speed · ${rateValue}× (X)`
    rate.setAttribute('aria-label',rate.title)
    const aimed=typeof action==='number'||action==='take'
    present(get('aim'),standing)
    get('aim').classList.toggle('ready',aimed)
    this.scorecard(j)
    let visible=false
    for(const [key,b] of this.buttons){
      present(b,show[key])
      if(key==='doors')b.disabled=j.locking
      if(show[key])visible=true
    }
    const mouse=this.app.input.mouse
    let tip=mouse.locked?mouse.tip(s.touch)||j.detail:j.detail
    if((walk&&!j.nearby&&!j.board||standing&&!aimed&&action===null)&&!tip){
      tip=this.app.input.mouse.tip(s.touch)
    }else if(drive&&!visible&&!warning&&j.speed===0&&(this.app.hintUntil??0)>performance.now()){
      tip=s.touch?'Hold power to depart':'W for power · S to brake'
    }
    const offer=!!tip&&s.hints&&!lift
    if(offer)write('tip',tip)
    present(get('tip'),offer)
    present(get('hot'),visible)
    present(get('context'),offer||visible)
  }
}
