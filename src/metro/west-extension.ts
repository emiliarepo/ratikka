import type {MetroData,MetroDirection,MetroTrip} from './data.js'
import {activateReleasedEast} from './east-access/contract.js'
import {releaseHash,releasedMetroFiles} from './east-access/release.js'

// Exact offline outputs of metro_west_extension and metro_kivenlahti for the December feed.
const kivenlahtiHash='0e815b3299828e669fc951d47a3b9a68880efefd3c028d84b6d54dbd61dfaf2b'
const matinkylaHash='88170567afbef46fb7d4774e4ee60735711559025c4cbe98c089d0055585e15d'
type Track=Pick<MetroDirection,'id'|'points'|'stops'>&{patterns:{trips:MetroTrip[]}[]}
type Supplement=Pick<MetroData,'week'|'stations'>&{tracks:Track[]}
const key=(t:MetroTrip)=>t.date+'/'+t.id

function joinTrack(base:Pick<MetroDirection,'id'|'points'|'stops'|'trips'>,addition:Track){
  const {id,points}=base
  const east=id===0
  const seam=east?points[0]:points.at(-1)!
  const join=east?addition.points.at(-1)!:addition.points[0]
  if(id!==addition.id||seam.some((n,i)=>n!==join[i]))throw Error('Western track does not meet the trunk')
  const runs=new Map(addition.patterns.flatMap(p=>p.trips).map(t=>[key(t),t]))
  if(runs.size!==base.trips.length)throw Error('Wrong western trip count')
  const trips=base.trips.map(old=>{
    const t=runs.get(key(old))
    const offset=east&&old.tapiolaCall==='through'?addition.stops.length:0
    if(!t||t.tapiolaCall!==old.tapiolaCall||t.line!==old.line||
      old.departures.some((d,i)=>d!==t.departures[i+offset]))throw Error('Western trip changed on the trunk')
    return t
  })
  const combined=east?[...addition.points.slice(0,-1),...points]:[...points,...addition.points.slice(1)]
  const stops=east?[...addition.stops,...base.stops]:[...base.stops,...addition.stops]
  return {id,points:combined,stops,trips}
}

function extend(base:MetroDirection,inner:Track,outer?:Track):MetroDirection{
  const {id,bore,surface,underpass,bridge,eastLeadouts,corridorSections}=base
  if(!bore||!surface||!underpass||!bridge||!eastLeadouts||!corridorSections)
    throw Error('Incomplete western service baseline')
  const east=id===0
  const middle=joinTrack(base,inner)
  const {points:combined,stops,trips}=outer?joinTrack(middle,outer):middle
  // Direction zero gains a prefix. All chainages, including the hidden
  // Itäkeskus fork samples, must move by the same distance as its stops.
  const shift=east?-combined[0][0]:0
  const offsetPoint=([s,x,y,z]:MetroDirection['points'][number]):MetroDirection['points'][number]=>[s+shift,x,y,z]
  const interval=([a,b]:readonly [number,number]):[number,number]=>[a+shift,b+shift]
  const lead=(l:typeof eastLeadouts.M1)=>({...l,splice:l.splice+shift,phase:l.phase+shift,
    physicalFork:l.physicalFork+shift,points:l.points.map(offsetPoint)})
  return {...base,trips,points:combined.map(offsetPoint),stops:stops.map(s=>({...s,s:s.s+shift})),
    limits:base.limits.map(([s,v],i)=>[i?s+shift:0,v]),
    bore:[bore[0],east?bore[1]+shift:combined.at(-1)![0]],
    surface:interval(surface),underpass:interval(underpass),bridge:interval(bridge),
    corridorSections:corridorSections.map(c=>({...c,fromS:c.fromS+shift,toS:c.toS+shift})),
    eastLeadouts:{M1:lead(eastLeadouts.M1),M2:lead(eastLeadouts.M2)}}
}

async function supplement(bytes:ArrayBuffer,hash:string,name:string):Promise<Supplement>{
  if(await releaseHash(bytes)!==hash)throw Error('Unrecognised '+name+' track supplement')
  return JSON.parse(new TextDecoder().decode(bytes))
}

export async function westernTracks(base:MetroData,matinkyla:ArrayBuffer,kivenlahti?:ArrayBuffer){
  const inner=await supplement(matinkyla,matinkylaHash,'Matinkylä')
  const outer=kivenlahti&&await supplement(kivenlahti,kivenlahtiHash,'Kivenlahti')
  if(base.stations.length!==16||base.week!==inner.week||(outer&&base.week!==outer.week))
    throw Error('Wrong western service baseline')
  return {stations:[...(outer?.stations??[]),...inner.stations,...base.stations],
    directions:base.directions.map(d=>extend(d,inner.tracks[d.id],outer?.tracks[d.id]))}
}

// Keep the archive's world proofs and guarded tiles off the local terrain.
export async function localSupplement(path:string){
  const response=await fetch('./'+path,{redirect:'error'})
  if(!response.ok)throw Error('Missing local supplement '+path)
  return response.arrayBuffer()
}

export async function archivedFiles(load=localSupplement){
  const files=await releasedMetroFiles(
    '2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb',
    'd808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7',
    name=>load('trunk/'+name))
  if(!files)throw Error('Missing verified western service baseline')
  return files
}

export async function archivedTrunk(){
  return activateReleasedEast(await archivedFiles())
}
