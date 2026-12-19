import type {SessionSave} from '../../core/session.js'
import type {MetroSave} from '../journey.js'
import {SIILI_B} from './survey.js'

export const siiliJointContinueSlot='session-siili-joint-choice-local-proof'
export const siiliJointCheckpoints={
  street:'session-siili-joint-street-local-proof',
  a:'session-siili-joint-a-local-proof',
  regular:'session-siili-joint-regular-local-proof',
} as const

/** The selector is distinct from the data. An active B is explicitly
 * unavailable, not an invisible fallback to an older A or street save. */
export function readSiiliJointContinue(read:(key:string)=>unknown,
    validate:(value:unknown)=>MetroSave|SessionSave|null){
  const kind=read(siiliJointContinueSlot)
  if(kind!=='street'&&kind!=='a'&&kind!=='regular')return null
  const save=validate(read(siiliJointCheckpoints[kind]))
  return save&&siiliJointSaveKind(save)===kind?save:null
}

export function siiliJointSaveKind(save:MetroSave|SessionSave){
  if(!('kind' in save))return 'street' as const
  if(save.eastAccess?.entrance===SIILI_B)return 'blocked-b' as const
  return save.siiliA?'a' as const:'regular' as const
}
