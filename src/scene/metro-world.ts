import {westRoomFit} from '../stations/metro/admission/native-west.js'
import {initialLevel} from '../render/levels.js'
import {itisMirror} from '../stations/metro/itakeskus/layout.js'
import {mouth,ride,track} from '../vehicles/saloon/mouth.js'
import type {Display} from '../render/gpu/display.js'
import {platformFittings} from '../stations/metro/admission/platform-fittings.js'
import type {JourneyInput} from '../travel/session.js'
import {eastAccess} from '../stations/metro/admission/contract.js'
import {eastStation} from '../stations/metro/admission/geometry.js'
import * as T from 'three'
import {clamp} from '../core/route.js'
import {stationRooms} from '../stations/parts/access/station-rooms.js'
import {inHall} from '../stations/parts/access/street-portal.js'
import {platformTrains} from '../stations/parts/platforms/gleam.js'
import type {Point} from '../stations/parts/platforms/frame.js'
import type {CorridorSection,Direction} from '../stations/tunnel/alignment.js'
import type {M300Pose} from '../vehicles/m300/index.js'
import {createBores} from '../stations/tunnel/index.js'
import {metroPeople} from '../life/metro-crowd/bodies.js'
import {createCrowd} from '../life/metro-crowd/index.js'
import {places} from '../life/metro-crowd/places.js'
import {createPassages} from '../life/passages/index.js'
import {asematunneli} from '../life/passages/asematunneli.js'
import {centralUnderpass} from '../life/passages/central-underpass.js'
import type {SkyTime} from '../render/weather.js'
import {createDisplays} from '../stations/parts/displays/index.js'
import {platformReflections} from '../stations/parts/platforms/reflection.js'
import {createApproach} from './metro-approach.js'
import {NEED,works,type Work} from '../core/works.js'
import {createStations} from '../stations/parts/platforms/index.js'
import {Lens,type MetroGame,type MetroView} from './lens.js'
import {createExchange} from '../life/metro-exchange/index.js'
import {createWheels,freeFloor} from '../life/metro-exchange/wheels.js'
import {metroFleet} from './metro-fleet.js'
import {tunnel} from '../vehicles/m300/shades.js'
import {M300_WIDTH} from '../vehicles/m300/geometry.js'
import {enter,lookThrough} from '../vehicles/desk/driver.js'
import {cars as trainCars} from '../travel/step-aside.js'
import {createMetroSound} from '../audio/metro/index.js'
import {MetroTrack} from '../travel/metro/track.js'
import {MetroJourney} from '../travel/metro/journey.js'
import {outOfService,platformOf,type MetroRoute,type MetroService} from '../travel/metro/service.js'
import type {MetroData} from '../travel/metro/data.js'
import type {Stage} from './stage.js'
import type {ClearGround} from './clearance.js'
import type {Car} from './metro-fleet.js'

const cachedStopCoords=new WeakMap<object,readonly {readonly x:number;readonly z:number}[]>()
/** Cached world (x, z) coordinates of a route's stops; stops never move along their route. */
export function stopCoords(route:{readonly stops:readonly {readonly s:number}[];pose(s:number):Pick<M300Pose,'x'|'z'>}){
  let coords=cachedStopCoords.get(route)
  if(!coords){
    coords=route.stops.map(stop=>{
      const {x,z}=route.pose(stop.s)
      return {x,z}
    })
    cachedStopCoords.set(route,coords)
  }
  return coords
}
function minStopGap(stops:readonly {readonly s:number}[],s:number){
  let best=Infinity
  for(let i=0;i<stops.length;i++){
    const gap=Math.abs(stops[i].s-s)
    if(gap<best)best=gap
  }
  return best
}

// This many metres down, only a door that says so has the street in sight.
const SEALED=10
/** Metres before the mouth of the tunnel, or a hall with a window in its roof, where the street is drawn again. The bore bends
 * away from its mouth: from 350 m the straight line to it runs more than 50 m through rock. */
export const PORTAL_UNSEAL=350,SKYLIT_UNSEAL=300,WARM_LEAD=150
export type RideSurface='full'|'warm'|'hidden'|'sealed'|'sealed-warm'
export interface MetroRideSurfaceOptions {
  /** Underground station IDs with daylight skylights visible from the platform or train. */
  skylit?:ReadonlySet<string>
  /** Simulation time-scale multiplier (1..8); scales tile warming lead ahead of portals/skylights. */
  rate?:number
  /** True when the camera is the platform-side `exterior` view rather than inside the train. */
  exterior?:boolean
  /** Overburden above the eye in metres when the tile is resident (`-Infinity` if not yet loaded). */
  cover?:number
}

