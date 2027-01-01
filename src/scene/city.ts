import {drought} from '../render/helsinki.js'
import {updateParking} from '../town/ground/solids.js'
import {fence} from '../town/buildings/walls.js'
import {fewer} from '../town/yards/sizes.js'
import {farCity,initialLevel,overlooked,type Level} from '../render/levels.js'
import {hydrate,surfaceId} from '../town/ground/spatial.js'
import {deckTops} from '../town/ground/deck-tops.js'
import type {MetroData} from '../travel/metro/data.js'
import {eastAccess,eastAsset,decodeEastAsset} from '../stations/metro/admission/contract.js'
import type {EasternScene} from '../stations/metro/admission/scene.js'
import {bareBeds} from '../stations/tunnel/alignment.js'
import {createEastTracks} from '../stations/metro/east/tracks.js'
import {platformOver} from '../stations/parts/platforms/paving.js'
import type {createBranchLining} from '../stations/metro/east/branch-lining.js'
import {eastShells,fitEastTile} from '../stations/metro/admission/masks.js'
import {createMetrosilta} from '../town/bridges/metro/index.js'
import {createJunatie} from '../town/places/junatie/index.js'
import {campus} from '../town/buildings/central.js'
import {packPiece,packSurface,shareVertices} from '../render/packed.js'
import {createPasilansilta} from '../town/bridges/pasila/index.js'
import {coastCrossings} from '../stations/rail/coast-crossings.js'
import {createRata,trainTunnels} from '../stations/rail/index.js'
import {yardOf} from '../stations/rail/central-yard.js'
import {createRedi,replacedWays} from '../town/landmarks/redi/index.js'
import {buildScenery,type StationModule,type StationScenery,type StreetFit} from '../stations/room.js'
import type {Landmark,StationParts} from '../town/landmarks/station-parts.js'
import {triplaSteps,createTripla,triplaBlocks} from '../town/landmarks/tripla/index.js'
import {addKanava} from '../town/places/kanava/index.js'
import {addVallila} from '../town/places/vallila/index.js'
import {addPassageLights,linedTunnels} from '../town/places/jokeri/passages.js'
import {addKansi} from '../town/ground/decks/index.js'
import {createHalli,hallContact,halliSteps} from '../town/landmarks/halli/index.js'
import {anchor as iceHall,createJaahalli} from '../town/landmarks/jaahalli/index.js'
import {kaisaMesh} from '../town/landmarks/kaisa/index.js'
import {createPiers} from '../town/water/piers/index.js'
import {ateneumSteps,createAteneum} from '../town/landmarks/ateneum/index.js'
import {toriSteps,createTori} from '../town/landmarks/tori/index.js'
import {createYliopisto} from '../town/landmarks/yliopisto/index.js'
import * as T from 'three'
import type {AtPlatform} from '../vehicles/long-distance/spec.js'
import {centralTrains,createTerminus,terminusStands} from './central-station.js'
import {trackFinder,type TramWays} from '../town/streets/signals/tracks.js'
import {SIZE,Ground,cellDistance,cellKey,localSurface,type GroundMeta,type Tile,type Crossing} from '../town/ground/spatial.js'
import {TileReader} from '../town/ground/files.js'
import {hills} from '../town/ground/hills.js'
import {groundColours,terrainKit} from '../town/ground/terrain.js'
import type {Screen} from '../render/screen.js'
import type {Hold} from '../render/hold.js'
import type {Coupled} from '../vehicles/commuter/coupling.js'
import {createBanks} from '../life/winter/banks.js'
import {createRoofs} from '../life/winter/roofs.js'
import {cityReplacements} from '../town/landmarks/replacements.js'
import {jokeriSteps,createJokeriSites,jokeriCentres} from '../town/landmarks/jokeri/index.js'
import {aaltoSteps,createAalto} from '../town/landmarks/aalto/index.js'
import {createJokeriNeighbours} from '../town/landmarks/jokeri-neighbours/index.js'
import {createHameentie} from '../town/landmarks/hameentie/index.js'
import {buildingKit,makeHorizon} from '../town/buildings/index.js'
import {stand} from '../town/buildings/upright.js'
import {otherBridges} from '../town/bridges/raised/index.js'
import {abutments} from '../town/bridges/abutments.js'
import {list} from '../core/rc.js'
import {complete,Works,type Work,type Steps} from '../core/works.js'
import {createBridges,bridgeSteps,section} from '../town/bridges/index.js'
import {createSouth} from '../town/landmarks/south.js'
import {skylineSteps,createSkyline} from '../town/landmarks/skyline/index.js'
import {setPieceSites} from '../life/encounters/setpieces.js'
import {createFlora,understory} from '../town/flora/index.js'
import {stance} from '../town/flora/stance.js'
import {undergrowth} from '../town/flora/undergrowth.js'
import type {PackedSheets} from '../town/flora/packed.js'
import {drawInStretches} from '../render/stretches.js'
import {blowing,type Squall} from '../render/wind.js'
import {HEDGE,hedgerow} from '../town/yards/hedges.js'
import {createBlades} from '../town/flora/blades.js'
import {BED,createBeds} from '../town/flora/beds.js'
import {planted} from '../town/places/karhupuisto/index.js'
import {createYmpyra,ympyraSteps} from '../town/landmarks/ympyra/index.js'
import {zooSteps,type createZoo} from '../town/landmarks/zoo/index.js'
import type {Sky,Season,Weather} from '../render/weather.js'
import {autumnIn,type Year} from '../render/year.js'
import type {Lamp} from '../render/optics/lamps.js'
import type {LampPlaces} from '../render/optics/lamp-places.js'
import {StreetChanges,streetLights} from './street.js'
import {modelsComing} from '../render/models.js'
import {freezeStaticSubtree,markNoShadowSubtree,markStaticLayer} from '../render/gpu/still.js'
import {clamp,type Pose,type RouteData} from '../core/route.js'
import {underRoof} from '../core/tunnel-sight.js'
/** The number of mown grass on the ground of a tile. */
const LAWN=1

type Quality=0|1|2
type TerrainKit=ReturnType<typeof terrainKit>
type Horizon=Parameters<typeof makeHorizon>[0] & {land:Parameters<typeof terrainKit>[1];houses?:Parameters<typeof hills>[3]}
type Meta=GroundMeta & Parameters<typeof terrainKit>[0] & {extras?:readonly string[]}
type CityCrossing=Crossing & NonNullable<Parameters<typeof addKanava>[1]['crossings']>[number]
type Paths={
  routes?:Record<string,RouteData>
  crossings:CityCrossing[]
  bridges:Parameters<typeof createBridges>[0]
  piers?:unknown
  pasila?:{rows?:Parameters<typeof createTripla>[0]}
  kaisa?:Parameters<typeof kaisaMesh>[0]
  yard?:Parameters<typeof createTerminus>[0]
  vanhahalli?:unknown
  metrosilta?:unknown
}
export interface CityFit extends StreetFit {
  /** Map buildings that a station draws itself. */
  shells?:readonly string[]
  /** Opens the walls of a landmark, once each time it is built. */
  fitLandmark?:(landmark:Landmark,group:T.Group)=>void
}
/** Everything the city is built from. */
export interface CityParts {
  scene:T.Scene
  blendStreets?:boolean
  meta:Meta
  paths:Paths
  horizon:Horizon
  weather:Sky
  level:Level
  metro?:MetroData
  /** The Metro of the regional city, whose tiles already hold the station grounds. */
  regional?:MetroData
  /** The tracks beyond the trunk of the Metro. */
  branches?:MetroData['directions']
  fit?:CityFit
  parts?:StationParts
  /** Builds what the stations add to the city. */
  stations?:readonly NonNullable<StationModule['scenery']>[]
  /** The signals that trams obey. */
  signals?:readonly {x:number;z:number}[]
  /** Ready-made sheets of leaves. */
  trees?:PackedSheets
  /** Leaves out what the houses hide. */
  screen?:Pick<Screen,'behind'|'keep'>
}
type Selection={key:string; distance:number; level:Quality; score:number}
type Position=Pick<Pose,'x'|'z'>
type Heading=Position & Partial<Pick<Pose,'tx'|'tz'>>
type Layer='terrain'|'buildings'|'landmarks'|'trees'|'bridges'|'objects'
type Frame={mains?:(x:number,z:number)=>number;season:Season; date?:Date; weather:Weather; night:number; hour:number; time:number; clock:number; wind?:number; squall?:Squall; towards?:readonly [number,number];
  year?:Year; walker?:{x:number;z:number}|null; trains?:readonly {key:string;s:number;doors?:number}[]; own?:{key:string;s:number;doors?:number;run?:Coupled}|null
  far?:readonly AtPlatform[]; covered?(x:number,y:number,z:number):boolean}
