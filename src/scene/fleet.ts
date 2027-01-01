import {smallCrowd} from '../life/people/budget.js'
import {seatedFace} from '../life/people/portraits.js'
import {PassingRooms} from './passing.js'
import {diffuseColor,dot,float,normalView,normalWorldGeometry,positionViewDirection,positionWorld,vec3} from 'three/tsl'
import {mains} from '../render/mains.js'
import {cabinSun,type Cabin} from '../render/cabin-sun.js'
import {number} from '../render/gpu/nodes.js'
import {tones,windowSun} from '../render/rainlight/shaders.js'
import {isTrain,trains} from '../vehicles/train-type.js'
import {unitId} from '../vehicles/commuter/coupling.js'
import {cabGrip} from '../vehicles/saloon/cab-glass.js'
import {follows} from '../vehicles/saloon/daylit.js'
import {sandy,tremor} from '../vehicles/saloon/lived.js'
import {runningTrainSteps} from '../vehicles/commuter/service.js'
import {x34Steps} from '../vehicles/x34/index.js'
import {bodyEye,saloonCamera} from '../vehicles/saloon/camera.js'
import {firstPassenger,lampLevel,lining,occupied,x54Ledge} from '../vehicles/saloon/layout.js'
import {straight} from '../render/gpu/lit.js'
import {LAMPS,LIT,passengersIn,sunOnPeople,underLamps} from '../vehicles/saloon/sunlight.js'
import * as T from 'three'
import {fleetFor} from '../vehicles/artic/livery.js'
import {tramSteps} from '../vehicles/artic/index.js'
import {loadOperatorMark} from '../vehicles/artic/finishes.js'
import {createLife,type StreetPerson} from '../life/people/index.js'
import {onPhone,seat} from '../life/people/aboard.js'
import {bodySections,type DutyRun} from '../travel/duties.js'
import {displayService} from '../travel/depot.js'
import {numberFor,type Session,type SessionTraffic,type Train} from '../travel/session.js'
import type {Pose,Route,Routes} from '../core/route.js'
import {complete,works,type Finished,type Work} from '../core/works.js'
import {part} from '../core/part.js'
import {Undershade} from '../vehicles/undershade.js'
import {initialLevel} from '../render/levels.js'
import {keepDry} from '../render/dry.js'
import type {Rider,Position} from '../vehicles/saloon/index.js'
import {interior,isScenery,valmetLine,type Stock} from '../vehicles/stock.js'
import type {Service} from '../vehicles/artic/index.js'
import {sectionPoint} from '../vehicles/valmet/spec.js'
import {pathOf,Springs} from '../vehicles/springs.js'
import type {Midnight} from '../core/midnight.js'
import type {Trackbed} from '../core/trackbed.js'
import type {Jolt} from '../core/suspension.js'
import {createTram as restaurantCar} from '../vehicles/sparakoff/index.js'

type Look={pitch:number,yaw:number}
interface Frame {
  time:number
  clock:number
  night:number
  weather:string
  season?:string
  metroRide?:boolean
  contactHeight?(p:Position):number
  /** Only while rockets fly over the town. The riders get it with the rest of the frame. */
  midnight?:Midnight
  /** Without it cars stand rigidly on the track. */
  ride?:Ride
}
/** Real seconds since the last picture, and the bed under each route. */
export interface Ride {dt:number;bed(key:string):Trackbed}
/** How a car takes the track: on its springs, or with its bodies still while the wheels run over the same places, or not at all. */
type Sprung='moving'|'still'|'rigid'
type Car=Finished<typeof carSteps>
interface Making {steps:Work<Car>;made?:Car;dist:number;wantedAt:number}
// A detailed car stands in for the simple one within DETAIL metres, and is begun LEAD metres before. One that nobody
// has needed for FORGET seconds is dropped.
const DETAIL=100,LEAD=45,FORGET=5
/** Metres from the middle of another car within which its hand straps show. */
const STRAPS=22
/** Metres from the eye within which a car darkens the street below it. */
const SHADED=220
// So many at most are made ahead behind the eye. At a terminus a whole row can stand there.
const UNSEEN=3
const detailKey=(route:Route,stock:Stock,entry:SessionTraffic)=>'high/'+stock+'/'+(isTrain(stock)?route.key:fleetFor(route.line))+'/'+numberFor(entry)
type Pooled=Car & {uid?:string,usedAt:number,posed?:boolean}
type Visible={entry:SessionTraffic,stock:Stock,train:Car,pos:Pose,dist:number}

let kit:typeof import('../vehicles/valmet/index.js')|undefined
export async function loadValmet(){
  kit??=await part(import('../vehicles/valmet/index.js'))
}