/** Underground stations where daylight or the street can be seen from the platform or from a train beside it. */
export function skylitStations(
  stations:readonly {readonly id:string;readonly platform:readonly (readonly [number,number,number])[]}[],
  portals?:{componentsAt(station:string):readonly {skylit?(at:Point):boolean;contains?(at:Point):boolean;streetSight?(at:Point):boolean}[]},
  westRooms:readonly {readonly station:string;skylit(at:Point):boolean;streetSight?(at:Point):boolean}[]=[],
){
  const ids=new Set<string>()
  for(const {id,platform} of stations){
    if(platform.length<4)continue
    const mid:Point=[
      platform.reduce((s,p)=>s+p[0],0)/platform.length,
      platform.reduce((s,p)=>s+p[1],0)/platform.length+1.66,
      platform.reduce((s,p)=>s+p[2],0)/platform.length,
    ]
    const samples:Point[]=[mid]
    for(const c of platform){
      samples.push([c[0],c[1]+1.66,c[2]])
      const dx=c[0]-mid[0],dz=c[2]-mid[2],len=Math.hypot(dx,dz)
      if(len>1)samples.push([c[0]+dx/len*15,c[1]+1.66,c[2]+dz/len*15])
    }
    const lit=samples.some(at=>
      portals?.componentsAt(id)?.some(d=>d.skylit?.(at)||d.contains?.(at)&&d.streetSight?.(at))||
      westRooms.some(west=>west.station===id&&(west.skylit(at)||west.streetSight?.(at))))
    if(lit)ids.add(id)
  }
  return ids
}

// A first street network can need about 250 frames to load and settle on a
// phone. At 20 m/s and ten frames a second, allow 600 m before tile warming.
export function trafficAhead({stops}:Direction,s:number,skylit:ReadonlySet<string>){
  return stops.some(stop=>stop.s>=s&&stop.s-s<SKYLIT_UNSEAL+WARM_LEAD+600&&skylit.has(stop.station))
}

// The western bore ends at the daylight portal. Covered sections farther
// east still need the street scene for rail, lining and open sightlines.
export function metroRideSurface({id,bore,surface,stops,points}:Direction,pose:(s:number)=>M300Pose,
  s:number,eye:Pick<M300Pose,'x'|'y'|'z'>,options?:MetroRideSurfaceOptions):RideSurface{
  if(!bore||!surface||bore[1-id]!==surface[id]||!(s>bore[0]&&s<bore[1]))return 'full'
  const exterior=!!options?.exterior
  if(options?.cover!==undefined&&Number.isFinite(options.cover)&&options.cover<SEALED)return 'full'
  const p=pose(s),offset=(eye.x-p.x)*p.tx+(eye.z-p.z)*p.tz
  const along=s+offset
  const maxOffset=exterior?95:55,maxLateral=exterior?7:2
  if(!(Math.abs(offset)<maxOffset&&along>bore[0]&&along<bore[1]))return 'full'
  const rail=pose(along),height=eye.y-rail.y
  if(!(height>1&&height<4&&Math.hypot(eye.x-rail.x,eye.z-rail.z)<maxLateral))return 'full'

  const lo=Math.min(s,along),hi=Math.max(s,along)
  // The surface-side bore end is always a daylight mouth; the far end is only
  // open if the track continues past it (the west terminus past Kivenlahti is dead-end rock).
  let mouth=id===0?bore[1]-hi:lo-bore[0]
  const farOpen=points.length>0&&(id===0?bore[0]>points[0][0]:bore[1]<points.at(-1)![0])
  if(farOpen)mouth=Math.min(mouth,id===0?lo-bore[0]:bore[1]-hi)

  let skylitDist=Infinity,stopDist=Infinity
  const skylit=options?.skylit
  for(const stop of stops){
    const d=Math.max(lo-stop.s,stop.s-hi)
    if(d<stopDist)stopDist=d
    if(skylit?.has(stop.station)&&d<skylitDist)skylitDist=d
  }
  if(mouth<=PORTAL_UNSEAL||skylitDist<=SKYLIT_UNSEAL)return 'full'

  const warmLead=WARM_LEAD*Math.max(1,options?.rate??1)
  const warming=mouth<PORTAL_UNSEAL+warmLead||skylitDist<SKYLIT_UNSEAL+warmLead
  if(!exterior&&stopDist>300)return warming?'warm':'hidden'
  return warming?'sealed-warm':'sealed'
}

