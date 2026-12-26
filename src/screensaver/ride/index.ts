import type {createLook} from './look.js'
import type {Host,Part} from '../part.js'
import {clamp,mix} from '../../core/route.js'
import {helsinkiTime,isTrainView,type Session,type SessionTraffic} from '../../travel/session.js'
import {sunPosition} from '../../render/weather.js'
import {isTrain} from '../../vehicles/train-type.js'
import {isScenery} from '../../vehicles/stock.js'
import type {DutyTable} from '../../travel/duties.js'
import {choose,dusk,moment,type Candidate,type Told,type Vehicle} from './cast.js'
import {sight,stretch,SHORTEST,type Step} from './sights.js'
import {createScenery,tracks} from './scenery.js'
import {createMetroFilm,metroRides,type MetroFilm,type MetroRide} from './metro.js'
import {createWatch,height,pause,plan,spare,trouble,worth,type Kind,type Place,type Shot,type View} from './shots.js'

type Entry=SessionTraffic&{parked?:false}
export interface Service extends Candidate {entry:Entry}
/** The height of the view out of a window, in degrees. */
const WINDOW=40
/** Seconds of a fade to black, and of one back. */
const FADE=.9
/** Planning starts this long before a cut and takes this many milliseconds of a frame. */
const AHEAD=5,SLICE=2
/** How far ahead the ride looks for a sight, in seconds. */
const AHEAD_OF_IT=480

/** Everything that runs at this time and that somebody can ride. */
export function services(game:Pick<Session,'routes'|'dress'>,table:Pick<DutyTable,'at'|'charts'>,time:number):Service[]{
  const out:Service[]=[]
  for(const running of table.at(time)){
    const entry=game.dress(running),route=game.routes[entry.key]
    if(entry.parked||!entry.active||isScenery(entry.stock)||route.passing||route.far||!route.line)continue
    const local=time-entry.offset,last=entry.run.arrive.at(-1)??0
    const way:Step[]=[]
    for(let t=0;t<=AHEAD_OF_IT&&local+t<last-15;t+=5){
      const {s}=table.charts[entry.key].sample(entry.run,local+t),{x,z}=route.pose(s)
      way.push({t,s,...sight(x,z)})
    }
    const good=stretch(way)
    if(!good)continue
    const vehicle:Vehicle=isTrain(entry.stock)?'train':entry.stock==='sparakoff'?'pub tram':entry.stock==='valmet'||entry.stock==='x34'?'old tram':'tram'
    out.push({entry,id:entry.uid,line:route.line,vehicle,...good})
  }
  return out
}

