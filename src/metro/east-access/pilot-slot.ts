import {itisASlot,itisBSlot,itisCSlot,itisDSlot} from '../itakeskus/a-preview.js'
import {siiliASlot} from '../siilitie/a-preview.js'
import {siiliBSlot} from '../siilitie/b-dispatch.js'

// A loopback can mount both surveyed east approaches for QA. Keep its
// Continue separate from each standalone proof and the normal game.
export function nativeEastPilotSlot(stage:{itisAPilot:boolean;itisBPilot?:boolean;itisCPilot?:boolean;itisDPilot?:boolean;siiliAPilot:boolean;siiliBPilot?:boolean}){
  // D is an outdoor-only harness. Combinations cannot create a new
  // checkpoint slot; the native-room guard quarantines their storage.
  if(stage.itisDPilot)return itisDSlot
  if(stage.itisCPilot)return stage.itisAPilot||stage.itisBPilot||stage.siiliAPilot||stage.siiliBPilot?
    'session-east-with-itis-c-local-proof':itisCSlot
  if(stage.itisBPilot)return stage.itisAPilot||stage.siiliAPilot||stage.siiliBPilot?'session-east-with-itis-b-local-proof':itisBSlot
  if(stage.siiliBPilot)return stage.itisAPilot||stage.siiliAPilot?'session-east-doors-combined-local-proof':siiliBSlot
  return stage.itisAPilot&&stage.siiliAPilot?'session-east-a-combined-local-proof':
    stage.itisAPilot?itisASlot:stage.siiliAPilot?siiliASlot:undefined
}