// Metres into a covered stretch from where its open end is no longer in sight, and how close to that end a station is.
const DEEP=190,HALL=300
/** Half the length of a platform. */
const PLATFORM=67
// Every tunnel shows the way out this close to its end.
const EXIT=50
/** Whether daylight can be seen from here on the eastern lines. Stations there have open ends or glass walls. A tunnel
 * with no station near its mouth opens only just before the train leaves it: houses above it reach down into it.
 * Undefined where the map does not tell what is covered. */
export function nearDaylight({corridorSections:sections,stops}:Pick<Direction,'corridorSections'>&{stops:readonly {s:number}[]},s:number){
  const at=sections?.findIndex(c=>c.fromS<=s&&s<=c.toS)??-1
  if(!sections||at<0)return
  if(sections[at].kind!=='covered')return true
  let from=at,to=at
  while(sections[from-1]?.kind==='covered')from--
  while(sections[to+1]?.kind==='covered')to++
  const {fromS}=sections[from],{toS}=sections[to]
  const seen=(end:number)=>Math.abs(end-s)<DEEP&&stops.some(stop=>Math.abs(end-stop.s)<HALL)
  return from>0&&seen(fromS)||to<sections.length-1&&(seen(toS)||toS-s<EXIT)
}

export interface MetroSettings extends Partial<Pick<SkyTime,'season'|'weather'>> {
  fov:number
  muted:boolean
  effects:number
  volume:number
  voices:boolean
  calls:boolean
  speech:number
  captions:boolean
  reduced?:boolean
}

/** The player's view of the Metro, through a lens of its own on the shared camera. */
export function metroSight(journey:MetroJourney,camera:T.PerspectiveCamera,ground:ClearGround,settings:Pick<MetroSettings,'fov'|'reduced'>){
  const lens=Lens.metro(camera,ground)
  const game:MetroGame={
    journey,view:'saloon',
    get walking(){return journey.walking},
    get standing(){return !!journey.rider&&(!!journey.crossing||journey.changingEnds||game.view==='saloon')},
    get walker(){return journey.person},
    get rider(){return journey.rider},
  }
  function choose(view:MetroView){
    game.view=view
    lens.reset()
  }
  return {
    choose,
    reset(){
      choose(journey.mode==='drive'?'cab':'saloon')
      const seated=journey.settling?.rider
      if(seated){lens.yaw=-seated.bearing;lens.pitch=seated.pitch+.12}
    },
    look:(dx:number,dy:number)=>lens.look(game,dx,dy),
    zoom:(amount:number)=>lens.zoom(amount),
    frame:(own:Car|undefined,dt:number,paused:boolean)=>lens.metro(game,own,dt,paused,{fov:settings.fov,reduced:!!settings.reduced}),
    stepOff:()=>journey.alight(-lens.yaw,lens.pitch-.12),
    reverse:()=>journey.reverse(-lens.yaw,lens.pitch-.12),
    /** The steps of somebody who walks through a station. */
    gait:lens.gait,
    get view(){return journey.walking?'platform':journey.changingEnds?'saloon':game.view},
  }
}

function audioMix(context:AudioContext,caption:(line:string|null)=>void){
  const limiter=context.createDynamicsCompressor()
  const bus=context.createGain(),speech=context.createGain()
  bus.connect(limiter);speech.connect(limiter)
  limiter.connect(context.destination)
  const sound=createMetroSound(context,bus,speech,caption,!initialLevel.compact)
  let a=-1,b=-1
  return {context,bus,sound,
    level(settings:MetroSettings){
      const gain=settings.muted?0:settings.volume,world=gain*settings.effects,voice=gain*settings.speech
      if(a!==world)bus.gain.setTargetAtTime(a=world,context.currentTime,.015)
      if(b!==voice)speech.gain.setTargetAtTime(b=voice,context.currentTime,.015)
    },
    dispose(){
      sound.dispose()
      bus.disconnect();speech.disconnect();limiter.disconnect()
    }
  }
}

function vacant({metroNetwork:network}:Stage,data:MetroData){
  if(network?.data!==data)throw Error('The Metro is not part of this city')
  if(network.surface)throw Error('Metro already mounted in this city')
  return network
}

