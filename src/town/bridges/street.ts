import {DECK,LIT,ONEWAY,type Street} from '../streets/roads/record.js'
import {frame} from './frame.js'
import {length,profile,type DeckProfile} from './profile.js'

/** Metres that one queue of cars takes on a deck. */
const LANE=3.4
/** The carriageways of a deck of line 12, as streets in the coordinates of the city. The streets of the tiles stop at its joints. */
export function bridgeStreets(b:DeckProfile):Street[]{
  const L=length(b),streets:Street[]=[]
  const edges=(s:number,side:-1|1)=>{
    const {strips}=profile(b,s),reach=(kind:string)=>strips.filter(l=>l.kind===kind&&side*(l.a+l.b)>0)
    const [road]=reach('road'),walks=reach('walk')
    if(!road)return
    const [near,far]=side>0?[road.a,road.b]:[-road.b,-road.a]
    const path=walks.at(side>0?-1:0)
    // On the granite bridge cars share the asphalt between the rails.
    return {near:b.kind==='granite'?0:near,far,walk:path&&side*(path.a+path.b)/2-far,y:side>0?road.high:road.low}
  }
  for(const side of [-1,1] as const){
    const first=edges(L/2,side)
    if(!first)continue
    const at=(t:number)=>{
      const s=side>0?t:L-t,{near,far,walk,y}=edges(s,side)??first
      const p=frame(b,s),[x,h,z]=p(side*(near+far)/2),[u,,v]=p(side*(near+far)/2+side)
      return {x,z,nx:u-x,nz:v-z,left:(far-near)/2,right:(far-near)/2,y:h+y,...walk!==undefined&&{walk}}
    }
    const ends=[0,L/4,L/2,L*.75,L].map(at),xs=ends.map(p=>p.x),zs=ends.map(p=>p.z),width=first.far-first.near
    streets.push({kind:'secondary',rank:5,flags:DECK|LIT|ONEWAY,lanes:Math.max(1,Math.round(width/LANE)),forward:0,speed:40,start:0,length:L,
      bounds:[Math.min(...xs)-20,Math.max(...xs)+20,Math.min(...zs)-20,Math.max(...zs)+20,width],cuts:[],marks:[],turns:[],at})
  }
  return streets
}
