import {Route,type Routes,type Point} from '../../web/core/route.js'
import {Session,type JourneyGround,type JourneyMode} from '../../web/travel/session.js'
import {Timetable} from '../../web/travel/service.js'

export function tramSession(mode: JourneyMode='drive'){
  const routes: Routes={},week='2026-12-14'
  type Times = {date: string; trip_id: string; arrivals: number[]; departures: number[]}
  const times: {week: string; routes: Record<string,Times[]>}={week,routes:{}}
  for(const key of ['13-0','12-0']){
    routes[key]=new Route(key,{length:350,first:25,last:325,line:key.split('-')[0],destination:'Terminus',
      points:Array.from({length:351},(_,x): Point=>[x,0,0]),speed:Array(351).fill(30),
      stops:[{code:'H0870',s:25,side:1,name:'Nihti'},{code:'NEXT',s:225,side:1,name:'Asemapäällikönkatu'},{code:'END',s:325,side:1,name:'Terminus'}]})
    times.routes[key]=[{date:week,trip_id:'same',arrivals:[100,160,220],departures:[100,160,220]}]
  }
  const ground:JourneyGround={
    spawn:(x,z)=>({x,z,y:.27}),
    surface:()=>({kind:'platform',y:.27,blocked:false}),
    move(p,dx,dz){p.x+=dx;p.z+=dz;return true},
  }
  const game=new Session(routes,new Timetable(routes,times),ground)
  game.start({mode,key:'13-0',time:70})
  return game
}
