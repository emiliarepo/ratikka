import {clamp} from '../core/route.js'

export function gestures(canvas,view,changed,pick,fit){
  const down=new Map(),reduce=matchMedia('(prefers-reduced-motion: reduce)')
  let start,dragged,vx=0,vy=0,last,frame,wheelTimer
  function stop(){
    cancelAnimationFrame(frame);clearTimeout(wheelTimer)
    down.clear();canvas.style.cursor='grab'
    vx=vy=0
  }
  function move(dx,dy){
    view.x-=dx/view.k;view.z-=dy/view.k
  }
  function zoom(factor,u=view.w/2,v=view.h/2){
    const old=view.k
    view.k=clamp(old*factor,Math.min(.03,(view.w-56)/21000),4.5)
    move((u-view.w/2)*(1-view.k/old),(v-view.h/2)*(1-view.k/old))
  }
  function position(e){
    const r=canvas.getBoundingClientRect()
    return [e.clientX-r.left,e.clientY-r.top]
  }
  function pair(){
    const [[a,b],[x,y]=[a,b]]=[...down.values()]
    return [(x+a)/2,(y+b)/2,Math.hypot(x-a,y-b)]
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0||down.size>=2)return
    e.preventDefault()
    if(!down.size){
      stop();start=position(e);dragged=false;last=e.timeStamp
      if(e.pointerType==='mouse')canvas.focus({preventScroll:true})
    }else dragged=true
    canvas.setPointerCapture(e.pointerId)
    down.set(e.pointerId,position(e));canvas.style.cursor='grabbing'
  }
  canvas.onpointermove=e=>{
    if(!down.has(e.pointerId))return
    const [a,b,d]=pair()
    down.set(e.pointerId,position(e))
    const [x,y,len]=pair(),dt=Math.max(6,e.timeStamp-last)
    if(!dragged&&Math.hypot(x-start[0],y-start[1])<5)return
    const dx=x-(dragged?a:start[0]),dy=y-(dragged?b:start[1])
    dragged=true
    if(d>2&&len>2)zoom(len/d,a,b)
    move(dx,dy)
    vx=d?0:.5*vx+.5*dx/dt;vy=d?0:.5*vy+.5*dy/dt
    last=e.timeStamp;changed(true)
  }
  canvas.onpointerup=e=>{
    if(!down.delete(e.pointerId)||down.size)return
    canvas.style.cursor='grab'
    if(!dragged){pick(...position(e));return}
    if(e.timeStamp-last>65||reduce.matches){changed();return}
    let t=performance.now()
    function glide(now){
      const dt=clamp(now-t,1,60),decay=Math.exp(-dt/130)
      t=now
      move(vx*130*(1-decay),vy*130*(1-decay))
      vx*=decay;vy*=decay
      const running=Math.hypot(vx,vy)>.025
      changed(running)
      if(running)frame=requestAnimationFrame(glide)
    }
    frame=requestAnimationFrame(glide)
  }
  canvas.onpointercancel=()=>{stop();changed()}
  canvas.onwheel=e=>{
    e.preventDefault()
    if(down.size)return
    stop()
    const amount=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?view.h:1)
    zoom(Math.exp(clamp(-amount*(e.ctrlKey?.009:.002),-.8,.8)),...position(e))
    changed(true);wheelTimer=setTimeout(()=>changed(),120)
  }
  canvas.onkeydown=e=>{
    const dir={ArrowUp:[0,70],ArrowDown:[0,-70],ArrowLeft:[70,0],ArrowRight:[-70,0]}[e.key]
    if(dir)move(...dir)
    else if(e.key==='+'||e.key==='=')zoom(1.6)
    else if(e.key==='-')zoom(1/1.6)
    else if(e.key==='Home')fit()
    else return
    e.preventDefault();e.stopPropagation();changed()
  }
  return {stop,step(f){stop();zoom(f);changed()}}
}

export function controls(root,network,onLine,step,fit,routes){
  const panel=document.createElement('div')
  panel.style.cssText='position:absolute;bottom:14px;right:14px;display:flex;align-items:end;gap:8px;color:#102e32'
  const style='background:#fffdf7f7;border:1px solid #163b3825;border-radius:12px;box-shadow:0 2px 6px #1435381a;'
  const selector=document.createElement('label')
  selector.style.cssText=style+'position:relative;display:flex;align-items:center;height:38px;padding:0 12px;gap:8px;font:700 13px Manrope,sans-serif;'
  const label=document.createElement('span'),select=document.createElement('select')
  select.setAttribute('aria-label','Näytettävät raitiolinjat')
  select.style.cssText='position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer'
  const playable=new Set(Object.values(routes).map(r=>r.line))
  for(const id of playable)select.add(new Option('Linja '+id+' · Ajettava',id))
  select.add(new Option('Linjasto','all'))
  const group=document.createElement('optgroup')
  group.label='Vain kartalla'
  for(const id of network.lines){
    if(playable.has(id))continue
    const r=network.get(id)[0]
    group.append(new Option(id+' · '+r.stops[0][1]+' – '+r.headsign,id))
  }
  select.append(group)
  select.onchange=()=>{set(select.value);onLine(select.value)}
  select.onfocus=()=>selector.style.outline='2px solid #007055'
  select.onblur=()=>selector.style.outline=''
  function set(id){
    select.value=id
    label.textContent=playable.has(id)?'Linja '+id:id==='all'?'Linjasto':id+' · Vain kartalla'
  }
  set([...playable][0])
  selector.append(label,document.createTextNode('⌄'),select)
  if(network.lines.length)panel.append(selector)
  const buttons=document.createElement('div')
  buttons.style.cssText=style+'display:grid;overflow:hidden'
  const actions=[
    ['Lähennä','M5 12h14M12 5v14',()=>step(1.65)],
    ['Loitonna','M5 12h14',()=>step(1/1.65)],
    ['Näytä koko linja','M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',fit]
  ]
  for(const [name,path,action] of actions){
    const b=document.createElement('button')
    b.style.cssText='display:grid;place-items:center;width:40px;height:40px;color:inherit;background:transparent;border:0;padding:0;cursor:pointer;'+
      (buttons.childElementCount?'border-top:1px solid #102e321a':'')
    b.title=name;b.setAttribute('aria-label',name);b.type='button'
    b.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
    b.onclick=action;b.onmouseenter=()=>b.style.background='#00705510';b.onmouseleave=()=>b.style.background='transparent'
    buttons.append(b)
  }
  panel.append(buttons);root.append(panel)
  return set
}
