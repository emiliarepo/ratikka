import type {Pedestrian} from '../../web/travel/session.js'
/** Walks a Metro entrance in the running game: street, door, way down, train, and all the way back. */
import type {MetroJourney} from '../../web/travel/metro/journey.js'
import type {MetroService} from '../../web/travel/metro/service.js'
import {Displaced,board,follow,getOff,onStreet,scout,through,type Door,type OnFoot,type Point,type Way} from './metro-walks.mjs'

/** One line of `metro_entrances --out`. `out` leads from the platform to the door, `home` is walked from the door. */
export interface Row {
  station:string;fi:string;entrance:string;label:string;mode:'stairs'|'lift'
  at:Point;outward:number;out:Way;home:Way
}
interface World {
  readonly journey:MetroJourney
  advance(dt:number,input:object):void
  reset():void
  render(display:unknown,dt:number,paused:boolean):boolean
}
interface Game {
  playing:boolean
  loading:boolean
  readonly game:{readonly routes:Record<string,{vehicle?:string;line:string;stops:readonly {s:number;name?:string}[];pose(s:number):{x:number;y:number;z:number}}>;walker:Pedestrian|null;clock:number;walking:boolean;startOnFoot(time:number,at:Pedestrian):void;advance(dt:number,input:object):void}
  readonly stage:{
    readonly display:{readonly domElement:HTMLCanvasElement}
    readonly gl:{isContextLost():boolean;getError():number}
    readonly hold:{readonly busy:unknown}
    readonly city:{readonly failed:{size:number};readonly ground:{move(p:Pedestrian,dx:number,dz:number):boolean;surface(x:number,z:number,y?:number):{y:number;blocked?:boolean}}}
    prepareEmergence(at:{x:number;z:number;tx:number;tz:number}):Promise<unknown>
    frame(dt:number,input:object):void
  }
  readonly subway:{
    world?:World
    readonly network:World
    readonly service:MetroService
    surface():void
    leaveStation(from:Point,world:World):boolean
    settle():Promise<unknown>
  }
}
interface Shot {name:string;inside:boolean;pose:Pedestrian}
type Save=(name:string,picture:string)=>Promise<void>

const spot=(p:Pedestrian):Point=>[p.x,p.y,p.z]
const far=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])

/** The rest of a way from the place on it that is nearest to here. */
function rest(way:Way,here:Point,reverse:boolean):Way{
  const legs=[...way.legs],at=reverse?legs.length-1:0,leg=legs[at]
  if(leg.kind!=='walk')return way
  const path=leg.path,near=path.reduce((best,p,i)=>far(p,here)<far(path[best],here)?i:best,0)
  if(far(path[near],here)>2.5)throw Error('came in '+far(path[near],here).toFixed(1)+' m from the way')
  // The last point lies outside the door. Going there would lead out again.
  legs[at]={kind:'walk',path:reverse?path.slice(0,Math.min(near+1,path.length-1)):path.slice(near)}
  return {...way,legs}
}

/** Put somebody on the street and finish the station there, as the game does behind its loading cover. What it draws is
 * solid, so nobody looks for a way before it stands. */
async function emerge({game,stage,subway}:Game,at:Pedestrian){
  game.startOnFoot(43200,{...at})
  stage.frame(0,{})
  await subway.settle()
}

type Ground=Game['stage']['city']['ground']
/** The places outside the door where somebody can stand, nearest first and the middle before the sides. */
function pavementsAt(ground:Ground,{at:[x,y,z],outward:t}:Row){
  const s=Math.sin(t),c=Math.cos(t)
  return [.4,.7,1,1.4,1.9,2.5,3.1].flatMap(k=>[0,1,-1].map((side):Pedestrian=>({x:x+k*s+side*c,y,z:z-k*c+side*s,bearing:t,pitch:0}))).filter(p=>{
    const under=ground.surface(p.x,p.z,p.y)
    if(under.blocked||Math.abs(under.y-y)>.6)return false
    p.y=under.y
    return true
  })
}