export {loadOperatorMark}
const namesOf=({stops}:Route)=>stops.map(({name='',name_sv})=>({fi:name,sv:name_sv}))
/** The views from inside the player's vehicle. */
export const INSIDE:readonly string[]=['cab','saloon','aisle']
const tmp=new T.Vector3()
const cabEye=new T.Vector3()
/** On Ultra every detailed tram carries its driver with its passengers.
 * The active end changes on a reversing tram. */
export function cabDriver(body:T.Object3D,eye:Position|undefined,id:number):StreetPerson|undefined{
  const {cabSeat:seat,cabRoom:room}=body.userData
  if(!(seat instanceof T.Vector4&&room instanceof T.Vector4))return
  if(!eye||seat.w!==1)return
  const p=body.worldToLocal(cabEye.set(eye.x,eye.y,eye.z))
  const dy=p.y-seat.y,dz=p.z-seat.z
  // On Ultra their back is a dark shape behind the glass of the cab, as seen from the saloon.
  const behind=follows()&&dz>.45&&dz<30&&Math.abs(p.x)<1.2&&dy<.9
  if(!behind&&!(dz< -1.15||Math.abs(p.x)>1.3||dy>1.3))return
  // Keep the hips on the cushion from both sides of the glass.
  // Leave the free hand in the lap, as for any seated passenger.
  const forward=.14,height=1.18
  const {x,y,z}=body.localToWorld(p.set(seat.x,seat.y-height,seat.z-forward))
  const m=body.matrixWorld.elements,handle=cabGrip(seat,p)
  return {id,x,y,z,yaw:Math.atan2(m[8],m[10]),pose:'sit',driving:true,tall:1,speed:0,look:[0,.045],
    hands:handle?{left:[handle.x,handle.y+height,handle.z+forward]}:undefined}
}
export const aisleCamera=(eye:T.Camera,tram:Car,p:Rider)=>saloonCamera(eye,tram,interior(tram.stock),p)

/** Light that seats and walls throw back, as a share of the even light in which riders see each other. */
const EVEN=.12

const back=new T.Quaternion()
/** 1 for an eye in the street and 0 for one inside the car, wherever its camera flies. Eyes get used to the light of the saloon in the last steps
 * before a door or a pane. */
export function outside(sections:readonly {group:T.Object3D;length:number}[],eye:Readonly<T.Vector3>){
  let gap=Infinity
  for(const {group,length} of sections){
    tmp.copy(eye).sub(group.position).applyQuaternion(back.copy(group.quaternion).invert())
    gap=Math.min(gap,Math.hypot(Math.max(Math.abs(tmp.x)-1.15,0),Math.max(-tmp.y,tmp.y-2.7,0),Math.max(Math.abs(tmp.z)-length/2,0)))
  }
  return T.MathUtils.smoothstep(gap,0,.8)
}
/** The light on people in a saloon that is `glow` times as bright as to its riders: the share of the even light that is left, and what
 * comes from the lamps above them. */
