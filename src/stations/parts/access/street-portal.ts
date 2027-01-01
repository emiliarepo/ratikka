import type {Landmark,StationPart} from '../../../town/landmarks/station-parts.js'
import type {Cut} from '../../rail/ground-cuts.js'
import {Group,type Plane,type Scene} from 'three'
import type {MetroData} from '../../../travel/metro/data.js'
import {complete,NEED,Room,works,type Steps} from '../../../core/works.js'
import type {Deck,Ground,Tile} from '../../../town/ground/spatial.js'
import type { Point,Station } from '../platforms/frame.js'
import { advanceWalkSupport,stationStep,type StationContact,type WalkPose } from './walk-surface.js'

// The lateral axis is positive to the right for a visitor looking out.
// All values are game metres. The plane itself is on the usable apron.
interface StreetOpening {
  point:Point
  outward:number
  halfWidth:number
  secondOffset?:number
}

export interface StreetThreshold extends StreetOpening {
  corner?:StreetOpening
}

function validOpening({point,outward,halfWidth,secondOffset}:StreetOpening){
  return [...point,outward,halfWidth].every(Number.isFinite)&&halfWidth>=.26&&halfWidth<=18&&
    (secondOffset===undefined||Math.abs(secondOffset)>2*halfWidth&&Math.abs(secondOffset)+halfWidth<=18)
}

export function validApertures(door:StreetThreshold){
  const {corner,point:[x,y,z]}=door
  if(!validOpening(door))return false
  if(corner===undefined)return true
  return validOpening(corner)&&Math.abs(corner.point[1]-y)<.35&&
    Math.hypot(corner.point[0]-x,corner.point[2]-z)+corner.halfWidth<=8&&
    corner.secondOffset===undefined&&Math.abs(Math.cos(door.outward-corner.outward))<.2
}

export function openingDistance({secondOffset}:StreetOpening,lateral:number){
  return secondOffset===undefined?Math.abs(lateral):Math.min(Math.abs(lateral),Math.abs(lateral-secondOffset))
}

/** The middle of each opening of a door in its own line. A second one can be far from the first. */
export function openingPoints({point,outward,secondOffset}:StreetThreshold):Point[]{
  const [x,y,z]=point
  return secondOffset===undefined?[point]:[point,[x+secondOffset*Math.cos(outward),y,z+secondOffset*Math.sin(outward)]]
}

type InteriorEye={x:number;z:number}
type Interior={update(clock:number):void;dispose():void}

// Portal identity, collision and lift motion belong to the station. Only
// the disposable drawing of that state follows the camera.
export function stationInterior([x,,z]:Point,defer:boolean,build:(group:Group)=>Steps<Interior>,builder=works){
  const group=new Group()
  if(!defer){
    const live=complete(build(group))
    let closed=false
    return {group,residency:undefined,update(clock:number){if(!closed)live.update(clock)},
      dispose(){
        if(closed)return
        closed=true
        live.dispose()
        group.clear()
        group.removeFromParent()
      }}
  }
  let closed=false,time=0
  const room=new Room(group,()=>build(group),builder,live=>{
    live.update(time)
    group.updateMatrixWorld(true)
  })
  return {group,
    residency(eye:InteriorEye,clock:number){
      if(closed)return
      time=clock
      const distance=Math.hypot(eye.x-x,eye.z-z)
      room.visit(distance,distance<NEED)
    },
    update(clock:number){room.live?.update(clock)},
    dispose(){closed=true;room.drop();group.removeFromParent()},
  }
}

