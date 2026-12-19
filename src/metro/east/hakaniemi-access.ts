import type {MetroData} from '../data.js'

export const HAKANIEMI='1000105'
export const HAKANIEMI_A='n189412266'
export const HAKANIEMI_D='n189415882'

// The release's GTFS week and the November station diagram describe the
// same December operating snapshot. This is not a forecast of the works'
// end date, and must not silently reinterpret unrelated archive builds.
const decemberSnapshot='2026-12-14'
export type HakaniemiAccess='platform'|'market-hall-only'|'closed'
export function hakaniemiAccess(week:string,station:string,entrance:string,label?:string):HakaniemiAccess{
  if(week!==decemberSnapshot||station!==HAKANIEMI)return 'platform'
  if(entrance===HAKANIEMI_D||label==='D'||label==='E')return 'market-hall-only'
  if(label==='C'||label==='F'||label==='market-hall-link')return 'closed'
  return 'platform'
}

// Only affect journey/dispatch metadata. The authoritative archive and
// the market-side street/art geometry still retain their original door.
export function hakaniemiPlatformData(data:MetroData):MetroData{
  if(data.week!==decemberSnapshot)return data
  const stations=data.stations.map(s=>{
    if(s.id!==HAKANIEMI)return s
    const entrances=s.entrances.filter(e=>hakaniemiAccess(data.week,s.id,e.id,e.label)==='platform')
    return entrances.length===s.entrances.length?s:{...s,entrances}
  })
  return stations.some((s,i)=>s!==data.stations[i])?{...data,stations}:data
}