/** The trains, rooms and people of the Metro, drawn in the city's own scene. */
export function underground(data:MetroData,service:MetroService,settings:MetroSettings,
                            caption:(line:string|null)=>void,seed:number,stage:Stage){
  const network=vacant(stage,data)
  const layer=network.root,camera=stage.camera
  const trains=stage.level.detail>0?'high':'light'
  // Every station's signs and boards are built at once. Phones take the small ones.
  const quality=stage.level.stations
  const street=stage.streetAccess,{halls,eastScenery:branch,westRooms}=stage
  const {mappedWalks,openings}=stationRooms(data.stations,street?.portals,halls,stage.sourceEast?.room)
  if(branch){
    for(const [id,walk] of branch.walks)mappedWalks.set(id,walk)
    layer.add(branch.group)
  }
  for(const west of westRooms){
    mappedWalks.set(west.station,west.walk)
    openings.set(west.station,west.openings)
    layer.add(west.group)
  }
  const atlas=eastAccess(data)
  const stations=createStations(atlas?data.stations.filter(s=>!eastStation(s.id)&&!branch?.walks.has(s.id)):data.stations,
    quality,!!data.helmakuja,data.stations,openings,platformFittings(street?.portals,stage.scene,data,stage.city.ground,stage.stationWaits),true)
  // This ownership grant has no detached copy to render or walk against.
  const sourceEast=stage.sourceEast?.live()?stage.sourceEast:undefined
  const {east,scenery}=stage.city
  for(const place of [branch,east,...scenery])stations.obstacles.push(...place?.obstacles??[])
  const tunnels=createBores(data,quality)
  const platforms=stations.group.children.slice()
  if(stations.tapiola&&!platforms.includes(stations.tapiola.group))platforms.push(stations.tapiola.group)
  const people=metroPeople(platforms)
  const fixtures=[...stations.obstacles,...(east?.crowdObstacles??[]),...scenery.flatMap(place=>place.crowdObstacles??[])]
  const crowd=createCrowd(data.stations,fixtures,quality,seed,people,places,stations.deferred)
  const passages=createPassages([asematunneli,centralUnderpass],quality==='high'?1:.5)
  const journey=new MetroJourney(service,stations.obstacles,
    atlas&&((id,dir,foot,to)=>!!(sourceEast?.live()&&east?.platform(id,dir,foot,to))),mappedWalks,id=>{
    const deferred=stations.deferred.get(id)
    return deferred?deferred.ensure():[]
  })
  const exchange=createExchange(service,quality,seed,people)
  const wheels=createWheels(service,seed,people,freeFloor(data.stations,fixtures,stations.deferred,places))
  let mix:ReturnType<typeof audioMix>|undefined
  const tracks=new Map<MetroRoute['direction'],MetroTrack>()
  const interiors=[branch?.group,...halls.flatMap(hall=>hall.walk&&hall.group||[]),...westRooms.map(room=>room.group),east?.group,
    ...scenery.flatMap(({room,group})=>[room,group]),...street?.portals.components.map(d=>d.group)??[]]
  const displays=createDisplays(journey.service,quality,[
    ...street?.portals.components??[],...east?.displayRooms??[],
  ],[stations.group,...interiors.filter(root=>root!==undefined)])
  layer.add(stations.group,tunnels.group,crowd.group,displays.group,exchange.group,wheels.group,people.group)
  // Trains cast their shadows from where they are in every frame.
  const traffic=new T.Group()
  traffic.name='Metro trains'
  layer.add(traffic)
  stage.shadows.moving.add(traffic)
  const fleet=metroFleet(journey,traffic,trains,seed,undefined,stage.level.compact)
  const {cars,updateCars}=fleet
  // Under cover the streets wait until they were drawn once. The rails and lining east of Kulosaari must not.
  const approach=createApproach(stage.display,stage.scene,layer,
    [...interiors,stage.city.eastTrack?.group,stage.city.eastLining?.group],data.stations)
  const floors=stage.level.reflections?platformReflections(camera,data.stations,stations,east&&initialLevel.passes===3?[...halls,{group:east.itisArtwork,mirror:itisMirror,deferred:true}]:halls):undefined
  function reflectedActors(){
    const actors:T.Object3D[]=[displays.group,exchange.group,wheels.group,people.group]
    if(stage.level.detail>1)actors.push(crowd.group)
    for(const car of cars.values())if(car.near)actors.push(car.model.group)
    return actors
  }
  let fresh=true,previousSpeed=0,shade=0,boarded:ReturnType<typeof updateCars>['own']
  const skylit=skylitStations(data.stations,street?.portals,westRooms)
  stage.stationsAdded.add((ids,added,rooms)=>{
    const later=stationRooms(data.stations.filter(s=>ids.has(s.id)),street?.portals,halls,stage.sourceEast?.room)
    for(const [id,walk] of later.mappedWalks)mappedWalks.set(id,walk)
    for(const [id,cuts] of later.openings)if(ids.has(id))openings.set(id,cuts)
    const roots=[...added.map(d=>d.group),...rooms.flatMap(({walk,group})=>walk&&group||[])]
    displays.add(added,roots)
    approach.add(roots)
    for(const id of skylitStations(data.stations.filter(s=>ids.has(s.id)),street?.portals))skylit.add(id)
  })
  const eyes=metroSight(journey,camera,stage.city.ground,settings)
  // Keep the program until the train reaches the next platform. The real
  // ground then owns it, even after the stand-in has gone.
  const entrances:T.Mesh<T.BufferGeometry,T.Material>[]=[]
  let destination:ReturnType<typeof stopCoords>[number]|undefined
  let survey:Work|undefined
  function clearEntrances(){
    destination=undefined
    survey=undefined
    for(const mesh of entrances){mesh.geometry.dispose();mesh.material.dispose()}
    entrances.length=0
  }
  function prepareEntrances(){
    const train=journey.train
    if(!train||train.path||train.stop===undefined||train.doors<.95||journey.walking)return
    const next=train.stop<train.run.last?stopCoords(journey.route)[train.stop+1]:undefined
    if(next!==destination){
      clearEntrances()
      destination=next
      if(next)survey=stage.city.terrain.entrances(next,NEED,mesh=>{
        entrances.push(mesh)
        stage.hold.preview(mesh)
      })
    }
    if(!survey)return
    const until=performance.now()+1,count=entrances.length
    do{
      if(survey.next().done){survey=undefined;break}
    }while(entrances.length===count&&performance.now()<until)
  }
  function reset(){
    clearEntrances()
    eyes.reset()
    fresh=true
    previousSpeed=journey.train?.speed??0
    mix?.sound.reset()
  }
  function advance(dt:number,input:JourneyInput){
    journey.still=!!settings.reduced
    journey.advance(dt,input,journey.mode==='ride'?journey.rate:1)
  }
  /** Whether the eye is so far down that anything outdoors could only show through a gap. */
  function sealed(eye:T.Vector3){
    // A loaded tile can tell us the depth before its street meshes are ready.
    if(stage.city.cover(eye,true)<SEALED)return false
    const {x,y,z}=journey.person,at:Point=[x,y,z],station=journey.station.id
    return !street?.portals.componentsAt(station)?.some(d=>d.skylit?.(at)||d.contains(at)&&d.streetSight?.(at))&&
      !westRooms.some(west=>west.station===station&&(west.streetSight(at)||west.skylit(at)))
  }
  /** Metres of open sky ahead of the eye (negative inside a tunnel), how much a roof covers it, and whether daylight
   * is in sight from under it. In a `hall` the lamps give the light, even where the street is in sight. */
  function openSky(eye:T.Vector3){
    const j=journey,p=j.person
    if(j.mappedWalk&&j.walking){
      const position:Point=[p.x,p.y,p.z],doors=street?.portals.componentsAt(j.station.id)??[]
      const outside=doors.some(d=>d.aboveGround||d.contains(position)&&(d.streetSight?.(position)??true))||
        westRooms.some(west=>j.station.id===west.station&&west.streetSight(position))
      return outside?{daylight:30,cover:0,hall:inHall(doors,position)||westRooms.some(west=>west.station===j.station.id&&west.walk.contains(position))}:
        {daylight:-165,cover:1,sight:nearDaylight(j.route.direction,j.route.stops[j.index()].s)}
    }
    const {surface,underpass,corridorSections}=j.route.direction
    const s=j.train?.s??j.route.stops[j.index()].s
    if(corridorSections){
      const pose=j.route.pose(s),along=s+clamp((eye.x-pose.x)*pose.tx+(eye.z-pose.z)*pose.tz,-90,90)
      const span=corridorSections.find(p=>p.fromS<=along&&along<=p.toS)
      if(span)return span.kind==='covered'?{daylight:-165,cover:1,sight:nearDaylight(j.route.direction,along)}:{daylight:170,cover:0}
    }
    let daylight=-Infinity,cover=0
    if(surface){
      const portal=surface[j.direction]
      const sign=j.direction===0?1:-1
      daylight=sign*(s-portal)
      if(Math.abs(daylight)<120){
        const p=j.route.pose(portal)
        daylight=sign*((eye.x-p.x)*p.tx+(eye.z-p.z)*p.tz)
      }
      if(underpass&&j.train){
        const middle=(underpass[0]+underpass[1])/2
        if(Math.abs(s-middle)<120){
          const p=j.route.pose(middle)
          const eyeS=middle+(eye.x-p.x)*p.tx+(eye.z-p.z)*p.tz
          cover=clamp((Math.min(eyeS-underpass[0],underpass[1]-eyeS)+5)/12,0,1)
        }
      }
    }
    return {daylight,cover}
  }
  /** Is this place along the line below the roof of the stop at `s`? A tunnel that ends below a platform is the end of a hall that covers all
   * of it, as at Kontula. */
  function roofedAt(sections:readonly CorridorSection[]|undefined,s:number,along:number){
    const covered=sections?.filter(c=>c.kind==='covered')??[]
    if(covered.some(c=>c.fromS<=along&&along<=c.toS))return true
    const ends=covered.reduce((sum,c)=>sum+Math.max(0,Math.min(c.toS,s+PLATFORM)-Math.max(c.fromS,s-PLATFORM)),0)
    return Math.abs(along-s)<=PLATFORM&&ends>PLATFORM*.75
  }
  /** How far the roof of a stop of the Metro covers a place, for every eye, also one that follows a tram or a film. */
  function roofOver(eye:T.Vector3){
    const {route}=journey,{corridorSections}=route.direction
    for(const {s} of route.stops){
      const p=route.pose(s),x=eye.x-p.x,z=eye.z-p.z
      if(x*x+z*z>160*160)continue
      const deep=T.MathUtils.smoothstep(stage.city.cover(eye),6,12)
      const along=s+x*p.tx+z*p.tz,beside=Math.abs(z*p.tx-x*p.tz)
      return Math.max(deep,Number(beside<26&&eye.y>p.y-1&&eye.y<p.y+5&&roofedAt(corridorSections,s,along)))
    }
    return 0
  }
  /** Returns false, and leaves the last picture up, when a station ahead is not ready to be seen. */
  function render(display:Display,dt:number,paused:boolean){
    const j=journey,step=paused?0:dt
    if(sourceEast&&!sourceEast.live())return true
    const {own,nearest}=updateCars(undefined,step,settings.reduced)
    boarded=own
    own?.springs?.serve(j.coffee)
    const view=eyes.frame(own,dt,paused)
    const eye=camera.position
    approach.follow(eye,true)
    branch?.updateTracks(eye)
    branch?.update(step)
    const near=[...cars.values()].filter(car=>car.near)
    for(const car of near)car.moving.dist=car===own?0:car.span**2
    network.trains=near.map(car=>car.moving).sort((a,b)=>a.dist-b.dist)
    people.begin()
    for(const car of near)car.riders?.update(car.model,j.clock,people,eye,settings.season,car.springs?.aboard)
    exchange.update(j.clock,eye,near,settings.season)
    wheels.update(j.clock,eye,near,settings.season)
    let light=own?fleet.desk(own,view,dt,previousSpeed,shade):1
    enter(own&&(view==='cab'||view==='saloon')?own.model.group:null)
    lookThrough(own&&view==='cab'?own.model.group:null,camera,step,{speed:own?.frame.speed,cold:settings.season==='winter'||settings.weather==='snow',
      springs:settings.reduced?undefined:own?.springs,coffee:j.coffee})
    const {daylight,cover,sight,hall}=openSky(eye)
    const sun=clamp((daylight+26)/32,0,1)
    network.roof=hall?1:1-sun*(1-cover)
    network.sheltered=hall?1:Math.max(cover,roofOver(eye))
    network.roofed=hall?0:network.sheltered
    if(own){
      const {route}=j,{surface}=route.direction,at=own.frame.s,pose=route.pose(at),along=at+(eye.x-pose.x)*pose.tx+(eye.z-pose.z)*pose.tz
      track.value.set(pose.tx,pose.tz,along,surface&&Math.abs(daylight)<120?j.direction===0?1:-1:0)
      mouth.value.set(daylight,cover)
      ride.value.set(at,pose.y,Number(view==='saloon'))
      // The light of the street must know its walls, or the eye would find bits of the sky on the seats.
      network.carriage=initialLevel.passes===3&&view==='saloon'?{...route.pose(along),along:along-at}:undefined
    }else{
      network.carriage=undefined
      track.value.w=0
      ride.value.z=0
    }
    light=light*(1-sun)+sun*((1-stage.ctx.night*.72)*(1-cover)+.16*cover)
    shade=1-light
    // Only passengers see themselves in the windows.
    tunnel.value.y=view==='saloon'?shade:0
    for(const car of near)if(car===own)fleet.darken(car,trains==='high'&&view==='saloon'?1-light:0)
      else car.model.saloonLight(0)
    stations.animate(j.clock)
    const audible=!paused&&!settings.muted&&!!settings.volume
    updateStationTraffic(eye,!!own&&view!=='exterior',audible)
    if(works.late.size&&!works.settling){
      silence()
      return false
    }
    if(mix){
      const {landed,run}=eyes.gait
      if(landed&&audible)mix.sound.step(landed,run)
      const car=own??nearest
      if(car&&!paused){
        const {direction,frame:f}=car
        const r=j.routeFor(direction,f.run)
        const path=f.path??r
        const a=path.pose(f.s-5),b=path.pose(f.s+5),p=path.pose(f.s)
        const dx=p.x-eye.x,dz=p.z-eye.z
        const u=clamp(dx*p.tx+dz*p.tz,-44,44)
        const dist=Math.hypot(dx-u*p.tx,dz-u*p.tz)
        const pan=clamp(((dx-u*p.tx)*Math.cos(camera.rotation.y)-(dz-u*p.tz)*Math.sin(camera.rotation.y))/Math.max(dist,1),-1,1)
        let track=tracks.get(r.direction)
        if(!track)tracks.set(r.direction,track=new MetroTrack(r.direction,r.stations))
        // Off the main track nothing is known about the rails.
        const known=f.path?undefined:track
        mix.sound.update({clock:j.clock,dt,view,speed:f.speed,stock:car.model.geometry.stock,track:known,s:f.s,
          ear:f.s+(eye.x-p.x)*p.tx+(eye.z-p.z)*p.tz,doors:f.doors,muted:!audible,
          acceleration:dt>0?clamp((f.speed-previousSpeed)/dt,-1.6,1.6):0,curvature:Math.hypot(a.tx-b.tx,a.tz-b.tz)/10,
          station:light,distance:own?0:Math.max(0,dist-1.6),pan:own?0:pan,manualDoors:j.mode==='drive',
          calls:!!own&&settings.calls&&settings.speech>0,next:own&&f.stop===undefined?r.stops[f.next]?.code:undefined})
      }else mix.sound.silence()
    }
    previousSpeed=(own??nearest)?.frame.speed??0
    const missed=display.missed
    floors?.update(display,stage.level.reflections?stage.level.detail:0,reflectedActors,fresh||works.settling)
    fresh=display.missed>missed
    let away=Infinity
    for(const p of stopCoords(j.route)){
      const d=Math.hypot(p.x-eye.x,p.z-eye.z)
      if(d<away)away=d
    }
    network.platform=clamp((150-away)/70,0,1)
    const enclosed=daylight<-150&&!sight
    approach.hide(enclosed&&!works.settling?eye:undefined)
    const eyeCover=stage.city.cover(eye)
    const rideView=view==='cab'||view==='saloon'||view==='exterior'
    let surfaceMode:RideSurface='full',prepareTraffic=false
    if(own&&j.train&&!j.walking&&enclosed&&rideView){
      if(!j.train.path){
        surfaceMode=metroRideSurface(j.route.direction,j.route.pose,j.train.s,eye,{
          skylit,
          rate:j.mode==='ride'?j.rate:1,
          exterior:view==='exterior',
          cover:eyeCover,
        })
        prepareTraffic=surfaceMode!=='full'&&!stage.game.roads&&trafficAhead(j.route.direction,j.train.s,skylit)
      }else if(eyeCover>=SEALED){
        // The pocket where trains turn back at Tapiola.
        surfaceMode='sealed'
      }
    }
    const presented=j.walking?stage.frameSharedWalk(step,j.clock,j.person,j.walkVelocity,camera,sealed(eye))
      :stage.frameSharedMetroRide(step,j.clock,camera,surfaceMode,prepareTraffic)
    if(!presented)throw Error('Metro and street clocks diverged')
    if(!paused)prepareEntrances()
    return true
  }
  function updateStationTraffic(eye:T.Vector3,inside:boolean,audible=false,aboard=false){
    const j=journey
    street?.portals.updateInteriors(eye,j.clock)
    for(const west of westRooms){west.residency(eye,j.clock);west.update(eye,j.clock)}
    tunnels.update(eye,stage.city.buried(eye));stations.update(eye,aboard)
    displays.update(eye,j.clock,j.changes)
    const closest=[Infinity,Infinity]
    for(const train of platformTrains)train.front.value.copy(train.rear.value)
    // By day the open sky does this. By night and below a roof the lamps of the platform light the train beside it.
    const lamplit=initialLevel.passes===3?Math.max(stage.ctx.night,network.roofed??0):stage.ctx.night
    for(const {model,frame,direction,span} of cars.values()){
      if(span<closest[direction]){
        closest[direction]=span
        const {front,rear}=platformTrains[direction]
        front.value.copy(model.sections[0].group.position)
        rear.value.copy(model.sections[model.sections.length-1].group.position)
      }
      const gap=frame.path?frame.stop===undefined?Infinity:0:
        minStopGap(j.routeFor(direction,frame.run).stops,frame.s)
      const beside=clamp((130-gap)/70,0,1)
      model.stationLight(lamplit*beside,beside)
    }
    const stops=[...cars.values()].flatMap(({frame,direction})=>{
      if(outOfService(frame))return []
      const r=j.routeFor(direction,frame.run)
      const i=platformOf(frame)
      if(i===undefined)return []
      return [{station:r.stations[i].id,direction,doors:frame.doors,seconds:j.seconds(frame,i)}]
    })
    mix?.level(settings)
    crowd.update({clock:j.clock,eye,inside,stops,season:settings.season,weather:settings.weather,
      audio:audible&&settings.effects&&settings.voices?mix:undefined})
    passages.update({clock:j.clock,hour:stage.ctx.hour,eye,camera,walker:j.walking?j.person:null,season:settings.season},people)
    people.finish(eye)
    approach.work()
  }
  function silence(){
    crowd.silence()
    mix?.sound.silence()
    caption(null)
  }
  function dispose(){
    silence()
    for(const train of platformTrains)train.front.value.copy(train.rear.value)
    clearEntrances()
    approach.dispose()
    if(branch)stage.scene.add(branch.group)
    for(const west of westRooms){stage.scene.add(west.group);west.group.visible=true}
    stations.dispose();tunnels.dispose();crowd.dispose();displays.dispose();exchange.dispose();wheels.dispose();people.dispose();mix?.dispose()
    floors?.dispose();fleet.dispose();layer.clear()
    network.surface=undefined
    network.trains=[]
    stage.game.passing=[]
  }
  function attachAudio(ctx:AudioContext){mix??=audioMix(ctx,caption)}
  network.surface=(clock,eye,concourseAudio,aboard)=>{
    if(concourseAudio)attachAudio(concourseAudio)
    journey.clock=clock
    updateCars(eye)
    approach.follow(eye,false)
    // Trains to the airport and trams under a hill run in tunnels of their own.
    const buried=aboard&&stage.city.cover(eye)>12
    approach.hide(buried?eye:undefined,false)
    const near=cars.size?[...cars.values()].filter(car=>car.near):[]
    // The player on foot keeps out of the trains wherever they run outdoors.
    stage.game.passing=stage.game.walking&&near.length?near.map(({frame,direction,model})=>{
      const {centres,length}=model.geometry
      return trainCars(frame.path??journey.routeFor(direction,frame.run),frame.s,frame.speed,centres,length/centres.length,M300_WIDTH)
    }):[]
    people.begin()
    for(const car of near)car.riders?.update(car.model,clock,people,eye,settings.season)
    exchange.update(clock,eye,near,settings.season)
    wheels.update(clock,eye,near,settings.season)
    network.sheltered=network.roofed=roofOver(eye)
    updateStationTraffic(eye,false,!!concourseAudio,aboard)
    // A film camera sees the same polished floors as somebody who walks there.
    floors?.update(stage.display,initialLevel.passes===3&&!aboard&&network.roofed?stage.level.detail:0,reflectedActors)
  }
  function sealedStart(){
    const t=journey.train
    if(!t||t.path||journey.walking)return false
    const p=journey.route.pose(t.s)
    const eye={x:p.x,y:p.y+2.2,z:p.z}
    const mode=metroRideSurface(journey.route.direction,journey.route.pose,t.s,eye,{skylit})
    return mode==='sealed'||mode==='hidden'
  }
  return {journey,camera,stations,render,reset,silence,dispose,advance,attachAudio,sealedStart,
    look:eyes.look,choose:eyes.choose,stepOff:eyes.stepOff,reverse:eyes.reverse,
    get inputMode(){return journey.changingEnds||journey.rider&&journey.mode==='ride'?'walk' as const:journey.mode},
    /** The train the player is in, as last drawn. */
    get car(){return boarded},
    get view(){return eyes.view},zoom:eyes.zoom
  }
}
export type Underground=ReturnType<typeof underground>
