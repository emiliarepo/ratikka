import {Raycaster,MathUtils} from 'three'
import {instruments} from './parts.js'

const labels={
  power:'Hold for power · W',brake:'Hold to brake · S',emergency:'Hold for emergency brake · F',
  doors:'Toggle doors · Space',bell:'Bell · B',wiper:'Wiper · Auto / Off / On',reverse:'Reverse · R',
  lever:'Drag up for power, down to brake · W / S'
}

export function createDesk(stage,action){
  const {game,lens,camera}=stage,canvas=stage.display.domElement
  const cache=new WeakMap(),held=new Map(),caster=new Raycaster()
  const lit=new Map()
  let model,hover,lastPress=-Infinity

  function hint(part){
    if(hover===part)return
    hover=part
    canvas.style.cursor=part?(part.action==='lever'?'grab':'pointer'):''
    if(part)canvas.title=labels[part.action]
    else canvas.removeAttribute('title')
  }
  function clear(){
    held.clear()
    lit.clear()
    hint(null)
    canvas.style.cursor=''
    if(model)for(const p of model.parts)model.update(p,0,0)
    model=null
  }
  function active(){
    const player=stage.fleet.player
    const single=player?.spec?.doubleEnded===false
    const section=game.mode==='drive'&&game.view==='cab'&&!game.paused&&!lens.free&&
      (!single||player.desk)&&player?.sections.at(!single&&game.train.direction<0?-1:0)
    if(!section){if(model)clear();return false}
    if(!cache.has(section))cache.set(section,player.desk??instruments(section))
    if(model!==cache.get(section)){clear();model=cache.get(section)}
    return true
  }
  function pick(e){
    const r=canvas.getBoundingClientRect()
    caster.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},camera)
    return model.pick(caster.ray)
  }
  function down(e){
    if(e.button!==0||!active())return false
    const part=pick(e)
    if(!part)return false
    canvas.setPointerCapture(e.pointerId)
    lastPress=e.timeStamp
    // Keep a quick tap visible for a frame. Only held pointers drive the axes.
    if(part.action!=='lever')lit.set(part,performance.now()+105)
    held.set(e.pointerId,{part,y:e.clientY,value:0})
    hint(e.pointerType==='touch'?null:part)
    if(part.action==='lever')canvas.style.cursor='grabbing'
    model.press?.(part)
    if(['bell','doors','reverse'].includes(part.action))action(part.action)
    e.preventDefault()
    return true
  }
  function move(e){
    if(!active())return false
    const hold=held.get(e.pointerId)
    if(!hold){
      if(!e.buttons&&e.pointerType!=='touch')hint(pick(e))
      else hint(null)
      return false
    }
    if(hold.part.action==='lever'){
      const delta=hold.y-e.clientY
      const range=MathUtils.clamp(canvas.clientHeight*.11,44,110)
      hold.value=Math.sign(delta)*MathUtils.clamp((Math.abs(delta)-3)/range,0,1)
    }
    return true
  }
  function up(e){
    if(held.delete(e.pointerId)){
      hint(null)
      canvas.style.cursor=''
    }
  }
  function sample(axes){
    if(!active())return
    const now=performance.now()
    for(const [part,until] of lit)if(until<=now)lit.delete(part)
    for(const {part,value} of held.values()){
      if(!lit.has(part))lit.set(part,now)
      if(part.action==='lever'){
        axes.power=Math.max(axes.power,value)
        axes.brake=Math.max(axes.brake,-value)
      }else if(part.action==='emergency')axes.emergency=true
      else if(part.action==='power'||part.action==='brake')axes[part.action]=1
    }
    const travel=axes.emergency?-1:axes.brake?-axes.brake:axes.power
    for(const p of model.parts){
      const on=lit.has(p)
      const level=on ? 1 : p===hover ? .55 : 0
      model.update(p,level,p.action==='lever'?travel:Number(on))
    }
  }
  return {down,move,up,sample,clear,leave:()=>hint(null),double:e=>e.timeStamp-lastPress<550}
}