export const onRiders=(glow:number)=>{
  const street=Math.min(1,(glow-1)/2)
  return {even:1-street+street*glow*EVEN,above:street*glow*LIT}
}
export const makeCar=(...of:Parameters<typeof carSteps>)=>complete(carSteps(...of))
/** The same car, made in steps. */
function* carSteps(route:Route,detail:Service['detail']='high',number=638,stock:Stock='x54'){
  const destination=route.destination
  if(stock==='valmet'&&(!kit||!valmetLine(route.line)))throw Error('Valmet needs a prepared loop service')
  const service={line:route.line,destination,number,detail}
  const tram=isTrain(stock)?yield* runningTrainSteps(service,stock):stock==='x34'?yield* x34Steps(service):
    stock==='sparakoff'?restaurantCar({detail,destination}):
    stock==='valmet'&&kit?yield* kit.valmetSteps(service):
    yield* tramSteps({line:route.line,destination,stops:namesOf(route),fleetNumber:number,detail})
  const lengths=tram.sections.map(s=>s.length)
  for(const {group,length} of tram.sections)keepDry(group,length,isTrain(stock)?3.2:2.4)
  const springs=new Springs(tram.sections,stock)
  let notice:string|undefined,path=pathOf(route)
  /** The bodies alone, without doors, displays and wipers. */
  function place(s:number,state:Pick<Train|SessionTraffic,'flip'>){
    springs.clear()
    const sections='place' in tram?tram.place(route,s):bodySections(route,s,lengths,state.flip)
    if(!('place' in tram))for(let i=0;i<sections.length;i++){
      const p=sections[i],o=tram.sections[i].group
      o.position.set(p.x,p.y,p.z)
      o.rotation.set(p.pitch,p.yaw,0,'YXZ')
    }
    return sections
  }
  function pose(s:number,state:Train|SessionTraffic,ctx:Frame,run?:Partial<Pick<DutyRun,'next'|'arrive'|'depart'>>|null,sprung:Sprung='moving'){
    const sections=place(s,state)
    const direction='direction' in state?state.direction:1
    if(ctx.ride&&sprung!=='rigid')springs.ride(path,ctx.ride.bed(route.key),{s,facing:state.flip?-1:1,speed:state.speed??0,
      acceleration:'holding' in state?(state.acceleration??0)*(direction??1):undefined},ctx.ride.dt,sprung==='still')
    // The units of a train have the same next stop.
    const {at=s}=state,next=route.stops[route.next(at,direction)]
    const contact='place' in tram?sectionPoint(sections[0],0,tram.spec.collector.z):sections[Math.floor(sections.length/2)]
    const activeRun=run!==undefined?run:('run' in state?state.run as Partial<Pick<DutyRun,'next'|'arrive'|'depart'>>:null)
    const shown=displayService(route,activeRun,state)
    tram.update({...state,night:ctx.night,reverse:(direction===-1)!==!!state.flip,
      doorSide:state.flip?-state.doorSide:state.doorSide,line:shown.line,destination:notice??shown.destination,time:ctx.time,
      weather:ctx.weather,season:ctx.season,clock:ctx.clock,limit:route.limitAt(s),
      wireHeight:ctx.contactHeight?.(contact)??5.5,
      nextStop:next.name,nextStopSV:next.name_sv,nextStopCode:next.code,distance:Math.abs(next.s-at)})
    if(detail==='high')tram.group.updateMatrixWorld()
    return sections
  }
  /** Show this in place of the destination, until called without a text. */
  function announce(text?:string){
    notice=text
    if('repaint' in tram)tram.repaint(text??destination??'')
  }
  /** Shapes from a model get finer close to the eye. Whoever sits inside sees none of them. Returns how much brighter the lit
   * saloon is from there than to a rider. */
  const look=(eye?:T.Vector3)=>'look' in tram?tram.look(eye,eye&&outside(tram.sections,eye)):1
  return {...tram,look,stock,halfWidth:isTrain(stock)?1.6:1.22,pose,place,announce,springs,
    get route(){return route},setRoute(next:Route){if(next!==route){route=next;path=pathOf(next);if('setStops' in tram)tram.setStops(next.line??'',namesOf(next))}}}
}
export function cameraInCar(eye:T.Camera,tram:Car,view:string,look:Look,turn=false,seatIndex=3,touch=false){
  if('cabView' in tram){
    const room=interior(tram.stock)
    if(view==='cab')return tram.cabView(eye,look)
    if(view==='aisle')return saloonCamera(eye,tram,room,room.aisle(0,Math.PI),-1,look)
    if(view==='saloon')return saloonCamera(eye,tram,room,null,seatIndex,look)
  }
  const cab=view==='cab'
  const seat=view==='saloon'?tram.seats?.[seatIndex]:null
  const windowAngle=touch?1.42:1.13
  const position=seat?{
    section:seat.section,position:tmp.set(seat.x,1.56,seat.z-.07*seat.facing),
    yaw:(seat.facing===1?0:Math.PI)-Math.sign(seat.x)*seat.facing*(Math.abs(seat.x)>.7?windowAngle:.325)
  }:cab?tram.driverEye:tram.passengerEye
  const idx=turn&&cab?tram.sections.length-1:view==='aisle'?1:position.section
  const car=tram.sections[idx].group
  if(view==='aisle')tmp.set(0,1.941,-.15)
  else tmp.copy(position.position)
  if(turn&&cab)tmp.z*=-1
  const yaw=(view==='aisle'?Math.PI:position.yaw)+(turn&&cab?Math.PI:0)
  const pitch=view==='aisle'?-.09:cab?tram.driverEye.pitch:-.055
  bodyEye(eye,car,tmp,yaw+look.yaw,pitch+look.pitch)
}