/** Walk from the nearest Metro door to a commuter train platform and back. */
export async function changeToTrain(a:Game,rows:readonly Row[]){
  const {stage,game,subway:b}=a,{ground}=stage.city
  const stops=Object.values(game.routes).filter(r=>r.vehicle==='sm5').flatMap(r=>r.stops.map(stop=>{
    const {x,y,z}=r.pose(stop.s)
    return {line:r.line,at:[x,y,z] as Point}
  }))
  const pairs=rows.flatMap(row=>stops.map(stop=>({row,stop,far:far(row.at,stop.at)}))).sort((p,q)=>p.far-q.far)
  if(!pairs.length||pairs[0].far>400)return
  const {row,stop}=pairs[0],[x,y,z]=row.at,t=row.outward
  a.playing=true
  a.loading=true
  b.world=undefined
  await stage.prepareEmergence({x,z,tx:Math.sin(t),tz:-Math.cos(t)})
  const outside=pavementsAt(ground,row)[0]
  if(!outside)throw Error('no pavement outside the door')
  await emerge(a,outside)
  a.loading=true
  let steps=0
  // The search keeps the page busy, so a timer outside it would never fire.
  const end=performance.now()+18*60_000
  const patient:typeof ground={surface:(u,v,h)=>ground.surface(u,v,h),move(p,dx,dz){
    if(performance.now()>end)throw Error('time ran out: no way to the trains found within 18 minutes')
    return ground.move(p,dx,dz)
  }}
  const street=onStreet(game,patient,()=>{if(++steps%15===0)stage.frame(0,{})})
  const walk=(to:Point,reach:number)=>{
    const goal:Door={entrance:'goal',label:'goal',at:[to],leaves:(_,p)=>Math.hypot(p.x-to[0],p.z-to[2])<reach&&Math.abs(p.y-to[1])<1.4}
    for(let tries=0;;tries++){
      const here=spot(street.person),way=scout(street,here,[goal],'any').ways.get('goal')
      if(!way)throw Error('no way from '+here.map(n=>n.toFixed(1)).join(', ')+' to '+to.map(n=>n.toFixed(1)).join(', '))
      game.startOnFoot(game.clock,{x:here[0],y:here[1],z:here[2],bearing:0,pitch:0})
      try{return Math.round(follow(street,way,1/15,false,()=>!game.walking).metres)}
      catch(error){if(!(error instanceof Displaced)||tries>5)throw error}
    }
  }
  const there=walk(stop.at,3.4)
  return {label:row.label,line:stop.line,metres:there,back:game.walking?walk(spot(outside),.5):0,boarded:!game.walking}
}

