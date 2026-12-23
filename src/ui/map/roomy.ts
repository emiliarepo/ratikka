import {part} from '../../core/part.js'
import type {Minimap,MinimapHost} from './mini.js'

// The menus use their phone layout at these sizes. A phone asked for the desktop
// site reports a wide page, so its screen decides.
let wide:MediaQueryList|undefined,phone=false
/** Whether this window has room for the minimap. A phone never has. */
export function roomy(){
  if(!wide){
    wide=matchMedia('(min-width:696px) and (min-height:531px)')
    phone=matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<600
  }
  return !phone&&wide.matches
}

/** Fetches the minimap a moment into the first trip, and lets go of it when it is turned off. */
export class MinimapLoader {
  private map?:Minimap
  private wait=3
  constructor(private readonly host:MinimapHost){}
  update(dt:number){
    const on=this.host.settings.minimap&&roomy()
    if(this.map){
      if(on)return this.map.update(dt)
      this.map.dispose()
      this.map=undefined
      this.wait=0
    }
    // Let the city around the player load first.
    if(!on||this.wait===Infinity||(this.wait-=dt)>0)return
    this.wait=Infinity
    part(import('./mini.js')).then(({Minimap})=>{this.map=new Minimap(this.host)},error=>console.warn('Minimap unavailable',error))
  }
}