export interface StreetGeometry {
  readonly residency?:(eye:InteriorEye,clock:number)=>void
  readonly group:Group
  readonly contact:StationContact
  readonly threshold:StreetThreshold
  readonly replaces?:readonly string[]
  readonly facadeHalfWidth?:number
  readonly pavementApron?:number
  readonly aboveGround?:boolean
  // Multi-deck circulation changes service direction only at a physical
  // landing. A street threshold itself does not select a boarding deck.
  platformDeckAt?(foot:Point):0|1|undefined
  blocksNativePlatformAt?(foot:Point):boolean
  // Only actual upper-approach space, not other decks or the whole city tile.
  contains(at:Point):boolean
  terrainCut(x?:number,z?:number,size?:number):string
  // The same openings as data. The ground is then fitted to the model, where the city can do that.
  readonly groundCuts?:readonly Cut[]
  // Shader-only correction: does not force a different terrain LOD.
  nearTerrainFragment?(x:number,z:number,size:number):string
  seaCut?():string
  /** Places on the street that this room draws for real. */
  readonly parts?:readonly StationPart[]
  /** Opens the walls of a landmark, once each time the city builds it. */
  fitLandmark?(landmark:Landmark,group:Group):void
  /** Binds a door that stands on a model of the city itself. Returns whether that model is there. */
  /** Where the map puts a walker who starts here, if that is not the street start. */
  readonly start?:{readonly x:number;readonly y:number;readonly z:number;readonly bearing:number}
  /** Whether a step goes in. A door without this answers through its renderer. */
  enters?(from:Point,walker:WalkPose):boolean
  join?(portals:StreetPortals,scene:Scene,data:MetroData,city:{readonly ground:Ground;readonly layers:Readonly<Record<'bridges'|'landmarks',Group>>}):boolean
  // Recessed arcades may have real, walkable area before the door plane;
  // their surface, shell edit and body blockers share a bounded footprint.
  streetSurface?(x:number,z:number,y:number):Deck|undefined
  streetMove?(from:Point,x:number,z:number):number|false|undefined
  fitTile?(tile:Tile):Promise<Tile>
  // Prevent a deep shaft from drawing the surface through an opaque room.
  streetSight?(at:Point):boolean
  /** Daylight reaches this deep spot through a roof light or a glazed hall. */
  skylit?(at:Point):boolean
  // These planes apply only to that station room and not its train or rails.
  stationRoomCut?():Plane[]
  additionalStationRoomCuts?():Plane[][]
  update(clock:number):void
  dispose():void
}

function doorCoordinates(door:StreetOpening,[x,y,z]:Point){
  const [a,b,c]=door.point,dx=x-a,dz=z-c,s=Math.sin(door.outward),n=Math.cos(door.outward)
  return {side:dx*s-dz*n,lateral:dx*n+dz*s,height:y-b}
}

/**
 * Transfer authority only for physical motion through the usable width.
 * Heading is immaterial: coming through a doorway sideways or backwards
 * must not steer or reset the visitor. A wrong-floor or long jump is not
 * an entrance. Call a real support query separately before committing.
 */
export function crossedStreetPortal(door:StreetThreshold,from:Point,to:Point,inbound:boolean){
  if(Math.hypot(to[0]-from[0],to[1]-from[1],to[2]-from[2])>2.05)return false
  return [door,...door.corner?[door.corner]:[]].some(d=>crosses(d,from,to,inbound)||inbound&&fromBeside(d,from,to))
}

// How far some doors, such as Matinkylä A and D, stand back from their threshold.
const recess=2.4
/** Whether this step gets into a doorway from its side or from behind, past the threshold. */
function fromBeside(door:StreetOpening,from:Point,to:Point){
  const a=doorCoordinates(door,from),b=doorCoordinates(door,to),usable=door.halfWidth-.22
  return b.side<0&&b.side>-recess&&Math.abs(b.height)<=.17&&
    openingDistance(door,b.lateral)<=usable&&(openingDistance(door,a.lateral)>usable||a.side<=-recess)
}

function crosses(door:StreetOpening,from:Point,to:Point,inbound:boolean){
  const a=doorCoordinates(door,from),b=doorCoordinates(door,to)
  const sign=inbound?1:-1
  if(a.side*sign<0||b.side*sign>=0)return false
  const t=a.side/(a.side-b.side)
  const lateral=a.lateral+(b.lateral-a.lateral)*t
  const height=a.height+(b.height-a.height)*t
  return openingDistance(door,lateral)<=door.halfWidth-.22&&Math.abs(height)<=.17
}

/** Whether this step outwards ends in the jamb, beside the width a body can use. */
function intoJamb(door:StreetOpening,from:Point,to:Point){
  const a=doorCoordinates(door,from),b=doorCoordinates(door,to)
  if(a.side>0||b.side<=0)return false
  const t=a.side/(a.side-b.side)
  const wide=[openingDistance(door,a.lateral),openingDistance(door,b.lateral)]
  return Math.max(...wide)>door.halfWidth-.22&&Math.min(...wide)<door.halfWidth+.35&&Math.abs(a.height+(b.height-a.height)*t)<=.17
}

/** Nobody slips out past the edge of a door, where the game would still count them as inside. */
export function withJambs(contact:StationContact,doors:readonly StreetThreshold[]):StationContact{
  if(!doors.length)return contact
  return {...contact,obstructed:(from,to)=>contact.obstructed(from,to)||
    doors.some(d=>intoJamb(d,from,to)||!!d.corner&&intoJamb(d.corner,from,to))}
}

