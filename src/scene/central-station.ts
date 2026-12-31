import {travellerLight} from '../stations/rail/hall-light.js'
import {initialLevel} from '../render/levels.js'
import {trains,trainStock,type TrainStock} from '../vehicles/train-type.js'
import {Mesh,type Frustum,type Group} from 'three'
import type {Deck} from '../town/ground/spatial.js'
import type {YardData} from '../town/landmarks/yard/data.js'
import {centralStation,withinYard,withinTerminal} from '../town/buildings/central.js'
import {asemaSteps} from '../town/landmarks/asema/index.js'
import {teatteriSteps} from '../town/landmarks/teatteri/index.js'
import {type createEliel,elielSteps} from '../town/landmarks/eliel/index.js'
import {createBussikatos} from '../town/landmarks/bussikatos/index.js'
import {yardSteps} from '../town/landmarks/yard/index.js'
import {at,tractionSteps} from '../town/landmarks/yard/line.js'
import {laiturikatosSteps} from '../town/landmarks/laiturikatos/index.js'
import {createTravellers} from '../life/central-passengers/index.js'
import {stockOf,unitsOf} from '../vehicles/commuter/coupling.js'
import {local,type Running,type Stand} from '../life/central-passengers/flow.js'
import {terminals,terminalPlatforms,type Platform} from '../stations/rail/berths.js'
import {status,type Departures} from '../stations/rail/departures.js'
import {keepDry} from '../render/dry.js'
import {xyz} from '../render/mesh.js'
import {packPiece} from '../render/packed.js'
import {createRaide} from '../town/landmarks/central-tracks/index.js'
import {createConcourseScreens} from '../town/landmarks/central-tracks/screens.js'
import {createTrain} from '../vehicles/commuter/index.js'
import type {RouteData,Routes} from '../core/route.js'
import type {CentralTrains,TrackSigns} from '../town/landmarks/central-tracks/index.js'