type Active={
  tile:Tile
  level:Quality
  field:ReturnType<TerrainKit['create']>
  /** What the stations built onto it. */
  extra:readonly T.Group[]
  house:ReturnType<ReturnType<typeof buildingKit>['build']>
  trees:ReturnType<ReturnType<typeof createFlora>['makeTile']>[]
  props:T.Object3D|null|undefined
  /** The houses that something else stands in for, and whether the walls have depth. */
  hidden:ReadonlySet<number|string|null|undefined>
  deep:boolean
  lights:readonly Lamp[]
}
const keys=['terrain','buildings','landmarks','trees','bridges','objects'] as const

export function layer(scene:T.Object3D,name:string,g=new T.Group()){
  g.name=name
  scene.add(g)
  return g
}

/** Metres. Ground that is missing closer than this is built in the next frame, however busy that is. */
const NEAR=96
/** Milliseconds that the menu waits for the picture of the trees once its streets stand. */
const MENU_TREES=2000
/** Seconds that the tiles ahead of a moving eye are fetched early, and the farthest that reaches, in metres. */
const EARLY=2.5,FARTHEST=384
/** Milliseconds after which tiles that could not be read are asked for again, as when the network was away. */
const RETRY=10000
/** Milliseconds of a picture that go to building a tile, and the most when several wait. */
const TURN=3,MOST=8
/** Metres a second. A train at 4x and more. Its tiles skip the finest detail, which would be gone at once. */
const FAST=45
/** Metres. New ground closer than this never waits for its shader. */
const FAR=200
function remove(obj:T.Object3D|null|undefined){
  if(!obj)return
  obj.removeFromParent()
  const dispose:unknown=obj.userData.dispose
  if(typeof dispose==='function')dispose.call(obj.userData)
}
function freezeStatic(obj:T.Object3D|null|undefined){
  if(!obj)return
  obj.updateMatrixWorld(true)
  obj.traverse(o=>{o.matrixAutoUpdate=false})
}
function freezeTree(obj:T.Object3D|null|undefined){
  if(obj)freezeStaticSubtree(obj)
}
const pause=(ms=0)=>new Promise<void>(resolve=>setTimeout(resolve,ms))

interface LocalModel {group:T.Group;dispose():void}

/** One approach queue for the city's separate buildings. The extra 64 m
 * before the original attachment distance covers a 34 m selection stride
 * and leaves time for two neighbours to finish one after the other. */
export function nearbyLandmark<M extends LocalModel>(work:Works,build:()=>M|Work<M>){
  const group=new T.Group()
  group.matrixAutoUpdate=false
  let job:ReturnType<Works['add']>|undefined,ready:M|undefined,current:M|undefined
  function* make():Steps{
    const source=build()
    const model='next' in source?yield* source:source
    try{
      const meshes:T.Mesh[]=[]
      model.group.traverse(o=>{if(o instanceof T.Mesh)meshes.push(o)})
      for(const mesh of meshes){
        yield
        if(initialLevel.compact)packPiece(mesh)
        else packSurface(mesh.geometry)
      }
      ready=model
      job=undefined
    }finally{
      if(!ready)model.dispose()
    }
  }
  function dispose(){
    if(job)work.cancel(job)
    job=undefined
    ready?.dispose()
    ready=undefined
    current?.group.removeFromParent()
    current?.dispose()
    current=undefined
  }
  function select(distance:number,loading=false,sealed=false){
    if(distance>SIZE||!current&&distance>=128){dispose();return}
    if(current)return
    if(distance>=64||sealed&&!ready){
      if(!loading&&!job&&!ready)job=work.add(make,distance)
      return
    }
    // A loading screen or a camera jump can skip the entire approach.
    if(!ready)work.force(job??work.add(make),()=>!!ready)
    if(!ready)return
    current=ready
    ready=undefined
    group.add(current.group)
    freezeTree(current.group)
  }
  return {group:Object.assign(group,{userData:{dispose}}),dispose,select,get current(){return current}}
}

type Foundations=Pick<CityView,'paths'|'piers'|'ground'|'rata'|'replacements'|'east'|'eastTrack'|'eastLining'|
  'buildings'|'flora'|'horizon'|'bridges'|'crossings'|'scenery'|'metrosilta'|'junatie'|'pasila'|'redi'|'south'>&{expanded:boolean;landmarks:T.Group}

/** Nothing consumes the city until the same builder has finished all its layers. */
export function* cityFoundations({paths,level,meta,weather,metro,fit,horizon,trees,stations=[],parts=new Set()}:CityParts):Work<Foundations>{
  const piers=paths.piers?createPiers(paths.piers):undefined
  if(piers)paths={...paths,crossings:paths.crossings.filter(d=>d.way!=='w1032714874')}
  if(paths.pasila)paths={...paths,crossings:paths.crossings.filter(d=>!replacedWays.includes(d.way))}
  if(paths.routes?.['A-0'])paths={...paths,crossings:coastCrossings(paths.crossings)}
  weather.land.survey(horizon.land,paths.bridges,setPieceSites)
  const ground=new Ground(meta,paths,section)
  ground.piers=piers
  yield
  const expanded=!!paths.routes?.['15-0']&&!!paths.routes['15-1']
  const rata=createRata(paths,true,weather)
  yield
  const atlas=eastAccess(metro),fine=level.stations==='high'
  const replacements=new Set([...cityReplacements(expanded),...rata?.shells??[],...fit?.shells??[],...atlas?eastShells:[]])
  for(const d of paths.crossings)if(d.serviceHouse)replacements.add(d.serviceHouse.id)
  const east=atlas?yield* atlas.sceneSteps(level.stations,paths.crossings.some(d=>d.way.startsWith('slab-itakeskus-')),level.compact):undefined
  if(east)ground.eastAccess=east.street
  yield
  const eastTrack=atlas&&metro?createEastTracks(metro.directions,metro.stations,fine,atlas.westFormation===true,weather.u):undefined
  const eastLining=atlas?.lining()
  yield
  const buildings=buildingKit(weather,replacements,level.compact),flora=createFlora(weather.u,trees)
  const skyline=makeHorizon(horizon,weather,flora,true,replacements,level.compact)
  yield
  const bridges=yield* bridgeSteps(paths.bridges,weather)
  const crossings=otherBridges(paths,weather,level.compact)
  const scenery=metro?yield* buildScenery(stations,{metro,ground,quality:level.stations,parts}):[]
  let metrosilta:Foundations['metrosilta'],junatie:Foundations['junatie']
  if(paths.pasila){
    const {root}=crossings,{snow}=weather.u
    const added:[()=>void,number][]=[[()=>addVallila(root,paths,snow),1850],[()=>addPassageLights(root,paths),1200],[()=>addKanava(root,paths),1850],[()=>addKansi(root,paths),1850]]
    for(const [add,range] of added){
      yield
      const start=root.children.length
      add()
      for(let i=start;i<root.children.length;i++)crossings.watch(root.children[i],range)
    }
    yield
    metrosilta=createMetrosilta(root,paths.metrosilta,!!metro?.directions[0].surface,metro?.directions,parts)
    yield
    if(ground.junatie){
      junatie=createJunatie(ground.junatie)
      root.add(junatie.group)
    }
  }
  const daylight=!!metro?.directions[0].surface,{detail,compact}=level
  let pasila:Foundations['pasila'],redi:Foundations['redi']
  if(paths.pasila){
    yield
    pasila=createPasilansilta(paths,weather,rata?.openPasila)??undefined
    if(!pasila)throw Error('Missing compiled Pasila deck')
    yield
    redi=createRedi(daylight,parts,compact)
  }
  yield
  const landmarks=new T.Group()
  const south=createSouth(landmarks,ground,detail,compact,paths.vanhahalli,parts,weather.u.sunDir)
  yield
  return {metrosilta,junatie,pasila,redi,south,landmarks,paths,piers,ground,expanded,scenery,rata,replacements,east,eastTrack,eastLining,buildings,flora,horizon:skyline,bridges,crossings}
}

