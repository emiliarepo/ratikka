import type {JourneyMode} from '../../travel/session.js'

export type PadMode=JourneyMode|'bird'|'ui'
export type Pad=Pick<Gamepad,'mapping'|'id'|'index'|'connected'|'axes'|'buttons'>
const directions:readonly (''|'up'|'down'|'left'|'right')[]=['','up','down','left','right']
export type PadNavigation=Exclude<typeof directions[number],''>|'back'|'accept'|'main'|'previous'|'next'
export type PadAction=Exclude<ReturnType<typeof command>,''>

const unit=(v:number)=>Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0
export function stick(x:number,y:number){
  x=unit(x);y=unit(y)
  const radius=Math.hypot(x,y)
  if(radius<=.16)return {x:0,y:0}
  const travel=(Math.min(1,radius)-.16)/.84
  // Keep the stick direction, with finer steps near the centre.
  const scale=travel*(.48+.52*travel)/radius
  return {x:x*scale,y:y*scale}
}
export const trigger=(value:number)=>Math.max(0,(unit(value)-.05)/.95)

const down=(mask:number,i:number)=>!!(mask&(1<<i))
const idle={power:0,brake:0,emergency:false,forward:0,right:0,lift:0,run:false,turn:0,pitch:0,zoom:0}

function command(mode:PadMode,edge:number,swap:boolean,cycling=false){
  if(down(edge,9))return 'pause'
  if(down(edge,8))return 'trip'
  if(down(edge,11))return 'reset'
  if(down(edge,3))return mode==='bird'?'bird':'camera'
  if(down(edge,swap?2:0))return mode==='bird'?'cruise':'transfer'
  if(down(edge,swap?0:2))return mode==='drive'?'doors':mode==='walk'?'wait':mode==='ride'?'seats':'orbit'
  if(down(edge,5))return mode==='drive'||cycling?'bell':mode==='ride'?'rate':mode==='bird'?'pace':'hud'
  if(down(edge,4))return mode==='drive'?'reverse':mode==='ride'?'take':'hud'
  if(mode==='drive'&&down(edge,10))return 'wait'
  if(mode==='ride'&&down(edge,1))return 'reverse'
  if(down(edge,14))return 'hud'
  if(down(edge,15))return 'bird'
  return ''
}

const names=['A','B','X','Y','LB','RB','LT','RT','View','Menu','L3','R3','↑','↓','←','→']
/** The pad button that runs an action now, read from the same table as the input. */
export function padButton(mode:PadMode,action:PadAction,swap:boolean){
  return names.find((_,i)=>command(mode,1<<i,swap)===action)
}

export class Controller{
  axes=idle
  id=''
  context:PadMode|''=''
  held=0
  active=false
  blocked=0
  direction=0
  repeatAt=0
  reset(){
    this.axes=idle
    this.active=false
    this.context=''
    this.direction=0
  }
  sample(pads:readonly (Pad|null)[],mode:PadMode,now:number,swap:boolean,cycling=false):PadAction|PadNavigation|''{
    const pad=pads.find(p=>p?.connected&&p.mapping==='standard'&&p.axes.length>=4&&p.buttons.length>=16)
    this.axes=idle
    if(!pad){this.reset();return ''}
    const id=pad.index+':'+pad.id
    const fresh=this.id!==id||this.context!==mode
    this.id=id
    this.context=mode
    const left=stick(pad.axes[0],pad.axes[1]),right=stick(pad.axes[2],pad.axes[3])
    const lt=trigger(pad.buttons[6].value),rt=trigger(pad.buttons[7].value)
    let held=0
    for(let i=0;i<16;i++)if(pad.buttons[i].pressed)held|=1<<i
    // Each held control has to return to rest after a handoff. A stuck
    // throttle must neither propel a resumed tram nor disable the brake.
    const active=held|(left.x||left.y?1<<16:0)|(right.x||right.y?1<<17:0)|
      (lt?1<<18:0)|(rt?1<<19:0)
    this.active=!!active
    this.blocked=fresh?active:this.blocked&active
    const edge=fresh?0:held&~this.held
    this.held=held
    held&=~this.blocked
    if(fresh)this.direction=0
    const x=down(this.blocked,16)?0:left.x,y=down(this.blocked,16)?0:left.y
    if(mode==='ui'){
      if(down(edge,1)||down(edge,9)||down(edge,8))return 'back'
      if(down(edge,0))return 'accept'
      if(down(edge,2))return 'main'
      if(down(edge,4))return 'previous'
      if(down(edge,5))return 'next'
      const dir=down(held,12)?1:down(held,13)?2:down(held,14)?3:down(held,15)?4:
        Math.max(Math.abs(x),Math.abs(y))<.38?0:Math.abs(x)>Math.abs(y)?(x<0?3:4):(y<0?1:2)
      const changed=dir!==this.direction
      this.direction=dir
      if(!dir||(!changed&&now<this.repeatAt))return ''
      this.repeatAt=now+(changed?375:105)
      return directions[dir]
    }
    const power=down(this.blocked,19)?0:rt,brake=down(this.blocked,18)?0:lt
    // A rider can steer with the whole stick while using the triggers for effort.
    const forward=cycling&&(brake||power)?(brake?-brake:power):-y
    this.axes={
      power:mode==='drive'?power:0,brake:mode==='drive'?brake:0,emergency:mode==='drive'&&down(held,1),
      forward,right:x,lift:mode==='bird'?power-brake:0,run:down(held,10),
      turn:down(this.blocked,17)?0:right.x*2.35,pitch:down(this.blocked,17)?0:right.y*1.65,
      zoom:(Number(down(held,13))-Number(down(held,12)))*740
    }
    return command(mode,edge,swap,cycling)
  }
}