export class Fleet{
  routes:Routes
  group:T.Group
  pool=new Map<string,Pooled[]>()
  visible:Visible[]=[]
  private using=new Set<Car>()
  private shadows=new WeakMap<Car,{casters:T.Mesh[];active:boolean}>()
  private current?:Car
  private tick=0
  private hadPassengers=false
  private readonly nearby:PassingRooms
  /** The people inside are as bright as the saloon around them. One light serves all cars, so a dim saloon close by holds it down. */
  private glow=Infinity
  /** Light of the ceiling lamps on the people below them, for an eye in the street. */
  private readonly above=number(0)
  /** How brightly the lamps of the room around the eye shine back from its walls and its floor. */
  private readonly within=number(0)
  get player(){
    if(!this.current)throw Error('Missing player tram')
    return this.current
  }
  carriages:ReturnType<typeof createLife>
  passengers:StreetPerson[]=[]
  private readonly shade=initialLevel.compact?undefined:new Undershade()
  /** Everybody in this car wears a towel. */
  heated?:Car
  private riders:{person:StreetPerson;section:number;spot:T.Vector3;turn:number}[]=[]
  private approaching?:Making & {key:string}
  private coming?:Pick<Making,'steps'|'made'> & {id:string}
  /** Detailed cars that will soon be wanted, by their place in the pool. */
  private makings=new Map<string,Making>()
  /** The loading cover is up, so detailed cars that a turn of the eye would show are finished at once. */
  hurry=false
  /** Metres from the eye within which the other cars move on their springs. */
  sprung=0
  /** `join` draws the shadow casters of a detailed car together, and returns how to let go of them.
   * `pace` is how many milliseconds of a frame may go to the cars that are being made. */
  constructor(routes:Routes,private join:(car:T.Object3D)=>Work<()=>void>=function*(){return ()=>{}},private pace=3){
    this.routes=routes
    this.group=new T.Group()
    this.nearby=new PassingRooms(this.group)
    this.group.name='vaunut'
    this.carriages=createLife(undefined,initialLevel.compact?onPhone:light=>{
      // On Ultra the sun itself falls on them, sharp to the edge of a seat, so less of it comes from everywhere.
      const sharp=initialLevel.passes===3,side=dot(normalWorldGeometry.xz,tones.sunDir.xz).clamp(0,1).mul(windowSun).mul(sharp?.3:1)
      light.directDiffuse.mulAssign(sunOnPeople)
      light.directDiffuse.mulAssign(straight)
      if(sharp)light.directDiffuse.mulAssign(cabinSun(positionWorld,normalWorldGeometry).mul(.85))
      // From the street at night the saloon is several times as bright as to a rider. Its lamps then light people from above, as they
      // light the seats. In even light from all sides, pale faces and coats would burn out.
      if(sharp)light.directDiffuse.addAssign(diffuseColor.rgb.mul(LAMPS).mul(underLamps(normalWorldGeometry.y.mul(.75).add(.25).max(0),float(1.2))).mul(this.above))
      // The ceiling already lights the riders. Only the grazing reflection
      // along dark coats and hair comes from the walls of the saloon.
      if(sharp){
        const edge=dot(normalView,positionViewDirection).abs().min(1).oneMinus().pow(3)
        light.directDiffuse.addAssign(LAMPS.mul(edge.mul(.03)).mul(this.within))
      }
      light.indirectDiffuse.mulAssign(vec3(.85,.89,.97).mul(sharp?windowSun.mul(-.5).add(1):1).add(vec3(1.48,1.15,.73).mul(side)))
    })
    if(initialLevel.compact)seat(this.carriages.group)
    // Riders inside a carriage are too many draws for the shadow map.
    this.carriages.setShadows(false)
    this.group.add(this.carriages.group)
    if(this.shade)this.group.add(this.shade.mesh)
  }
  private* detailed(route:Route,number:number,stock:Stock):Work<Car>{
    const car=yield* carSteps(route,'high',number,stock)
    yield
    const release=yield* this.join(car.group),{dispose}=car
    return Object.assign(car,{dispose(){
      release()
      dispose()
    }})
  }
  /** Carry on with the cars that are on their way, nearest first. */
  private work(deferred:boolean){
    if(this.hurry||works.settling)for(const making of this.makings.values())if(making.dist<DETAIL**2)making.made??=complete(making.steps)
    const start=performance.now()
    const jobs=deferred?[]:[...this.makings.values()].sort((a,b)=>a.dist-b.dist)
    if(this.approaching)jobs.push(this.approaching)
    for(const making of jobs)while(!making.made){
      const step=making.steps.next()
      if(step.done)making.made=step.value
      if(performance.now()-start>=this.pace)return
    }
  }
  /** Makes the car that somebody will soon sit in, for some milliseconds. Says when it is there. */
  foresee(key:string,number:number,stock:Stock,budget:number){
    const id=[key,number,stock].join()
    if(this.coming?.id!==id){
      this.coming?.made?.dispose()
      this.coming={id,steps:this.detailed(this.routes[key],number,stock)}
    }
    const {coming}=this,start=performance.now()
    while(!coming.made&&performance.now()-start<budget){
      const step=coming.steps.next()
      if(step.done)coming.made=step.value
    }
    return coming.made
  }
  /** Nobody comes to sit in it after all. */
  forgo(){
    this.coming?.made?.dispose()
    this.coming=undefined
  }
  setRoute(key:string,number=638,stock:Stock='x54'){
    if(this.current?.stock===stock&&this.player.fleetNumber===number&&(!isTrain(stock)||this.player.route.key===key)&&fleetFor(this.player.route.line)===fleetFor(this.routes[key].line)){
      this.player.setRoute(this.routes[key])
      return
    }
    this.current?.dispose()
    this.riders=[]
    const {coming}=this,known=coming?.id===[key,number,stock].join()?coming:undefined
    if(known)this.coming=undefined
    this.current=known?.made??complete(known?.steps??this.detailed(this.routes[key],number,stock))
    this.group.add(this.player.group)
  }
  addPassengers(tram:Car,selected?:number|null,showDriver=true,eye?:Position){
    if(tram.stock==='sparakoff')return
    const people=this.passengers
    const n=tram.seats.length,seed=tram.fleetNumber*101,towel=tram===this.heated
    if(initialLevel.deep&&eye&&!isTrain(tram.stock)){
      for(let i=0;i<tram.sections.length;i+=Math.max(1,tram.sections.length-1)){
        const section=tram.sections[i]
        const body='shell' in section&&section.shell instanceof T.Group?section.shell:section.group
        const driver=cabDriver(body,showDriver?eye:undefined,seed+314)
        if(driver)people.push(driver)
      }
    }else if(showDriver&&tram.stock==='x34'&&n){
      const body=tram.sections[0].group
      tmp.copy(tram.driverEye.position)
      tmp.y-=1.18
      body.localToWorld(tmp)
      people.push({id:seed+314,x:tmp.x,y:tmp.y,z:tmp.z,yaw:body.rotation.y,speed:0,pose:'sit',towel,...tram.springs.aboard.sway(0,seed,0,false)})
    }
    const first=people.length,base=firstPassenger(tram.fleetNumber)
    let section=-1
    for(let i=0;i<n;++i){
      const seat=tram.seats[i],body=tram.sections[seat.section].group
      if(i===selected||!occupied(tram.fleetNumber,i))continue
      // Every seat in this section shares one transform for the frame.
      if(section!==seat.section){
        body.updateWorldMatrix(true,false)
        section=seat.section
      }
      const floor=seat.floor??.38
      tmp.set(seat.x,floor,seat.z).applyMatrix4(body.matrixWorld)
      // The transform also follows the grade of the track.
      const turn=seat.yaw??(seat.facing===1?0:Math.PI)
      const windowSide=Math.abs(Math.cos(turn))>.5?Math.sign(seat.x*Math.cos(turn)):0
      const id=base+i
      // Seats are ordered across each row. A conversation needs two
      // occupied seats on the same side of the aisle.
      let beside:StreetPerson['beside']
      if(initialLevel.deep&&windowSide){
        const j=i+(Math.abs(seat.x)>.71?-1:1)*Math.sign(seat.x),other=tram.seats[j]
        if(other&&other.section===seat.section&&other.z===seat.z&&other.facing===seat.facing&&other.yaw===seat.yaw&&
          Math.abs(other.x-seat.x)<.61&&j!==selected&&occupied(tram.fleetNumber,j)){
          beside={id:base+j,side:Math.sign((other.x-seat.x)*Math.cos(turn))}
        }
      }
      // Space readers and sleepers by occupied seats, even in a sparse
      // carriage. Four consecutive neighbours cannot all be looking down.
      const resting=(people.length-first+1)%8===0
      const close=resting&&initialLevel.deep&&!smallCrowd()&&!towel
      const drowsy=resting&&id%3===0&&(!close||lining[tram.stock]-Math.abs(seat.x)<.4)
      const book=close&&!drowsy&&id%4===1
      people.push({id,x:tmp.x,y:tmp.y,z:tmp.z,yaw:body.rotation.y+turn,speed:0,pose:'sit',seat:initialLevel.deep&&tram.stock==='x54'?.48:undefined,windowSide,windowGap:lining[tram.stock]-Math.abs(seat.x),towel,beside,
        windowLedge:tram.stock==='x54'?x54Ledge-floor:undefined,
        reads:resting&&!drowsy&&!book,drowsy,routine:book?'book':undefined,
        ...tram.springs.aboard.sway(seat.section,i,turn,false)})
    }
  }

