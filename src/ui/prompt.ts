import type {Session} from '../travel/session.js'
import type {MetroJourney} from '../travel/metro/journey.js'

/** The one action on offer. The HUD adds the key, pad button or touch target. */
export interface Prompt {readonly action:'transfer'|'wait'|'doors'|'reverse'|'ticket'|'bell';readonly label:string;readonly detail?:string}

/** What the driver has done at this stop, remembered until the vehicle moves. */
export interface DoorDuty {served:boolean;departing:boolean}

function onFoot(lift:string|undefined,board:()=>boolean,wait:()=>'tram'|'train'|undefined):Prompt|null{
  if(lift)return {action:'transfer',label:lift}
  if(board())return {action:'transfer',label:'Board'}
  const vehicle=wait()
  return vehicle?{action:'wait',label:'Wait for '+vehicle}:null
}

interface Offers {
  drive?:boolean
  sit?:boolean
  stand?:boolean
  /** While the doors move or lock, neither open nor closed need be true. */
  doors?:{duty:DoorDuty,open:boolean,closed:boolean,skip?:boolean}
  exit?:boolean
  end?:string
}

/** Trams, Metro and commuter trains differ only in what they can offer now. */
function choose(o:Offers):Prompt|null{
  if(o.drive)return {action:'transfer',label:'Drive'}
  if(o.sit)return {action:'transfer',label:'Sit'}
  if(o.stand)return {action:'transfer',label:'Stand up'}
  const d=o.doors
  if(d?.open&&d.duty.departing)return {action:'doors',label:'Close doors'}
  if(d?.skip&&(d.open||d.duty.served))return {action:'wait',label:'Skip the wait'}
  if(o.exit&&(!d||d.open))return {action:'transfer',label:'Step out'}
  if(d?.closed&&!d.duty.served)return {action:'doors',label:'Open doors'}
  if(o.end)return {action:'reverse',label:o.end}
  return null
}

export function surfacePrompt(g:Session,duty:DoorDuty,street?:Prompt|null,skip=false){
  const bike=g.walking&&g.bikeOffer?.()
  if(bike){
    if((bike.label==='Get off'||bike.label==='Ride bike')&&g.walker){
      const target=g.hire.destination(g.walker)
      if(!bike.full&&target&&g.hire.leaving(target.station,g.elapsed))return {action:'transfer',label:bike.label} as const
      const detail=bike.full?'Rack full':target?'Free dock · '+target.metres+' m':'No free docks'
      return {action:'transfer',label:bike.label,detail} as const
    }
    return {action:'transfer',label:bike.label} as const
  }
  if(g.walking)return onFoot((g.railLift?.()??street)?.label,()=>!!g.boardable(),()=>{
    const near=g.nearby(11)
    return near?.stop.code?g.routes[near.key].vehicle==='sm5'?'train':'tram':undefined
  })
  const t=g.train,action=g.interaction()
  const closed='interlock' in t?!t.open&&t.doors===0&&!t.interlock:t.doors===0
  const next=g.atEnd&&closed?g.continuation():null
  const end=next?next.lineChange?'Continue as '+next.line:'Return trip':undefined
  if(g.mode==='ride')return choose({drive:action==='take',sit:typeof action==='number',
    // Stand is offered when it leads somewhere. E still works between stops.
    stand:action==='stand'&&g.stop>=0&&t.doors>.78,exit:action==='exit',end})
  if(g.stop<0||Math.abs(t.speed)>=.1)return null
  return choose({doors:{duty,open:!!t.open,closed,skip},exit:action==='exit',end})
}

export function metroPrompt(j:MetroJourney,duty:DoorDuty){
  if(j.crossing)return null
  if(j.walking)return onFoot(j.lift()?.label,()=>j.canBoard(),
    ()=>!j.aboveMappedPlatform&&j.next(j.nearerTrack())?'train':undefined)
  const drive=j.facingControls
  if(j.mode==='ride')return choose({drive,exit:j.canAlight()})
  const here=j.train?.stop!==undefined&&!j.turning,open=here&&j.doorOpen
  return choose({doors:{duty,open,closed:here&&!open&&!j.manualReadout.locking},exit:open&&j.canAlight(),
    end:j.canChangeCab?'Change ends':j.canTurn?'Turn back':undefined})
}
