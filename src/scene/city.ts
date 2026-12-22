import {ainoaResidences,towers as ainoaTowers} from '../stations/metro/tapiola/residences.js'
import {ainoaPodium,ainoaPodiumIds} from '../stations/metro/tapiola/podium.js'
import {ainoaGarden} from '../stations/metro/tapiola/kirjokansi.js'
import {squareFront,squareShells} from '../stations/metro/tapiola/merituulentori.js'
import {itisBallastRenderPlants,itisBallastTerrainFragment} from '../stations/metro/itakeskus/ballast-view.js'
import {hydrate} from '../town/ground/spatial.js'
import type {MetroData} from '../travel/metro/data.js'
import {eastAccess,eastAsset,decodeEastAsset} from '../stations/metro/admission/contract.js'
import type {EasternScene} from '../stations/metro/admission/scene.js'
import {createEastTracks} from '../stations/metro/east/tracks.js'
import type {createBranchLining} from '../stations/metro/east/branch-lining.js'
import {eastShells,fitEastTile} from '../stations/metro/admission/masks.js'
import {createTapiola} from '../stations/metro/tapiola/index.js'
import {fitsHApproach,hApproachCell} from '../stations/metro/tapiola/h-approach.js'
import {H_HALL_Y,isTapiolaH} from '../stations/metro/tapiola/h-route.js'
import {helmakujaDeck} from '../stations/metro/tapiola/h-deck.js'
import {AALTO} from '../stations/metro/aalto/layout.js'
import {KEILANIEMI,keilaReplacementIds} from '../stations/metro/keilaniemi/geometry.js'
import {aaltoTietotieBuilding} from '../stations/metro/aalto/entrances.js'
import {createMetrosilta} from '../town/bridges/metro/index.js'
import {createJunatie} from '../town/places/junatie/index.js'
import {campus} from '../town/buildings/central.js'
import {packSurface,shareVertices} from '../render/packed.js'
import {createPasilansilta} from '../town/bridges/pasila/index.js'
import {createRata} from '../stations/rail/index.js'
import {createRedi,replacedWays} from '../town/landmarks/redi/index.js'
import {createKalasatama} from '../stations/metro/kalasatama/index.js'
import {createKulosaari} from '../stations/metro/kulosaari/index.js'
import {kulosaariPavedIslandTerrain} from '../stations/metro/kulosaari/island-ground-render.js'
import type {Station} from '../stations/parts/platforms/index.js'
import type {Direction} from '../stations/tunnel/alignment.js'
import type {StreetFit} from '../stations/room.js'
import type {Landmark,StationPart} from '../town/landmarks/station-parts.js'
import {createTripla,triplaBlocks} from '../town/landmarks/tripla/index.js'
import {addKanava} from '../town/places/kanava/index.js'
import {addVallila} from '../town/places/vallila/index.js'
import {addPassageLights} from '../town/places/jokeri/passages.js'
import {addKansi} from '../town/ground/decks/index.js'
import {createHalli,hallContact} from '../town/landmarks/halli/index.js'
import {anchor as iceHall,createJaahalli} from '../town/landmarks/jaahalli/index.js'
import {kaisaMesh,vuorikatuLegacyCover} from '../town/landmarks/kaisa/index.js'
import {createPiers} from '../town/water/piers/index.js'
import {createAteneum} from '../town/landmarks/ateneum/index.js'
import {createTori} from '../town/landmarks/tori/index.js'
import {createYliopisto} from '../town/landmarks/yliopisto/index.js'
import * as T from 'three'
import {centralTrains,createTerminus,terminusStands} from './central-station.js'
import {SIZE,Ground,cellDistance,cellKey,localSurface,type GroundMeta,type Tile,type Crossing} from '../town/ground/spatial.js'
import {TileReader} from '../town/ground/files.js'
import {terrainKit} from '../town/ground/terrain.js'
import type {Hold} from '../render/hold.js'
import {createBanks} from '../life/winter/banks.js'
import {createRoofs} from '../life/winter/roofs.js'
import {cityReplacements} from '../town/landmarks/replacements.js'
import {createJokeriSites,jokeriCentres} from '../town/landmarks/jokeri/index.js'
import {createAalto} from '../town/landmarks/aalto/index.js'
import {createJokeriNeighbours} from '../town/landmarks/jokeri-neighbours/index.js'
import {createHameentie} from '../town/landmarks/hameentie/index.js'
import {buildingKit,makeHorizon} from '../town/buildings/index.js'
import {otherBridges} from '../town/bridges/raised/index.js'
import {createBridges,section} from '../town/bridges/index.js'
import {createSouth} from '../town/landmarks/south.js'
import {createSkyline} from '../town/landmarks/skyline/index.js'
import {createFlora} from '../town/flora/index.js'
import {createBlades} from '../town/flora/blades.js'
import {createYmpyra} from '../town/landmarks/ympyra/index.js'
import {createZoo} from '../town/landmarks/zoo/index.js'
import type {Sky,Season,Weather} from '../render/weather.js'
import type {Pose,RouteData} from '../core/route.js'