export function nearStreetPortal(door:StreetThreshold,pose:WalkPose){
  const at:Point=[pose.x,pose.y,pose.z]
  return near(door,at,8,3,2)||!!door.corner&&near(door.corner,at,8,3,2)
}

/** Whether a step stays in the usable width of a door, between its leaves or right in front of them. Nobody comes into
 * it from the side. */
export function inDoorway(door:StreetThreshold,from:Point,to:Point){
  return inOpening(door,from,to)||!!door.corner&&inOpening(door.corner,from,to)
}

function inOpening(door:StreetOpening,from:Point,to:Point){
  const {side,lateral,height}=doorCoordinates(door,to),wide=door.halfWidth-.22
  return side>-1.05&&side<1.3&&openingDistance(door,lateral)<=wide&&Math.abs(height)<.4&&
    openingDistance(door,doorCoordinates(door,from).lateral)<=wide
}

/** Whether a step goes in just beside the usable width of a door. The frame is there, however the leaves are drawn. */
export function hitsDoorFrame(door:StreetThreshold,from:Point,to:Point){
  return hitsFrame(door,from,to)||!!door.corner&&hitsFrame(door.corner,from,to)
}

function hitsFrame(door:StreetOpening,from:Point,to:Point){
  const b=doorCoordinates(door,to),beside=openingDistance(door,b.lateral)-door.halfWidth
  return b.side<0&&beside>-.22&&beside<.6&&Math.abs(b.height)<.4&&doorCoordinates(door,from).side>=0
}

function near(door:StreetOpening,at:Point,reach:number,extra:number,level:number){
  const {side,lateral,height}=doorCoordinates(door,at)
  return Math.abs(side)<reach&&openingDistance(door,lateral)<door.halfWidth+extra&&Math.abs(height)<level
}

export function streetPortalSupport(contact:StationContact,p:WalkPose){
  const floor=stationStep(contact,p,p.x,p.z)
  return !!floor&&Math.abs(floor[1]-p.y)<.06
}

// The public pavement stays on the city footing. Only the exact doorway
// overlap is authoritative in Ground.move; elsewhere return undefined so
// the ordinary terrain, façade and tile sweeps still apply.
type Pavement=Pick<StreetGeometry,'threshold'|'contact'|'facadeHalfWidth'|'pavementApron'>

export function streetPavementStep(geometry:Pavement,from:Point,x:number,z:number){
  const t=geometry.threshold
  return apronStep(geometry,t,from,x,z)??(t.corner&&apronStep(geometry,t.corner,from,x,z))
}

function apronStep(geometry:Pavement,door:StreetOpening,from:Point,x:number,z:number){
  const to:Point=[x,from[1],z],a=doorCoordinates(door,from),b=doorCoordinates(door,to)
  const apron=geometry.pavementApron??0,lateral=openingDistance(door,b.lateral)
  if(Math.abs(b.height)>.34||b.side>Math.max(.3,apron)||b.side< -1.05||a.side>1.3||
     lateral>(geometry.facadeHalfWidth??door.halfWidth+.06))return
  // Adjacent glass and frames obstruct exactly where the modeled surfaces
  // are. Outside those meshes the original city sidewalk owns contact.
  if(geometry.contact.obstructed(from,to))return false
  if(b.side>0&&(!apron||lateral>door.halfWidth-.22))return
  if(lateral>door.halfWidth+.06)return
  if(lateral>door.halfWidth-.22)return false
  const p={x:from[0],y:from[1],z:from[2],bearing:0,pitch:0},probe=stationStep(geometry.contact,p,x,z)
  return probe?.[1]??(b.side>0?undefined:false)
}


// Both authored room faces still obstruct. A horizontal gallery floor
// therefore must stop at the real stair nosing, not overhang a tread.
export function joinStationContact(upper:StationContact,lower:StationContact):StationContact{
  return {
    floor:(from,x,z)=>upper.floor(from,x,z)??lower.floor(from,x,z),
    obstructed:(from,to)=>upper.obstructed(from,to)||lower.obstructed(from,to),
    carry:at=>upper.carry?.(at)??lower.carry?.(at),
    advanceSupport(at,dt){const a=upper.advanceSupport?.(at,dt),b=lower.advanceSupport?.(at,dt);return a??b},
    ...(upper.advanceCarrier||lower.advanceCarrier?{
      advanceCarrier(at:Point,dt:number){const a=upper.advanceCarrier?.(at,dt),b=lower.advanceCarrier?.(at,dt);return a??b},
    }:{}),
    interaction:(at,apply)=>upper.interaction?.(at,apply)??lower.interaction?.(at,apply),
    canSave:at=>(upper.canSave?.(at)??true)&&(lower.canSave?.(at)??true),
    ownsFloor:at=>!!upper.ownsFloor?.(at)||!!lower.ownsFloor?.(at),
  }
}

