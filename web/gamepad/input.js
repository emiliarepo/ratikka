// @ts-check
/** @typedef {'drive'|'ride'|'walk'|'bird'|'ui'} Mode */
/** @typedef {Pick<Gamepad,'mapping'|'id'|'index'|'connected'|'axes'|'buttons'>} Pad */
/** @param {number} v */
const unit=v=>Number.isFinite(v)?Math.max(-1,Math.min(1,v)):0
/** @param {number} x @param {number} y */
export function stick(x,y){
  x=unit(x);y=unit(y)
  const radius=Math.hypot(x,y)
  if(radius<=.16)return {x:0,y:0}
  const travel=(Math.min(1,radius)-.16)/.84
  // Keep the stick direction, with finer steps near the centre.
  const scale=travel*(.48+.52*travel)/radius
  return {x:x*scale,y:y*scale}
}
/** @param {number} value */
export const trigger=value=>Math.max(0,(unit(value)-.05)/.95)

/** @param {number} mask @param {number} i */
const down=(mask,i)=>!!(mask&(1<<i))
const idle={power:0,brake:0,emergency:false,forward:0,right:0,lift:0,run:false,turn:0,pitch:0,zoom:0}

/** @param {Mode} mode @param {number} edge @param {boolean} swap */
function command(mode,edge,swap){
  if(down(edge,9))return 'pause'
  if(down(edge,8))return 'map'
  if(down(edge,11))return 'reset'
  if(down(edge,3))return mode==='bird'?'bird':'camera'
  if(down(edge,swap?2:0))return mode==='bird'?'cruise':'transfer'
  if(down(edge,swap?0:2))return mode==='drive'?'doors':mode==='walk'?'wait':mode==='ride'?'seats':'orbit'
  if(down(edge,5))return mode==='drive'?'bell':mode==='ride'?'rate':mode==='bird'?'pace':'hud'
  if(down(edge,4))return mode==='drive'?'reverse':mode==='ride'?'take':'hud'
  if(down(edge,14))return 'hud'
  if(down(edge,15))return 'bird'
  return ''
}

export class Controller{
  axes=idle
  id=''
  context=''
  held=0
  blocked=0
  direction=0
  repeatAt=0
  reset(){
    this.axes=idle
    this.context=''
    this.direction=0
  }
  /** @param {readonly (Pad|null)[]} pads @param {Mode} mode @param {number} now @param {boolean} swap */
  sample(pads,mode,now,swap){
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
    this.blocked=fresh?active:this.blocked&active
    const edge=fresh?0:held&~this.held
    this.held=held
    held&=~this.blocked
    if(fresh)this.direction=0
    const x=down(this.blocked,16)?0:left.x,y=down(this.blocked,16)?0:left.y
    if(mode==='ui'){
      if(down(edge,1)||down(edge,9)||down(edge,8))return 'back'
      if(down(edge,0))return 'accept'
      const dir=down(held,12)?1:down(held,13)?2:down(held,14)?3:down(held,15)?4:
        Math.max(Math.abs(x),Math.abs(y))<.38?0:Math.abs(x)>Math.abs(y)?(x<0?3:4):(y<0?1:2)
      const changed=dir!==this.direction
      this.direction=dir
      if(!dir||(!changed&&now<this.repeatAt))return ''
      this.repeatAt=now+(changed?375:105)
      return ['','up','down','left','right'][dir]
    }
    const power=down(this.blocked,19)?0:rt,brake=down(this.blocked,18)?0:lt
    this.axes={
      power:mode==='drive'?power:0,brake:mode==='drive'?brake:0,emergency:mode==='drive'&&down(held,1),
      forward:-y,right:x,lift:mode==='bird'?power-brake:0,run:down(held,10),
      turn:down(this.blocked,17)?0:right.x*2.35,pitch:down(this.blocked,17)?0:right.y*1.65,
      zoom:(Number(down(held,13))-Number(down(held,12)))*740
    }
    return command(mode,edge,swap)
  }
}
