import {approach,clamp,kmh} from '../core/route.js'

/** Common commands, independently of the vehicle, route or timetable. */
export interface DriveInput {power?:number;brake?:number;emergency?:boolean}
export type PassengerDoorCommand='moving'|'platform'|'opening'|'closing'
export interface PassengerDoorTiming {openSeconds:number;closeSeconds:number}

export function passengerDoorCommand(open:boolean,stopped:boolean,docked:boolean):PassengerDoorCommand{
  if(!stopped)return 'moving'
  if(!open&&!docked)return 'platform'
  return open?'closing':'opening'
}

/** The stock owns its motor speeds and lock delay; the operator state is shared. */
export function passengerDoorFrame(position:number,open:boolean,interlock:number,dt:number,timing:PassengerDoorTiming){
  const doors=approach(position,open?1:0,dt/(open?timing.openSeconds:timing.closeSeconds))
  if(doors===0)interlock=Math.max(0,interlock-dt)
  return {doors,interlock,locked:open||doors>0||interlock>0}
}

export function driverDemand({power=0,brake=0,emergency=false}:DriveInput,locked:boolean){
  const appliedBrake=emergency?1:clamp(brake,0,1)
  return {brake:appliedBrake,emergency,traction:locked||appliedBrake>0?0:clamp(power,0,1)}
}

export function passengerDoorStatus(open:boolean|undefined,position:number,interlock=0){
  const closing=!open&&position>0
  const locking=!open&&(closing||interlock>0)
  return {closing,locking,label:closing?'Closing…':locking?'Locking…':open?'Close doors':'Open doors'}
}

/** Both layouts show the same units and door phase. A route supplies
 * its own speed limit in km/h; a vehicle supplies its own actual state. */
export function driverReadout(speed:number,limit:number,open:boolean|undefined,doors:number,interlock=0){
  const kph=kmh(speed)
  return {speed:Math.round(kph),limit,over:kph>limit+.5,...passengerDoorStatus(open,doors,interlock)}
}