const c=Math.cos(.052),s=Math.sin(.052)
interface RailPad {
  track: number
  side: number
  x: number
  y: number
  z: number
  yaw: number
  ref: string
  bufferZ: number
  platformX: number
}
export interface TerminusData extends YardData {
  pads: readonly RailPad[]
}
type StationFrame = Parameters<ReturnType<typeof centralStation>['update']>[0]
type StationPoint = Parameters<ReturnType<typeof centralStation>['update']>[1]
type Model = ReturnType<typeof centralStation>['models'][number]
const services: [track: number,line: string,destination: string,number: number][]=[
  [2,'K','Kerava',60],[5,'I','Lentoasema',36],[7,'R','Riihimäki',7],
  [10,'P','Lentoasema',79],[13,'E','Kauklahti',11],[15,'U','Kirkkonummi',51],[18,'A','Leppävaara',63]
]
/** The tracks that trains of the timetable use. A track has no sign when trains of several lines leave from it. */
export function centralTrains(routes:Readonly<Record<string,Pick<RouteData,'line'|'stops'|'destination'|'destinationSV'>>>={}):CentralTrains|null{
  if(!routes['I-0']||!routes['P-0'])return null
  const tracks=new Map<number,CentralTrains extends ReadonlyMap<number,infer T>?T:never>(),lines=new Set<string>()
  for(const {line='',stops,destination,destinationSV} of Object.values(routes)){
    for(const [leaves,stop] of [[false,stops[stops.length-1]],[true,stops[0]]] as const){
      const track=Number(stop.platform)
      if(stop.name!=='Helsinki'||!Number.isInteger(track))continue
      lines.add(line)
      const known=tracks.get(track)
      if(!leaves)tracks.set(track,known??null)
      // The Ring Rail trains come back to Helsinki, so their signs name the first big station.
      else if(!known)tracks.set(track,destination==='Helsinki'?[line,'Pasila','Böle']:[line,destination??'',destinationSV??''])
      else if(known[0]!==line)tracks.set(track,['','',''])
    }
  }
  return Object.assign(tracks,{lines})
}
const share=[.45,.75,1]
/** Where the trains of the timetable stand at Helsinki, with their doors. */
export function terminusStands(routes:unknown):Stand[]{
  return terminals(routes).map(({track,marks,part,leaves,line,at:pose})=>{
    // The first unit stands at the buffers, and the others behind it.
    const doorsOf=(train?:Running)=>{
      const {doorCentres,half}=trains[stockOf({line},train)],away=leaves?1:-1
      return Array.from({length:train?unitsOf(train):1},(_,i)=>i*2*half*away).flatMap(on=>
        doorCentres.map(d=>{const [x,,z]=xyz(pose(on+d));return local(x,z)}))
    }
    return {track,marks,part,leaves,line,ends:!leaves,doors:doorsOf(),doorsOf}
  })
}
export function createTerminus(data: TerminusData | null | undefined,quality: number,mobile=false,trains:CentralTrains|null=null,stands:readonly Stand[]=[],laid=false):
  ReturnType<typeof centralStation>&{showDepartures(routes:Routes,departures:Departures):void}{
  let signs:Signs
  // The railway draws the halls when its trains run. Without them the building stays closed.
  const station=centralStation(mobile,function*(){
    const front=yield* elielSteps(data?.supports||[])
    return {models:[yield* asemaSteps(!!data&&!!trains),yield* teatteriSteps(),front],
      platforms:group=>createPlatforms(group,data,quality*(mobile?.5:1),quality,mobile,front,trains,stands,()=>signs,laid)}
  })
  return Object.assign(station,{
    /** Every track sign shows its next train from here. */
    showDepartures(routes:Routes,departures:Departures){
      const platforms=terminalPlatforms(routes)
      signs=clock=>new Map(platforms.flatMap(platform=>
        departures(platform,clock).map(train=>[Number(platform.track),{line:train.line,to:train.to,...status(train)}])))
    }
  })
}
type Signs=((clock:number)=>TrackSigns)|undefined

