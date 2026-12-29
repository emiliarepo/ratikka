import {complete} from '../../core/works.js'
import * as T from 'three'
import {cabDesk} from './desk.js'
import {saloon} from './saloon.js'
import {trainSteps,trainTypes} from './index.js'
import type {TrainStock} from '../train-type.js'
import type {Service,VehicleState} from '../artic/index.js'
import type {Lamps} from './coupling.js'

export function runningTrain(...args:Parameters<typeof runningTrainSteps>){
  return complete(runningTrainSteps(...args))
}
export function* runningTrainSteps({line,destination,detail,number}:Service & {number:number},stock:TrainStock='sm5'){
  const {room,trim}=trainTypes[stock],{lengths,centres,seats,floorAt,deskBack,doorCentres}=room
  const sections=lengths.map(length=>({length,group:new T.Group()}))
  const train=yield* trainSteps({stock,line,destination,number,detail:detail==='high'?1:0},sections.map(s=>s.group))
  const trainDesk=detail==='high'?cabDesk(sections,stock,deskBack,
    lengths.map((length,i)=>doorCentres.filter(z=>Math.abs(z-centres[i])<length/2).length)):undefined
  // The desk is wider than the nose, so it shows only to whoever is inside.
  trainDesk?.visible(false)
  let rooms:ReturnType<typeof saloon>|undefined
  const local=new T.Vector3()
  function inside(visible:boolean,freeEye?:T.Vector3){
    // A free camera can leave the saloon while the selected view is still cab.
    if(freeEye)visible=sections.some(({group,length})=>{
      group.worldToLocal(local.copy(freeEye))
      return Math.abs(local.x)<1.6&&Math.abs(local.z)<length/2&&local.y>.5&&local.y<3.9
    })
    if(visible)rooms??=saloon(sections,room,trim)
    trainDesk?.visible(visible)
    for(const shell of train.shells)shell.visible=!visible
    rooms?.visible(visible)
  }
  return {
    group:train.group,sections,trainDesk,livery:'train' as const,length:room.half*2,fleetNumber:number,inside,repaint:train.repaint,
    seats:seats.map(s=>({...s,z:s.z-centres[s.section],floor:floorAt(s.z),yaw:s.facing===1?0:Math.PI})),
    driverEye:{section:0,position:new T.Vector3(0,2.48,2.555-lengths[0]/2+deskBack),yaw:0,pitch:-.187},
    passengerEye:{section:1,position:new T.Vector3(0,2.19,0),yaw:0},
    update(state:VehicleState & {lamps?:Lamps,direction?:number}={}){
      const {doors,doorSide,night,reverse,lamps='both',direction=1}=state
      trainDesk?.draw(state)
      rooms?.draw(state)
      train.update({night,doors,side:doorSide,leading:!reverse,
        // The front of the route is where a train going backwards has its red lamps.
        lamps:lamps==='front'||lamps==='rear'?(lamps==='front')===(direction>0)?'white':'red':lamps})
    },
    dispose(){
      rooms?.dispose()
      trainDesk?.dispose()
      train.dispose()
    }
  }
}
