import {driverReadout} from '../core/driver-controls.js'
import type {Session,SessionTraffic} from '../core/session.js'
import type {StationCue} from '../metro/access/walk-surface.js'
import type {ShiftSummary} from '../core/shift.js'
import {displayService} from '../core/depot.js'
import {interior} from '../core/stock.js'
import {berth,clock,clamp} from '../core/route.js'

const metres=(d:number)=>d<999.5?Math.round(d)+' m':(d/1000).toFixed(1)+' km'

/** Screen bearing to the nearest usable doorway. Positive angles turn right. */
export function relativeDoor(player:{x:number,z:number,bearing:number},door:{x:number,z:number}){
  const angle=Math.atan2(door.x-player.x,player.z-door.z)-player.bearing
  return Math.round(Math.atan2(Math.sin(angle),Math.cos(angle))*180/Math.PI)
}

export function boardingDirection(g:Session,board:SessionTraffic){
  const p=g.walker
  if(!p)return null
  const stop=interior(board.stock).entrance(g.routes[board.key],board,p)
  if(!stop)return null
  const {x,z}=stop.d.point(1.2)
  const angle=relativeDoor(p,{x,z})
  return {angle,distance:metres(Math.hypot(x-p.x,z-p.z))}
}

export function journey(g:Session,streetLift?:StationCue){
  const t=g.train,drive=g.mode==='drive',ride=g.mode==='ride',walk=g.walking
  const speed=Math.abs(t.speed),rest=speed<.1,at=g.stop,here=at>=0&&rest
  const near=walk?g.nearby(57):null
  const board=walk?g.boardable():null
  const next=here?at:g.next
  const route=near?g.routes[near.key]:g.route
  const shown=!walk&&ride?displayService(g.route,g.ride?.run,t):displayService(route)
  const stop=near?.stop??(!walk?route.stops[next]:undefined)
  const distance=near?.distance??(stop?Math.abs(stop.s-t.s):0)
  const prev=route.stops[next-(t.direction??1)]
  const progress=walk?0:here?1:prev&&stop?clamp(1-distance/Math.max(1,Math.abs(stop.s-prev.s)),0,1):0
  const until='until' in t?t.until??0:0
  let status=''
  if(stop){
    if(walk)status=distance<6?(stop.code?stop.code+' · ':'')+(route.destination??'Platform'):'Platform · '+metres(distance)
    else if(shown.phase==='depot-leg')status='Depot run · '+shown.destination
    else if(here)status=ride&&t.doors>.78&&until>0?'Departs in '+Math.ceil(until)+' s':
      g.atEnd?'Terminus':t.doors>.78&&drive?(t.doorSide>0?'Doors right':'Doors left'):stop.code?'At stop · '+stop.code:'At stop'
    else status='Next · '+metres(distance)
  }
  const lift=walk?g.railLift?.()??streetLift:undefined
  const action=lift?'lift':g.interaction()
  const readout=driverReadout(speed,drive?g.route.pose(t.s).limit:0,t.open,drive?t.doors:0,drive?t.interlock??0:0)
  const {closing,locking,limit}=readout,over=drive&&readout.over
  const doors=drive&&(here||t.doors>0||locking)
  const boarding=board?boardingDirection(g,board):null
  const nearby=!!near&&near.distance<11
  let warning='',detail=''
  let card:ShiftSummary|null=null
  if(drive){
    if('emergency' in t&&t.emergency)warning='Emergency brake'
    else if('slip' in t&&t.slip>.35)warning='Wheel slip'
    else if(over)warning='Slow to '+limit+' km/h'
    else if(!rest&&at>=0&&speed<2.1)warning='Stop here'
    else if(!rest&&speed>1&&distance<speed*speed/2.34+speed*1.35+6)warning='Brake for stop'
    else if(rest&&(t.direction??1)<0)status=g.stock!=='x54'?'Reverse shunt':'Rear cab · reverse'
    if(g.atEnd){
      const shift=g.shiftSummary()
      if(shift&&shift.stopsServed>0)card=shift
    }
  }else if(board){
    const boardShown=board.parked?null:displayService(g.routes[board.key],board.run,board)
    detail=board.parked?(board.stock==='sm5'?'Your train · ':'Your tram · ')+(g.parked?.number??g.number):boardShown!.line+' · '+boardShown!.destination
  }else if(near&&nearby&&near.stop.code){
    const arr=g.table.nextAt(berth(route,near.stop),g.clock,1,near.key)[0]
    if(arr)detail=arr.line+' '+arr.destination+' · '+clock(arr.departure)
  }
  if(lift)detail=''
  const onward=card?g.continuation():null
  return {card,onward,railLift:lift,drive,walk,ride,here,near,nearby,board,boarding,line:shown.line,name:stop?.name??stop?.code,status,progress,
    action,doors,closing,locking,doorLabel:readout.label,warning,detail,limit,over,speed:readout.speed,
    terminal:!walk&&g.atEnd&&!locking&&!t.open,
    transfer:lift?.label??(typeof action==='number'?'Sit · '+(action+1):action==='stand'?'Stand up':action==='take'?'Drive':'Step out')}
}