/** The game drives by itself and films itself. */
export function createRide(host:Host,look?:ReturnType<typeof createLook>):Part{
  const random=Math.random
  const {stage,settings}=host
  const {game,lens,routes,table,city}=stage
  const set=createScenery(game,table,city.ground,lens.clearance,tracks(Object.values(stage.paths.routes)))
  const watch=createWatch(),curtain=document.createElement('div')
  curtain.className='curtain'
  document.body.append(curtain)
  const told:Told[]=[],kinds:Kind[]=[]
  const now0=settings.time??helsinkiTime()
  let over=false,missed=0,stood=0
  let shot:Shot={kind:'cab',seconds:8,score:0},age=0,ride=0,length=SHORTEST,next:Shot|undefined
  let thinking:ReturnType<typeof plan>|undefined,cutAt=0,dark=1,leaving=false,moving:Promise<void>|undefined
  let foreseen:number|undefined,aim:Place|undefined,below:MetroFilm|undefined
  const opened=performance.now()

  const operator={
    /** For checks: what is filmed now. */
    get shot(){return below?{...below.shot,kind:'metro '+below.shot.kind,score:1,line:'M',moving:!!moving}:{kind:shot.kind,score:shot.score,age,line:game.route.line,moving:!!moving}},
    get sky(){return {hour:(below?.clock??game.clock)/3600%24,season:settings.season,weather:settings.weather}},
    place(camera:Parameters<NonNullable<typeof lens.operator>['place']>[0],dt:number){
      if(below||!shot.look)return false
      const view=shot.look(age,foreseen??game.train.s),{eye}=camera
      // A steady hand: the lens follows the vehicle with a little weight.
      const k=aim?1-Math.exp(-7*dt):1
      aim=aim?{x:mix(aim.x,view.aim.x,k),y:mix(aim.y,view.aim.y,k),z:mix(aim.z,view.aim.z,k)}:view.aim
      eye.position.set(view.eye.x,view.eye.y,view.eye.z)
      eye.lookAt(aim.x,aim.y,aim.z)
      // Less street and more sky on an upright phone, without tilting the houses.
      camera.frame(height(view.fov,innerWidth/innerHeight),0,innerWidth<innerHeight?-.19:0,.3)
      return true
    },
  }

  function seat(side:1|-1){
    const {seats}=game.interior,flip=game.train.flip?-1:1
    let best=-1,value=-Infinity
    for(const [i,s] of seats.entries()){
      if(game.interior.occupied(game.number,i)||Math.sign(s.x)*flip!==side)continue
      const v=Math.abs(s.x)*2+(s.facing===flip?2:0)-Math.abs(s.z)*.03+random()*.5
      if(v>value){value=v;best=i}
    }
    if(best>=0)game.seat=best
  }
  function cut(to:Shot){
    shot=to
    age=stood=0
    // What happens while the vehicle waits is left out.
    game.leap(missed)
    missed=0
    aim=undefined
    next=thinking=undefined
    watch.reset()
    kinds.push(to.kind)
    if(kinds.length>12)kinds.shift()
    enter(to)
  }
  /** Take the camera of a shot. */
  function enter(to:Shot){
    if(to.kind==='window')seat(to.side??1)
    lens.cutTo(game,to.kind==='cab'?'cab':to.kind==='window'?'saloon':'chase')
    // An upright picture shows the road, and not mostly the desk.
    if(to.kind==='cab'&&innerWidth<innerHeight)lens.pitch=.24
    if(to.kind==='window'&&innerWidth<innerHeight)lens.pitch=.26
    // Straight out of the window, between its frame and the backs of the seats.
    if(to.kind==='window'&&!isTrain(game.stock)){
      const {x,facing}=game.interior.seats[game.seat]
      lens.yaw=-Math.sign(x)*facing*.27
      if(innerWidth>innerHeight)lens.wheel=(WINDOW-settings.fov)/20
    }
  }
  /** Have the next picture built while the present one goes on, so that the cut does not stop the film. */
  function foresee(to:Shot){
    const s=set.along(cutAt)
    stage.foresee(()=>{
      const kept={shot,age,aim,foreseen},{view,seat:taken}=game,{yaw,pitch,wheel}=lens
      shot=to;age=0;aim=undefined;foreseen=s
      enter(to)
      return ()=>{
        ({shot,age,aim,foreseen}=kept)
        game.seat=taken
        if(isTrainView(view))lens.cutTo(game,view)
        Object.assign(lens,{yaw,pitch,wheel})
      }
    }).catch((error:unknown)=>console.warn(error))
  }
  /** Something to show at once, until the next picture is found. */
  const rest=():Shot=>({kind:spare(set,game.clock,kinds),seconds:7,score:0})
  /** A car that is about to fill the picture. The camera above the roofs does not mind. */
  function carAt({eye,aim}:View){
    if(eye.y>city.ground.surface(eye.x,eye.z,eye.y).y+4.5)return false
    return game.roads?.inspect?.(eye,5).some(({x,z})=>Math.hypot(x-eye.x,z-eye.z)<4.7&&(x-eye.x)*(aim.x-eye.x)+(z-eye.z)*(aim.z-eye.z)>0)
  }
  /** Finish a plan at once, behind the curtain. */
  function now(){
    const work=plan(set,game.clock,[...kinds],random,true)
    for(;;){const step=work.next();if(step.done)return step.value}
  }

  function pick(){
    const present=dusk(now0+(performance.now()-opened)/1000,hour=>sunPosition(hour,settings.season).y)
    const open=(time:number):(Service|MetroRide)[]=>[...services(game,table,time).filter(c=>c.id!==game.controlled),
      ...host.subway?metroRides(host.subway.service,time,random):[]]
    let at=present,list=open(at)
    if(list.length<4)list=open(at=moment(present,settings.season,true,random))
    return {at,service:choose(list,told,random)}
  }
  function leaveMetro(){
    below?.end()
    below=undefined
  }
  function arrived({line,vehicle,place,seconds}:Candidate){
    told.push({line,vehicle,place})
    if(told.length>8)told.shift()
    ride=0
    length=seconds
  }
  async function move(){
    for(let tries=0;tries<6&&!over;tries++){
      const {at,service}=pick()
      if(!service)continue
      try{
        leaveMetro()
        if('metro' in service){
          if(!host.subway)continue
          below=await createMetroFilm(host.subway,stage.display,service,random)
          arrived(service)
          return
        }
        const {entry}=service
        await stage.prepare({mode:'ride',view:'cab',key:entry.key,rideId:entry.run.uid,offset:entry.offset,time:at+service.start,
          stock:isScenery(entry.stock)?undefined:entry.stock,number:entry.number})
      }catch(error){
        // The next one will do.
        console.warn('The ride could not go to line '+service.line,error)
        continue
      }
      arrived(service)
      cut(now())
      return
    }
    if(!over)throw Error('No tram to film')
  }
  function change(){
    moving=move().then(()=>{leaving=false},error=>{
      // The vehicle in the picture is still there.
      console.warn(error)
      leaving=false
      length=ride+SHORTEST
      if(!below)cut({kind:'cab',seconds:10,score:0})
    }).finally(()=>{moving=undefined})
  }

  function direct(seconds:number){
    age+=seconds
    ride+=seconds
    const end=game.finished||game.atEnd||!game.ride||(game.ride.run.arrive.at(-1)??0)+game.ride.offset-game.clock<14
    if(!leaving&&(end||ride>length&&age>shot.seconds-FADE))leaving=true
    if(leaving)return
    // Something holds the vehicle longer than the timetable said.
    stood=game.train.speed<.05?stood+seconds:0
    if(stood>4.5&&shot.seconds-age>AHEAD)shot={...shot,seconds:age+AHEAD}
    const left=shot.seconds-age
    if(left<AHEAD&&!next&&!thinking){
      cutAt=game.clock+Math.max(left,.4)
      missed=pause(set,cutAt)
      cutAt+=missed
      thinking=plan(set,cutAt,[...kinds],random)
    }
    if(thinking){
      const began=performance.now()
      while(thinking&&performance.now()-began<SLICE){
        const step=thinking.next()
        if(step.done){next=step.value;thinking=undefined;foresee(next)}
      }
    }
    if(shot.look){
      const view=shot.look(age,game.train.s)
      if(trouble(set,view.eye)||carAt(view)||watch.poor(worth(set.now(),view,game.train.s,shot.kind!=='wide'),seconds)){
        // The next picture is only right in its own place and time.
        cut(rest())
        return
      }
    }
    if(left>0)return
    if(next)cut(next)
    // A planned move ends where it was tested. The game's own cameras can go on.
    else if(shot.look)cut(rest())
  }

  function film(train:MetroFilm,seconds:number){
    ride+=seconds
    const shown=train.frame(seconds)
    // Behind the cover a still picture may wait for its station.
    if(seconds&&(shown===false||train.ended||ride>length&&train.shot.age>4))leaving=true
  }

  function draw(seconds:number){
    if(below)film(below,seconds)
    else{
      stage.frame(seconds,{})
      if(seconds)direct(seconds)
    }
  }

  lens.operator=operator
  return {
    ready:move(),
    frame(seconds){
      if(moving||over)return
      dark=clamp(dark+(leaving?seconds:-seconds)/FADE,0,1)
      curtain.style.opacity=String(dark)
      if(leaving&&dark===1)return change()
      if(look)look.draw(()=>draw(seconds))
      else draw(seconds)
    },
    caption(){
      if(leaving||moving||ride<1.2||ride>9)return
      if(below)return `Metro${below.place?', '+below.place:''}`
      const {route}=game,bridge=route.bridgeAt(game.train.s),stop=route.stops[game.next]
      const place=bridge?.name??stop?.name
      return `${isTrain(game.stock)?'Train':'Line'} ${route.line}${place?', '+place:''}`
    },
    offers(){
      if(moving||leaving)return []
      if(below)return [...below.drivable?[{take:'drive' as const,label:'Drive this train'}]:[],{take:'ride' as const,label:'Ride along'}]
      const what=isTrain(game.stock)?'train':'tram'
      return [{take:'drive',label:'Drive this '+what},{take:'ride',label:'Ride along'}]
    },
    async dispose(){
      over=true
      lens.operator=undefined
      curtain.remove()
      look?.dispose()
      await moving
      below?.end()
    },
  }
}
