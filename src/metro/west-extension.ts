import type {MetroData,MetroDirection,MetroTrip} from './data.js'
import {releaseHash} from './east-access/release.js'

// Exact offline output of compiler.metro_west_extension for the December feed.
const supplementHash='88170567afbef46fb7d4774e4ee60735711559025c4cbe98c089d0055585e15d'
type Track=Pick<MetroDirection,'id'|'points'|'stops'>&{patterns:{trips:MetroTrip[]}[]}
type Supplement=Pick<MetroData,'week'|'stations'>&{tracks:Track[]}
const key=(t:MetroTrip)=>t.date+'/'+t.id

function extend(base:MetroDirection,addition:Track):MetroDirection{
  const {id,points,bore,surface,underpass,bridge,eastLeadouts,corridorSections}=base
  const east=id===0
  const seam=east?points[0]:points.at(-1)!
  const join=east?addition.points.at(-1)!:addition.points[0]
  if(id!==addition.id||seam.some((n,i)=>n!==join[i])||!bore||!surface||!underpass||!bridge||
      !eastLeadouts||!corridorSections)throw Error('Western track does not meet the trunk')
  const runs=new Map(addition.patterns.flatMap(p=>p.trips).map(t=>[key(t),t]))
  if(runs.size!==base.trips.length)throw Error('Wrong western trip count')
  const trips=base.trips.map(old=>{
    const t=runs.get(key(old))
    const offset=east&&old.tapiolaCall==='through'?3:0
    if(!t||t.tapiolaCall!==old.tapiolaCall||t.line!==old.line||
      old.departures.some((d,i)=>d!==t.departures[i+offset]))throw Error('Western trip changed on the trunk')
    return t
  })
  // Direction zero gains a prefix. All chainages, including the hidden
  // Itäkeskus fork samples, must move by the same distance as its stops.
  const shift=east?-addition.points[0][0]:0
  const offsetPoint=([s,x,y,z]:MetroDirection['points'][number]):MetroDirection['points'][number]=>[s+shift,x,y,z]
  const interval=([a,b]:readonly [number,number]):[number,number]=>[a+shift,b+shift]
  const lead=(l:typeof eastLeadouts.M1)=>({...l,splice:l.splice+shift,phase:l.phase+shift,
    physicalFork:l.physicalFork+shift,points:l.points.map(offsetPoint)})
  const combined=east?[...addition.points.slice(0,-1),...points]:[...points,...addition.points.slice(1)]
  const stops=east?[...addition.stops,...base.stops]:[...base.stops,...addition.stops]
  return {...base,trips,points:combined.map(offsetPoint),stops:stops.map(s=>({...s,s:s.s+shift})),
    limits:base.limits.map(([s,v],i)=>[i?s+shift:0,v]),
    bore:[bore[0],east?bore[1]+shift:combined.at(-1)![0]],
    surface:interval(surface),underpass:interval(underpass),bridge:interval(bridge),
    corridorSections:corridorSections.map(c=>({...c,fromS:c.fromS+shift,toS:c.toS+shift})),
    eastLeadouts:{M1:lead(eastLeadouts.M1),M2:lead(eastLeadouts.M2)}}
}

export async function westernTracks(base:MetroData,bytes:ArrayBuffer){
  if(await releaseHash(bytes)!==supplementHash)throw Error('Unrecognised Matinkylä track supplement')
  const addition:Supplement=JSON.parse(new TextDecoder().decode(bytes))
  if(base.week!==addition.week||base.stations.length!==16)throw Error('Wrong western service baseline')
  return {stations:[...addition.stations,...base.stations],
    directions:base.directions.map(d=>extend(d,addition.tracks[d.id]))}
}