function* createPlatforms(group: Group,data: TerminusData | null | undefined,crowd: number,quality: number,mobile: boolean,front: ReturnType<typeof createEliel>,central:CentralTrains|null,timetable:readonly Stand[],signs:()=>Signs,laid:boolean){
  const yard=data?yield* yardSteps(data,!!central,laid):null,roof=yield* laiturikatosSteps()
  yield
  const bus=createBussikatos(),stock: {sm5: ReturnType<typeof createTrain>; pad: RailPad}[]=[]
  const models: Model[]=[bus,roof],stands=[...timetable]
  // Before the trains stand in the yard.
  if(mobile)for(const model of [bus,roof,yard])model?.group.traverse(o=>{if(o instanceof Mesh)packPiece(o)})
  if(data&&yard){
    models.push(yard)
    for(const [index,line,destination,number] of services){
      // Real trains come here, or run on this line.
      if(central?.has(index)||central?.lines.has(line))continue
      yield
      const pad=data.pads[index-1],type=trainStock(line),sm5=createTrain({stock:type,line,destination,number,detail:quality>0?1:0})
      yard.group.add(sm5.group)
      keepDry(sm5.group,trains[type].half*2,3.2)
      const {x,z,yaw}=standing(pad,type)
      sm5.group.position.set(x,pad.y,z)
      sm5.group.rotation.y=yaw
      stock.push({sm5,pad})
      stands.push({track:index,leaves:true,ends:true,doors:trains[type].doorCentres.map(d=>({u:x+Math.sin(yaw)*d,v:z+d}))})
    }
  }
  // The compiled pad is the middle of an Sm5. A longer train stops as close to the
  // buffer, so its middle is further out along the same rails.
  function standing(pad:RailPad,type:TrainStock){
    const extra=trains[type].half-trains.sm5.half,points=data?.tracks.find(t=>t.track===pad.track)?.points
    if(!extra||!points)return pad
    const {half}=trains[type],z=pad.z-extra
    return {x:at(points,z),z,yaw:Math.atan2(at(points,z+half)-at(points,z-half),2*half)}
  }
  const wires=data&&yard?yield* tractionSteps(yard.group,data):null
  for(const item of models){item.group.visible=false;group.add(item.group)}
  const boards=data&&yard?createRaide(data,stock,central):null
  const screens=boards?createConcourseScreens():null
  if(mobile)for(const root of [boards?.group,screens?.group])root?.traverse(o=>{if(o instanceof Mesh)packPiece(o)})
  if(boards&&screens&&yard){boards.group.add(screens.group);yard.group.add(boards.group)}
  const posts=[...roof.columns,...wires?.bases||[],...boards?.posts||[]]
  const travellers=yard?createTravellers({surface,blocks},data,central?stands:[],share[Math.round(crowd)],mobile,initialLevel.stations==='high'?travellerLight:undefined):null
  if(travellers){travellers.group.visible=false;group.add(travellers.group)}
  let minute=NaN,source:Signs
  function update(ctx: StationFrame,p: StationPoint,ahead?: StationPoint,frustum?: Frustum){
    const dist=Math.hypot(p.x+270,p.z+226)
    bus.group.visible=dist<850
    if(bus.group.visible)bus.update(ctx)
    roof.group.visible=dist<1250
    if(roof.group.visible)roof.update(ctx)
    if(yard&&wires&&boards&&travellers){
      yard.group.visible=dist<1040
      wires.mesh.visible=dist<620
      wires.update(ctx.night)
      boards.group.visible=dist<620
      if(boards.group.visible){
        boards.update(ctx)
        screens?.update(ctx)
        const next=signs(),now=Math.floor(ctx.clock/60)
        if(next&&(now!==minute||next!==source)){
          minute=now
          source=next
          const signs=next(ctx.clock)
          boards.show(signs)
          screens?.trains(signs,ctx.clock)
        }
      }
      travellers.update(ctx,p,ahead,frustum)
      for(const {pad,sm5} of stock){
        sm5.group.visible=dist<740
        if(sm5.group.visible)sm5.update({night:ctx.night,doors:1,side:pad.side,leading:true})
      }
    }
  }
  function surface(x: number,z: number,y?: number): Deck | null{
    if(!data||!yard||!withinYard(x,z))return null
    const u=(x+200)*c-(z+100)*s,v=(x+200)*s+(z+100)*c
    const q: Deck | null=yard.surface(x,z,y)
    if(!q||q.blocked)return q
    q.object=data
    // Leave the walker radius in front of the projecting station wings.
    // A precise tolerance is essential across the rotated platform edge.
    if(v> -167.04&&u< -81.66 || v> -182.64&&u< -89.66 ||
       v> -231.84&&u> -13.34 || v> -53.66){
      q.blocked=true;q.kind='wall'
    }
    if(u< -104.18 && v> -199.17 || u< -146.78 && v> -231.57){
      q.blocked=true;q.kind='wall'
    }
    for(const [a,b,r] of posts){
      if((u-a)**2+(v-b)**2<(r+.29)**2){
        q.blocked=true;q.kind='support'
        break
      }
    }
    return q
  }
  function blocks(x: number,z: number){
    if(!withinTerminal(x,z))return false
    return bus.blocks(x,z)||front.blocks((x+200)*c-(z+100)*s,(x+200)*s+(z+100)*c)
  }
  function dispose(){
    travellers?.group.removeFromParent()
    travellers?.dispose()
    wires?.release?.()
    screens?.dispose()
    boards?.group.removeFromParent()
    boards?.dispose()
    for(const {sm5} of stock)sm5.dispose()
    for(const item of models){item.group.removeFromParent();item.dispose()}
  }
  return {group,models,update,blocks,stock,surface,dispose,travellers:travellers?.group,rolling:travellers?.rolling}
}
