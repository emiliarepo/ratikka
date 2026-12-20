import type {MetroData} from '../data.js'
import {localScene} from './scene.js'

export function play(data:MetroData,canvas:HTMLCanvasElement,status:HTMLElement){
  const game=localScene(data,canvas)
  const {journey:j,layouts,start,frame,view}=game
  const keys=new Set<string>()
  let last=performance.now()
  function select(index:number){
    const direction=index===3?1:0
    start({mode:'walk',direction,index:direction?0:index,time:30000})
  }
  select(1)
  window.addEventListener('keydown',e=>{
    keys.add(e.code)
    if(e.repeat)return
    if(/^Digit[1-4]$/.test(e.code))select(Number(e.key)-1)
    if(e.code==='KeyE'){
      if(j.walking){if(!j.lift(true)?.handled&&j.board(true))view.reset()}
      else if(j.alight())view.reset()
    }
    if(e.code==='KeyT')j.wait()
    if(e.code==='KeyC'){
      if(j.walking){
        const direction=j.nearerTrack()
        const route=j.service.routes[direction],index=route.stations.findIndex(s=>s.id===j.station.id)
        if(index>=0&&index<route.stops.length-1)start({mode:'drive',index,direction,time:j.clock})
      }else if(j.takeOver())view.reset()
    }
    if(e.code==='Space'&&j.mode==='drive')j.toggleDoors()
    if(e.code==='KeyV'&&!j.walking)view.choose(view.view==='cab'?'saloon':'cab')
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>keys.clear())
  canvas.addEventListener('click',()=>void canvas.requestPointerLock())
  window.addEventListener('mousemove',e=>{
    if(document.pointerLockElement===canvas)view.look(e.movementX*.002,e.movementY*.002)
  })
  const held=(code:string)=>Number(keys.has(code))
  function animate(now:number){
    const dt=Math.max(0,Math.min(.1,(now-last)/1000))
    last=now
    if(canvas.width!==innerWidth||canvas.height!==innerHeight){
      game.resize(innerWidth,innerHeight)
    }
    frame(dt,{forward:held('KeyW')-held('KeyS'),right:held('KeyD')-held('KeyA'),
      power:held('KeyW'),brake:held('KeyS'),run:keys.has('ShiftLeft'),
      turn:1.75*(held('ArrowRight')-held('ArrowLeft'))})
    const lift=j.lift()
    const prompt=lift?.label??lift?.hint??(j.canBoard(true)?'E · Board':j.canAlight()?'E · Alight':'')
    status.textContent=[j.station.fi,j.mode,prompt,j.mode==='drive'?'Space · Doors   W/S · Power / brake':'T · Next train   C · Cab',
      '1–4 · Station   V · View'].filter(Boolean).join('     ')
    requestAnimationFrame(animate)
  }
  requestAnimationFrame(animate)
  return {journey:j,layouts}
}