export async function walkEntrance(a:Game,row:Row,hz:number,save?:Save){
  const {stage,game,subway:b}=a,w=b.network,j=w.journey,{ground}=stage.city,dt=1/hz
  const shots:Shot[]=[],[x,y,z]=row.at,t=row.outward
  a.playing=true
  // Keep the game's own frames out of the way. This walk sets the pace.
  a.loading=true
  b.world=undefined
  await stage.prepareEmergence({x,z,tx:Math.sin(t),tz:-Math.cos(t)})

  const threshold=row.home.legs.at(-1)!
  if(threshold.kind!=='walk')throw Error('the way ends in a lift')
  // The pavement starts where the way leaves the station. At Finnoo A that is 19 metres before the door on the map.
  // Go on a little, or the pavement could lead along the wall behind the line of the door.
  const [gx,gy,gz]=threshold.path.at(-1)!,past:Pedestrian={x:gx,y:gy,z:gz,bearing:t,pitch:0}
  for(let i=0;i<8;i++)if(!ground.move(past,.05*Math.sin(t),-.05*Math.cos(t)))break
  const places=[past,...pavementsAt(ground,row)]
  await emerge(a,places[0])
  a.loading=true
  let steps=0
  const street=onStreet(game,ground,()=>{
    if(++steps%hz===0)stage.frame(0,{})
    b.surface()
  })
  // Fourteen metres on, on a slope of up to five metres.
  const away:Door={entrance:'street',label:'street',at:Array.from({length:208},(_,i):Point=>[x+15*Math.sin(t+i*Math.PI/8),y+(Math.floor(i/16)-6)*.9,z-15*Math.cos(t+i*Math.PI/8)]),
    leaves:(_,p)=>Math.hypot(p.x-x,p.z-z)>14&&Math.hypot(p.x-gx,p.z-gz)>14}
  let outside=places[0],pavement:Way|undefined
  for(outside of places)if(pavement=scout(street,spot(outside),[away],'any').ways.get('street'))break
  if(!pavement)throw Error('the pavement outside leads nowhere')

  let ridingLift=false
  const metro:OnFoot<MetroJourney['station']>={
    get person(){return j.person},get clock(){return j.clock},get walking(){return j.walking},
    get direction(){return j.direction},set direction(d){j.direction=d},
    get station(){return j.station},set station(s){j.station=s},
    get mappedWalk(){return j.mappedWalk},
    move:(p,dx,dz)=>j.move(p,dx,dz),
    lift:apply=>{
      const cue=j.lift(apply)
      if(apply&&cue?.handled&&!cue.label.startsWith('Call'))ridingLift=true
      return cue
    },
    advance(dt,input){
      const from=spot(j.person)
      w.advance(dt,input)
      if(j.walking&&b.leaveStation(from,w))return
      // Pictures replay the pose later, when the car has moved. Wait until both feet are on the landing.
      if(ridingLift){
        if(!input.forward||j.lift())return
        ridingLift=false
        look(true,'landing')
      }else look(false)
    },
  }
  let level=NaN,seen=0
  /** Look up or down the way, and back, at each new level. */
  function look(force:boolean,name=''){
    const p=j.person
    if(!force&&Math.abs(p.y-level)<6||!save)return
    level=p.y
    const key=(name||'level')+'-'+ ++seen
    shots.push({name:key+'-ahead',inside:true,pose:{...p,pitch:.12}},{name:key+'-back',inside:true,pose:{...p,bearing:p.bearing+Math.PI,pitch:-.12}})
  }

  // Down: along the pavement, in at the door, and onto a train.
  const far14=pavement.legs[0].kind==='walk'?pavement.legs[0].path.at(-1)!:spot(outside)
  game.startOnFoot(43200,{x:far14[0],y:far14[1],z:far14[2],bearing:t+Math.PI,pitch:0})
  b.surface()
  const last=pavement.legs[0]
  if(last.kind!=='walk')throw Error('a lift on the pavement')
  if(save)shots.push({name:'street-door',inside:false,pose:{...outside,x:x+7*Math.sin(t),z:z-7*Math.cos(t),y:ground.surface(x+7*Math.sin(t),z-7*Math.cos(t),y).y,bearing:t+Math.PI,pitch:.05}})
  /** Along the street, and back onto the way when a tram makes the walker step aside. */
  const stroll=(path:readonly Point[],reverse:boolean)=>{
    for(let tries=0;;tries++){
      const here=spot(street.person),near=path.reduce((best,p,i)=>far(p,here)<far(path[best],here)?i:best,0)
      const left=tries?reverse?path.slice(0,near+1):path.slice(near):[...path]
      try{return follow(street,{metres:0,lifts:0,legs:[{kind:'walk',path:left}]},dt,reverse,()=>!!b.world)}
      catch(error){if(!(error instanceof Displaced)||tries>5)throw error}
    }
  }
  stroll([...threshold.path.slice(-5),...last.path],true)
  if(!b.world)throw Error('the door does not lead in')
  if(j.station.id!==row.station)throw Error('came in at '+j.station.id)
  look(true,'in')
  const down=follow(metro,rest(row.home,spot(j.person),true),dt,true,()=>!b.world)
  if(!b.world)throw Error('left the station on the way down')
  look(true,'platform')
  const ends=b.service.corridors.every(pair=>pair[0].stops.at(-1)!.station===row.station||pair[0].stops.every(s=>s.station!==row.station))
  const aboard=board(j,ends?1:0,dt)
  for(let s=0;s<40&&j.train&&j.train.speed<1;s+=dt)w.advance(dt,{})
  if(!j.train||j.train.speed<1)throw Error('the train does not leave')

  // Up again, from the next train that comes in.
  const start=getOff(j,b.service,row.station,0)
  b.world=w
  w.reset()
  game.startOnFoot(j.clock,{...j.person})
  Object.assign(j.person,{x:start[0],y:start[1],z:start[2]})
  level=j.person.y
  const up=follow(metro,through(row.out),dt,false,()=>!b.world,.03)
  if(b.world)throw Error('the door does not lead out at '+spot(j.person).map(n=>n.toFixed(2)).join(', '))
  const at=game.walker
  if(!at)throw Error('nobody on the street')
  const first=last.path.reduce((best,p,i)=>far(p,spot(at))<far(last.path[best],spot(at))?i:best,0)
  const off=stroll(last.path.slice(first),false)
  if(b.world)throw Error('the pavement leads back in')
  if(Math.hypot(at.x-x,at.z-z)<9)throw Error('did not get away from the door')
  if(save){
    shots.push({name:'street-away',inside:false,pose:{...at,bearing:Math.atan2(x-at.x,at.z-z),pitch:.03}})
    // The streets around the door are still loaded, so take the outdoor pictures first.
    for(const shot of shots.sort((a,b)=>Number(a.inside)-Number(b.inside)))await picture(shot,save)
  }
  if(stage.gl.isContextLost()||stage.gl.getError()||stage.city.failed.size)throw Error('drawing or loading failed')
  return {metres:Math.round(down.metres+up.metres+off.metres),seconds:Math.round(down.seconds+up.seconds+off.seconds),run:aboard.run,
    shots:shots.map(({name,pose:{x,y,z,bearing}})=>name+' '+[x,y,z,bearing].map(n=>n.toFixed(2)).join(' '))}

  async function picture({name,inside,pose}:Shot,save:Save){
    b.world=inside?w:undefined
    if(inside){
      Object.assign(j.person,pose)
      game.startOnFoot(j.clock,{...pose})
      await b.settle()
      a.loading=true
      w.render(stage.display,0,false)
    }else{
      game.startOnFoot(j.clock,{...pose})
      const until=performance.now()+20000
      let frames=0
      do{
        stage.frame(0,{})
        frames++
        await new Promise(resolve=>setTimeout(resolve,30))
      }while((stage.hold.busy||frames<8)&&performance.now()<until)
      stage.frame(0,{})
    }
    await save(name,stage.display.domElement.toDataURL('image/jpeg',.82))
    b.world=undefined
  }
}