type Quality=0|1|2
type TerrainKit=ReturnType<typeof terrainKit>
type Horizon=Parameters<typeof terrainKit>[1] & Parameters<typeof makeHorizon>[0]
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
  meta:Meta
  paths:Paths
  horizon:Horizon
  weather:Sky
  quality?:Quality
  mobile?:boolean
  metro?:{directions:readonly Direction[];stations:readonly Station[]}
  /** The Metro of the regional city, whose tiles already hold the station grounds. */
  regional?:MetroData
  fit?:CityFit
  parts?:ReadonlySet<StationPart>
}
type Selection={key:string; distance:number; level:Quality; score:number}
type Position=Pick<Pose,'x'|'z'>
type Heading=Position & Partial<Pick<Pose,'tx'|'tz'>>
type Layer='terrain'|'buildings'|'landmarks'|'trees'|'bridges'|'objects'
type Frame={season:Season; weather:Weather; night:number; hour:number; time:number; clock:number; wind?:number;
  walker?:{x:number;z:number}|null; trains?:readonly {key:string;s:number;doors?:number}[]; own?:{key:string;s:number;doors?:number}|null}
type Active={
  tile:Tile
  level:Quality
  field:ReturnType<TerrainKit['create']>
  ainoa?:T.Group
  house:ReturnType<ReturnType<typeof buildingKit>['build']>
  trees:ReturnType<ReturnType<typeof createFlora>['makeTile']>[]
  props:T.Object3D|null|undefined
}
const keys=['terrain','buildings','landmarks','trees','bridges','objects'] as const

export function layer(scene:T.Object3D,name:string){
  const g=new T.Group()
  g.name=name
  scene.add(g)
  return g
}

const LODS=[
  {radius:235,coarse:720,high:28,mid:115},
  {radius:380,coarse:1350,high:64,mid:175},
  {radius:490,coarse:1850,high:92,mid:225}
]
const ULTRA_LOD={radius:640,coarse:2600,high:165,mid:360}
const MOBILE_LODS=[
  {radius:235,coarse:720,high:28,mid:115},
  {radius:310,coarse:1050,high:52,mid:155},
  {radius:440,coarse:1700,high:85,mid:215}
]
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
const pause=(ms=0)=>new Promise<void>(resolve=>setTimeout(resolve,ms))

// Each generation takes a snapshot of the desired tile set. Old worker replies
// are retained only if their key is still wanted after fast travel.
export class CityView {
  scene:T.Scene
  meta:Meta
  paths:Paths
  ground:Ground
  terrain:TerrainKit
  buildings:ReturnType<typeof buildingKit>
  flora:ReturnType<typeof createFlora>
  blades:ReturnType<typeof createBlades>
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
  redi?:ReturnType<typeof createRedi>
  kalasatama?:ReturnType<typeof createKalasatama>
  kulosaari?:ReturnType<typeof createKulosaari>
  tripla?:ReturnType<typeof createTripla>
  tapiola?:ReturnType<typeof helmakujaDeck>
  tapiolaRoom?:ReturnType<typeof createTapiola>
  readonly east?:EasternScene
  readonly eastTrack?:ReturnType<typeof createEastTracks>
  readonly eastLining?:ReturnType<typeof createBranchLining>
  private eastAtlas?:object
  metrosilta?:ReturnType<typeof createMetrosilta>
  junatie?:ReturnType<typeof createJunatie>
  piers?:ReturnType<typeof createPiers>
  zoo?:ReturnType<typeof createZoo>
  mobile=false
  /** A phone with sun shadows also gets the finer road and grass. */
  rich=false
  quality:Quality
  ultra=false
  reader:TileReader
  active:Map<string,Active>
  pending:Map<string,Promise<void>>
  loaded:Map<string,Tile>
  desired:Map<string,Selection>
  failed:Set<string>
  suppressed:Set<string>
  raw:Map<string,unknown>
  origin:Position
  changed:number
  busy=false
  generation:number
  budget:{tiles:number; texture:number; peak:number}
  zoom:number
  force:boolean
  stepCount:number
  renderQueue:Selection[]
  loadQueue:Selection[]=[]
  hold?:Pick<Hold,'ready'>
  /** Told of every new ground material before its shader is asked for, because a later change compiles it again. */
  finishGround?:(material:T.Material)=>void
  private readonly unready=new Map<string,readonly T.Object3D[]>()
  customTile:((tile:Tile,level:Quality)=>T.Object3D|null)|null

