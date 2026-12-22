// Compile with the application, never emit into the browser tree.
import {Session,isSessionSave,numberFor,other,stopPoint,
  type JourneyGround,type JourneyInput,type SessionSave,type StartOptions} from '../../src/travel/session.js'
import {Cab,type CabSave} from '../../src/travel/drive.js'
import type {Routes} from '../../src/core/route.js'
import type {Timetable} from '../../src/travel/service.js'
import type {DutyTable} from '../../src/travel/duties.js'

export function restore(g:Session,raw:unknown){
  if(!isSessionSave(raw,g.routes))return null
  g.start(raw)
  if(raw.mode==='walk')return raw.parked?.cab.s??raw.point.x
  if(raw.mode==='ride')return raw.rider.pitch+raw.offset
  return raw.manual.direction
}

export function journeys(routes:Routes,table:Timetable,duties:DutyTable,ground:JourneyGround,
  key:string,manual:CabSave,input:JourneyInput){
  const g=new Session(routes,table,ground)
  const point=stopPoint(routes[key],0)
  const starts:StartOptions[]=[
    {mode:'walk',key,point:{x:point.x,z:point.z},view:'follow'},
    {mode:'walk',key,point,parked:{key,number:638,cab:manual}},
    {mode:'drive',key:other(key),index:0,time:45000,number:640},
    {mode:'drive',key,s:manual.s,manual,view:'cab'},
    {mode:'ride',key,seat:32,view:'aisle',rider:{x:0,z:0,bearing:0,pitch:0}}
  ]
  for(const start of starts)g.start(start)
  const entry=g.boardable()
  if(entry){
    numberFor(entry)
    if(!entry.parked)g.start({mode:'ride',key:entry.key,rideId:entry.run.uid,
      offset:entry.offset,time:g.clock,s:entry.s,meters:g.meters,seat:g.seat})
    else g.board(entry)
  }
  g.follow(table.ride(key,0,g.clock),g.view)
  g.advance(1/15,input)
  if(g.takeOver()&&g.train instanceof Cab){
    g.train.toggleDoors()
    g.train.reverse()
    g.turnBack()
  }
  const save:SessionSave|null=g.save()
  const next=new Session(routes,duties)
  if(save)next.start(save)
  return next
}
