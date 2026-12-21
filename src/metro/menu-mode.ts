import type {MetroData} from './data.js'
import {eastAccess,eastSessionSlot} from './east-access/contract.js'
import {isMetroSaveLike,type MetroSave} from './journey.js'
import {record} from '../core/rc.js'

export const eastJourneySlot='session-east-trunk'
export const eastCabPracticeSlot='session-east-trunk-cab-practice'

/** Only the released, verified atlas enables the two game menu roles. */
export function releasedEast(data:MetroData|undefined){
  const atlas=eastAccess(data)
  return !!atlas&&'production' in atlas&&atlas.production===true
}

export function legacyEastCabPreview(data:MetroData|undefined){
  const atlas=eastAccess(data)
  return !!atlas&&'cabPractice' in atlas&&atlas.cabPractice===true
}

export function journeySlot(data:MetroData|undefined){
  if(data?.easternBranch)return 'session-east-'+data.easternBranch
  return releasedEast(data)?eastJourneySlot:eastSessionSlot(data)
}

export function cabCheckpoint(session:MetroSave){
  return {v:1,kind:'metro-cab-practice',session} as const
}

export function readCabCheckpoint(value:unknown){
  if(!record(value)||value.v!==1||value.kind!=='metro-cab-practice'||!isMetroSaveLike(value.session))return null
  return value.session
}

/** An old scheduled save with manual dispatch holds cannot join the live pocket. */
export function legacyCabJourney(value:unknown){
  return isMetroSaveLike(value)&&(value.mode==='drive'||!!value.holds?.length)?value:null
}