export function metroGuidance(g:import('../metro/journey.js').MetroJourney){
  const t=g.train,drive=g.mode==='drive',ride=g.mode==='ride',walk=g.walking
  const stop=t?.stop,here=stop!==undefined,index=stop??t?.next??g.index()
  const station=g.route.stations[index]??g.station
  const lift=g.lift(),board=walk&&!lift&&g.canBoard(true)
  const readout=g.manualReadout
  const terminal=g.canTurn||g.canChangeCab
  const near=walk&&!g.aboveMappedPlatform&&!lift&&!board?g.next(g.nearerTrack()):undefined
  const left=here&&t?Math.max(0,Math.ceil(g.seconds(t,stop))):0
  const distance=t&&!g.turning?Math.max(0,(g.route.stops[index]?.s??t.s)-t.s):0
  const previous=g.route.stops[index-1],target=g.route.stops[index]
  const progress=walk?0:here?1:target&&previous?clamp(1-distance/(target.s-previous.s),0,1):0
  const take=g.canTakeOver,exit=!g.crossing&&g.canAlight()
  const action=lift?'lift':exit?'exit':null
  let status=station.sv,detail='',warning=''
  if(walk){
    if(near)detail=near.trip.line+' '+near.trip.fi+' · '+clock(near.depart)
  }else if(t){
    if(g.turning){
      const wait=g.shuntWait
      status=g.canChangeCab?'Change ends':wait?'Departs in '+wait+' s':'Shunting'
      detail='Tapiola · Turnback siding'
      if(g.changingEnds){
        status=g.crossing?'Cab access':take?'Return cab':'Return cab · '+metres(g.returnCabDistance)
        detail=g.crossing||take?'':'Walk to the opposite end of the train'
      }
    }else if(g.crossing)status=drive?'Cab access':'Doorway'
    else if(here){
      const last=stop===g.route.stops.length-1
      status=last?'Terminus':left?'Departs in '+left+' s':t.run.trip.fi
      if(ride&&!last&&g.service.corridors.length>1&&left)status=t.run.trip.fi+' · '+status
      if(drive&&last&&!terminal){
        if(g.turnbackGap){
          status='Forward · '+g.turnbackGap.toFixed(2)+' m'
          detail='Ease forward to the turnback mark'
        }else detail=t.doors?'Step out, or close the doors':left?'Wait '+left+' s for departure':'Open the doors to step out'
      }
      if(ride&&!exit)detail='Walk to an open door to step out.'
      if(ride&&!g.canReachCab&&!last)detail=g.needsFrontCar?'Board the front car from the platform to drive.':'Walk to the front of the train to drive.'
    }else{
      status='Next · '+metres(distance)
      if(drive&&t.speed>1&&distance<t.speed*t.speed/2.5+t.speed*.8)warning='Brake for stop'
    }
  }
  const transfer=lift?.label??'Step out'
  return {drive,walk,ride,here,lift,nearby:!!near,board,boarding:null,line:t?.run.trip.line??'M',name:station.fi,
    status,progress,action,take,doors:drive&&here&&!g.crossing,locking:readout.locking,doorLabel:readout.label,
    warning,detail,limit:readout.limit,over:readout.over,speed:readout.speed,terminal,transfer,card:null,onward:null}
}
