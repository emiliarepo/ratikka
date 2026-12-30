import {Raycaster,MathUtils,Vector2,type Camera,type Ray} from 'three'
import {instruments,type Part as ArticPart,type DeskSection} from './parts.js'
import {driver} from './driver.js'
import type {Session} from '../../travel/session.js'
import type {DriveInput} from '../../travel/drive.js'
import type {Valmet} from '../valmet/index.js'
import type {Lens} from '../../scene/lens.js'

type ValmetDesk=NonNullable<Valmet['desk']>
type Part=ArticPart|ValmetDesk['parts'][number]
type DeskAction=Part['action']
interface DeskCar {
  sections:readonly DeskSection[]
  spec?:Pick<Valmet['spec'],'doubleEnded'>
  desk?:ValmetDesk
}
export interface DeskSurfaceStage {
  game:Pick<Session,'mode'|'view'|'paused'|'lastBellTime'> & {train:Pick<Session['train'],'direction'>}
  lens:Pick<Lens,'free'>
  camera:Camera
  display:{domElement:Pick<HTMLCanvasElement,'title'|'clientHeight'|'removeAttribute'|'setPointerCapture'>
    & {style:Pick<CSSStyleDeclaration,'cursor'>;getBoundingClientRect():Pick<DOMRect,'left'|'top'|'width'|'height'>}}
  fleet:{player:DeskCar|null}
  sound?:{antic(kind:'key'):void}
}
export interface DeskStage extends DeskSurfaceStage {game:Session}
type DeskPointer=Pick<PointerEvent,'pointerId'|'pointerType'|'buttons'|'button'|'preventDefault'|'timeStamp'|'clientX'|'clientY'>
export type DeskCommand=Extract<DeskAction,'doors'|'bell'|'reverse'|'wiper'>
const labels:Record<DeskAction,string>={
  power:'Hold for power · W',brake:'Hold to brake · S',emergency:'Hold for emergency brake · F',
  doors:'Toggle doors · Space',bell:'Bell · B',wiper:'Wipers · Z',reverse:'Reverse · R',
  lever:'Drag up for power, down to brake · W / S'
}

export function createDesk(stage:DeskSurfaceStage,action:(command:DeskCommand)=>void){
  type Model=ReturnType<typeof bind>
  const {game,lens,camera}=stage,canvas=stage.display.domElement
  const cache=new WeakMap<DeskSection,Model>(),caster=new Raycaster(),cursor=new Vector2()
  const held=new Map<number,{part:Part,y:number,value:number}>()
  const lit=new Map<Part,number>()
  let model:Model|null=null,hover:Part|null=null,lastPress=-Infinity,rang=game.lastBellTime

  // Keep the part and its updater paired. The X54 moves batched vertices
  // while the Valmet sounds each key that is pressed.
  function bind<P extends Part>(desk:{
    parts:readonly P[]
    pick:(ray:Ray)=>P|null|undefined
    update:(part:P,level:number,value:number)=>void
    press?:(part:P)=>void
  }){
    return {
      bells:desk.parts.filter(part=>part.action==='bell'),
      pick(ray:Ray,press:boolean){
        const part=desk.pick(ray)??null
        if(part&&press)desk.press?.(part)
        return part
      },
      paint(travel:number){
        for(const p of desk.parts){
          const on=lit.has(p)
          const level=on ? 1 : p===hover ? .55 : 0
          desk.update(p,level,p.action==='lever'?travel:Number(on))
        }
      }
    }
  }

  function hint(part:Part|null){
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
    model?.paint(0)
    model=null
  }
  function active(){
    const player=stage.fleet.player
    const single=player?.spec?.doubleEnded===false
    const section=game.mode==='drive'&&game.view==='cab'&&!game.paused&&!lens.free&&
      player?.sections.at(!single&&(game.train.direction??1)<0?-1:0)
    if(!player||!section){if(model)clear();return null}
    let next=cache.get(section)
    if(!next){
      const own=player.desk?undefined:instruments(section)
      next=player.desk?bind(player.desk):own&&bind(own)
      if(!next)return null
      cache.set(section,next)
    }
    if(model!==next){clear();model=next}
    return next
  }
  function pick(e:DeskPointer,model:Model,press=false){
    const r=canvas.getBoundingClientRect()
    caster.setFromCamera(cursor.set(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera)
    return model.pick(caster.ray,press)
  }
  function down(e:DeskPointer){
    if(e.button!==0)return false
    const model=active()
    if(!model)return false
    const part=pick(e,model,true)
    if(!part)return false
    canvas.setPointerCapture(e.pointerId)
    lastPress=e.timeStamp
    // Keep a quick tap visible for a frame. Only held pointers drive the axes.
    if(part.action!=='lever'){
      lit.set(part,performance.now()+105)
      stage.sound?.antic('key')
    }
    held.set(e.pointerId,{part,y:e.clientY,value:0})
    hint(e.pointerType==='touch'?null:part)
    if(part.action==='lever')canvas.style.cursor='grabbing'
    if(part.action==='bell'||part.action==='doors'||part.action==='reverse'||part.action==='wiper'){
      driver.wanted=part
      action(part.action)
    }
    e.preventDefault()
    return true
  }
  function move(e:DeskPointer){
    const model=active()
    if(!model)return false
    const hold=held.get(e.pointerId)
    if(!hold){
      if(!e.buttons&&e.pointerType!=='touch')hint(pick(e,model))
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
  function up(e:DeskPointer){
    if(held.delete(e.pointerId)){
      hint(null)
      canvas.style.cursor=''
    }
  }
  function sample(axes:Required<DriveInput>){
    const model=active()
    if(!model)return
    const now=performance.now()
    for(const [part,until] of lit)if(until<=now)lit.delete(part)
    // The key goes down for the keyboard too.
    if(rang!==game.lastBellTime){
      rang=game.lastBellTime
      if(rang!==undefined&&![...lit.keys()].some(part=>part.action==='bell'))for(const bell of model.bells)lit.set(bell,now+160)
    }
    for(const {part,value} of held.values()){
      if(!lit.has(part))lit.set(part,now)
      if(part.action==='lever'){
        axes.power=Math.max(axes.power,value)
        axes.brake=Math.max(axes.brake,-value)
      }else if(part.action==='emergency')axes.emergency=true
      else if(part.action==='power'||part.action==='brake')axes[part.action]=1
    }
    const travel=axes.emergency?-1:axes.brake?-axes.brake:axes.power
    model.paint(travel)
  }
  return {down,move,up,sample,clear,leave:()=>hint(null),double:(e:MouseEvent)=>e.timeStamp-lastPress<550}
}
