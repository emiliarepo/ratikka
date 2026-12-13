async () => {
  const {routes, city, table, track, fleet, T} = r
  const {Session} = await import('./core/session.js')
  const keys=['12-0','12-1']
  const cells=new Set()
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
  window.emit=async key=>{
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
              const delta=o.position.clone().applyQuaternion(o.parent.getWorldQuaternion(new T.Quaternion()))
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
      for(const mesh of info.meshes) mesh.matrix[14]-=car.sections[mesh.part].group.position.z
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
    const data=await pack([row.field,row.house,row.props,...row.trees],true)
    city.evict(key,row)
    return data
  }
  return {cells:[...cells],bounds:city.meta.bounds}
}
