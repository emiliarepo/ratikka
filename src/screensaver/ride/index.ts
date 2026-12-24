import type {Host,Part} from '../part.js'
import {clamp,mix} from '../../core/route.js'
import {helsinkiTime,type Session,type SessionTraffic} from '../../travel/session.js'
import {isTrain} from '../../vehicles/train-type.js'
import {isScenery} from '../../vehicles/stock.js'
import type {DutyTable} from '../../travel/duties.js'
import {choose,moment,LONGEST,SHORTEST,type Candidate,type Told,type Moment,type Vehicle} from './cast.js'
import {createScenery,tracks} from './scenery.js'
import {createMetroFilm,metroRides,type MetroFilm,type MetroRide} from './metro.js'
import {createWatch,plan,trouble,worth,type Kind,type Place,type Shot} from './shots.js'

type Entry=SessionTraffic&{parked?:false}
export interface Service extends Candidate {entry:Entry}
/** Seconds of a fade to black, and of one back. */
const FADE=.9
/** Planning starts this long before a cut and takes this many milliseconds of a frame. */
const AHEAD=5,SLICE=2
const CENTRE={x:0,z:-150}

/** Everything that runs at this time and that somebody can ride. */
export function services(game:Pick<Session,'routes'|'dress'>,table:Pick<DutyTable,'at'|'charts'>,time:number):Service[]{
  const out:Service[]=[]
  for(const running of table.at(time)){
    const entry=game.dress(running),route=game.routes[entry.key]
    if(entry.parked||!entry.active||isScenery(entry.stock)||route.passing||route.far||!route.line)continue
    const local=time-entry.offset,last=entry.run.arrive.at(-1)??0,{x,z}=route.pose(entry.s)
    // A vehicle that waits for its time is a poor beginning.
    if(table.charts[entry.key].sample(entry.run,local+20).s-entry.s<40)continue
    let bridge=Infinity
    for(let t=10;t<=120&&bridge===Infinity;t+=10){
      const b=route.bridgeAt(table.charts[entry.key].sample(entry.run,local+t).s)
      if(b&&b.b-b.a>150)bridge=t
    }
    const vehicle:Vehicle=isTrain(entry.stock)?'train':entry.stock==='sparakoff'?'pub tram':entry.stock==='valmet'||entry.stock==='x34'?'old tram':'tram'
    out.push({entry,id:entry.uid,line:route.line,vehicle,left:last-local,bridge,centre:Math.hypot(x-CENTRE.x,z-CENTRE.z),open:1})
  }
  return out
}

