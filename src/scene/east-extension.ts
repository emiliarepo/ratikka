import {limitedMemory} from '../render/levels.js'
import {part} from '../core/part.js'
import {localSupplement} from './west-extension.js'
import type {MetroData,MetroDirection,MetroTrip} from '../travel/metro/data.js'
import {decodeEastAsset} from '../stations/metro/admission/contract.js'
import {releaseHash} from '../stations/metro/admission/release.js'
import type {GroundMeta} from '../town/ground/spatial.js'
import {mellunmakiSurroundings} from '../stations/metro/mellunmaki/surroundings.js'
import type {Surroundings} from '../stations/metro/vuosaari/ground.js'

const hashes={
  vuosaari:'2a0a94f5136cb12ce17c8f386345490dd4f8ed1dadc41a9cd09e120a725dbb5b',
  mellunmaki:'f6c0d88a59aba7987cbfb7e086cacf847e22868c0097f0c31565b7d910005d13',
}
type Branch=keyof typeof hashes
const key=(t:MetroTrip)=>t.date+'/'+t.id
function join(base:MetroDirection,branch:MetroDirection){
  const {id,bore,surface,underpass,bridge,corridorSections}=base
  if(branch.id!==id||!bore||!surface||!underpass||!bridge||!corridorSections||!branch.corridorSections)
    throw Error('Missing eastern track intervals')
  const east=id===0,edge=east?-1:0,other=east?0:-1
  const seam=base.points.at(edge)!,stop=base.stops.at(edge)!,call=branch.stops.at(other)!
  const index=branch.points.findIndex(([,x,y,z])=>x===seam[1]&&y===seam[2]&&z===seam[3])
  if(index<0||stop.station!=='1000111'||stop.station!==call.station||stop.code!==call.code||
    stop.stopId!==call.stopId||stop.side!==call.side)throw Error('Itäkeskus junction mismatch')
  const cut=branch.points[index][0],shift=east?0:cut,offset=east?seam[0]-cut:0
  const interval=([a,b]:readonly [number,number]):[number,number]=>[a+shift,b+shift]
  const append=<T>(trunk:T[],extension:T[])=>east?trunk.concat(extension):extension.concat(trunk)
  const runs=new Map(branch.trips.map(t=>[key(t),t]))
  const assigned={M1:0,M2:0}
  const trips=base.trips.flatMap(t=>{
    const trunkOrder=assigned[t.line]++
    const b=runs.get(key(t))
    if(!b)return []
    if(t.line!==b.line||t.departures.at(edge)!==b.departures.at(other)||t.arrivals.at(edge)!==b.arrivals.at(other))
      throw Error('Itäkeskus timetable mismatch '+key(t))
    const times=(field:'arrivals'|'departures')=>append(t[field],east?b[field].slice(1):b[field].slice(0,-1))
    return [{...t,trunkOrder,arrivals:times('arrivals'),departures:times('departures')}]
  })
  if(trips.length!==branch.trips.length)throw Error('Missing eastern working')
  const points=(d:MetroDirection,n:number)=>d.points.map(([s,x,y,z]):MetroDirection['points'][number]=>[s+n,x,y,z])
  const extra=points(branch,offset)
  const spans=branch.corridorSections.flatMap(c=>{
    const fromS=(east?Math.max(c.fromS,cut):c.fromS)+offset
    const toS=(east?c.toS:Math.min(c.toS,cut))+offset
    return toS>fromS?[{...c,fromS,toS}]:[]
  })
  return {id,trips,bore:interval(bore),surface:interval(surface),bridge:interval(bridge),underpass:interval(underpass),
    points:append(points(base,shift),east?extra.slice(index+1):extra.slice(0,index)),
    stops:append(base.stops.map(s=>({...s,s:s.s+shift})),branch.stops.filter(s=>s!==call).map(s=>({...s,s:s.s+offset}))),
    limits:base.limits.map(([s,v],i):[number,number]=>[i?s+shift:0,v]),
    corridorSections:append(corridorSections.map(c=>({...c,fromS:c.fromS+shift,toS:c.toS+shift})),spans)}
}