  private readonly weather:Sky
  private readonly fit:CityFit
  private readonly parts:ReadonlySet<StationPart>
  private readonly regional?:MetroData

  constructor({scene,meta,paths,horizon,weather,quality=1,mobile=false,metro,regional,fit={},parts=new Set()}:CityParts){
    this.weather=weather
    this.fit=fit
    this.parts=parts
    this.regional=regional
    const {cut:stationCut,shells=[]}=fit
    const daylight=!!metro?.directions[0].surface
    // Large station signs cost a phone more than their extra sharpness shows.
    const fine=!!quality&&!mobile
    this.scene=scene
    this.meta=meta
    if(paths.piers){
      this.piers=createPiers(paths.piers)
      paths={...paths,crossings:paths.crossings.filter(d=>d.way!=='w1032714874')}
    }
    if(paths.pasila)paths={...paths,crossings:paths.crossings.filter(d=>!replacedWays.includes(d.way))}
    this.paths=paths
    this.ground=new Ground(meta,paths,section)
    this.ground.piers=this.piers
    const expanded=!!paths.routes?.['15-0']&&!!paths.routes['15-1']
    this.rata=createRata(paths,true,weather)
    this.replacements=cityReplacements(expanded)
    if(this.rata)this.replacements=new Set([...this.replacements,...this.rata.shells])
    if(shells.length)this.replacements=new Set([...this.replacements,...shells])
    if(metro?.stations.some(s=>s.id===KEILANIEMI))
      this.replacements=new Set([...this.replacements,...keilaReplacementIds])
    if(metro?.stations.some(s=>s.id===AALTO))
      this.replacements=new Set([...this.replacements,aaltoTietotieBuilding])
    const atlas=eastAccess(metro)
    if(atlas){
      this.eastAtlas=metro
      this.east=atlas.scene(fine?'high':'light')
      this.eastTrack=createEastTracks(metro!.directions,metro!.stations,fine,atlas.westFormation===true)
      this.eastLining=atlas.lining()
      this.ground.eastAccess=this.east.street
      this.replacements=new Set([...this.replacements,...eastShells])
    }
    this.buildings=buildingKit(weather,this.replacements,()=>this.mobile||this.quality===0)
    this.flora=createFlora()
    this.horizon=makeHorizon(horizon,weather,this.flora,true,this.replacements,mobile)
    this.bridges=createBridges(paths.bridges,weather)
    this.crossings=otherBridges(paths,weather,mobile)
    if(mobile){
      const skyline=this.localModel(773,151,createSkyline)
      const ring=this.localModel(236,-1166,createYmpyra,2200)
      const market=hallContact()
      const hall=this.localModel(289,-1110,()=>createHalli({},market),1600)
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
      const model=createYliopisto(parts.has('university-a'))
      if(paths.kaisa){
        const cover=parts.has('university-f')?vuorikatuLegacyCover(paths.kaisa):undefined
        model.group.add(kaisaMesh(cover?paths.kaisa.filter(part=>!cover.has(part)):paths.kaisa))
      }
      return model
    })
    if(mobile){
      const art=this.localModel(-100,-116,createAteneum,2400)
      const tori=this.localModel(-100,-116,createTori,820)
      this.square=[{...art,update:ctx=>art.current?.update(ctx)},
        {...tori,get lamps(){return tori.current?.lamps??[]},update:ctx=>tori.current?.update(ctx)}]
    }else this.square=[createAteneum(),createTori()]
    this.terminus=createTerminus(paths.yard,quality,mobile,parts.has('central-hall'),centralTrains(paths.routes),terminusStands(paths.routes))
    this.ground.terminus=this.terminus
    const [terrain,buildings,landmarks,trees,bridges,objects]=keys.map(key=>layer(scene,key))
    for(const layer of [terrain,buildings,landmarks,trees,bridges,objects])layer.matrixAutoUpdate=false
    this.layers={terrain,buildings,landmarks,trees,bridges,objects}
    this.layers.buildings.add(this.horizon.root)
    this.layers.trees.add(this.horizon.trees)
    this.layers.landmarks.add(this.terminus.group,this.skyline.group,this.ring.group,this.halli.group,this.university.group,...this.square.map(s=>s.group))
    this.south=createSouth(this.layers.landmarks,this.ground,quality,mobile,paths.vanhahalli,parts.has('kamppi-d'))
    if(mobile&&expanded){
      const sites=jokeriCentres.map(({key,point:[x,z]})=>this.localModel(x,z,()=>{
        const model=createJokeriSites(true,key)
        if(key==='vare')fit.fitLandmark?.('vare',model.group)
        return model
      }))
      const group=new T.Group()
      group.add(...sites.map(s=>s.group))
      this.jokeri={group,update(ctx){for(const site of sites)site.current?.update(ctx)},
        dispose(){for(const site of sites)site.dispose();group.removeFromParent()}}
      const campus=this.localModel(-6580,-1850,()=>{
        const model=createAalto(true)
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
    if(this.east)this.layers.landmarks.add(this.east.group)
    if(this.eastTrack)this.layers.landmarks.add(this.eastTrack.group)
    if(this.eastLining)this.layers.landmarks.add(this.eastLining.group)
    const hStation=metro?.stations.find(isTapiolaH)
    if(hStation&&metro&&'helmakuja' in metro&&metro.helmakuja){
      const connected=parts.has('tapiola-h')&&fitsHApproach(metro)
      const deck=this.tapiola=helmakujaDeck(connected,()=>this.ground.tiles.has(hApproachCell))
      if(connected){
        const room=this.tapiolaRoom=createTapiola(hStation,fine?'high':'light',
          {platform:hStation.platform[0][1],hall:H_HALL_Y,westHalf:-9,terminal:1},true,true)
        room.group.name='Tapiola · signed Helmakuja vestibule, lift, hall and island'
        this.layers.landmarks.add(room.group)
      }
      this.ground.tapiola=deck
      this.layers.bridges.add(deck.group)
    }
    let kuloIsland:ReturnType<typeof kulosaariPavedIslandTerrain>
    if(paths.pasila){
      this.pasila=createPasilansilta(paths,weather,this.rata?.openPasila)
      if(!this.pasila)throw Error('Missing compiled Pasila deck')
      this.ground.pasila=this.pasila
      this.ground.rata=this.rata??undefined
      this.redi=this.ground.redi=createRedi(daylight,parts.has('kalasatama-street'),parts.has('kalasatama-lifts'),parts.has('kalasatama-lifts'),parts.has('redi-hall'),mobile)
      if(daylight){
        this.kalasatama=createKalasatama(fine?'high':'light',parts.has('kalasatama-street'),parts.has('redi-hall'))
        this.layers.landmarks.add(this.kalasatama.group)
        const island=metro?.stations.find(s=>s.id==='1000108')
        if(island){
          this.kulosaari=createKulosaari(island,fine?'high':'light',parts.has('kulosaari-a'))
          this.layers.landmarks.add(this.kulosaari.group)
          if(parts.has('kulosaari-a'))kuloIsland=kulosaariPavedIslandTerrain(island)
        }
      }
      const rows=paths.pasila.rows,open=this.rata?.openPasila
      const build=()=>createTripla(rows,'render',open)
      if(mobile){
        const site=this.localModel(-700,-3133,build)
        this.tripla={...site,update:night=>site.current?.update(night),
          blocks:(x,z,y=32)=>triplaBlocks(x,z,y,rows,open)}
      }else this.tripla=build()
      this.ground.tripla=this.tripla
      this.layers.bridges.add(this.pasila.group)
      if(this.rata)this.layers.bridges.add(this.rata.group)
      this.layers.landmarks.add(this.redi.group,this.tripla.group)
      addVallila(this.crossings.root,paths)
      addPassageLights(this.crossings.root,paths)
      addKanava(this.crossings.root,paths)
      addKansi(this.crossings.root,paths)
      this.metrosilta=createMetrosilta(this.crossings.root,paths.metrosilta,daylight,metro?.directions,parts.has('kulosaari-a'))
      if(this.ground.junatie){
        this.junatie=createJunatie(this.ground.junatie)
        this.crossings.root.add(this.junatie.group)
      }
    }
    const approach=this.eastTrack?.westFormation,prior=this.metrosilta?.terrainCut
    const hertsiFragment=this.east?.hertsiTerrainFragment,itisFragment=parts.has('itakeskus-ballast')&&!!atlas
    const railCut=this.rata?.terrainCut
    this.terrain=terrainKit(meta,horizon,weather,approach||stationCut||railCut?
      (x,z,size,tile)=>(prior?.(x,z,size)??'')+(approach?.cut(x,z,size)??'')+(stationCut?.(x,z,size,!!tile&&!!railCut)??'')+(railCut?.(x,z,size,tile)??''):prior,
      regional?(x,z,size)=>(approach?.cut(x,z,size)??'')+(stationCut?.(x,z,size)??'')+(railCut?.(x,z,size)??''):
        (approach?.cut()??'')+(stationCut?.()??'')+(railCut?.()??''),hertsiFragment||itisFragment||kuloIsland?
        (x,z,size)=>(fit.near?.(x,z,size)??'')+(hertsiFragment?.(x,z,size)??'')+
          (itisFragment?itisBallastTerrainFragment(x,z,size):'')+(kuloIsland?.fragment(x,z,size)??''):fit.near,
      ()=>this.mobile?0:this.ultra?3:this.quality,this.rata?.surveyGround)
    this.layers.terrain.add(this.terrain.distant)
    this.blades=createBlades(this.terrain.shared,paths.routes??{},this.terrain.opening)
    this.layers.terrain.add(this.blades.group)
    this.banks=createBanks(this.terrain.shared,paths.routes??{},(x,z,y)=>this.ground.levels.at(x,z,y)??this.ground.levels.secondary(x,z,y))
    this.eaves=createRoofs(this.terrain.shared)
    this.layers.terrain.add(this.banks.group)
    this.layers.buildings.add(this.eaves.group)
    if(this.piers)this.layers.bridges.add(this.piers.group)
    for(const g of [
      this.bridges.group,this.crossings.root,this.pasila?.group,this.rata?.group,this.piers?.group,
      this.terrain.distant,this.skyline.group,this.ring.group,this.halli.group,this.university.group,
      ...this.square.map(s=>s.group),this.hameentie.group,this.jokeri.group,this.aalto.group,
      this.neighbours.group,this.kalasatama?.group,this.kulosaari?.group,this.redi?.group,this.tripla?.group,
    ]){
      freezeStatic(g)
    }
    if(mobile){
      for(const group of [this.bridges.group,this.crossings.root,this.tripla?.group,this.redi?.group,
        this.skyline.group,this.jokeri.group,this.aalto.group,this.neighbours.group,
        this.ring.group,this.halli.group,...this.square.map(s=>s.group)]){
        group?.traverse((obj:T.Object3D)=>{if(obj instanceof T.Mesh)packSurface(obj.geometry)})
      }
    }
    this.mobile=false
    this.quality=quality
    this.reader=new TileReader()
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

  setMobile(enabled:boolean){
    if(enabled===this.mobile)return
    this.mobile=enabled
    // Draw the cutout cards after the cab, façades and nearby ground.
    this.layers.trees.traverse(obj=>{if(obj instanceof T.Mesh)obj.renderOrder=enabled?2:0})
  }

  private landmarks:((eye:Position,radius:number)=>void)[]=[]
  private localModel<M extends {group:T.Group;dispose():void}>(x:number,z:number,build:()=>M,range=Infinity){
    const group=new T.Group()
    let current:M|undefined
    const dispose=()=>{
      if(!current)return
      current.group.removeFromParent()
      current.dispose()
      current=undefined
    }
    this.landmarks.push((eye,coarse)=>{
      const d=Math.hypot(x-eye.x,z-eye.z),reach=Math.min(range,coarse+355)
      if(!current&&d<reach+64){
        current=build()
        group.add(current.group)
        freezeStatic(current.group)
        current.group.traverse(o=>{if(o instanceof T.Mesh)packSurface(o.geometry)})
      }else if(d>reach+SIZE)dispose()
    })
    return {group:Object.assign(group,{userData:{dispose}}),dispose,get current(){return current}}
  }
  /** A loading screen is up. */
  private preparing=false
  private lod(){return this.ultra?ULTRA_LOD:(this.mobile?MOBILE_LODS:LODS)[this.quality]}
  select(x:number,z:number,tx=0,tz=0,horizonBudget=Infinity){
    this.origin={x,z}
    this.generation++
    const {radius,high,mid,coarse}=this.lod()
    for(const visit of this.landmarks)visit(this.origin,coarse)
    const wanted:Selection[]=[]
    const ahead=93
    const ix=Math.floor(x/SIZE),kz=Math.floor(z/SIZE),n=Math.ceil((radius+ahead)/SIZE)+1
    for(let i=ix-n;i<=ix+n;i++)for(let k=kz-n;k<=kz+n;k++){
      const key=i+'_'+k
      if(!this.ground.keys.has(key))continue
      const distance=cellDistance(x,z,i,k)
      const look=cellDistance(x+tx*ahead,z+tz*ahead,i,k)
      const active=this.active.get(key)
      const d=Math.min(distance,look+43)
      const keep=active&&distance<radius+93
      if(d>radius&&!keep)continue
      const level=distance<high+(active?.level===0?36:0)?0:distance<mid+(active?.level===1?52:0)?1:2
      wanted.push({key,distance,level,score:d+Math.hypot((i+.5)*SIZE-x,(k+.5)*SIZE-z)*.08})
    }
    if(this.mobile){
      // A dense V3 cell holds 1.67 MiB of grids before meshes and textures.
      // Keep street detail ahead of the look-ahead and eviction margins.
      wanted.sort((a,b)=>Number(b.distance<mid)-Number(a.distance<mid)||a.score-b.score)
      wanted.splice([9,16,25][this.quality])
    }else wanted.sort((a,b)=>a.score-b.score)
    this.desired=new Map(wanted.map(r=>[r.key,r]))
    for(const [key,row] of this.active)if(!this.desired.has(key))this.evict(key,row)
    for(const [key] of this.loaded)if(!this.desired.has(key))this.loaded.delete(key)
    this.renderQueue=wanted.filter(r=>{
      const row=this.active.get(r.key)
      return row?.level!==r.level
    })
    this.loadQueue=wanted.filter(r=>!this.active.has(r.key)&&!this.loaded.has(r.key)&&!this.pending.has(r.key)&&!this.failed.has(r.key))
    this.pump()
    this.horizon.update(x,z,this.active,coarse,this.mobile,horizonBudget)
    this.terrain.cull(x,z,coarse)
    // Distant ground is made before it comes into reach. Prepare its shader too.
    this.hold?.ready(this.terrain.distant.children)
  }
  pump(){
    // A decoded tile keeps its slot until make() consumes it.
    const limit=(this.mobile?2:8)-this.loaded.size
    while(this.pending.size<limit&&this.loadQueue.length){
      const next=this.loadQueue.shift()
      if(!next)break
      const {key}=next
      const bytes=this.regional?undefined:this.fit.tileBytes?.(key)??eastAsset(this.eastAtlas,'tiles/'+key+'.rc')
      const task=(bytes?decodeEastAsset(bytes).then(hydrate):this.reader.read(key)).then(async raw=>{
        if(!this.desired.has(key))return
        const tile=fitEastTile(raw,this.regional??this.eastAtlas)
        const street=this.fit.fitTile?await this.fit.fitTile(tile):tile
        const terminal=this.rata?.fitTerminal?.(street)
        const fitted=terminal?await terminal:street
        const roofs=this.rata?.roofs
        if(roofs&&fitted.walls?.some(([id])=>roofs.has(id))){
          fitted.walls=fitted.walls.filter(([id])=>!roofs.has(id))
        }
        // Loading may take most of a frame. Play leaves the frame to the city.
        await this.rata?.prepareGround(fitted,()=>this.preparing?12:this.mobile?1.5:2,
          ()=>pause(this.preparing?0:16))
        if(this.desired.has(key))this.loaded.set(key,fitted)
      }).catch(e=>{
        if(this.desired.has(key))this.failed.add(key)
        console.error(key,e)
      }).finally(()=>{
        this.pending.delete(key)
        this.pump()
      })
      this.pending.set(key,task)
    }
  }
  /** The distant view of a new tile stays until the tile itself can be drawn. */
  private settle(){
    for(const [key,parts] of this.unready){
      const row=this.active.get(key)
      if(row&&this.hold&&!this.hold.ready(parts))continue
      if(row){
        this.terrain.mark(row.tile,true)
        this.horizon.hide(key)
      }
      this.unready.delete(key)
    }
  }
  evict(key:string,row:Active){
    this.unready.delete(key)
    for(const obj of [row.ainoa,row.house,row.field,row.props,...row.trees])remove(obj)
    this.terrain.mark(row.tile,false)
    this.ground.tiles.delete(key)
    this.active.delete(key)
    this.changed++
  }
  make(tile:Tile,level:Quality){
    const row=this.active.get(tile.key)
    const retained=row?.field.material
    const field=this.terrain.create(tile,level,retained)
    if(!retained)this.finishGround?.(field.material)
    let ainoa=row?.ainoa
    let hidden=this.suppressed
    if(!row&&this.tapiolaRoom&&tile.buildings.some(b=>squareShells.has(b.id)||ainoaPodiumIds.has(b.id)||ainoaTowers.has(b.id))){
      ainoa=new T.Group()
      const dispose=[squareFront(tile,ainoa),ainoaPodium(tile,ainoa),ainoaGarden(tile,ainoa),ainoaResidences(tile,ainoa)]
      ainoa.userData.dispose=()=>dispose.forEach(release=>release?.())
      this.layers.buildings.add(ainoa)
      freezeStatic(ainoa)
      hidden=new Set([...hidden,...squareShells,...ainoaPodiumIds])
    }
    const house=row?row.house:this.buildings.build(tile,hidden)
    if(house){
      if(!row){
        shareVertices(house.geometry)
        packSurface(house.geometry)
        this.layers.buildings.add(house)
        freezeStatic(house)
      }
      house.castShadow=level===0
      house.receiveShadow=level<2
    }
    const trees=row?.level===level?row.trees:this.grow(tile,level)
    const props=this.customTile?.(tile,level)
    if(props){
      this.layers.objects.add(props)
      freezeStatic(props)
    }
    if(row){
      row.field.removeFromParent()
      row.field.userData.dispose(!!retained)
      for(const obj of [row.props,...(trees===row.trees?[]:row.trees)])remove(obj)
    }
    const pits=this.rata?.pitFloor(tile)
    if(pits){
      const release=field.userData.dispose
      field.add(pits)
      field.userData.dispose=(keep?:boolean)=>{pits.geometry.dispose();release(keep)}
    }
    this.layers.terrain.add(field)
    freezeStatic(field)
    for(const obj of trees){
      if(!obj.parent){this.layers.trees.add(obj);freezeStatic(obj)}
    }
    this.active.set(tile.key,{tile,level,field,trees,house,props,ainoa})
    this.ground.tiles.set(tile.key,tile)
    const parts=[field,...house?[house]:[],...props?[props]:[],...trees]
    if(!row)this.unready.set(tile.key,parts)
    else this.hold?.ready(parts)
    this.settle()
    this.loaded.delete(tile.key)
    this.changed++
    this.budget.tiles++
  }
  grow(tile:Tile,level:Quality){
    // Use the same billboard at every resident LOD and in the horizon.
    // In near tiles, fade from it to detailed crowns continuously per tree.
    const source=this.parts.has('itakeskus-ballast')&&this.eastAtlas?
      itisBallastRenderPlants(tile):tile.plants
    const plants=this.rata?source.filter(this.rata.keepPlant):source
    const tall=plants.filter(item=>item[3]>=2.2)
    const blended=level===0&&this.lod().high>34
    const groups=tall.length?[this.flora.makeTile(tall,2,blended)]:[]
    if(blended&&tall.length)groups.push(this.flora.makeTile(tall,0,true))
    if(level<2){
      const small=plants.filter(item=>item[3]<2.2)
      if(small.length)groups.push(this.flora.makeTile(small,2,'small'))
    }
    if(this.mobile)for(const group of groups)for(const mesh of group.children)mesh.renderOrder=2
    return groups
  }
  process(timeBudget=this.mobile?.9:1.5){
    const start=performance.now()
    const previous=this.changed
    this.busy=false
    for(let i=0;i<this.renderQueue.length;){
      const {key,level}=this.renderQueue[i]
      const tile=this.loaded.get(key)||this.active.get(key)?.tile
      if(!tile){
        if(!this.failed.has(key)){i++;continue}
      }else{
        this.make(tile,level)
      }
      this.renderQueue.splice(i,1)
      if((tile&&(this.mobile||timeBudget<=1.5))||performance.now()-start>timeBudget)break
    }
    if(this.loadQueue.length)this.pump()
    if(this.changed!==previous){
      this.busy=true
      this.horizon.flush(this.mobile)
      this.budget.peak=Math.max(this.budget.peak,performance.now()-start)
    }else if(this.stepCount%(this.mobile?8:4)===0&&performance.now()-start<timeBudget){
      if(this.horizon.pump(Math.min(this.mobile?.4:.65,Math.max(.25,timeBudget-(performance.now()-start))),1))this.busy=true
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
    this.zoo=createZoo({ground})
    this.layers.landmarks.add(this.zoo.group)
    freezeStatic(this.zoo.group)
  }
  async prepare(p:Heading,progress:(value:number)=>void=()=>{},all=false,patience=6000){
    this.failed.clear()
    this.select(p.x,p.z,p.tx,p.tz)
    this.terminus.prepare(p)
    this.university.prepare(p)
    const important=[...this.desired.values()].filter(r=>all||r.distance<255)
    const generation=this.generation
    this.preparing=true
    try{for(;;){
      if(this.generation!==generation)return
      this.process(14)
      const complete=important.filter(v=>this.active.has(v.key)||this.failed.has(v.key)).length
      progress(complete/Math.max(1,important.length))
      if(complete===important.length)break
      await pause()
    }}finally{this.preparing=false}
    await this.rata?.prepareTracks(p,pause)
    if(this.generation!==generation)return
    await this.horizon.ready(patience)
    if(this.generation!==generation)return
    // Pre-warm nearby horizon cells during load so initial gameplay frames stay smooth.
    this.horizon.pump(18,this.mobile?12:24)
    this.horizon.flush(this.mobile)
    if(this.failed.size)throw Error('Missing city tiles '+[...this.failed].join(', '))
  }
  /** Metres of ground above a point, or none where the ground has not loaded. */
  cover({x,y,z}:T.Vector3){
    const tile=this.active.get(cellKey(x,z))?.tile
    return tile?localSurface(tile,x,z).y-y:-Infinity
  }
  /** Whether the eye is under the ground. Unknown ground counts, so nothing goes missing. */
  buried({x,y,z}:T.Vector3){
    const tile=this.active.get(cellKey(x,z))?.tile
    return !tile||y<localSurface(tile,x,z).y
  }
  update(camera:T.Camera,forward:T.Vector3,ctx:Frame,skipProcess=false){
    const p=camera.position
    this.east?.updateStreet(p,ctx.time)
    this.eastTrack?.update(p)
    this.eastLining?.update(p)
    if(this.unready.size)this.settle()
    let selected=false
    if(this.force||Math.hypot(this.origin.x-p.x,this.origin.z-p.z)>34){
      selected=!this.force
      this.select(p.x,p.z,forward.x,forward.z,this.force?Infinity:1.5)
      this.force=false
    }
    // Avoid stacking a skyline rebuild, a street mesh and a reflection
    // on the same frame at the 34 m streaming boundary.
    if(selected)this.busy=true
    else if(!skipProcess)this.process()
    this.weather.land.update(p,this.active,this.changed,this.active.has(cellKey(p.x,p.z))&&this.buried(p))
    this.tapiolaRoom?.updateStreet(p,ctx.time,this.ground.tiles)
    this.flora.eye(p.x,p.z,Math.max(1,this.lod().high-34),Math.min(135,this.lod().mid-34))
    this.flora.update(ctx)
    this.bridges.update(ctx)
    this.crossings.update(p)
    this.junatie?.update(p)
    this.metrosilta?.update(p)
    this.skyline.update(ctx)
    this.south.update(ctx,camera)
    this.jokeri.update(ctx)
    const lmRange=this.mobile||this.quality===0?820:1250
    const lmRange2=lmRange*lmRange
    this.terminus.group.visible=(p.x+40)**2+(p.z+100)**2<lmRange2
    this.ring.group.visible=(p.x-510)**2+(p.z+1100)**2<lmRange2
    this.halli.group.visible=(p.x-500)**2+(p.z+960)**2<lmRange2
    for(const sq of this.square)sq.group.visible=(p.x-80)**2+(p.z-120)**2<lmRange2
    this.aalto.update(ctx)
    this.iceHall?.current?.update(ctx.night)
    this.neighbours.update(ctx,p)
    this.hameentie.update(ctx,p)
    this.piers?.update(ctx)
    const fromSquare=Math.hypot(p.x+100,p.z+116)
    for(let i=0;i<this.square.length;i++){
      const model=this.square[i]
      model.group.visible=fromSquare<(i?820:2400)
      if(model.group.visible)model.update(ctx)
    }
    this.university.update(ctx,p)
    this.ring.group.visible=Math.hypot(p.x-236,p.z+1166)<2200
    if(this.ring.group.visible)this.ring.update(ctx)
    this.halli.group.visible=Math.hypot(p.x-289,p.z+1110)<1600
    if(this.halli.group.visible)this.halli.update(ctx)
    this.terrain.shared.rcHigh.value=this.mobile?this.rich:this.quality===2
    this.flora.depth.value=this.mobile&&this.rich?1:0
    this.terrain.shared.autumn.value=ctx.season==='autumn'?1:0
    this.blades.update(camera,this.active,this.ultra,ctx.season)
    const snowy=ctx.season==='winter',simple=this.mobile||this.quality===0
    this.banks.update(camera.position,this.active,snowy,simple)
    this.eaves.update(camera.position,this.active,snowy,simple)
    if(this.zoo){
      this.zoo.group.visible=Math.hypot(p.x-2043,p.z+772)<900
      if(this.zoo.group.visible)this.zoo.update(ctx)
    }
    this.terminus.update(ctx,p)
    if(this.pasila){
      const distance=(p.x+700)**2+(p.z+3133)**2
      this.pasila.group.visible=distance<1620**2
      if(this.pasila.group.visible)this.pasila.update(ctx.night)
      this.rata?.update(ctx,p,this.buried(p))
      if(this.tripla){
        this.tripla.group.visible=distance<3900**2
        if(this.tripla.group.visible)this.tripla.update(ctx.night)
      }
      this.redi?.update(ctx,camera)
    }
    this.horizon.syncModels(this)
    this.stepCount++
  }
}