// Each generation takes a snapshot of the desired tile set. Old worker replies
// are retained only if their key is still wanted after fast travel.
export class CityView {
  scene:T.Scene
  private readonly streets?:StreetChanges
  meta:Meta
  paths:Paths
  ground:Ground
  terrain:TerrainKit
  private hills:ReturnType<typeof hills>
  buildings:ReturnType<typeof buildingKit>
  flora:ReturnType<typeof createFlora>
  blades:ReturnType<typeof createBlades>
  /** The loading cover is up, so what would take too long for one picture may come now. */
  hurry=false
  /** Flower beds, plant by plant. A phone keeps their pictures. */
  beds:ReturnType<typeof createBeds>|undefined
  banks:ReturnType<typeof createBanks>
  eaves:ReturnType<typeof createRoofs>
  horizon:ReturnType<typeof makeHorizon>
  bridges:ReturnType<typeof createBridges>
  crossings:ReturnType<typeof otherBridges>
  skyline:ReturnType<typeof createSkyline>
  ring:ReturnType<typeof createYmpyra>
  halli:ReturnType<typeof createHalli>
  university:ReturnType<typeof campus>
  square:[ReturnType<typeof createAteneum>,ReturnType<typeof createTori>]
  terminus:ReturnType<typeof createTerminus>
  layers:Record<Layer,T.Group>
  south:ReturnType<typeof createSouth>
  jokeri:ReturnType<typeof createJokeriSites>
  aalto:ReturnType<typeof createAalto>
  iceHall:{group:T.Group;readonly current:ReturnType<typeof createJaahalli>|undefined}|undefined
  neighbours:ReturnType<typeof createJokeriNeighbours>
  hameentie=createHameentie()
  replacements:ReturnType<typeof cityReplacements>
  pasila?:ReturnType<typeof createPasilansilta>
  rata?:ReturnType<typeof createRata>
  /** Whether an eye is in a tunnel or a station below the ground, on any track but the Metro. */
  roofed:ReturnType<typeof underRoof>
  redi?:ReturnType<typeof createRedi>
  tripla?:ReturnType<typeof createTripla>
  readonly scenery:readonly StationScenery[]
  readonly east?:EasternScene
  readonly eastTrack?:ReturnType<typeof createEastTracks>
  readonly eastLining?:ReturnType<typeof createBranchLining>
  private eastAtlas?:object
  metrosilta?:ReturnType<typeof createMetrosilta>
  junatie?:ReturnType<typeof createJunatie>
  piers?:ReturnType<typeof createPiers>
  zoo?:ReturnType<typeof createZoo>
  private zooJob?:ReturnType<Works['add']>
  level:Level
  get mobile(){return this.level.compact}
  reader:TileReader
  /** The tracks and signals of the trams in a tile. */
  private readonly trams:(key:string)=>TramWays
  active:Map<string,Active>
  pending:Map<string,Promise<void>>
  loaded:Map<string,Tile>
  desired:Map<string,Selection>
  failed:Set<string>
  /** Until then a tile that could not be read is left alone. */
  private retry=0
  suppressed:Set<string>
  raw:Map<string,unknown>
  origin:Position
  changed:number
  readonly palette=groundColours()
  /** Every street lamp of the region, and those on the poles of the wires. */
  places?:LampPlaces
  poles?:readonly Lamp[]
  busy=false
  generation:number
  budget:{tiles:number; texture:number; peak:number}
  zoom:number
  force:boolean
  stepCount:number
  renderQueue:Selection[]
  loadQueue:Selection[]=[]
  hold?:Pick<Hold,'ready'|'able'>
  /** Metres a second of the eye, with a train at its chosen speed, and where the eye was when. */
  private readonly travel={x:0,z:0}
  private seen?:{x:number;z:number;at:number}
  private fast=false
  /** The tile that is being built, a few milliseconds in each picture. */
  private job?:{tile:Tile;level:Quality;row:Active|undefined;deep:boolean;steps:Work}
  /** Frames in a row that built nothing because they were busy. */
  private skipped=0
  private readonly unready=new Map<string,{parts:readonly T.Object3D[];trees:readonly T.Object3D[];laid:boolean;felled?:boolean}>()
  customTile:((tile:Tile,level:Quality)=>Work<T.Object3D|null>)|null

  private readonly screen?:CityParts['screen']
  private readonly weather:Sky
  private readonly fit:CityFit
  private readonly regional?:MetroData

