import {story,type Scene} from './story.js'

export type Picture='kahvila'|'kahvilaohi'|'ohita'|'evasteet'|'paivitys'|'sarja'|Scene
export interface Ride {
  /** Metres along the route, of the train and of every stop. */
  s:number
  stops:readonly {readonly s:number}[]
  first:number
  last:number
  next:number
  /** Set while the train stands at a stop. */
  stop?:number
  clock:number
  /** The stop where the traveller got on. */
  boarded:number
}
export interface Slide {
  picture:Picture
  /** What the game writes over the picture. */
  lines:readonly string[]
  /** Percent of the update that crosses the whole journey. */
  done?:number
}

const slide=(picture:Picture,...lines:string[]):Slide=>({picture,lines})

/** What a train shows between stops. It follows the position of the train, so a train that waits keeps its picture. */
export function programme({s,stops,first,last,next,stop,clock,boarded}:Ride):Slide{
  const update=():Slide=>{
    const share=(s-stops[first].s)/(stops[last].s-stops[first].s)
    const done=stop===last?0:Math.max(0,Math.min(99,Math.floor(share*100)))
    return {picture:'paivitys',lines:[done+' %'],done}
  }
  if(stop!==undefined||next<=first)return update()
  const leg=next-first,behind=s-stops[next-1].s,ahead=stops[next].s-s,share=behind/(behind+ahead)
  // Every third stretch ends with the café, and the next one begins without it.
  if(leg%3===0&&ahead<260)return slide('kahvila')
  if(leg%3===1&&leg>1&&behind<170)return slide('kahvilaohi')
  if(share<.52){
    const part=(leg-1)%story.length,[scene,a,b]=story[part]
    if(share<.2)return slide('sarja',`Osa ${part+1}/${story.length}`,
      next===boarded+1&&leg>1?'Aiemmin tapahtunut: et ollut kyydissä.':'Jatkuu seuraavalla asemavälillä.')
    return slide(scene,share<.36?a:b)
  }
  if(leg%3===1){
    const left=5-Math.floor(clock)%6
    return slide('ohita',left?`Ohita mainos ${left} s`:'Ohita mainos')
  }
  return leg%3===2?slide('evasteet'):update()
}
