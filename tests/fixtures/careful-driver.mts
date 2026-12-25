import type {Cab} from '../../web/travel/drive.js'

/**
 * Drives with two pedals that are either up or fully down, as on a phone, and moves a foot four times a second.
 * It keeps below a speed and a push, and stops at `to`.
 */
export function carefulDriver({push=.6,cap=()=>Infinity}:{push?:number;cap?:(s:number)=>number}={}){
  let since=1,input={power:0,brake:0}
  return (cab:Pick<Cab,'s'|'speed'|'acceleration'|'route'>,dt:number,to:number)=>{
    since+=dt
    if(since<.25)return input
    since=0
    const {s,speed:v,acceleration:a}=cab,room=to-s
    // The speed that still allows a soft stop, with a foot that moves late.
    const ahead=Math.max(0,room-v*1.3),slow=Math.min(cab.route.pose(s).limit,cab.route.pose(s+v*4).limit)/3.6-1
    const wish=Math.min(cap(s),cap(s+v*3),slow,Math.sqrt(2*push*.65*ahead)+.3)
    const target=room<0?-push:Math.max(-push,Math.min(push,wish-v))
    input={power:target>.05&&a<target?1:0,brake:target<-.05&&a>target?1:0}
    if(room<2&&v<.45)input={power:0,brake:1}
    return input
  }
}
