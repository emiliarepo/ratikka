import type {Session} from '../travel/session.js'
import type {MetroJourney} from '../travel/metro/journey.js'

/** The one action on offer. The HUD adds the key, pad button or touch target. */
export interface Prompt {readonly action:'transfer'|'wait'|'doors'|'reverse'|'ticket'|'bell';readonly label:string}

/** What the driver has done at this stop, remembered until the vehicle moves. */
export interface DoorDuty {served:boolean;departing:boolean}

interface Offers {
  lift?:string
  board?:boolean
  wait?:'tram'|'train'
  drive?:boolean
  sit?:boolean
  stand?:boolean
  close?:boolean
  skip?:boolean
  exit?:boolean
  open?:boolean
  end?:string
}

/** Trams, Metro and commuter trains differ only in what they can offer now. */
export function choose(o:Offers):Prompt|null{
  if(o.lift)return {action:'transfer',label:o.lift}
  if(o.board)return {action:'transfer',label:'Board'}
  if(o.wait)return {action:'wait',label:'Wait for '+o.wait}
  if(o.drive)return {action:'transfer',label:'Drive'}
  if(o.sit)return {action:'transfer',label:'Sit'}
  if(o.stand)return {action:'transfer',label:'Stand up'}
  if(o.close)return {action:'doors',label:'Close doors'}
  if(o.skip)return {action:'wait',label:'Skip the wait'}
  if(o.exit)return {action:'transfer',label:'Step out'}
  if(o.open)return {action:'doors',label:'Open doors'}
  if(o.end)return {action:'reverse',label:o.end}
  return null
}

export function surfacePrompt(g:Session,duty:DoorDuty,street?:Prompt|null,skip=false){
  if(g.walking){
    const lift=(g.railLift?.()??street)?.label
    if(lift)return choose({lift})
    if(g.boardable())return choose({board:true})
    const near=g.nearby(11)
    return choose({wait:near?.stop.code?g.routes[near.key].vehicle==='sm5'?'train':'tram':undefined})
  }
  const t=g.train,action=g.interaction()
  const closed='interlock' in t?!t.open&&t.doors===0&&!t.interlock:t.doors===0
  const next=g.atEnd&&closed?g.continuation():null
  const end=next?next.lineChange?'Continue as '+next.line:'Return trip':undefined
  if(g.mode==='ride')return choose({drive:action==='take',sit:typeof action==='number',
    // Stand is offered when it leads somewhere. E still works between stops.
    stand:action==='stand'&&g.stop>=0&&t.doors>.78,exit:action==='exit',end})
  if(g.stop<0||Math.abs(t.speed)>=.1)return null
  return choose({close:!!t.open&&duty.departing,skip:skip&&(!!t.open||duty.served),
    exit:!!t.open&&action==='exit',open:closed&&!duty.served,end})
}

export function metroPrompt(j:MetroJourney,duty:DoorDuty){
  if(j.crossing)return null
  if(j.walking){
    const lift=j.lift()?.label
    if(lift)return choose({lift})
    if(j.canBoard())return choose({board:true})
    return choose({wait:!j.aboveMappedPlatform&&j.next(j.nearerTrack())?'train':undefined})
  }
  const drive=j.facingControls
  if(j.mode==='ride')return choose({drive,exit:j.canAlight()})
  const {locking}=j.manualReadout,here=j.train?.stop!==undefined&&!j.turning
  return choose({close:here&&j.doorOpen&&duty.departing,exit:here&&j.doorOpen&&j.canAlight(),
    open:here&&!j.doorOpen&&!locking&&!duty.served,
    end:j.canChangeCab?'Change ends':j.canTurn?'Turn back':undefined})
}