/** Whether somebody stands inside a station. Those above the ground have the light of the day. */
export const inHall=(doors:readonly Pick<StreetPortal,'aboveGround'|'contains'>[],at:Point)=>
  doors.some(door=>!door.aboveGround&&door.contains(at))

export function stationWalk(doors:readonly StreetPortal[],core?:Pick<StreetGeometry,'contact'|'contains'>){
  let contact=core?.contact
  for(const d of [...doors].reverse())contact=contact?joinStationContact(d.contact,contact):d.contact
  if(!contact)return
  const decks=doors.filter(d=>d.platformDeckAt)
  const barriers=doors.filter(d=>d.blocksNativePlatformAt)
  return {contact,contains:(at:Point)=>!!core?.contains(at)||doors.some(d=>d.contains(at)),
    platformDeckAt:decks.length?(at:Point)=>decks.map(d=>d.platformDeckAt!(at)).find(d=>d!==undefined):undefined,
    blocksNativePlatformAt:barriers.length?(at:Point)=>barriers.some(d=>d.blocksNativePlatformAt!(at)):undefined}
}

// A public door is not an alias for a label in the packed game. New
// physical entrances can be registered even if the historical station
// record omitted them. Substitution of an outdated visual/map marker is
// an explicit same-station mapping, independent of the display letter.
export type BusConnection=readonly [line:string,destination:string,stop:string]
type DisplayContent=
  | {direction?:0|1;landscape?:true;amber?:never;connections?:never}
  | {direction?:0|1;amber:true;connections?:never}
  | {direction?:never;amber?:never;connections:readonly BusConnection[]}
