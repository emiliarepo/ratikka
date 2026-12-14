import {button,icon,badge,el,write,present} from './art.js'
import {clock,kmh,clamp} from '../core/route.js'

const gOrParked=g=>g.parked?.number??g.number
const metres=d=>d<999.5?Math.round(d)+' m':(d/1000).toFixed(1)+' km'
const labels={
  transfer:['E','Step out','alight'],board:['E','Board','board'],wait:['T','Wait for tram','clock'],
  doors:['Space','Doors','door'],
  rate:['X','1×','forward'],return:['','Return trip','swap']
}
const action=key=>{
  const [cap,name,sign]=labels[key]
  return `<button id="hot-${key}" data-do="${key}">${icon(sign)}${cap?'<kbd>'+cap+'</kbd>':''}<span id="label-${key}">${name}</span></button>`
}
const ring=(id,r,angle)=>`<circle id="${id}" r="${r}" cx="57" cy="57" pathLength="100" stroke-dasharray="75 100" transform="rotate(${angle} 57 57)" />`

export class HUD{
  constructor(app){
    this.app=app
    this.g=app.stage.game
    this.node=el('hud')
    this.node.innerHTML=`<div id="hud-station">
      <div id="stop-line">${badge}<div class="next-stop"><small id="stop-tag"></small><b id="stop-title"></b></div></div>
      <div id="to-next"><span></span></div></div>
      <div id="hud-tools"><time id="clock"></time>${button('camera','Change view (C)','lens')}${button('map','City map (M)','map')}${button('pause','Pause (Esc)','pause')}</div>
      <span id="cab-limit" aria-label="Speed limit"></span>
      <div id="gauge">
        <svg viewBox="0 0 114 114" aria-hidden="true">${ring('recess',49,135)}${ring('velocity',49,135)}</svg>
        <div id="limit"></div><b id="speed">0</b><span id="unit">km/h</span><strong id="drive-dir">D</strong>
        <div id="effort"><i id="brake"></i><i id="power"></i></div></div>
      <div id="context"><div id="tip"></div><nav id="hot">${Object.keys(labels).map(action).join('')}</nav></div>
      <i id="aim" hidden></i><div id="performance"></div>`
    this.timer=this.counter=this.sum=0
    this.times=[]
  }
  refresh(){
    const a=this.app,g=this.g
    const hide=!a.playing||a.hidden||a.stage.lens.free||a.stage.lens.bird
    this.node.hidden=!!hide
    this.node.dataset.mode=g.mode
    this.node.classList.toggle('touch',a.settings.touch)
    this.node.classList.toggle('contrast',a.settings.contrast)
    this.timer=0
    a.input.draw()
    this.update(0)
  }
  performance(dt){
    if(!(dt>0&&this.app.settings.fps))return
    const times=this.times
    times.push(dt*1000)
    if(times.length>300)times.shift()
    this.sum+=dt
    if(this.sum<.46)return
    this.sum=0
    const sorted=times.slice().sort((a,b)=>a-b)
    const p=f=>sorted[Math.floor((sorted.length-1)*f)].toFixed(1)
    const info=this.app.stage.display.info.render
    const fps=Math.round(times.length*1000/times.reduce((t,v)=>t+v,0))
    write('performance',`${fps} fps · p95 ${p(.95)} · p99 ${p(.99)} ms · ${info.calls} draws`)
  }
  update(dt){
    if(this.node.hidden)return
    const g=this.g,s=this.app.settings,t=g.train,drive=g.mode==='drive',ride=g.mode==='ride',walk=g.walking
    present(el('performance'),s.fps)
    this.performance(dt)
    this.timer-=dt
    if(this.timer>0)return
    this.timer=.048
    const at=g.stop,near=walk?g.nearby(57):null,board=near&&g.boardable()
    const speed=Math.abs(t.speed),rest=speed<.1,open=t.doors>.78
    const next=at!==-1&&rest?at:g.next
    const st=near?near.stop:!walk?g.route.stops[next]:null
    const bridge=walk?null:g.route.bridgeAt(t.s)
    const distance=walk?near?.distance:Math.abs(st.s-t.s)
    const stopId=st?.code??''
    const here=walk?distance<6:at>=0&&rest
    let tag='',name='',tip=''
    if(st){
      name=st.name
      tag=here?stopId+' · '+(walk?this.app.stage.routes[near.key].destination:'At stop'):
        (walk?'Platform':'Next')+' · '+metres(distance)
    }
    present(el('hud-station'),!!st)
    write('stop-tag',tag)
    write('stop-title',name)
    if(st){
      const prev=g.route.stops[next-(t.direction??1)]
      const amount=walk?0:here?1:prev?clamp(1-distance/Math.max(1,Math.abs(st.s-prev.s)),0,1):0
      el('to-next').firstElementChild.style.transform='scaleX('+amount+')'
    }
    write('hud-route',near?g.routes[near.key].line:g.route.line)
    write('clock',clock(g.clock))
    const speedKmh=kmh(speed)
    const cab=g.view==='cab'
    this.node.dataset.view=g.view
    present(el('gauge'),!walk&&!cab&&!(s.touch&&g.standing))
    if(!walk){
      const limit=g.pose.limit
      const excess=speedKmh>limit+.5
      el('gauge').classList.toggle('fast',excess)
      write('speed',Math.round(speedKmh))
      write('limit',limit)
      if(cab&&s.touch)write('cab-limit',limit)
      el('velocity').style.strokeDasharray=(Math.min(80,speedKmh)*.9375)+' 100'
      el('power').style.transform='scaleX('+(t.traction||0)+')'
      el('brake').style.transform='scaleX('+(t.brake||0)+')'
      write('drive-dir',drive?t.direction<0?'R':t.open||t.doors>.01?'P':'D':g.rate+'×')
    }
    if(drive){
      const closing=!t.open&&t.doors>0
      write('label-doors',closing?'Closing…':t.open?'Close doors':'Open doors')
      el('hot-doors').disabled=closing
      if(t.emergency)tip='Emergency brake'
      else if(t.open)tip=t.doorSide>0?'Doors open on the right':'Doors open on the left'
      else if(closing||t.interlock>0)tip='Wait for the doors to lock'
      else if(g.atEnd)tip=s.touch?'Ready for the return trip':'R · Start the return trip'
      else if(rest&&t.direction<0)tip=g.stock==='valmet'?'Reverse shunt selected':'Rear cab · reverse selected'
      else if(rest&&this.app.hintUntil>performance.now())tip=s.touch?'Hold power to depart':'Hold W for power · S to brake'
      else if(speedKmh>g.pose.limit+.5)tip='Slow down · '+g.pose.limit+' km/h'
      else if(at!==-1&&speed<2.1)tip='Stop here for '+g.route.stops[at].name
      else if(distance<speed*speed/2.34+speed*1.35+6&&speed>1)tip='Brake for '+st.name
      else if(bridge)tip=bridge.name
    }else if(ride){
      write('label-rate',g.rate+'×')
      if(g.atEnd)tip='End of the line'
      else if(rest&&open&&t.until>0)tip='Departure in '+Math.ceil(t.until)+' s'
      else if(bridge)tip=bridge.name
    }else if(board)tip=board.parked?'Your tram · '+gOrParked(g):g.routes[board.key].line+' · '+g.routes[board.key].destination
    else if(near?.distance<11){
      const arr=this.app.stage.table.nextAt(near.stop.code,g.clock,1,near.key)[0]
      if(arr)tip='Next · '+arr.line+' '+arr.destination+' · '+clock(arr.departure)
    }
    if(walk&&!board)tip=this.app.input.mouse.tip(s.touch)||tip
    const action=g.interaction()
    present(el('aim'),g.standing)
    const sit=Number.isInteger(action)
    el('aim').classList.toggle('ready',sit||action==='take')
    write('label-transfer',sit?'Sit · '+(action+1):action==='stand'?'Stand up':action==='take'?'Drive':'Step out')
    if(g.standing&&!sit&&action!=='take')tip=this.app.input.mouse.tip(s.touch)||tip
    present(el('tip'),!!tip&&s.hints)
    if(tip)write('tip',tip)
    const show={
      doors:drive&&(at!==-1&&rest||t.doors>0),
      transfer:action!==null,board:!!board,wait:walk&&!board&&near?.distance<11,
      rate:ride,return:!walk&&g.atEnd
    }
    for(const [key,b] of Object.entries(show))present(el('hot-'+key),!!b)
    present(el('hot'),Object.values(show).some(Boolean))
  }
}