export async function easternTracks(base:MetroData,name:Branch,bytes:ArrayBuffer){
  const digest=await releaseHash(bytes)
  const lowerFork='ba56ac98e423ac5fdf98be1beccc1b8b0787e14c0e088d752cf7700931db5d90'
  if(digest!==hashes[name]&&!(name==='vuosaari'&&digest===lowerFork))throw Error('Unrecognised eastern supplement')
  const branch:MetroData&{surroundings?:Surroundings}=JSON.parse(new TextDecoder().decode(bytes))
  if(base.week!==branch.week||base.stations.at(-1)?.id!=='1000111')throw Error('Wrong eastern service baseline')
  const directions=base.directions.map(d=>join(d,branch.directions[d.id]))
  const stations=[...base.stations,...branch.stations.slice(1)]
  return {branch,tracks:{stations,directions,tapiolaPocket:name==='vuosaari'?undefined:base.tapiolaPocket,easternBranch:name}}
}



export async function combinedEasternTracks(base:MetroData,vuosaari:ArrayBuffer,mellunmaki:ArrayBuffer){
  const [south,north]=await Promise.all([easternTracks(base,'vuosaari',vuosaari),easternTracks(base,'mellunmaki',mellunmaki)])
  for(const d of base.directions){
    const runs=new Set(d.trips.map(key))
    for(const part of [south,north])for(const t of part.tracks.directions[d.id].trips)
      if(!runs.delete(key(t)))throw Error('Duplicate eastern working')
    if(runs.size)throw Error('Incomplete eastern timetable')
  }
  const tracks={...north.tracks,easternBranch:'both' as const,vuosaariDirections:south.tracks.directions,
    stations:[...north.tracks.stations,...south.branch.stations.slice(1)]}
  return {tracks,south:south.branch,north:north.branch}
}

export async function readEasternTracks(base:MetroData,load=localSupplement){
  const [v,m]=await Promise.all([load('vuosaari.json'),load('mellunmaki.json')])
  return combinedEasternTracks(base,v,m)
}

export async function prepareEast<T extends GroundMeta>(base:MetroData,name:Branch|'both',meta:T,load=localSupplement,
  defer=load!==localSupplement&&limitedMemory,pair?:Awaited<ReturnType<typeof combinedEasternTracks>>){
  if(name==='both'){
    const {tracks,south,north}=pair??await readEasternTracks(base,load)
    const {easternScenery}=await part(import('./east-scenery.js'))
    const all=[...tracks.directions,...tracks.vuosaariDirections]
    const a=easternScenery('mellunmaki',north,tracks.directions,base.directions,defer,all,[...base.stations,...north.stations.slice(1)])
    const b=easternScenery('vuosaari',{...south,surroundings:undefined},tracks.vuosaariDirections,base.directions,defer,all,[...base.stations,...south.stations.slice(1)])
    a.group.add(b.group)
    const scenery={group:a.group,updateTracks(eye:{x:number;z:number}){a.updateTracks(eye);b.updateTracks(eye)},
      doors:[...a.doors,...b.doors],walks:new Map([...a.walks,...b.walks]),
      obstacles:[...a.obstacles,...b.obstacles],update(dt:number){a.update(dt);b.update(dt)}}
    return {tracks,scenery}
  }
  const {branch,tracks}=await easternTracks(base,name,await load(name+'.json'))
  const {easternScenery}=await part(import('./east-scenery.js'))
  const scenery=easternScenery(name,branch,tracks.directions,base.directions)
  if(name==='vuosaari')return {tracks,scenery}
  const tiles=new Map<string,ArrayBuffer>()
  const manifest=JSON.parse(new TextDecoder().decode(await load('ground/surroundings.json')))
  const ground=mellunmakiSurroundings(meta,manifest,key=>tiles.get(key)!)
  await Promise.all(ground.meta.cells.slice(meta.cells.length).map(async key=>{
    tiles.set(key,await load('ground/tiles/'+key+'.rc'))
  }))
  return {tracks,scenery,ground}
}
