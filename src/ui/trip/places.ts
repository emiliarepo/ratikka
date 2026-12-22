import type {FinderDirection} from '../finder/model.js'
import type {MetroEntrance} from '../map/index.js'
import type {Location} from '../map/data.js'
import {fold} from '../finder/model.js'
import {clean} from '../map/network.js'

export interface Call {key:string; index:number}
/** One stop or station by name, whichever side of the street or level a line uses. */
export interface Place extends Location {name:string; alias:string; lines:Map<string,Call[]>}
export interface LineGroup {title:'Trams'|'Metro'|'Trains'; lines:string[]}

const near=600

/** The first and last stop where a trip can start. */
export function boarding(d:FinderDirection):readonly [number,number]{
  return [d.metro?.firstBoarding??0,Math.max(0,(d.serviceCount??d.stops.length)-2)]
}

export function lineGroups(directions:readonly FinderDirection[]):LineGroup[]{
  const kind=(d:FinderDirection):LineGroup['title']=>d.metro?'Metro':d.vehicle?'Trains':'Trams'
  return (['Trams','Metro','Trains'] as const).map(title=>({title,
    lines:[...new Set(directions.filter(d=>d.ride&&kind(d)===title).map(d=>d.line))]
      .sort((a,b)=>a.localeCompare(b,'fi',{numeric:true}))})).filter(g=>g.lines.length)
}

export function places(directions:readonly FinderDirection[]):Place[]{
  const named=new Map<string,Place[]>()
  for(const d of directions){
    if(!d.ride)continue
    const [first,last]=boarding(d)
    for(let index=first;index<=last;index++){
      const {name:full,x,z,alias,code}=d.stops[index],name=clean(full)
      const same=named.get(name)??[]
      if(!same.length)named.set(name,same)
      let place=same.find(p=>Math.hypot(p.x-x,p.z-z)<near)
      if(!place)same.push(place={name,x,z,alias:'',lines:new Map()})
      place.alias+=' '+alias+' '+fold(code)
      const calls=place.lines.get(d.line)??[]
      // A line that passes twice starts from its first call.
      if(!calls.some(c=>c.key===d.key))calls.push({key:d.key,index})
      place.lines.set(d.line,calls)
    }
  }
  const order=lineGroups(directions).flatMap(g=>g.lines)
  const all=[...named.values()].flat()
  for(const p of all)p.lines=new Map([...p.lines].sort(([a],[b])=>order.indexOf(a)-order.indexOf(b)))
  return all
}

export function nearest(all:readonly Place[],{x,z}:Location){
  let best:{place:Place;metres:number}|undefined
  for(const place of all){
    const metres=Math.hypot(place.x-x,place.z-z)
    if(!best||metres<best.metres)best={place,metres}
  }
  return best
}

/** Line numbers and letters match from the start, stop codes and names anywhere, in Finnish or Swedish. */
export function find(query:string,lines:readonly string[],all:readonly Place[],entrances:readonly MetroEntrance[]){
  const text=fold(query),words=text.split(/\s+/).filter(Boolean)
  const number=/^([a-z]|m?\d{1,2}[a-z]?)$/.test(text)
  const rank=(name:string)=>{const n=fold(name);return n===text?0:n.startsWith(text)?1:n.split(/[\s-]/).some(w=>w.startsWith(text))?2:3}
  const byRank=<T extends {name:string}>(rows:T[])=>rows.sort((a,b)=>rank(a.name)-rank(b.name)||a.name.localeCompare(b.name,'fi'))
  return {
    lines:number?lines.filter(l=>fold(l).startsWith(text)).sort((a,b)=>Number(fold(b)===text)-Number(fold(a)===text)):[],
    places:number&&text.length<3&&/\d/.test(text)?[]:byRank(all.filter(p=>words.every(w=>p.alias.includes(w)))),
    entrances:words.length?entrances.filter(e=>{
      const alias=fold(['metro',e.fi,e.sv,e.street].join(' '))
      return words.every(w=>w.length===1?fold(e.label)===w:alias.includes(w))
    }):[]
  }
}
