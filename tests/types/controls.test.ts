// Compile-only contracts for the input boundary and its consumers.
import type {Session,JourneyInput} from '../../src/travel/session.js'
import {Controls,type ControlPlayer,type ControlCommand,type ControlAxes} from '../../src/ui/controls.js'
import {Controller,type PadAction,type PadNavigation,type PadMode} from '../../src/ui/gamepad/input.js'
import {createDesk,type DeskCommand} from '../../src/vehicles/desk/index.js'

export function frame(app:ControlPlayer,now:number,dt:number){
  const input=new Controls(app)
  const session:Session=app.game
  input.pad.poll(app,now,dt)
  const axes:ControlAxes=input.sample(dt)
  const journey:JourneyInput=axes
  session.advance(dt,journey)
  const desk=createDesk(app.stage,(command:DeskCommand)=>app.action(command))
  desk.sample(axes)
  input.release({pointerId:1})
  const key:string|undefined=input.keyFor('transfer')
  return {key,lift:axes.lift,turn:axes.turn,slow:axes.slow}
}

export function pad(pads:readonly (Gamepad|null)[],mode:PadMode){
  const controller=new Controller()
  const action:PadAction|PadNavigation|''=controller.sample(pads,mode,0,false)
  return action
}

type Check<T extends true>=T
export type PadCommandsReachPlayer=Check<PadAction extends ControlCommand?true:false>
export type NoMenuCommandsInPlay=Check<Extract<ControlCommand,PadNavigation> extends never?true:false>
export type NoUnknownCommands=Check<string extends ControlCommand?false:true>
export type NoMenuMode=Check<'menu' extends PadMode?false:true>
