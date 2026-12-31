import {complete} from '../../core/works.js'
import * as T from 'three'
import {trainDesk,trainSeat} from './desk.js'
import {furnished,saloon} from './saloon.js'
import {hallOf,look} from './room.js'
import {dayIn} from '../saloon/daylit.js'
import {trainSteps,trainTypes} from './index.js'
import type {TrainStock} from '../train-type.js'
import type {Service,VehicleState} from '../artic/index.js'
import {cabIn} from '../saloon/cab-glass.js'
import {driverSeat} from '../desk/console.js'
import type {Lamps} from './coupling.js'

export function runningTrain(...args:Parameters<typeof runningTrainSteps>){
  return complete(runningTrainSteps(...args))
}
export function* runningTrainSteps({line,destination,detail,number}:Service & {number:number},stock:TrainStock='sm5'){
  const {room,trim,nose,leaf}=trainTypes[stock],{lengths,centres,seats,floorAt,doorCentres}=room
  const eye=trainSeat(stock),sections=lengths.map(length=>({length,group:new T.Group()}))
  const train=yield* trainSteps({stock,line,destination,number,detail:detail==='high'?1:0},sections.map(s=>s.group))
  const desk=detail==='high'?trainDesk(sections,stock,trainTypes[stock],{line,destination},
    lengths.map((length,i)=>doorCentres.filter(z=>Math.abs(z-centres[i])<length/2).length)):undefined
  // Trains are never seen through their windscreens, so the desk shows only to whoever is inside.
  desk?.visible(false)
  // Its light takes a second to work out, so that is done before somebody steps in.
  if(detail==='high'&&furnished(trim))for(const [i,{group}] of sections.entries())yield* dayIn(group,hallOf(i,room,leaf),look)
  let rooms:ReturnType<typeof saloon>|undefined
  const local=new T.Vector3()
  const driverEye={section:0,position:new T.Vector3(eye.x,eye.y,eye.z+room.half-nose.tip-lengths[0]/2),yaw:0,pitch:driverSeat.pitch}
  const cabs=[0,sections.length-1].map(i=>{
    const {x,z}=driverEye.position,y=driverEye.position.y+(nose.seat??0)
    return cabIn(sections[i].group,{eye:{x,y,z:i?-z:z},desk:y-.52,top:y+.68,crew:number},!i)
  })
  function inside(visible:boolean,freeEye?:T.Vector3){
    // A free camera can leave the saloon while the selected view is still cab.
    if(freeEye)visible=sections.some(({group,length})=>{
      group.worldToLocal(local.copy(freeEye))
      return Math.abs(local.x)<1.6&&Math.abs(local.z)<length/2&&local.y>.5&&local.y<3.9
    })
    if(visible)rooms??=saloon(sections,room,trim,leaf)
    desk?.visible(visible)
    for(const shell of train.shells)shell.visible=!visible
    rooms?.visible(visible)
  }
  return {
    group:train.group,sections,livery:'train' as const,length:room.half*2,fleetNumber:number,inside,repaint:train.repaint,
    seats:seats.map(s=>({...s,z:s.z-centres[s.section],floor:floorAt(s.z),yaw:s.facing===1?0:Math.PI})),
    driverEye,
    passengerEye:{section:1,position:new T.Vector3(0,2.19,0),yaw:0},
    update(state:VehicleState & {lamps?:Lamps,direction?:number}={}){
      const {doors,doorSide,night,reverse,lamps='both',direction=1}=state
      desk?.draw(state)
      rooms?.draw(state)
      // Of several units, the first has the driver.
      const first=lamps==='both'||lamps!=='none'&&(lamps==='front')===(direction>0)
      for(const [i,drive] of cabs.entries())drive(first&&(i===1)===!!reverse)
      train.update({night,doors,side:doorSide,leading:!reverse,
        // The front of the route is where a train going backwards has its red lamps.
        lamps:lamps==='front'||lamps==='rear'?(lamps==='front')===(direction>0)?'white':'red':lamps})
    },
    dispose(){
      rooms?.dispose()
      desk?.dispose()
      train.dispose()
    }
  }
}
