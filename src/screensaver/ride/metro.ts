import type {MetroRoute,MetroService} from '../../travel/metro/service.js'
import type {MetroStart} from '../../travel/metro/journey.js'
import type {MetroView} from '../../scene/lens.js'
import type {MetroClient} from '../../scene/metro-client.js'
import type {Stage} from '../../scene/stage.js'
import {LONGEST} from './sights.js'
import type {Candidate,Random} from './cast.js'

export interface MetroRide extends Candidate {metro:MetroStart}
type Along=Pick<MetroRoute['direction'],'surface'|'underpass'|'corridorSections'>

/** Whether the track is under the open sky here. */
export function daylight({surface,underpass,corridorSections}:Along,s:number){
  const span=corridorSections?.find(p=>p.fromS<=s&&s<=p.toS)
  if(span)return span.kind!=='covered'
  return !!surface&&s>surface[0]&&s<surface[1]&&!(underpass&&s>underpass[0]&&s<underpass[1])
}
/** A few departures to choose from. Not all, or the Metro would crowd out the trams. */
export function metroRides({corridors,forLine}:Pick<MetroService,'corridors'|'forLine'>,time:number,random:Random,many=6):MetroRide[]{
  const out:MetroRide[]=[]
  for(let tries=0;tries<many*3&&out.length<many;tries++){
    const pair=corridors[Math.min(corridors.length-1,Math.floor(random()*corridors.length))]
    const direction=random()<.5?0:1 as const,route=pair[direction],index=Math.floor(random()*(route.stops.length-1))
    // Not every line serves every station, so take the train that calls here next.
    const {run,depart}=route.next(index,time),{line}=run.trip
    // Nothing runs at night.
    if(forLine(line)!==pair||depart-time>900||run.last-index<1)continue
    let sky=0
    for(let d=0;d<1800;d+=100)if(daylight(route.direction,route.stops[index].s+d))sky+=1/18
    out.push({id:['metro',line,direction,index].join(' '),line,vehicle:'metro',start:0,seconds:Math.min(LONGEST,(run.last-index)*80),
      beauty:.55+.35*sky,place:route.stations[index].fi,metro:{mode:'ride',index,direction,line,time}})
  }
  return out
}

export interface Position {s:number;speed:number
  /** The nearest stop along the line. */
  stop:number;daylight:boolean}
/** The platform camera sees the train from here to there, in metres from the stop. */
const PLATFORM=[-42,36] as const
/** Cuts between the train's own cameras: each stop is seen from its platform, and the way there from inside. */
export function createCuts(random:Random){
  let view:MetroView='exterior',age=0,length=10,filmed:number|undefined
  const go=(to:MetroView)=>{
    view=to
    age=0
    length=(to==='cab'?8:9)+random()*4
    return to
  }
  return {
    get view(){return view},
    get age(){return age},
    /** The camera to cut to now, if any. */
    next({s,speed,stop,daylight}:Position,dt:number):MetroView|undefined{
      age+=dt
      const at=s-stop
      if(view==='exterior'){
        filmed??=stop
        if(at>PLATFORM[1]||at<PLATFORM[0]||age>15&&speed<.1)return go(daylight||speed<.1?'saloon':'cab')
        return
      }
      if(at>PLATFORM[0]&&at<2&&filmed!==stop&&age>2.5){
        filmed=stop
        return go('exterior')
      }
      // The platform comes soon enough. No short cut before it.
      if(age>length&&!(at<PLATFORM[0]&&at>-150))return go(view==='cab'?'saloon':'cab')
    },
  }
}

/** Films a Metro train from its own cameras. Work of `client.film` changes the city, so wait for it before anything else. */
export async function createMetroFilm(client:Pick<MetroClient,'film'>,display:Stage['display'],ride:MetroRide,random:Random){
  const world=await client.film(ride.metro),{journey}=world,cuts=createCuts(random)
  world.choose('exterior')
  return {
    get shot(){return {kind:cuts.view,age:cuts.age}},
    get clock(){return journey.clock},
    /** The way ends here, or the train has gone out of service. */
    get ended(){
      const f=journey.train
      return !f||f.stop!==undefined&&f.stop>=f.run.last
    },
    get place(){
      const f=journey.train
      return f&&journey.route.stations[f.stop??f.next]?.fi
    },
    get drivable(){return journey.canTakeOver},
    /** False when a station ahead still has to be finished. */
    frame(seconds:number){
      if(seconds)world.advance(seconds,{})
      const f=journey.train
      if(f&&seconds){
        const stop=journey.route.stops.reduce((best,{s})=>Math.abs(s-f.s)<Math.abs(best-f.s)?s:best,Infinity)
        const to=cuts.next({s:f.s,speed:f.speed,stop,daylight:daylight(journey.route.direction,f.s)},seconds)
        if(to)world.choose(to)
      }
      return world.render(display,seconds,!seconds)
    },
    end(){
      world.silence()
      journey.leaveControl()
    },
  }
}
export type MetroFilm=Awaited<ReturnType<typeof createMetroFilm>>
