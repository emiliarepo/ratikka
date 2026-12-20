import * as T from 'three'
import {cabDesk} from './desk.js'
import {saloon} from './saloon.js'
import {centres,floorAt,lengths,seats} from './interior.js'
import {createTrain,LENGTH} from './index.js'
import type {Service,VehicleState} from '../tram/index.js'

export function runningTrain({line,destination,detail,number}:Service & {number:number}){
  const sections=lengths.map(length=>({length,group:new T.Group()}))
  const train=createTrain({line,destination,number,detail:detail==='high'?1:0},sections.map(s=>s.group))
  const trainDesk=detail==='high'?cabDesk(sections):undefined
  let rooms:ReturnType<typeof saloon>|undefined
  function inside(visible:boolean){
    if(visible)rooms??=saloon(sections)
    trainDesk?.visible(visible)
    for(const shell of train.shells)shell.visible=!visible
    rooms?.visible(visible)
  }
  return {
    group:train.group,sections,trainDesk,livery:'sm5' as const,length:LENGTH,fleetNumber:number,inside,
    seats:seats.map(s=>({...s,z:s.z-centres[s.section],floor:floorAt(s.z),yaw:s.facing===1?0:Math.PI})),
    driverEye:{section:0,position:new T.Vector3(0,2.48,-7.47),yaw:0},
    passengerEye:{section:1,position:new T.Vector3(0,2.19,0),yaw:0},
    update(state:VehicleState={}){
      const {doors,doorSide,night,reverse}=state
      trainDesk?.draw(state)
      rooms?.draw(state)
      train.update({night,doors,side:doorSide,leading:!reverse})
    },
    dispose(){
      rooms?.dispose()
      trainDesk?.dispose()
      train.dispose()
    }
  }
}
