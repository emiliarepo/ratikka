import {Cab,DOOR_DOCKING_METRES} from '../core/drive.js'
import {clock} from '../core/route.js'
import type {Session} from '../core/session.js'
import type {Underground} from '../metro/world.js'

type Effect={message?:string;duration?:number;transition?:boolean;cab?:boolean;save?:boolean}

// E also works lifts. Stay quiet in a moving car and in halls no train reaches.
function besideLift(game:Session,train?:Underground['journey']){
  if(train)return train.aboveMappedPlatform
  return !!game.walker&&game.ground?.passageSurface?.canSave?.(game.walker)===false
}

export function journeyCommand(name:string,game:Session,metro?:Pick<Underground,'journey'|'stepOff'>&Partial<Pick<Underground,'reverse'>>):Effect|undefined{
  const train=metro?.journey,active=train??game
  if(name==='doors'&&active.mode==='drive'){
    const result=train?train.doorCommand():game.train instanceof Cab?game.train.toggleDoors():undefined
    if(result==='moving')return {message:'Come to a complete stop first.'}
    if(result==='platform')return {message:train?'Stop at the platform marker.':'Stop within '+DOOR_DOCKING_METRES+' m of a platform marker.'}
    return {}
  }
  if(name==='take'){
    if(train?.needsFrontCar)return {message:'Step out at a stop and board the front car to drive.'}
    if(train?.changingEnds&&!train.canTakeOver)return {message:'Walk to the opposite cab.'}
    return active.takeOver()?{transition:true}:{message:train?
      'Walk to the front car at a stop with the doors open.':'Take the controls while riding a tram.'}
  }
  if(name==='transfer'||name==='board'){
    if(train?.crossing||train?.lift(true)||(!train&&game.walking&&game.railLift?.(true)))return {}
    const action=train?null:game.interaction()
    if(action==='take')return journeyCommand('take',game)
    if(active.walking){
      if(!active.board())return besideLift(game,train)?{}:{message:train?'Stand beside an open train door.':'Wait on the platform beside an open tram.'}
    }else if(action==='stand')game.stand()
    else if(typeof action==='number'){
      game.seat=action
      game.view='saloon'
    }else if(metro){
      return metro.stepOff()?{}:{message:'Step out beside an open door at a stop.'}
    }else if(!game.alight())return {message:game.standing?
      'Look down at a free seat or walk to the active cab.':'Step out when the doors are open at a stop.'}
    return {transition:true}
  }
  if(name==='wait'&&active.walking){
    if(active.wait())return {message:(train?'Next train · ':'Next tram · ')+clock(active.clock),duration:1500}
    return {message:train?'Stand on a departure platform.':'Stand closer to a tram stop.'}
  }
  if(name==='rate'&&active.mode==='ride'){
    if(train?.crossing)return {}
    active.rate=active.rate>=8?1:active.rate*2
    return {message:'Journey speed · '+active.rate+'×',duration:1300}
  }
  if((name==='reverse'||name==='return')&&active.mode==='drive'){
    if(train){
      const changing=train.canChangeCab
      if(train.changingEnds)return {message:'Walk to the opposite cab and take the controls.'}
      if(train.turnbackGap)return {message:'Move forward '+train.turnbackGap.toFixed(2)+' m to the turnback mark.'}
      if(!(metro?.reverse?.()??train.reverse()))return {message:'A terminating M2 can turn back at Tapiola after the doors close.'}
      return changing?{transition:true,message:'Walk through the train to the opposite cab.'}:
        {save:true,message:'Tapiola · Turnback siding'}
    }
    const cab=game.train
    if(!(cab instanceof Cab))return
    if(game.atEnd&&!cab.open&&cab.doors===0&&game.turnBack())
      return {cab:true,save:true,message:game.route.line+' · '+game.route.destination}
    if(name==='return')return {message:'Stop at the terminus and close the doors to change direction.'}
    if(!cab.reverse())return {message:'Stop and close the doors to change direction.'}
    return {cab:true,message:game.stock!=='x54'?(cab.direction<0?'Reverse shunt':'Forward'):
      cab.direction<0?'Rear cab · reverse':'Front cab · forward'}
  }
}