  constructor(options:CityParts,base:Foundations=complete(cityFoundations(options))){
    const {scene,blendStreets,meta,horizon,weather,level,metro,regional,fit={},parts=new Set(),screen}=options
    if(blendStreets)this.streets=new StreetChanges(remove,!level.compact)
    this.level=level
    const {detail:quality,compact:mobile}=level
    this.screen=screen
    this.weather=weather
    this.fit=fit
    this.regional=regional
    const {cut:stationCut}=fit
    const daylight=!!metro?.directions[0].surface
    this.scene=scene
    this.meta=meta
    const {paths,expanded}=base
    this.paths=paths
    this.piers=base.piers
    this.ground=base.ground
    this.rata=base.rata
    this.roofed=underRoof([...trainTunnels(paths),...linedTunnels(paths)])
    this.replacements=base.replacements
    this.eastAtlas=base.east?metro:undefined
    this.east=base.east
    this.eastTrack=base.eastTrack
    this.eastLining=base.eastLining
    this.buildings=base.buildings
    this.flora=base.flora
    this.horizon=base.horizon
    this.bridges=base.bridges
    this.crossings=base.crossings
    if(mobile){
      const skyline=this.localModel(773,151,skylineSteps)
      const ring=this.localModel(236,-1166,ympyraSteps,2200)
      const market=hallContact()
      const hall=this.localModel(289,-1110,()=>halliSteps({},market),1600)
      this.skyline={...skyline,update:ctx=>skyline.current?.update(ctx)}
      this.ring={...ring,update:ctx=>ring.current?.update(ctx)}
      this.halli={...hall,blocks:market.blocks,update(ctx){
        if(hall.current)hall.current.update(ctx)
        else market.update(ctx)
      }}
    }else{
      this.skyline=createSkyline()
      this.ring=createYmpyra()
      this.halli=createHalli()
    }
    this.ground.halli=this.halli
    this.university=campus(mobile,()=>{
      const model=createYliopisto(parts)
      if(paths.kaisa)model.group.add(kaisaMesh(paths.kaisa,parts))
      return model
    })
    if(mobile){
      const art=this.localModel(-100,-116,ateneumSteps,2400)
      const tori=this.localModel(-100,-116,toriSteps,820)
      this.square=[{...art,update:ctx=>art.current?.update(ctx)},
        {...tori,get lamps(){return tori.current?.lamps??[]},update:ctx=>tori.current?.update(ctx)}]
    }else this.square=[createAteneum(),createTori()]
    this.terminus=createTerminus(paths.yard,quality,mobile,centralTrains(paths.routes),terminusStands(paths.routes),!!yardOf(paths))
    this.ground.terminus=this.terminus
    const [terrain,buildings,landmarks,trees,bridges,objects]=keys.map(key=>layer(scene,key,key==='landmarks'?base.landmarks:undefined))
    for(const layer of [terrain,buildings,landmarks,trees,bridges,objects])markStaticLayer(layer)
    markNoShadowSubtree(terrain)
    this.layers={terrain,buildings,landmarks,trees,bridges,objects}
    screen?.behind(buildings)
    this.layers.buildings.add(this.horizon.root)
    markStaticLayer(this.horizon.root)
    markNoShadowSubtree(this.horizon.root)
    this.layers.trees.add(this.horizon.trees)
    if(this.flora.grove&&this.flora.glimpse)this.layers.trees.add(this.flora.grove,this.flora.glimpse)
    markStaticLayer(this.horizon.trees)
    this.layers.landmarks.add(this.terminus.group,this.skyline.group,this.ring.group,this.halli.group,this.university.group,...this.square.map(s=>s.group))
    // One can walk or ride under parts of these. The rest are solid houses.
    this.terminus.group.userData.open=true
    this.south=base.south
    if(mobile&&expanded){
      const sites=jokeriCentres.map(({key,point:[x,z]})=>this.localModel(x,z,function*(){
        const model=yield* jokeriSteps(true,key)
        if(key==='vare')fit.fitLandmark?.('vare',model.group)
        return model
      }))
      const group=new T.Group()
      group.add(...sites.map(s=>s.group))
      this.jokeri={group,update(ctx){for(const site of sites)site.current?.update(ctx)},
        dispose(){for(const site of sites)site.dispose();group.removeFromParent()}}
      const campus=this.localModel(-6580,-1850,function*(){
        const model=yield* aaltoSteps(true)
        fit.fitLandmark?.('otaniemi',model.group)
        return model
      })
      this.aalto={...campus,update:ctx=>campus.current?.update(ctx)}
    }else{
      this.jokeri=createJokeriSites(expanded)
      this.aalto=createAalto(expanded)
      fit.fitLandmark?.('otaniemi',this.aalto.group)
      fit.fitLandmark?.('vare',this.jokeri.group)
    }
    this.neighbours=createJokeriNeighbours(expanded,mobile?0:quality,mobile)
    this.layers.landmarks.add(this.hameentie.group)
    if(this.ground.keys.has(cellKey(iceHall.x,iceHall.z))){
      this.iceHall=this.localModel(iceHall.x,iceHall.z,()=>createJaahalli(mobile?0:quality),1000)
      this.layers.landmarks.add(this.iceHall.group)
    }
    if(expanded)this.layers.landmarks.add(this.jokeri.group,this.aalto.group,this.neighbours.group)
    this.layers.bridges.add(this.bridges.group,this.crossings.root)
    for(const model of [this.east,this.eastTrack,this.eastLining])if(model){
      model.group.userData.open=true
      this.layers.landmarks.add(model.group)
    }
    this.scenery=base.scenery
    for(const {group,room,bridge} of this.scenery){
      for(const model of [group,room])if(model){
        model.userData.open=true
        this.layers.landmarks.add(model)
      }
      if(bridge)this.layers.bridges.add(bridge)
    }
    const {pasila,redi}=base
    if(paths.pasila&&pasila&&redi){
      this.pasila=this.ground.pasila=pasila
      this.ground.rata=this.rata??undefined
      this.redi=this.ground.redi=redi
      const rows=paths.pasila.rows,open=this.rata?.openPasila
      if(mobile){
        const site=this.localModel(-700,-3133,()=>triplaSteps(rows,'render',open))
        this.tripla={...site,update:night=>site.current?.update(night),
          blocks:(x,z,y=32)=>triplaBlocks(x,z,y,rows,open)}
      }else this.tripla=createTripla(rows,'render',open)
      this.ground.tripla=this.tripla
      this.layers.bridges.add(this.pasila.group)
      if(this.rata)this.layers.bridges.add(this.rata.group)
      this.redi.group.userData.open=this.tripla.group.userData.open=true
      this.layers.landmarks.add(this.redi.group,this.tripla.group)
      this.metrosilta=base.metrosilta
      this.junatie=base.junatie
      for(const child of this.crossings.root.children){
        if(child instanceof T.Mesh)freezeTree(child)
      }
    }
    const approach=this.eastTrack?.westFormation,prior=this.metrosilta?.terrainCut
    const near=[fit.near,this.east?.near,...this.scenery.map(station=>station.near)].flatMap(cut=>cut??[])
    const railCut=this.rata?.terrainCut
    this.terrain=terrainKit(meta,horizon.land,weather,approach||stationCut||railCut?
      (x,z,size,tile)=>(prior?.(x,z,size)??'')+(approach?.cut(x,z,size)??'')+(stationCut?.(x,z,size,!!tile&&!!railCut)??'')+(railCut?.(x,z,size,tile)??''):prior,
      regional?(x,z,size)=>(approach?.cut(x,z,size)??'')+(stationCut?.(x,z,size)??'')+(railCut?.(x,z,size)??''):
        (approach?.cut()??'')+(stationCut?.()??'')+(railCut?.()??''),(x,z,size)=>near.map(cut=>cut(x,z,size)).join(''),
      ()=>this.mobile?0:this.level.deep?3:this.level.detail,this.rata?.surveyGround,this.rata?.finishSurvey)
    this.hills=hills(horizon.land,weather.u,this.terrain,farCity(level)?horizon.houses:undefined)
    this.layers.terrain.add(this.terrain.distant,this.hills.mesh)
    this.blades=createBlades(this.terrain.shared,{...paths.routes,...bareBeds([...metro?.directions??[],...options.branches??[]])},this.terrain.removed,
      (x,z,y)=>this.scenery.some(station=>station.roofs?.(x,z))?{y,id:'roof'}:
        metro&&platformOver(metro.stations,x,z,y)||this.ground.surface(x,z,y),this.flora.low,meta.sea)
    this.layers.terrain.add(this.blades.group)
    this.beds=this.mobile?undefined:createBeds(this.flora.uniforms,this.terrain.removed,planted)
    if(this.beds)this.layers.terrain.add(this.beds.group)
    this.banks=createBanks(this.terrain.shared,paths.routes??{},(x,z,y)=>this.ground.levels.at(x,z,y)??this.ground.levels.secondary(x,z,y),this.terrain.removed,
      ({x,z})=>deckTops(this.ground.levels,x+SIZE/2,z+SIZE/2,SIZE/2).flatMap(({streets})=>streets),tile=>this.buildings.entrances.get(tile))
    this.eaves=createRoofs(this.terrain.shared)
    this.layers.terrain.add(this.banks.group)
    this.layers.buildings.add(this.eaves.group)
    if(this.piers)this.layers.bridges.add(this.piers.group)
    for(const {group} of [this.bridges,{group:this.crossings.root},this.rata,this.pasila].filter(model=>!!model))drawInStretches(group,mobile)
    // Subtrees with runtime child additions or moving lifts stay walked.
    for(const g of [
      this.crossings.root,this.rata?.group,this.terrain.distant,this.university.group,
      this.neighbours.group,this.redi?.group,
      ...mobile?[this.skyline.group,this.ring.group,this.halli.group,...this.square.map(s=>s.group),this.tripla?.group]:[],
      ...mobile&&expanded?[this.jokeri.group,this.aalto.group]:[],
    ]){
      freezeStatic(g)
    }
    // Writer-free static subtrees can be skipped once their matrices are baked.
    for(const g of [
      this.bridges.group,this.pasila?.group,this.piers?.group,this.hameentie.group,
      ...this.scenery.map(station=>station.group),
      ...!mobile?[this.skyline.group,this.ring.group,this.halli.group,...this.square.map(s=>s.group),this.tripla?.group]:[],
      ...!(mobile&&expanded)?[this.jokeri.group,this.aalto.group]:[],
    ]){
      freezeTree(g)
    }
    if(mobile){
      for(const group of [this.bridges.group,this.crossings.root,this.tripla?.group,this.redi?.group,
        this.skyline.group,this.jokeri.group,this.aalto.group,this.neighbours.group,
        this.ring.group,this.halli.group,...this.square.map(s=>s.group)]){
        group?.traverse((obj:T.Object3D)=>{if(obj instanceof T.Mesh)packPiece(obj)})
      }
    }
    if(mobile)this.orderTrees(true)
    const find=trackFinder(paths.routes??{},SIZE,options.signals,this.rata?.platforms,paths.crossings)
    this.trams=key=>{const [i,k]=key.split('_').map(Number);return find(i*SIZE,k*SIZE)}
    this.reader=new TileReader(this.trams,initialLevel.passes===3)
    this.active=new Map()
    this.pending=new Map()
    this.loaded=new Map()
    this.desired=new Map()
    this.failed=new Set()
    this.suppressed=new Set()
    if(this.piers)this.suppressed.add('b831889')
    this.raw=new Map()
    this.origin={x:1e7,z:1e7}
    this.changed=0
    this.generation=0
    this.budget={tiles:0,texture:0,peak:0}
    this.zoom=1
    this.force=false
    this.stepCount=0
    this.renderQueue=[]
    this.customTile=null
  }

  setLevel(level:Level){
    if(level.compact!==this.mobile)this.orderTrees(level.compact)
    this.level=level
  }
  private orderTrees(enabled:boolean){
    // Draw the cutout cards after the cab, façades and nearby ground.
    this.layers.trees.traverse(obj=>{if(obj instanceof T.Mesh)obj.renderOrder=enabled?2:0})
  }