  /** Take over the people who stand in the player's tram, where they are now. */
  board(people:readonly StreetPerson[]){
    this.riders=people.map(p=>{
      const spot=new T.Vector3(p.x,p.y,p.z),far=this.player.sections.map(({group})=>group.position.distanceToSquared(spot))
      const section=far.indexOf(Math.min(...far)),{group}=this.player.sections[section]
      return {person:p,section,spot:group.worldToLocal(spot),turn:p.yaw-group.rotation.y}
    })
  }

  /** Draw everybody inside the trams. Riders keep their place in a moving car,
   * also in frames where the street stands still. `ahead` is where every
   * picture of this frame looks. Whoever is behind that keeps the last pose.
   * Leave it out when a reflection can show them. */
  drawRiders(ctx:Frame,eye:Position,ahead?:Position){
    for(const {person,section,spot,turn} of this.riders){
      const {sections,springs}=this.player,{group}=sections[section],{x,y,z}=group.localToWorld(tmp.copy(spot))
      this.passengers.push({...person,x,y,z,yaw:group.rotation.y+turn,towel:this.current===this.heated,...springs.aboard.sway(section,person.id,turn,true)})
    }
    if(this.passengers.length||this.hadPassengers){
      if(ahead&&this.passengers.length){
        // Every rider vertex stays within 1.15 m horizontally and [0, 2.15 m] vertically of its floor anchor.
        const reach=1.15*Math.hypot(ahead.x,ahead.z)+Math.max(0,2.15*ahead.y)
        let anyAhead=false
        for(const {x,y,z} of this.passengers){
          if((x-eye.x)*ahead.x+(y-eye.y)*ahead.y+(z-eye.z)*ahead.z>= -reach){anyAhead=true;break}
        }
        if(!anyAhead){
          this.carriages.group.visible=false
          return
        }
      }
      this.carriages.group.visible=true
      const glow=Number.isFinite(this.glow)?this.glow:1,{even,above}=onRiders(glow)
      this.above.value=above
      this.within.value=mains.wire.value*ctx.night*Math.max(0,1-above/LIT)
      this.carriages.setLamps(lampLevel(ctx.night)*even*mains.wire.value)
      if(this.current&&!initialLevel.compact)passengersIn(this.current.sections)
      this.carriages.update({...ctx,eye,people:this.passengers,cars:[],
        // Nobody reaches farther than 2.5 m from the point they stand or sit on.
        unseen:ahead&&(({x,y,z})=>(x-eye.x)*ahead.x+(y-eye.y)*ahead.y+(z-eye.z)*ahead.z< -2.5)})
      this.hadPassengers=this.passengers.length>0
    }
  }