/** The game drives by itself and films itself. */
export function createRide(host:Host,random:()=>number=Math.random):Part{
  const {stage,settings}=host
  const {game,lens,routes,table,city}=stage
  const set=createScenery(game,table,city.ground,lens.clearance,tracks(Object.values(stage.paths.routes)))
  const watch=createWatch(),curtain=document.createElement('div')
  curtain.className='curtain'
  document.body.append(curtain)
  const told:Told[]=[],kinds:Kind[]=[]
  const here:Moment={time:settings.time??helsinkiTime(),weather:settings.weather}
  let sky=here.weather,unchanged=0,over=false
  let shot:Shot={kind:'cab',seconds:8,score:0},age=0,ride=0,length=SHORTEST,next:Shot|undefined
  let thinking:ReturnType<typeof plan>|undefined,cutAt=0,dark=1,leaving=false,moving:Promise<void>|undefined
  let aim:Place|undefined,below:MetroFilm|undefined
  const opened=performance.now()

  const operator={
    /** For checks: what is filmed now. */
    get shot(){return below?{...below.shot,kind:'metro '+below.shot.kind,score:1,line:'M',moving:!!moving}:{kind:shot.kind,score:shot.score,age,line:game.route.line,moving:!!moving}},
    get sky(){return {hour:(below?.clock??game.clock)/3600%24,season:settings.season,weather:sky}},
    place(camera:Parameters<NonNullable<typeof lens.operator>['place']>[0],dt:number){
      if(below||!shot.look)return false
      const view=shot.look(age,game.train.s),{eye}=camera
      // A steady hand: the lens follows the vehicle with a little weight.
      const k=aim?1-Math.exp(-7*dt):1
      aim=aim?{x:mix(aim.x,view.aim.x,k),y:mix(aim.y,view.aim.y,k),z:mix(aim.z,view.aim.z,k)}:view.aim
      eye.position.set(view.eye.x,view.eye.y,view.eye.z)
      eye.lookAt(aim.x,aim.y,aim.z)
      // An upright phone shows less to each side.
      camera.frame(view.fov*(innerWidth<innerHeight?1.35:1),0,0,.3)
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
    age=0
    aim=undefined
    next=thinking=undefined
    watch.reset()
    kinds.push(to.kind)
    if(kinds.length>12)kinds.shift()
    if(to.kind==='window')seat(to.side??1)
    lens.cutTo(game,to.kind==='cab'?'cab':to.kind==='window'?'saloon':to.kind==='chase'?'chase':'exterior')
    // Out of the window, not at the seat in front.
    if(to.kind==='window'&&!isTrain(game.stock))lens.yaw=-(to.side??1)*.42
  }
  /** Finish a plan at once, behind the curtain. */
  function now(){
    const work=plan(set,game.clock,[...kinds],random)
    for(;;){const step=work.next();if(step.done)return step.value}
  }

  function pick(){
    const present:Moment={time:here.time+(performance.now()-opened)/1000,weather:here.weather}
    const open=(list:readonly Service[])=>list.filter(c=>c.id!==game.controlled)
    const running=open(services(game,table,present.time)),usable=running.filter(c=>c.left>SHORTEST+20)
    const at=moment(present,settings.season,usable.length<8,unchanged,random)
    unchanged=at===present?unchanged+1:0
    sky=at.weather
    const list:(Service|MetroRide)[]=at===present?running:open(services(game,table,at.time))
    if(host.subway)list.push(...metroRides(host.subway.service,at.time,random))
    return {at,service:choose(list,told,random)}
  }
  function leaveMetro(){
    below?.end()
    below=undefined
  }
  function arrived({line,vehicle}:Candidate){
    told.push({line,vehicle})
    if(told.length>8)told.shift()
    ride=0
    length=mix(SHORTEST,LONGEST,random())
    kinds.length=0
  }
  async function move(){
    for(let tries=0;tries<6&&!over;tries++){
      const {at,service}=pick()
      if(!service)continue
      try{
        leaveMetro()
        if('start' in service){
          if(!host.subway)continue
          below=await createMetroFilm(host.subway,stage.display,service,random)
          arrived(service)
          return
        }
        const {entry}=service
        await stage.prepare({mode:'ride',view:'cab',key:entry.key,rideId:entry.run.uid,offset:entry.offset,time:at.time,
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
    const left=shot.seconds-age
    if(left<AHEAD&&!next&&!thinking){
      cutAt=game.clock+Math.max(left,.4)
      thinking=plan(set,cutAt,[...kinds],random)
    }
    if(thinking){
      const began=performance.now()
      while(thinking&&performance.now()-began<SLICE){
        const step=thinking.next()
        if(step.done){next=step.value;thinking=undefined}
      }
    }
    if(shot.look){
      const view=shot.look(age,game.train.s)
      if(trouble(set,view.eye)||watch.poor(worth(set.now(),view,game.train.s,shot.kind!=='wide'),seconds)){
        // Into the cab, which is always there, while the next picture is found.
        cut({kind:'cab',seconds:7,score:0})
        return
      }
    }
    if(left>0)return
    if(next)cut(next)
    // A planned move ends where it was tested. The game's own cameras can go on.
    else if(shot.look)cut({kind:'cab',seconds:7,score:0})
  }

  function film(train:MetroFilm,seconds:number){
    ride+=seconds
    const shown=train.frame(seconds)
    // Behind the cover a still picture may wait for its station.
    if(seconds&&(shown===false||train.ended||ride>length&&train.shot.age>4))leaving=true
  }

  lens.operator=operator
  return {
    ready:move(),
    frame(seconds){
      if(moving||over)return
      dark=clamp(dark+(leaving?seconds:-seconds)/FADE,0,1)
      curtain.style.opacity=String(dark)
      if(leaving&&dark===1)return change()
      if(below)film(below,seconds)
      else{
        stage.frame(seconds,{})
        if(seconds)direct(seconds)
      }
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
      await moving
      below?.end()
    },
  }
}