  private frustum=new T.Frustum()
  private frustumMatrix=new T.Matrix4()
  private landmarks:((eye:Position,radius:number,sealed:boolean)=>void)[]=[]
  private underCover=false
  private readonly landmarkWork=new Works()
  private localModel<M extends LocalModel>(x:number,z:number,build:()=>M|Work<M>,range=Infinity){
    const model=nearbyLandmark(this.landmarkWork,build)
    this.landmarks.push((eye,coarse,sealed)=>{
      model.select(Math.hypot(x-eye.x,z-eye.z)-Math.min(range,coarse+355),this.preparing,sealed)
    })
    return model
  }
  /** A loading screen is up. */
  private preparing=false
  /** The planner covers the city and the tiles are for the stop it shows. */
  private planned=false
  /** High and Ultra draw recessed walls and individual leaves on desktop. */
  private get deep(){return !this.mobile&&this.level.passes>=2}
  /** Offline cameras can cross several blocks in seconds. Keep the whole set dressed. */
  recording?:Level['tiles']
  /** The place that stays in detail while the eye is far above, and how far the city stands around it. */
  private heart?:Position&{readonly tiles:Level['tiles'];readonly waits:boolean}
  private lod(){return this.recording??this.heart?.tiles??this.level.tiles}
  /** Shows the whole city around a place to an eye far above, or follows the eye again. */
  /** Nobody `waits` for ground that something else covers meanwhile. It is laid a little in every picture. */
  overlook(at?:Position,towards:Position={x:0,z:0},waits=true){
    this.heart=at&&{x:at.x,z:at.z,tiles:overlooked(this.level.tiles),waits}
    const {x,z}=at??this.origin
    this.select(x,z,towards.x,towards.z,1.5)
  }
  /** A ride is under way. What the first picture did without may load now. */
  ride(){this.hills.begin()}
  /** Builds more of the skyline for some milliseconds. */
  raiseSkyline(budget:number){
    if(this.horizon.pump(budget,1))this.layHills()
  }
  /** Shows or hides the plain houses and hills beyond the skyline. The far city takes their place. */
  standIn(on:boolean){this.hills.mesh.visible=on}
  /** The plain houses beyond the skyline. From above they stand in until the real ones are there. */
  private layHills(){
    const {coarse,radius}=this.lod()
    this.hills.update(this.heart?clamp(Math.floor(this.horizon.reach/100)*100,radius,coarse):coarse,this.origin.x,this.origin.z)
  }
  select(x:number,z:number,tx=0,tz=0,horizonBudget=Infinity,deferHorizon=false,sealed=false){
    this.force=deferHorizon
    this.origin={x,z}
    this.generation++
    const {radius,high,mid,coarse}=this.lod()
    this.underCover=sealed
    for(const visit of this.landmarks)visit(this.origin,coarse,sealed)
    const wanted:Selection[]=[]
    const ahead=93,{fast}=this,way=this.way()
    const ix=Math.floor(x/SIZE),kz=Math.floor(z/SIZE),n=Math.ceil((radius+Math.max(ahead,Math.hypot(way.x,way.z)))/SIZE)+1
    for(let i=ix-n;i<=ix+n;i++)for(let k=kz-n;k<=kz+n;k++){
      const key=i+'_'+k
      if(!this.ground.keys.has(key))continue
      const distance=cellDistance(x,z,i,k)
      const look=cellDistance(x+tx*ahead,z+tz*ahead,i,k)
      const active=this.active.get(key)
      // The camera can look anywhere. The tiles that the train comes to next go before what it only looks at.
      let d=Math.min(distance,look+43)
      if(fast)for(const part of [.25,.5,.75,1])d=Math.min(d,cellDistance(x+way.x*part,z+way.z*part,i,k)+part*20)
      const keep=active&&distance<radius+93
      if(d>radius&&!keep)continue
      const level=!fast&&distance<high+(active?.level===0?36:0)?0:distance<mid+(active?.level===1||fast&&active?.level===0?52:0)?1:2
      wanted.push({key,distance,level,score:d+Math.hypot((i+.5)*SIZE-x,(k+.5)*SIZE-z)*.08})
    }
    if(this.mobile){
      // A dense V3 cell holds 1.67 MiB of grids before meshes and textures.
      // Keep street detail ahead of the look-ahead and eviction margins.
      const close=fast?NEAR/2:mid
      wanted.sort((a,b)=>Number(b.distance<close)-Number(a.distance<close)||a.score-b.score)
      wanted.splice(this.level.tileLimit)
    }else wanted.sort((a,b)=>a.score-b.score)
    this.desired=new Map(wanted.map(r=>[r.key,r]))
    for(const [key,row] of this.active)if(!this.desired.has(key))this.evict(key,row)
    for(const [key] of this.loaded)if(!this.desired.has(key))this.loaded.delete(key)
    if(this.failed.size&&!this.preparing&&performance.now()>this.retry)this.failed.clear()
    this.renderQueue=wanted.filter(r=>{
      const row=this.active.get(r.key)
      return row?.level!==r.level||row.deep!==this.deep
    })
    // A hole goes before a finer tile.
    if(this.hurried)this.renderQueue.sort((a,b)=>Number(this.active.has(a.key))-Number(this.active.has(b.key)))
    this.loadQueue=wanted.filter(r=>!this.active.has(r.key)&&!this.loaded.has(r.key)&&!this.pending.has(r.key)&&!this.failed.has(r.key))
    this.pump()
    if(!deferHorizon){
      this.horizon.update(x,z,this.active,coarse,this.mobile,horizonBudget,this.fast)
      this.layLand(sealed?'ahead':true)
    }
  }
  /** Shows the distant ground around the eye. In a hurry it lays now what should have been there already. */
  private layLand(hurry:boolean|'ahead'){
    // Tunnel arrivals can prepare patches in slices. Rebuild the skyline
    // on the first open selection, even if the camera barely moved.
    if(!this.underCover)this.layHills()
    this.terrain.cull(this.origin.x,this.origin.z,this.lod().coarse,hurry===true&&this.heart&&!this.heart.waits?'ahead':hurry)
    // Distant ground is made before it comes into reach. Prepare its shader too.
    this.hold?.ready(this.terrain.distant.children)
  }
  /** Drops the walls of houses that gave way, also where a neighbouring tile found that out later. */
  private openWalls(tile:Tile){
    const walls=this.rata?.openWalls(tile.walls)
    if(walls&&walls!==tile.walls)tile.walls=walls
  }
  /** Reads a tile and joins its ground to the stations. Between frames it asks whether anybody still wants it. */
  async fetchTile(key:string,budget:()=>number,rest:()=>Promise<unknown>,wanted:()=>boolean){
    const bytes=this.regional?undefined:this.fit.tileBytes?.(key)??eastAsset(this.eastAtlas,'tiles/'+key+'.rc')
    const raw=await(bytes?decodeEastAsset(bytes).then(raw=>hydrate(raw,false,this.trams(key),initialLevel.passes===3)):this.reader.read(key))
    if(!wanted())return
    if(initialLevel.compact)raw.props=fewer(raw.props,this.trams(key).tracks)
    const tile=fitEastTile(raw,this.regional??this.eastAtlas)
    const street=this.fit.fitTile?await this.fit.fitTile(tile):tile
    const terminal=this.rata?.fitTerminal?.(street)
    const joined=terminal?await terminal:street
    // A house whose doorway a station has cut stays as it was surveyed, because the doorway was fitted to that.
    const plain=new Set(raw.buildings.filter(b=>b.leans))
    const fitted=plain.size?{...joined,buildings:joined.buildings.map(b=>plain.has(b)?stand(b,joined.x+96,joined.z+96):b)}:joined
    for(const id of this.rata?.inTheWay(fitted)??[])this.replacements.add(id)
    if(list(fitted.retaining))fitted.retaining=abutments(fitted.retaining,(x,z,y)=>this.ground.bridge(x,z,y))
    for(const other of [fitted,...this.loaded.values(),...this.ground.tiles.values()])this.openWalls(other)
    await this.rata?.prepareGround(fitted,budget,rest,wanted,()=>this.terrain.cutTile(fitted))
    this.openWalls(fitted)
    return fitted
  }
  pump(){
    // A decoded tile keeps its slot until make() consumes it.
    // What was left behind while it loaded takes no place, or a fast train would wait for tiles it has passed.
    const limit=(this.preparing||this.planned?6:this.mobile?this.fast?4:2:8)-this.loaded.size,left=this.hurried?[...this.pending.keys()].filter(key=>!this.desired.has(key)).length:0
    while(this.pending.size-Math.min(left,4)<limit&&this.loadQueue.length){
      const next=this.loadQueue.shift()
      if(!next)break
      const {key}=next
      // Loading may take most of a frame. Play leaves the frame to the city.
      const task=this.fetchTile(key,()=>this.preparing?12:this.fast||this.planned?6:this.mobile?1.5:2,()=>pause(this.preparing||this.planned?0:16),()=>this.desired.has(key)).then(tile=>{
        if(tile&&this.desired.has(key))this.loaded.set(key,tile)
      }).catch(e=>{
        if(this.desired.has(key)){
          this.failed.add(key)
          this.retry=performance.now()+RETRY
        }
        console.error(key,e)
      }).finally(()=>{
        this.pending.delete(key)
        this.pump()
      })
      this.pending.set(key,task)
    }
  }
  /** Coarse ground can lie below the sea where the real ground does not. Nobody sees that from so far away. */
  private far({i,k}:Tile){return cellDistance(this.origin.x,this.origin.z,i,k)>FAR}
  /** Whether the distant view still shows the place of this ground, so that it can wait for its shader. */
  coveredFor(ground:T.Object3D){
    for(const [key,{laid}] of this.unready){
      const row=this.active.get(key)
      if(row&&(row.field===ground||row.field===ground.parent))return !laid&&this.far(row.tile)
    }
    return false
  }
  /** The distant view of a new tile stays until the tile itself can be drawn. Its ground goes at once when the tile is near,
   * and its trees as soon as the new ones can be drawn: a far tree stands around the trunk of the near one. */
  private settle(){
    let changed=false
    for(const [key,wait] of this.unready){
      const row=this.active.get(key),ready=!this.hold||!row||this.hold.ready(wait.parts)
      if(row&&!wait.laid&&(ready||!this.far(row.tile))){
        this.terrain.mark(row.tile,true)
        wait.laid=true
      }
      if(row&&!wait.felled&&(ready||this.hold?.ready(wait.trees))){
        this.horizon.fell(key)
        wait.felled=changed=true
      }
      if(!ready)continue
      if(row)this.horizon.hide(key)
      this.unready.delete(key)
    }
    // Nothing else may change for as long as the player stands here. While a journey is prepared, its end does this once for all tiles.
    if(changed&&!this.preparing)this.horizon.flush(this.mobile)
  }
  /** Whether anything here is about to look different: streets that fade in, and models on their way. */
  get changingStreets(){return modelsComing()||(this.streets?.active??false)}
  evict(key:string,row:Active){
    this.streets?.finish(key)
    this.unready.delete(key)
    for(const obj of [...row.extra,row.house,row.field,row.props,...row.trees])remove(obj)
    this.terrain.mark(row.tile,false)
    this.ground.tiles.delete(key)
    this.active.delete(key)
    this.changed++
  }
  make(tile:Tile,level:Quality){complete(this.making(tile,level))}
  /** The same in steps. The old tile stays until the last of them, which puts the new one in its place at once. */
  private *making(tile:Tile,level:Quality):Work{
    const row=this.active.get(tile.key),made:T.Object3D[]=[]
    let done=false
    try{
      yield* this.assemble(tile,level,row,made)
      done=true
    }finally{
      if(!done)for(const obj of made)remove(obj)
    }
  }
  private *assemble(tile:Tile,level:Quality,row:Active|undefined,made:T.Object3D[]):Work{
    let hidden:Active['hidden']=row?.hidden??this.suppressed
    const extra=row?.extra??this.scenery.flatMap(station=>{
      const {group,replaced}=station.furnish?.(tile)??{}
      if(!group||!replaced)return []
      made.push(group)
      hidden=new Set([...hidden,...replaced])
      return [group]
    })
    const {deep}=this,old=row&&row.deep===deep?row.house:undefined,house=old!==undefined?old:yield* this.buildings.steps(tile,hidden,deep)
    if(house&&house!==old){
      made.push(house)
      yield
      shareVertices(house.geometry)
      yield
      // Every tile alike, because another format would need another shader.
      packSurface(house.geometry,0)
    }
    yield
    const trees=row?.level===level?row.trees:this.grow(tile,level)
    if(trees!==row?.trees)made.push(...trees)
    yield
    const props=this.customTile?yield* this.customTile(tile,level):undefined
    if(props)made.push(props)
    fence(tile,props?.userData.barriers,(i,k)=>this.ground.tiles.get(i+'_'+k))
    const ground=yield* this.terrain.shape(tile,level)
    yield
    // From here on everything happens in one picture.
    const retained=row?.field.material,field=this.terrain.create(tile,level,retained,ground)
    if(!row)for(const group of extra){
      this.layers.buildings.add(group)
      freezeTree(group)
    }
    this.streets?.finish(tile.key)
    const blend=this.recording?undefined:this.streets
    if(house){
      if(house!==old){
        this.layers.buildings.add(house)
        freezeTree(house)
        this.screen?.keep(house,house.userData.shapes,tile.x+96,tile.z+96)
      }
      house.castShadow=level<2
      house.material.shadowWeight.value=level<2?1:0
    }
    if(props){
      this.layers.objects.add(props)
      freezeTree(props)
    }
    if(blend&&row&&row.level!==level&&!this.preparing){
      blend.replace(tile.key,row.props,props,level<row.level,this.hold?.ready)
    }
    else remove(row?.props)
    if(row){
      if(row.house!==house)remove(row.house)
      row.field.removeFromParent()
      row.field.userData.dispose(!!retained)
      if(trees!==row.trees)for(const obj of row.trees)remove(obj)
    }
    const pits=this.rata?.pitFloor(tile)
    if(pits){
      const release=field.userData.dispose
      field.add(pits)
      field.userData.dispose=(keep?:boolean)=>{pits.geometry.dispose();release(keep)}
    }
    this.layers.terrain.add(field)
    freezeTree(field)
    for(const obj of trees){
      if(!obj.parent){this.layers.trees.add(obj);freezeTree(obj)}
    }
    this.active.set(tile.key,{tile,level,field,trees,house,props,extra,hidden,deep,lights:row?.lights??streetLights(tile)})
    this.ground.tiles.set(tile.key,tile)
    const parts=[field,...house?[house]:[],...props?[props]:[],...trees]
    if(!row)this.unready.set(tile.key,{parts,trees:this.flora.grove?[...trees,this.flora.grove]:trees,laid:false})
    else this.hold?.ready(parts)
    this.settle()
    this.loaded.delete(tile.key)
    this.changed++
    this.budget.tiles++
  }
  grow(tile:Tile,level:Quality){
    // Use the same billboard at every resident LOD and in the horizon.
    // In near tiles, fade from it to detailed crowns continuously per tree.
    let {plants}=tile
    for(const station of this.scenery)plants=station.plants?.({key:tile.key,plants})??plants
    if(this.rata)plants=plants.filter(this.rata.keepPlant)
    if(!this.mobile)plants=plants.filter(([x,,z,,kind])=>kind!=='flower'||surfaceId(tile,x,z)!==BED)
    const grown=plants.filter(item=>item[3]>=2.2),tall=this.level.passes===3?stance(tile,grown):grown
    const blended=level===0&&(this.level.compact||this.lod().high>34)
    // Only Ultra has the young trees of a wood.
    const wood=this.level.passes===3?[...tall,...undergrowth(tile,tall)]:tall
    const groups=tall.length?[this.flora.makeTile(wood,2,blended,level===0)]:[]
    if(blended&&tall.length){
      groups.push(this.flora.makeTile(wood,0,true))
      const feet=this.flora.feet?.makeTile(tile,tall.map(([x,y,z,high,kind,seed,id])=>[x,y,z,high,kind,seed,id]))
      if(feet)groups.push(feet)
    }
    if(level<2){
      // On Ultra a lawn grows blade by blade. The tufts of the map are four stiff leaves each and look like folded paper in it.
      const small=plants.filter(item=>item[3]<2.2).map(item=>understory(item,tile)).filter(([x,,z,,kind])=>!(this.level.passes===3&&kind==='grass'&&surfaceId(tile,x,z)===LAWN)).concat(hedgerow(tile))
      if(small.length)groups.push(this.flora.makeTile(small,2,'small',false,([x,,z,,,,id])=>id===HEDGE||surfaceId(tile,x,z)===3,tall))
    }
    if(this.mobile)for(const group of groups)for(const mesh of group.children)mesh.renderOrder=2
    return groups
  }
  /** Carry on with a tile until `end`. A tile that has changed its mind meanwhile starts again. */
  private raise(tile:Tile,level:Quality,end:number){
    const row=this.active.get(tile.key),{deep}=this
    let job=this.job
    if(!job||job.tile!==tile||job.level!==level||job.row!==row||job.deep!==deep){
      this.drop()
      job={tile,level,row,deep,steps:this.making(tile,level)}
    }
    // A tile that fails is not carried on with.
    this.job=undefined
    do if(job.steps.next().done)return true
    while(performance.now()<end)
    this.job=job
    return false
  }
  private drop(){
    this.job?.steps.return()
    this.job=undefined
  }
  process(timeBudget=this.mobile?.9:1.5,sealed=false){
    const start=performance.now()
    const previous=this.changed
    // A tile that the eye would miss at once is not made to wait, and neither is anything behind a loading screen.
    const waiting=this.renderQueue.reduce((n,{key})=>n+Number(this.loaded.has(key)||this.active.has(key)),0)
    const urgent=this.preparing||!sealed&&this.hole,end=urgent?Infinity:start+Math.max(timeBudget,Math.min(MOST,TURN+waiting*.5))
    let unfinished=false
    if(this.job){
      const {tile,level}=this.job,at=this.renderQueue.findIndex(r=>r.key===tile.key&&r.level===level)
      if(at<0)this.drop()
      // What is begun goes on, unless something else is urgent.
      else if(at&&!urgent)this.renderQueue.unshift(...this.renderQueue.splice(at,1))
    }
    this.busy=false
    for(let i=0;i<this.renderQueue.length;){
      const {key,level}=this.renderQueue[i]
      const tile=this.loaded.get(key)||this.active.get(key)?.tile
      if(!tile){
        if(!this.failed.has(key)){i++;continue}
      }else if(!this.raise(tile,level,end)){
        unfinished=true
        break
      }
      this.renderQueue.splice(i,1)
      if((tile&&(!this.preparing&&this.mobile||timeBudget<=1.5))||performance.now()-start>timeBudget)break
    }
    if(this.loadQueue.length)this.pump()
    if(this.terrain.arrived())this.layLand(false)
    if(this.terrain.prepare(Math.max(.25,timeBudget-(performance.now()-start))))this.busy=true
    if(this.changed!==previous){
      this.busy=true
      if(!this.preparing)this.horizon.flush(this.mobile)
      this.budget.peak=Math.max(this.budget.peak,performance.now()-start)
    }else if((this.horizon.begun||this.stepCount%(this.mobile?8:4)===0)&&(unfinished||performance.now()-start<timeBudget)){
      if(this.horizon.pump(Math.min(this.mobile?.4:.65,Math.max(.25,timeBudget-(performance.now()-start))),1,this.fast))this.busy=true
    }
    this.ensureZoo()
  }
  ensureZoo(){
    if(this.zoo||Math.hypot(this.origin.x-2043,this.origin.z+772)>650)return
    if(!this.ground.tiles.has(cellKey(2043,-772)))return
    const ground=(x:number,z:number)=>{
      const tile=this.ground.tiles.get(cellKey(x,z))
      return tile?localSurface(tile,x,z).y:4.88
    }
    // Keep the horizon model until the last batch is ready. A journey
    // starting here finishes it behind the loading screen.
    this.zooJob??=this.landmarkWork.add(()=>this.buildZoo(ground),0)
    if(this.preparing)this.landmarkWork.force(this.zooJob,()=>!!this.zoo)
  }
  private *buildZoo(ground:(x:number,z:number)=>number):Steps{
    const zoo=yield* zooSteps({ground})
    this.layers.landmarks.add(zoo.group)
    freezeTree(zoo.group)
    this.zoo=zoo
    this.zooJob=undefined
  }
  /** Finish the nearby tiles already here under the loading cover. Never
   * hold a train underground for a street download. */
  async prepareMouth(){
    if(this.underCover)return
    const generation=this.generation
    const near=this.renderQueue.filter(r=>r.distance<NEAR&&this.loaded.has(r.key))
    while(generation===this.generation&&near.some(r=>this.loaded.has(r.key)&&!this.active.has(r.key))){
      this.process(12,true)
      await pause()
    }
  }
  /** Fetch the tiles around a stop where a journey may begin. Nothing moves in the planner, so they come faster than on a ride. */
  expect(p:Heading){
    this.planned=true
    this.select(p.x,p.z,p.tx,p.tz,undefined,true)
  }
  /** Build the tiles nearest to this place while a page covers the city, a few milliseconds at a time. `rest` waits between
   * them and says whether to go on. The next place that is asked for takes over. */
  async approach(p:Heading,rest:()=>Promise<boolean>){
    this.expect(p)
    const {generation}=this,near=[...this.desired.values()].filter(r=>r.distance<255)
    while(near.some(r=>!this.active.has(r.key)&&!this.failed.has(r.key))){
      if(!await rest()||this.generation!==generation)return
      this.process(8,true)
      // The next one is still on its way here.
      if(!this.job&&!this.busy)await pause(30)
    }
    const goes=async()=>await rest()&&this.generation===generation
    while(await goes()&&!this.terminus.underground(p));
    await this.rata?.prepareTracks(p,async()=>{if(!await goes())await pause()})
    if(!await goes())return
    this.horizon.update(p.x,p.z,this.active,this.lod().coarse,this.mobile,8)
    // The files of the skyline come later, and until then nothing seems to wait.
    await this.horizon.ready()
    while(await goes()&&this.horizon.waiting)this.horizon.pump(8,1)
  }
  async prepare(p:Heading,progress:(value:number)=>void=()=>{},all=false,patience=6000){
    this.failed.clear()
    this.planned=false
    this.preparing=true
    const deferHorizon=patience===0&&!all
    let generation=0
    try{
      this.select(p.x,p.z,p.tx,p.tz,Infinity,deferHorizon)
      this.terminus.prepare(p)
      this.university.prepare(p)
      const important=[...this.desired.values()].filter(r=>all||r.distance<255)
      generation=this.generation
      for(;;){
        if(this.generation!==generation)return
        this.process(40)
        const complete=important.filter(v=>this.active.has(v.key)||this.failed.has(v.key)).length
        progress(complete/Math.max(1,important.length))
        if(complete===important.length)break
        await pause()
      }
    }finally{this.preparing=false}
    if(deferHorizon){
      await Promise.all([this.rata?.prepareTracks(p,pause),this.flora.ready(MENU_TREES)])
      if(this.generation!==generation)return
      if(this.failed.size)throw Error('Missing city tiles '+[...this.failed].join(', '))
      return
    }
    await Promise.all([this.rata?.prepareTracks(p,pause),this.terrain.ready(),this.horizon.ready(patience),this.flora.ready(patience)])
    if(this.generation!==generation)return
    this.layLand(true)
    // Pre-warm nearby horizon cells during load so initial gameplay frames stay smooth.
    this.horizon.pump(18,this.mobile?12:24)
    this.horizon.flush(this.mobile)
    if(this.failed.size)throw Error('Missing city tiles '+[...this.failed].join(', '))
  }
  /** Metres of ground above a point, or none where the ground has not loaded. */
  cover({x,y,z}:T.Vector3,includeLoaded=false){
    const key=cellKey(x,z),tile=this.active.get(key)?.tile??(includeLoaded?this.loaded.get(key):undefined)
    return tile?localSurface(tile,x,z).y-y:-Infinity
  }
  /** Whether the eye is under the ground. Unknown ground counts, so nothing goes missing. */
  buried({x,y,z}:T.Vector3){
    const tile=this.active.get(cellKey(x,z))?.tile
    return !tile||y<localSurface(tile,x,z).y
  }
  /** Whether building has to keep up with the eye: on a phone, and at high speed anywhere. */
  private get hurried(){return this.mobile||this.fast}
  /** Metres that the eye travels before a tile that is asked for now can stand. */
  private way(){
    const {x,z}=this.travel,far=Math.hypot(x,z)*EARLY,share=EARLY*Math.min(1,FARTHEST/(far||1))
    return {x:x*share,z:z*share}
  }
  /** Learn how fast the eye travels. A jump says nothing about speed. */
  private follow({x,z}:Position,now:number){
    const {seen,travel}=this
    if(seen&&now-seen.at<30)return
    this.seen={x,z,at:now}
    if(!seen)return
    const seconds=(now-seen.at)/1000,dx=x-seen.x,dz=z-seen.z
    if(seconds>1||Math.hypot(dx,dz)>100){travel.x=travel.z=0;return}
    const share=1-Math.exp(-seconds/.5)
    travel.x+=(dx/seconds-travel.x)*share
    travel.z+=(dz/seconds-travel.z)*share
  }
  /** Whether the ground here is in the picture as it is, or the map has none. */
  stands({x,z}:Position){
    const key=cellKey(x,z)
    return this.active.has(key)||this.failed.has(key)||!this.ground.keys.has(key)
  }
  /** Whether a tile is ready to be built that the eye would miss at once. */
  private get hole(){
    return this.renderQueue.some(({key,distance,score})=>!this.active.has(key)&&this.loaded.has(key)&&(distance<NEAR||this.fast&&score<NEAR))
  }
  /** In the bore these buildings and bridges have their own frames between tile updates. */
  underground(camera:T.Camera,ctx:Frame,phase:number){
    const p=camera.position
    this.terminus.underground(p)
    if(phase===3)this.university.update(ctx,p)
    if(phase===6)this.crossings.update(p,true)
    if(phase===9)this.south.update(ctx,camera,true)
    // A bore gets a street update only every twelfth frame. Use the other
    // frames to cut distant terrain before the approach needs it all at once.
    this.terrain.prepare(this.mobile?.9:1.5)
  }
  update(camera:T.Camera,forward:T.Vector3,ctx:Frame,skipProcess=false,now=performance.now(),cover:boolean|'bore'|'warm'=false){
    const p=camera.position,at=this.heart??p,sealed=!!cover&&cover!=='warm'
    this.follow(at,now)
    const fast=!this.recording&&Math.hypot(this.travel.x,this.travel.z)>(this.fast?FAST*.7:FAST),paced=fast!==this.fast
    this.fast=fast
    this.east?.updateStreet(p,ctx.time)
    this.eastTrack?.update(p)
    this.eastLining?.update(p)
    if(this.unready.size)this.settle()
    let selected=false
    // The first open view must finish the street even if the camera has not moved.
    if(this.force||this.underCover&&!sealed||paced||Math.hypot(this.origin.x-at.x,this.origin.z-at.z)>34){
      selected=!this.force
      this.select(at.x,at.z,forward.x,forward.z,this.force?Infinity:1.5,false,sealed)
      this.force=false
    }
    if(this.landmarks.length||this.zooJob)this.landmarkWork.run(3,1)
    // Avoid stacking a skyline rebuild, a street mesh and a reflection
    // on the same frame at the 34 m streaming boundary. At eight times the speed every frame of a phone is
    // busy, so a hole in the ground does not wait, and nothing waits for more than two frames.
    if((selected||skipProcess)&&!(this.hurried&&(this.skipped>1||this.hole))){
      this.skipped++
      if(selected)this.busy=true
    }else{
      this.skipped=0
      // Warm streets upload before daylight but their unseen gaps can wait.
      this.process(undefined,!!cover)
    }
    this.streets?.update(now)
    this.weather.land.update(p,this.active,this.changed,this.active.has(cellKey(p.x,p.z))&&this.buried(p),sealed)
    for(const station of this.scenery)station.update?.(p,ctx.time)
    this.flora.eye(p.x,p.z,Math.max(1,this.lod().high-34),Math.min(135,this.lod().mid-34),mesh=>this.hold?.able([mesh])??true)
    blowing(ctx.time??0,ctx.wind??.5,ctx.squall,ctx.towards)
    this.flora.update(ctx)
    /** The same moment with what is left of the lamps at a place. Models that line a whole street ask where the eye is. */
    const lampsAt=(x:number,z:number):Frame=>ctx.mains?{...ctx,night:ctx.night*ctx.mains(x,z)}:ctx,here=lampsAt(p.x,p.z)
    this.bridges.update(here,camera)
    if(cover!=='bore')this.crossings.update(p)
    this.junatie?.update(p)
    this.metrosilta?.update(p)
    this.hills.follow(p.x,p.z,at)
    if(!sealed)this.hills.look(p,2/((camera as T.PerspectiveCamera).projectionMatrix.elements[5]*innerHeight))
    this.skyline.update(here)
    if(cover!=='bore')this.south.update(ctx,camera)
    this.jokeri.update(here)
    const lmRange=this.mobile?820:1250
    const lmRange2=lmRange*lmRange
    this.terminus.group.visible=(p.x+40)**2+(p.z+100)**2<lmRange2
    this.aalto.update(here)
    this.iceHall?.current?.update(here.night)
    this.neighbours.update(here,p,this.ground.tiles)
    this.hameentie.update(here,p)
    this.piers?.update(here)
    const fromSquare=Math.hypot(p.x+100,p.z+116)
    for(let i=0;i<this.square.length;i++){
      const model=this.square[i]
      model.group.visible=fromSquare<(i?820:2400)
      if(model.group.visible)model.update(lampsAt(-100,-116))
    }
    if(cover!=='bore')this.university.update(here,p)
    this.ring.group.visible=Math.hypot(p.x-236,p.z+1166)<2200
    if(this.ring.group.visible)this.ring.update(lampsAt(236,-1166))
    this.halli.group.visible=Math.hypot(p.x-289,p.z+1110)<1600
    if(this.halli.group.visible)this.halli.update(lampsAt(289,-1110))
    this.terrain.shared.rcHigh.value=this.mobile?this.level.shadows:this.level.detail===2
    this.flora.depth.value=this.mobile&&this.level.shadows?1:0
    this.flora.detail(this.deep)
    this.terrain.shared.autumn.value=autumnIn(ctx)
    this.terrain.shared.late.value=ctx.year||ctx.season==='summer'?drought(ctx.date):0
    this.blades.update(camera,this.active,this.level.grassReach,ctx.year?'summer':ctx.season,this.hurry||!!this.recording)
    this.beds?.update(camera,this.active,ctx.season)
    const snowy=!!ctx.year||ctx.season==='winter',simple=this.mobile
    this.banks.update(camera.position,this.active,snowy,simple,undefined,ctx.year?.banks)
    this.eaves.update(camera.position,this.active,snowy,simple,ctx.year?.snow)
    // Parked cars take their round bodies as one comes close.
    for(const {props,tile} of this.active.values()){
      if(props?.userData.parking)updateParking(tile,this.ground.parking?.empty(tile))
      const approach:unknown=props?.userData.approach
      if(typeof approach==='function')approach.call(props,p.x,p.z,this.hold?.able)
      const yards:unknown=props?.userData.yards
      if(typeof yards==='function')yards(ctx.year?'summer':ctx.season,ctx.weather==='rain'||ctx.weather==='snow',ctx.hour)
    }
    if(this.zoo){
      this.zoo.group.visible=Math.hypot(p.x-2043,p.z+772)<900
      if(this.zoo.group.visible)this.zoo.update(lampsAt(2043,-772))
    }
    let frustum:T.Frustum|undefined
    if(!this.level.reflections){
      camera.updateMatrixWorld()
      this.frustumMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      this.frustum.setFromProjectionMatrix(this.frustumMatrix)
      frustum=this.frustum
    }
    if(sealed)this.terminus.underground(p)
    else this.terminus.update(lampsAt(-40,-100),p,this.level.reflections?undefined:forward,frustum)
    if(this.pasila){
      const distance=(p.x+700)**2+(p.z+3133)**2
      this.pasila.group.visible=distance<1620**2
      if(this.pasila.group.visible)this.pasila.update(lampsAt(-700,-3133).night)
      this.rata?.update(here,p,this.buried(p),sealed)
      if(this.tripla){
        this.tripla.group.visible=distance<3900**2
        if(this.tripla.group.visible)this.tripla.update(lampsAt(-700,-3133).night)
      }
      this.redi?.update(here,camera)
    }
    this.horizon.syncModels(this)
    this.stepCount++
  }
}