  /** The part of the player's car around an eye that sits in it. */
  around(eye:T.Vector3):Cabin{
    const {group:car,sections,halfWidth:half,stock,springs}=this.player,far=sections.map(({group})=>group.position.distanceToSquared(eye))
    return {car,body:sections[far.indexOf(Math.min(...far))].group,half,height:isTrain(stock)?4:2.8,eye,riders:this.carriages.group,loose:springs.loose}
  }
  private darken({sections,halfWidth,stock}:Car){
    // The ballast of a railway lies lower than a street.
    for(const [i,{group,length}] of sections.entries())this.shade?.add(group,length,halfWidth,!i,i===sections.length-1,isTrain(stock)?-.08:.03)
  }
  /** The machines under the floor run for a while and rest for longer. Their shaking is lost in that of the wheels once the car moves. In spring the streets
   * are still full of the sand of winter. */
  private stir({time,season}:Frame,speed:number){
    const turn=time/53%1,runs=T.MathUtils.smoothstep(turn,0,.03)*(1-T.MathUtils.smoothstep(turn,.36,.4))
    tremor.value=9e-4*runs*(1-T.MathUtils.smoothstep(Math.abs(speed),.5,4))*(Math.sin(time*71)+.6*Math.sin(time*112.5+1))
    sandy.value=season==='spring'?1:0
  }
  /** What the wheels of the player's car ran over in this picture: which bogie, how hard, on what and how far along the car. */
  jolts():readonly Jolt[]{return this.current?.springs.jolts??[]}