export type DepartureScreen=DisplayContent&{at:Point;bearing:number;width:number}&{wall?:true}
export interface StreetPortal extends StreetGeometry {
  readonly departureScreens?:readonly DepartureScreen[]
  readonly wideScreen?:{at:Point;bearing:number;width:number;height:number}
  readonly entrance:string
  readonly station:string
  readonly label:string
  readonly surfaceKey:string
  readonly streetStart?:Point
  readonly streetStartBearing?:number
  // Farthest authored paving from the threshold, when it outruns streetStart.
  readonly streetReach?:number
  readonly streetName?:string
  readonly streetLift?:boolean
  readonly roomName?:string
  readonly supersedes?:readonly string[]
}
export interface StreetMapApproach {
  station:string;entrance:string;label:string;x:number;y:number;z:number;bearing:number;key:string
  physicalPortal?:{streetName?:string}
}
export type StreetPortalFactory=(quality:'high'|'light',stations:readonly Station[],artwork:{vuorikatuCover:boolean;deferInteriors?:boolean})=>readonly StreetPortal[]
const portalCell=(x:number,z:number)=>Math.floor(x/32)+':'+Math.floor(z/32)
export class StreetPortals {
  private readonly allDoors:StreetPortal[]=[]
  private readonly owners=new Map<Group,StreetPortal>()
  private readonly allComponents:StreetPortal[]=[]
  /** Both lists grow when a station opens during the ride. */
  get doors():readonly StreetPortal[]{return this.allDoors}
  get components():readonly StreetPortal[]{return this.allComponents}
  private readonly ids=new Set<string>()
  private readonly exitOnly=new Set<string>()
  private readonly geometryOnly=new Set<string>()
  private readonly animations:{owner:StreetPortal;points:Point[]}[]=[]
  streetConcourse?:Required<Pick<StreetGeometry,'contact'|'streetMove'|'streetSurface'|'fitTile'>>
  private readonly bins=new Map<string,StreetPortal[]>()
  /** One door of each building, because the doors of a building share its surface. */
  private readonly floors=new Map<string,StreetPortal[]>()
  constructor(doors:readonly StreetPortal[],private readonly allowed:ReadonlySet<string>,private readonly surfaceKeys:ReadonlySet<string>,
    exitOnly:ReadonlySet<string>=new Set(),geometryOnly:ReadonlySet<string>=new Set()){
    this.add(doors,exitOnly,geometryOnly)
  }
  /** Opens more doors. Returns those that stand for a component of their own. */
  add(doors:readonly StreetPortal[],exitOnly:ReadonlySet<string>=new Set(),geometryOnly:ReadonlySet<string>=new Set()):readonly StreetPortal[]{
    const {ids,allowed,surfaceKeys}=this,components=this.owners,had=components.size
    for(const door of doors){
      if(!door.entrance||!door.label||ids.has(door.entrance)||!allowed.has(door.station)||!surfaceKeys.has(door.surfaceKey))
        throw Error('Invalid or overlapping public street portal: '+door.entrance)
      const {point,outward,halfWidth}=door.threshold
      if(![...point,outward,halfWidth,...(door.streetStart??[]),door.streetStartBearing??outward].every(Number.isFinite)||!validApertures(door.threshold)||
         door.facadeHalfWidth!==undefined&&(!Number.isFinite(door.facadeHalfWidth)||door.facadeHalfWidth<halfWidth||door.facadeHalfWidth>60)||
         door.pavementApron!==undefined&&(!Number.isFinite(door.pavementApron)||door.pavementApron<0||door.pavementApron>.95))
        throw Error('Street portal has no finite, body-width doorway: '+door.entrance)
      const mounted=components.get(door.group)
      if(!mounted)components.set(door.group,door)
      else if(mounted.station!==door.station||mounted.contact!==door.contact||mounted.fitTile!==door.fitTile||
              mounted.streetSurface!==door.streetSurface||mounted.streetMove!==door.streetMove||mounted.roomName!==door.roomName||
              mounted.platformDeckAt!==door.platformDeckAt||mounted.blocksNativePlatformAt!==door.blocksNativePlatformAt)
        throw Error('A shared station component must have one physical owner: '+door.entrance)
      ids.add(door.entrance)
      const margin=9+Math.max(door.facadeHalfWidth??halfWidth,halfWidth+Math.abs(door.threshold.secondOffset??0))+
        Math.max(door.streetReach??0,door.streetStart?Math.hypot(door.streetStart[0]-point[0],door.streetStart[2]-point[2]):0)
      for(let x=Math.floor((point[0]-margin)/32);x<=Math.floor((point[0]+margin)/32);x++)
        for(let z=Math.floor((point[2]-margin)/32);z<=Math.floor((point[2]+margin)/32);z++){
          const key=x+':'+z, bin=this.bins.get(key)
          if(bin)bin.push(door)
          else this.bins.set(key,[door])
          const floors=this.floors.get(key)
          if(!floors)this.floors.set(key,[door])
          else if(!floors.some(d=>d.group===door.group))floors.push(door)
        }
    }
    if([...exitOnly].some(id=>!ids.has(id)||geometryOnly.has(id))||[...geometryOnly].some(id=>!ids.has(id)))
      throw Error('Unknown or conflicting Metro threshold access')
    for(const id of exitOnly)this.exitOnly.add(id)
    for(const id of geometryOnly)this.geometryOnly.add(id)
    const fresh=[...components.values()].slice(had)
    this.allDoors.push(...doors)
    this.allComponents.push(...fresh)
    this.animations.push(...fresh.map(owner=>({owner,points:doors.filter(d=>d.group===owner.group).map(d=>d.threshold.point)})))
    return fresh
  }
  // Several thresholds can share a lift bank. Animate once near any
  // entrance, using absolute time so a return has no catch-up.
  animateNearby({x,z}:InteriorEye,clock:number){
    for(const {owner,points} of this.animations){
      if(!owner.group.visible)continue
      for(const point of points)if((point[0]-x)**2+(point[2]-z)**2<800**2){
        owner.update(clock)
        break
      }
    }
  }
  updateInteriors(eye:InteriorEye,clock:number){
    for(const door of this.components)door.residency?.(eye,clock)
  }
  private usable(id:string,entering:boolean){
    return !this.geometryOnly.has(id)&&(!entering||!this.exitOnly.has(id))
  }
  canEnter(id:string){return this.usable(id,true)&&this.doors.some(p=>p.entrance===id)}
  canExit(id:string){return this.usable(id,false)&&this.doors.some(p=>p.entrance===id)}
  atStation(station:string){return this.doors.filter(p=>p.station===station)}
  componentsAt(station:string){return this.components.filter(p=>p.station===station)}
  roomExits(station:string,at:Point){
    const matches=this.atStation(station).filter(door=>this.usable(door.entrance,false)&&door.contains(at))
    if(matches.length<=1)return matches
    // A shared concourse owns several real exits. Only name one door when
    // the visitor is at its specific opening, not throughout the room.
    const local=matches.filter(({threshold:t})=>near(t,at,1.6,.15,.3)||!!t.corner&&near(t.corner,at,1.6,.15,.3))
    return local.length===1?local:matches
  }
  nearby(p:WalkPose){
    return (this.bins.get(portalCell(p.x,p.z))??[]).filter(door=>this.usable(door.entrance,false)&&nearStreetPortal(door.threshold,p))
  }
  streetLift(p:WalkPose,apply=false){
    const at:Point=[p.x,p.y,p.z]
    for(const door of this.nearby(p)){
      if(!door.streetLift||!this.canEnter(door.entrance))continue
      const {side}=doorCoordinates(door.threshold,at)
      if(side<0||side>1.3)continue
      const action=door.contact.interaction?.(at,apply)
      if(action)return action
    }
    return this.streetConcourse?.contact.interaction?.(at,apply)
  }
  canSave(p:WalkPose){
    return this.streetConcourse?.contact.canSave?.([p.x,p.y,p.z])!==false
  }
  advanceStreetLifts(p:WalkPose,dt:number){
    for(const door of this.nearby(p)){
      if(door.streetLift)door.contact.advanceSupport?.([p.x,p.y,p.z],dt)
    }
    const contact=this.streetConcourse?.contact
    if(!contact)return
    const drift=advanceWalkSupport(contact,p,dt)
    if(drift){
      const to=stationStep(contact,p,p.x+dt*drift.x,p.z+dt*drift.z)
      if(to)[p.x,p.y,p.z]=to
    }
  }
  pavement(from:Point,x:number,z:number){
    const options=this.bins.get(portalCell(x,z))??[]
    if(options.some(door=>!this.usable(door.entrance,true)&&crossedStreetPortal(door.threshold,from,[x,from[1],z],true)))return false
    let owner:number|false|undefined
    for(const door of options){
      const floor=streetPavementStep(door,from,x,z)
      if(floor!==undefined){
        if(owner!==undefined)return false
        owner=floor
      }
    }
    if(owner!==undefined)return owner
    const components=new Set<Group>()
    for(const door of options){
      if(components.has(door.group))continue
      components.add(door.group)
      const floor=door.streetMove?.(from,x,z)
      if(floor!==undefined){
        if(owner!==undefined)return false
        owner=floor
      }
    }
    return owner??this.streetConcourse?.streetMove(from,x,z)
  }
  surface(x:number,z:number,y:number){
    let found:Deck|undefined
    const doors=this.floors.get(portalCell(x,z))
    if(doors)for(const door of doors){
      const surface=door.streetSurface?.(x,z,y)
      if(surface){
        if(found)return
        found=surface
      }
    }
    if(found)return found
    const deck=this.streetConcourse?.streetSurface(x,z,y)
    if(deck)return {...deck,kind:'metro-access'}
  }
  async fitTile(tile:Tile){
    for(const door of this.components)if(door.fitTile)tile=await door.fitTile(tile)
    return this.streetConcourse?.fitTile(tile)??tile
  }
  crossing(from:Point,p:WalkPose,entering:boolean,station?:string){
    const hits=this.nearby(p).filter(door=>(!station||door.station===station)&&this.usable(door.entrance,entering)&&
      crossedStreetPortal(door.threshold,from,[p.x,p.y,p.z],entering)&&
      (!entering||streetPortalSupport(door.contact,p)))
    return hits.length===1?hits[0]:undefined
  }
  ownsArtwork(station:string,entrance:string){
    return this.doors.some(d=>d.station===station&&(d.entrance===entrance||d.supersedes?.includes(entrance)))
  }
  mapPoints(legacy:readonly StreetMapApproach[]){
    const byId=new Map<string,StreetMapApproach>()
    for(const p of legacy)if(!this.ownsArtwork(p.station,p.entrance))byId.set(p.entrance,p)
    for(const p of this.doors){
      if(!this.usable(p.entrance,false))continue
      if(byId.has(p.entrance))throw Error('Street portal key collides with another station: '+p.entrance)
      const [x,y,z]=p.streetStart??p.threshold.point
      byId.set(p.entrance,{station:p.station,entrance:p.entrance,label:p.label,x,y,z,bearing:p.streetStartBearing??p.threshold.outward,key:p.surfaceKey,
        physicalPortal:{streetName:p.streetName}})
    }
    return [...byId.values()]
  }
}
