import {Cab} from '../travel/drive.js'
import {clock} from '../core/route.js'
import type {Session} from '../travel/session.js'
import type {Underground} from '../scene/metro-world.js'

type Effect={firstRide?:boolean;message?:string;duration?:number;transition?:boolean;cab?:boolean;save?:boolean}

/** Run a passenger or driver command. A key with nothing to do stays quiet;
 * only a driver pressing a real control hears why it is locked. */
export function journeyCommand(name:string,game:Session,metro?:Pick<Underground,'journey'|'stepOff'>&Partial<Pick<Underground,'reverse'>>):Effect|undefined{
  const train=metro?.journey,active=train??game
  if(name==='doors'&&active.mode==='drive'){
    const result=train?train.doorCommand():game.train instanceof Cab?game.train.toggleDoors():undefined
    return result==='moving'?{message:'Stop first'}:result==='platform'?{message:'Not at a platform'}:{}
  }
  if(name==='take')return active.takeOver()?{transition:true}:{}
  if(name==='transfer'){
    const bike=!train&&game.walking&&game.bikeOffer?.()
    if(bike&&game.walker){
      const result=game.hire.use(bike,game.walker)
      game.velocity.x=game.velocity.z=0
      return {...result,duration:3500,transition:true}
    }
    if(train?.crossing||train?.lift(true)||(!train&&game.walking&&game.railLift?.(true)))return {}
    const action=train?null:game.interaction()
    if(action==='take'||train?.facingControls)return journeyCommand('take',game,metro)
    if(active.walking)return active.board()?{transition:true}:{}
    if(action==='stand')game.stand()
    else if(typeof action==='number'){
      game.seat=action
      game.view='saloon'
    }else if(!(metro?metro.stepOff():game.alight()))return {}
    return {transition:true}
  }
  // The clock jumps to the next departure, so say where it landed.
  if(name==='wait'&&active.walking)return active.wait()?{message:clock(active.clock),duration:1500}:{}
  if(name==='rate'&&active.mode==='ride'){
    if(!train?.crossing)active.rate=active.rate>=8?1:active.rate*2
    return {}
  }
  if(name==='reverse'&&active.mode==='drive'){
    if(train){
      if(train.changingEnds)return {}
      if(train.turnbackGap)return {message:'Move forward '+train.turnbackGap.toFixed(1)+' m'}
      const changing=train.canChangeCab
      if(!(metro?.reverse?.()??train.reverse()))return {}
      return changing?{transition:true}:{save:true}
    }
    const cab=game.train
    if(!(cab instanceof Cab))return
    if(game.atEnd&&!cab.open&&cab.doors===0&&game.turnBack())return {cab:true,save:true}
    if(!cab.reverse())return {message:'Stop and close the doors first'}
    return {cab:true,message:cab.direction<0?'Reverse':'Forward'}
  }
}
