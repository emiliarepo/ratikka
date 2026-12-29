import type {Viewport,XY} from './data.js'
import {clamp} from '../../core/route.js'

export function gestures(canvas:HTMLCanvasElement,view:Viewport,changed:(active?:boolean)=>void,pick:(x:number,y:number)=>void,fit:()=>void,middle:()=>XY){
  const down=new Map<number,XY>(),reduce=matchMedia('(prefers-reduced-motion: reduce)')
  const still=()=>reduce.matches||document.documentElement.classList.contains('reduce')
  let start:XY,dragged:boolean,vx=0,vy=0,last:number,frame=0,wheelTimer=0
  function stop(){
    cancelAnimationFrame(frame);clearTimeout(wheelTimer)
    down.clear();canvas.style.cursor='grab'
    vx=vy=0
  }
  function move(dx:number,dy:number){
    view.x-=dx/view.k;view.z-=dy/view.k
  }
  function zoom(factor:number,u=view.w/2,v=view.h/2){
    const old=view.k
    view.k=clamp(old*factor,Math.min(.03,(view.w-56)/21000),4.5)
    move((u-view.w/2)*(1-view.k/old),(v-view.h/2)*(1-view.k/old))
  }
  function position(e:MouseEvent):XY{
    const r=canvas.getBoundingClientRect()
    return [e.clientX-r.left,e.clientY-r.top]
  }
  function pair(){
    const [first,second=first]=[...down.values()]
    const [a,b]=first,[x,y]=second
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
    if(e.timeStamp-last>65||still()){changed();return}
    let t=performance.now()
    function glide(now:number){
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
  function centre(){
    stop()
    const [w,h]=middle()
    pick(w/2,h/2)
  }
  canvas.onclick=e=>{if(!e.detail)centre()}
  canvas.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return
    if(e.key==='Enter'||e.key===' '){
      e.preventDefault()
      if(!e.repeat)centre()
      return
    }
    // A single step fits inside a tram's hit area. Hold the key to cross the map.
    const d=e.repeat?70:12
    const dir={ArrowUp:[0,d],ArrowDown:[0,-d],ArrowLeft:[d,0],ArrowRight:[-d,0]}[e.key]
    if(dir){stop();move(dir[0],dir[1])}
    else if(e.key==='+'||e.key==='=')zoom(1.6)
    else if(e.key==='-')zoom(1/1.6)
    else if(e.key==='Home')fit()
    else return
    e.preventDefault();e.stopPropagation();changed()
  }
  return {stop,still,step(f:number,u=middle()[0]/2,v=middle()[1]/2){stop();zoom(f,u,v);changed()}}
}

export function controls(root:HTMLElement,step:(factor:number)=>void,fit:()=>void,locate:()=>void){
  const panel=document.createElement('div')
  panel.className='map-controls'
  panel.style.cssText='position:absolute;bottom:14px;right:14px;display:flex;align-items:end;gap:8px;color:var(--ink)'
  const style='background:var(--map-control);border:1px solid var(--map-edge);border-radius:var(--round-2);box-shadow:0 2px 6px #1435381a;'
  const buttons=document.createElement('div')
  buttons.style.cssText=style+'display:grid;overflow:hidden'
  const actions:[string,string,()=>void][]=[
    ['Zoom in','M5 12h14M12 5v14',()=>step(1.65)],
    ['Zoom out','M5 12h14',()=>step(1/1.65)],
    ['Show the whole line','M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',fit],
    ['Show where I am','M12 2v4M12 18v4M2 12h4M18 12h4M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z',locate]
  ]
  for(const [name,path,action] of actions){
    const b=document.createElement('button')
    b.style.cssText='display:grid;place-items:center;width:44px;height:44px;color:inherit;background:transparent;border:0;padding:0;cursor:pointer;'+
      (buttons.childElementCount?'border-top:1px solid var(--map-edge)':'')
    b.title=name;b.setAttribute('aria-label',name);b.type='button'
    b.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
    b.onclick=action;b.onmouseenter=()=>b.style.background='var(--hover)';b.onmouseleave=()=>b.style.background='transparent'
    buttons.append(b)
  }
  panel.append(buttons);root.append(panel)
  return panel
}