  warm(route:Route,stock:Stock='x54',count=2){
    if(stock==='valmet'||stock==='sparakoff'||isTrain(stock))return
    const stocks:Stock[]=fleetFor(route.line)==='city'?['x54','x34']:[stock]
    for(const s of stocks){
      if(s==='x34'||s==='x54')this.nearby.prepare(s)
      const key='low/'+s+'/'+fleetFor(route.line)
      let cars=this.pool.get(key)
      if(!cars){cars=[];this.pool.set(key,cars)}
      while(cars.length<count){
        const num=s==='x34'?403+cars.length:638+cars.length
        const car=Object.assign(makeCar(route,'low',num,s),{usedAt:0,posed:false})
        car.group.visible=false
        cars.push(car)
        this.group.add(car.group)
      }
    }
  }
  // The Metro sees the nearest surface trams at full detail as soon as the bore
  // opens. Use the same unfinished cars as an approach along the street.
  prepare(game:Session,ctx:Frame,here:Position){
    for(const entry of game.others){
      const stock=entry.stock??'x54'
      if(isScenery(stock)||stock==='valmet'&&!kit||game.ownsParkedCar(entry))continue
      const route=this.routes[entry.key]
      if(route.beyond(entry.s,here.x,here.z,DETAIL+LEAD))continue
      const pos=route.pose(entry.s),dist=(pos.x-here.x)**2+(pos.z-here.z)**2
      if(dist<(DETAIL+LEAD)**2)this.plan(entry,route,stock,dist,ctx.time)
    }
    this.forget(ctx.time)
    if(this.makings.size)this.work(false)
  }
  private plan(entry:SessionTraffic,route:Route,stock:Stock,dist:number,time:number){
    const high=detailKey(route,stock,entry)
    if(this.pool.has(high))return
    const making=this.makings.get(high)??{steps:this.detailed(route,numberFor(entry),stock),dist,wantedAt:time}
    making.dist=dist
    making.wantedAt=time
    this.makings.set(high,making)
  }
  private forget(time:number){
    for(const [key,{made,wantedAt}] of this.makings)if(Math.abs(time-wantedAt)>FORGET){
      made?.dispose()
      this.makings.delete(key)
    }
  }
  update(game:Session,ctx:Frame,camera:T.Camera,posed=false,forward?:{x:number;z:number}|null,quality:0|1|2=2,mirror=false,deferSpawn=false,freeEye?:T.Vector3){
    const inCar=game.mode==='drive'&&!game.work||game.mode==='ride'||game.mode==='menu'
    this.player.group.visible=inCar
    this.player.springs.hang(game.view==='saloon'||game.view==='aisle',inCar&&INSIDE.includes(game.view))
    if(this.player.livery==='train')this.player.inside(inCar&&INSIDE.includes(game.view),inCar?freeEye:undefined)
    this.passengers.length=0
    this.glow=Infinity
    if(follows())this.stir(ctx,inCar?game.car.speed:0)
    if(inCar){
      const {car}=game
      if(!posed)this.player.pose(car.s,car,ctx,game.mode==='ride'?game.ride?.run:null)
      this.glow=Math.min(this.glow,this.player.look(INSIDE.includes(game.view)&&!freeEye?undefined:camera.position))
      this.addPassengers(this.player,game.view==='saloon'?game.seat:null,game.view!=='cab'||initialLevel.deep&&!!freeEye,camera.position)
      if('reflected' in this.player)this.player.reflected?.show(this.passengers,seatedFace,ctx.season)
    }
    const here=camera.position
    const using=this.using
    using.clear()
    this.visible.length=0
    const maxDist=quality===0?260:quality===1?420:520
    const maxDist2=maxDist*maxDist
    const farPose2=quality===0?75*75:150*150
    const phase=this.tick++
    let spawned=0
    const search=maxDist+LEAD
    let next:typeof this.approaching
    // Traffic owns physical separation. Comparing the centres in a straight
    // tangent frame loses an entire adjacent tram around tight bends.
    const {others}=game,outside=inCar&&!INSIDE.includes(game.view)
    for(let ti=0;ti<others.length;ti++){
      const entry=others[ti]
      const stock=entry.stock??'x54'
      // Maintenance cars and long-distance trains are drawn in src/vehicles/workcars and src/vehicles/long-distance.
      if(isScenery(stock))continue
      const route=this.routes[entry.key]
      if(route.beyond(entry.s,here.x,here.z,search))continue
      const pos=route.pose(entry.s)
      const dx=pos.x-here.x,dz=pos.z-here.z
      const dist=dx*dx+dz*dz
      if(dist>search*search)continue
      // The end of a long train can be in view when its middle is far behind.
      const behind=isTrain(stock)?trains[stock].half+5:26
      const depth=forward&&!mirror?dx*forward.x+dz*forward.z:0
      const hidden=dist>maxDist2||dist>(behind+4)**2&&depth< -behind
      // A bend, a walker who turns or another view can show in one frame what is behind the eye now.
      const turn=hidden&&game.mode==='walk'&&dist<(DETAIL+LEAD)**2,far=hidden&&depth< -behind-LEAD
      if(far&&!turn)continue
      // Only the specific duty we just left owns the player's car.
      // Other cars on the same platform need independent articulated bodies.
      if((isTrain(entry.stock)||entry.stock==='x34'||entry.stock==='valmet'||entry.stock==='sparakoff')&&game.ownsParkedCar(entry)){
        if(hidden)continue
        const train=this.player
        train.setRoute(route)
        train.group.visible=true
        train.pose(entry.s,entry,ctx)
        this.glow=Math.min(this.glow,train.look(here))
        this.addPassengers(train,null,true,here)
        this.visible.push({entry,stock,train,pos,dist})
        continue
      }
      // A view of the player's train shows its other units as well as their own.
      const own=outside&&entry.uid===(game.controlled??'own')
      const near=own||game.mode==='walk',detail=near&&dist<DETAIL**2?'high':'low'
      const high=detailKey(route,stock,entry)
      if(turn&&(this.makings.size<UNSEEN||this.makings.has(high))&&(stock!=='valmet'||kit))this.plan(entry,route,stock,dist,ctx.time)
      if(far)continue
      const key=detail==='high'?high:isTrain(stock)?'low'+high.slice(4):'low/'+stock+'/'+fleetFor(route.line)
      // A Metro and an oncoming Artic can close 27 m each second. Use
      // the approach already in view to start one body before the last 45 m.
      if(ctx.metroRide&&stock==='x54'&&entry.speed>0&&detail==='low'&&depth>0&&dist-depth*depth<DETAIL**2&&
        dx*pos.tx+dz*pos.tz<0&&(!this.makings.size||this.makings.has(high))){
        this.plan(entry,route,stock,dist,ctx.time)
      }
      // While city tiles delay a distant spawn, spend only a slice on it.
      // Keep one candidate outside the pool and reconsider it every frame.
      const deferred=(deferSpawn||spawned>=1)&&dist>110*110
      if(detail==='low'&&(hidden||deferred&&!this.pool.get(key)?.some(c=>!using.has(c)))){
        if((stock==='x34'||isTrain(stock))&&(!next||dist<next.dist)){
          next=this.approaching?.key===key?this.approaching:
            {key,steps:carSteps(route,'low',numberFor(entry),stock),dist,wantedAt:ctx.time}
          next.dist=dist
        }
        continue
      }
      if(hidden)continue
      if(near&&detail==='low'&&dist<(DETAIL+LEAD)**2)this.plan(entry,route,stock,dist,ctx.time)
      let cars=this.pool.get(key)
      if(!cars){cars=[];this.pool.set(key,cars)}
      const uid=unitId(entry.uid,entry.unit)
      let train=cars.find(c=>c.uid===uid&&!using.has(c))||cars.find(c=>!using.has(c))
      let fresh=false
      if(!train){
        if(deferred)continue
        const making=detail==='high'?this.makings.get(key):this.approaching?.key===key?this.approaching:undefined
        if(making&&making===this.approaching){
          if(next===making)next=undefined
          this.approaching=undefined
        }
        this.makings.delete(key)
        const car=making?making.made??complete(making.steps):detail==='high'?complete(this.detailed(route,numberFor(entry),stock)):makeCar(route,detail,numberFor(entry),stock)
        train=Object.assign(car,{usedAt:ctx.time,posed:false})
        cars.push(train)
        this.group.add(train.group)
        fresh=true
        spawned++
      }
      const reassigned=train.uid!==uid||!train.group.visible
      train.setRoute(route)
      train.usedAt=ctx.time
      train.uid=uid
      using.add(train)
      train.group.visible=true
      let shadow=this.shadows.get(train)
      if(!shadow){
        const casters:T.Mesh[]=[]
        train.group.traverse(o=>{if(o instanceof T.Mesh&&o.castShadow)casters.push(o)})
        shadow={casters,active:true}
        this.shadows.set(train,shadow)
      }
      if(reassigned)train.springs.rest()
      const wantShadow=dist<(quality===0?95*95:145*145)
      if(shadow.active!==wantShadow){
        shadow.active=wantShadow
        for(const mesh of shadow.casters)mesh.castShadow=wantShadow
      }
      if(fresh||reassigned||!train.posed||dist<farPose2||((phase+ti)&1)===0){
        train.pose(entry.s,entry,ctx,undefined,dist<this.sprung**2?'moving':'rigid')
        train.springs.hang(dist<STRAPS**2)
        train.posed=true
      }else train.place(entry.s,entry)
      if(detail==='high'){
        this.glow=Math.min(this.glow,train.look(here))
        this.addPassengers(train,null,true,here)
      }
      this.visible.push({entry,stock,train,pos,dist})
    }
    this.nearby.update(this.visible,here,ctx.night)
    this.shade?.reset()
    if(this.player.group.visible)this.darken(this.player)
    for(const {train,dist} of this.visible)if(train!==this.player&&dist<SHADED**2)this.darken(train)
    this.shade?.flush()
    // Looking away for a moment loses nothing.
    this.forget(ctx.time)
    // A visible car later in the list can still take the last free body.
    if(next&&this.pool.get(next.key)?.some(c=>!using.has(c)))next=undefined
    if(next!==this.approaching)this.approaching?.made?.dispose()
    this.approaching=next
    if(this.approaching||this.makings.size)this.work(deferSpawn)
    for(const [key,cars] of this.pool){
      for(let j=cars.length-1;j>=0;j--){
        const car=cars[j]
        if(using.has(car))continue
        car.group.visible=false
        if(car.usedAt>0&&Math.abs(ctx.time-car.usedAt)>90){car.dispose();cars.splice(j,1)}
      }
      if(!cars.length)this.pool.delete(key)
    }
  }
}
