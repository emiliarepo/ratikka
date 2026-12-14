interface MatkaPolyline {points: [number,number,number][]}
interface MatkaTile {key: string; x: number; z: number}
interface MatkaGround {keys: ReadonlySet<string>; tiles: Map<string,MatkaTile>}
interface MatkaTileScene {field: ExportNode; house: ExportNode; props: ExportNode; trees: ExportNode[]}
interface MatkaDoorVector {
  x: number; z: number
  clone(): MatkaDoorVector
  applyQuaternion(quaternion: object): MatkaDoorVector
}
interface MatkaCarNode extends ExportNode {
  position: MatkaDoorVector & {set(x: number, y: number, z: number): void}
  parent: MatkaCarNode|null
  traverse(visit: (obj: MatkaCarNode) => void): void
  getWorldQuaternion(quaternion: object): object
}
interface MatkaJourney {
  number: number; clock: number; finished: boolean
  ride: {uid: string}
  train: {s: number; speed: number; doors: number; doorSide: number}
  route: {sections(s: number, lengths: number[]): {x: number; y: number; z: number; yaw: number; pitch: number}[];
    stops: {s: number}[]}
  start(options: {mode: 'ride'; key: string; time: number}): void
  advance(dt: number): void
}
interface NativeProbeThree {Quaternion: new () => object}
interface NativeRenderProbe {
  routes: Record<string,MatkaPolyline>
  table: unknown
  track: {
    furniture: {p: object; fixture: {group: {visible: boolean}}}[];
    blocks: {mesh: {visible: boolean}}[];
    railLayer: ExportNode; wireLayer: ExportNode; stops: ExportNode;
    update(observer: {position: object}, state: {clock: number; night: number}): void
  }
  city: {
    ground: MatkaGround; meta: {bounds: number[]}; origin: {x: number; z: number};
    horizon: {byKey: Map<string,{building?: ExportNode; canopy?: ExportNode}>; root: ExportNode; trees: ExportNode};
    reader: {read(key: string): Promise<MatkaTile>};
    layers: {landmarks: ExportNode; bridges: ExportNode}; terrain: {distant: ExportNode};
    active: Map<string,MatkaTileScene>;
    loadMonuments(): Promise<unknown>; ensureZoo(): void;
    make(tile: MatkaTile, quality: number): void;
    evict(key: string, scene: MatkaTileScene): void
  }
}
interface NativeProbeFleet {
  group: ExportNode
  setRoute(key: string, number: number): void
  player: {group: ExportNode; sections: {group: MatkaCarNode; length: number}[];
    update(args?: {doors: number; doorSide: number}): void}
}
declare function pack(roots: ExportNode[], cell?: boolean): Promise<{meshes: ExportEntry[]}>

async () => {
  const {routes, city, table, track, fleet, T} = r
  // This import is relative to the benchmark page, not the source file.
  const sessionURL = './core/session.js'
  const {Session}: {Session: new (routeMap: typeof routes, table: unknown, ground: MatkaGround) => MatkaJourney} = await import(sessionURL)
  const keys=['12-0','12-1']
  const cells=new Set<string>()
  const hz=20
  for(const key of keys){
    for(const [x,,z] of routes[key].points){
      const i=Math.floor(x/192), k=Math.floor(z/192)
      for(let a=i-2;a<=i+2;a++)for(let b=k-2;b<=k+2;b++){
        if(city.ground.keys.has(a+'_'+b))cells.add(a+'_'+b)
      }
    }
  }
  await city.loadMonuments()
  for (const {p} of track.furniture) track.update({position:p},{clock:55750,night:0})
  for (const {fixture} of track.furniture) fixture.group.visible=true
  for (const {mesh} of track.blocks) mesh.visible=true
  for (const [key,row] of city.horizon.byKey) {
    for(const obj of [row.building,row.canopy])if(obj)obj.userData.cell=key
  }
  Object.assign(window,{emit:async (key: string)=>{
    if(keys.includes(key)){
      const journey=new Session(routes,table,city.ground)
      journey.start({mode:'ride',key,time:55750})
      fleet.setRoute(key,journey.number)
      const car=fleet.player
      const lengths=car.sections.map(s=>s.length)
      // Record each door's travel in section coordinates, including reversed end cars.
      for (const side of [-1,1]){
        car.update({doors:1,doorSide:side})
        car.sections.forEach(({group},i)=>{
          group.userData.part=i
          group.traverse(o=>{
            if(o.name===(side===1?'right-leaf':'left-leaf')){
              const delta=o.position.clone().applyQuaternion(o.parent!.getWorldQuaternion(new T.Quaternion()))
              o.userData.door=[side,delta.x,delta.z]
            }
          })
        })
      }
      car.update()
      for(const {group} of car.sections)group.position.set(0,0,0)
      // Keep bellows in the straight configuration for skinning.
      let z=-17
      for(const {group,length} of car.sections){group.position.z=z+length/2;z+=length}
      car.update()
      const info=await pack([car.group])
      for(const mesh of info.meshes) mesh.matrix[14]-=car.sections[mesh.part!].group.position.z
      const samples=[]
      const start=journey.clock
      for(let i=0;i<3600*hz;i++){
        const {s,speed,doors,doorSide}=journey.train
        samples.push([s,speed,doors,doorSide,...journey.route.sections(s,lengths)
          .flatMap(({x,y,z,yaw,pitch})=>[x,y,z,yaw,pitch])].map(v=>Math.round(v*1e6)/1e6))
        if(journey.finished)break
        journey.advance(1/hz)
      }
      if(!journey.finished)throw Error('Incomplete recording')
      return {...info,samples,hz,start,lengths,run:journey.ride.uid,stops:journey.route.stops.map(s=>s.s)}
    }
    if(key==='base'){
      const zoo=await city.reader.read('10_-5')
      city.ground.tiles.set(zoo.key,zoo)
      city.origin={x:2043,z:-772}
      city.ensureZoo()
      return pack([track.railLayer,track.wireLayer,track.stops,city.layers.landmarks,
        city.layers.bridges,city.terrain.distant])
    }
    if(key==='horizon')return pack([city.horizon.root,city.horizon.trees])
    const tile=await city.reader.read(key)
    city.origin={x:tile.x+96,z:tile.z+96}
    city.make(tile,0)
    const row=city.active.get(key)
    const data=await pack([row!.field,row!.house,row!.props,...row!.trees],true)
    city.evict(key,row!)
    return data
  }})
  return {cells:[...cells],bounds:city.meta.bounds}
}
