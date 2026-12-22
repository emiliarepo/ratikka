import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Box3,Matrix4,Mesh,Ray,Triangle,Vector3,type Group,type Plane} from 'three'
import {Ground} from '../web/town/ground/spatial.js'
import {alignment} from '../web/stations/tunnel/alignment.js'
import {createBores} from '../web/stations/tunnel/index.js'
import {m300CarCentres,m300CarFrame,M300_LENGTH,M300_WIDTH} from '../web/vehicles/m300/geometry.js'
import {m300CabLayout} from '../web/vehicles/m300/cab-layout.js'
import {eastCars,eastWorld} from '../web/stations/metro/matinkyla/east.js'
import {matinkylaRoom as matinkyla} from '../web/stations/metro/matinkyla/room.js'
import {soukkaRoom} from '../web/stations/metro/soukka/access.js'
import {finnooWestRoom} from '../web/stations/metro/finnoo/west.js'
import {niittykumpuRoute} from '../web/stations/metro/niittykumpu/access.js'
import {westHall as niittykumpu} from '../web/stations/metro/niittykumpu/room.js'
import {metroService} from '../web/travel/metro/service.js'
import {exactCompiledIsland} from '../web/stations/parts/platforms/index.js'
import {westHall as urheilupuisto} from '../web/stations/metro/urheilupuisto/index.js'
import {westernTracks} from '../web/scene/west-extension.js'
import {platformModels} from './fixtures/metro-geometry.mjs'
import {archivedTrunk} from './fixtures/metro-trunk.mjs'

const file=process.env.METRO_WEST_FILE,city=process.env.MATINKYLA_CITY
type Face={triangle:Triangle,source:string,cuts:Plane[][]}

// Bin by the whole triangle, including long walls with both ends outside the cab.
function surroundings(){
  const cells=new Map<string,Face[]>()
  const cell=(x:number)=>Math.floor(x/5)
  function add(group:Group,source:string,cuts:Plane[][]=[]){
    group.updateMatrixWorld()
    group.traverseVisible(mesh=>{
      if(!(mesh instanceof Mesh))return
      const position=mesh.geometry.getAttribute('position'),index=mesh.geometry.getIndex()
      const vertex=(i:number)=>new Vector3().fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld)
      for(let i=0;i<(index?.count??position.count);i+=3){
        const triangle=new Triangle(vertex(i),vertex(i+1),vertex(i+2))
        const {min,max}=new Box3().setFromPoints([triangle.a,triangle.b,triangle.c])
        const face={triangle,source,cuts}
        for(let x=cell(min.x);x<=cell(max.x);x++)for(let z=cell(min.z);z<=cell(max.z);z++){
          const key=x+','+z
          const list=cells.get(key)??[]
          list.push(face)
          cells.set(key,list)
        }
      }
    })
  }
  function near(p:Vector3,r=0){
    const faces=new Set<Face>()
    for(let x=cell(p.x-r);x<=cell(p.x+r);x++)for(let z=cell(p.z-r);z<=cell(p.z+r);z++){
      for(const face of cells.get(x+','+z)??[])faces.add(face)
    }
    return faces
  }
  function intersects(ray:Ray,range:number,source?:string){
    const hit=new Vector3()
    for(const face of near(ray.origin,range*Math.hypot(ray.direction.x,ray.direction.z))){
      if(source&&face.source!==source)continue
      const {a,b,c}=face.triangle
      if(!ray.intersectTriangle(a,b,c,false,hit)||hit.distanceTo(ray.origin)>range)continue
      // Mirror the fragment discard used for the island's multiple shaft openings.
      if(!face.cuts.some(section=>section.every(p=>p.distanceToPoint(hit)<0)))return true
    }
    return false
  }
  return {add,near,intersects}
}

test('expanded M1 cab clears both approaches and stays under cover',{skip:!file||!city},async t=>{
  const trunk=await archivedTrunk()
  const outer=process.env.METRO_KIVEN_FILE||process.env.METRO_KIVENLAHTI_FILE
  const bytes=(path:string)=>Uint8Array.from(readFileSync(path)).buffer
  const data={...trunk,...await westernTracks(trunk,bytes(file!),outer?bytes(outer):undefined)}
  const paths=JSON.parse(gunzipSync(readFileSync(city+'/paths.rc')).toString())
  const ground=new Ground(JSON.parse(readFileSync(city+'/city.json','utf8')),paths)
  const {stations,directions}=data
  const rooms=[urheilupuisto(ground,'high'),niittykumpu(stations,'high',ground),matinkyla(stations,'high'),
    ...outer?[finnooWestRoom(stations,'high'),soukkaRoom(stations,'high')]:[]]
  const openings=new Map(rooms.map(room=>[room.station,'openings' in room?room.openings:[]]))
  const islands=platformModels(stations.filter(s=>openings.has(s.id)),'high',false,stations,openings)
  const bores=createBores({directions,stations,tapiolaPocket:data.tapiolaPocket},'high')
  t.after(()=>{for(const model of [...rooms,islands,bores])model.dispose()})
  const service=metroService(data)
  for(const room of rooms){
    const station=stations.find(s=>s.id===room.station)!
    const island=exactCompiledIsland(islands,station)
    assert.ok(island)
    const scene=surroundings()
    const east=service.routes[0]
    const eye=east.pose(east.stops.find(s=>s.station===station.id)!.s)
    bores.update(eye)
    room.update(eye,0)
    scene.add(bores.group,'bore')
    scene.add(island,'island',openings.get(station.id))
    scene.add(room.group,'access')
    assert.ok(room.group.visible)
    if(room.station==='2000106')await t.test('Matinkylä east screen opens only on the mapped island',()=>{
      const closed=platformModels([station],'high',false,stations)
      try{
        const screen=surroundings()
        screen.add(exactCompiledIsland(closed,station)!,'island')
        for(const v of [-3.6,-1.3,1.2,3]){
          const origin=new Vector3(...eastWorld([0,-18.4,v]))
          const ray=new Ray(origin,new Vector3(...eastWorld([4,-18.4,v])).sub(origin).normalize())
          assert.ok(screen.intersects(ray,4,'island'),String(v))
          assert.ok(!scene.intersects(ray,4,'island'),String(v))
        }
      }finally{closed.dispose()}
    })
    if(room.station==='2000106')await t.test('Matinkylä north bore clears both east lift approaches',()=>{
      const ray=new Ray(new Vector3(),new Vector3(0,1,0))
      for(const car of eastCars.slice(0,2))for(let u=3;u<car.u;u+=.25)for(const offset of [-.85,0,.85]){
        ray.origin.set(...eastWorld([u,car.low+.1,car.v+offset]))
        assert.ok(!scene.intersects(ray,1.9,'bore'),JSON.stringify({u,v:car.v+offset}))
      }
    })
    if(room.station==='2000105')await t.test('Niittykumpu island leaves the escalator approach open at the turn',()=>{
      const path=niittykumpuRoute('A')
      const ray=new Ray(new Vector3(),new Vector3(0,1,0))
      for(const offset of [-.9,0,.9])for(let d=0;d<path.length;d+=.1){
        const {x,y,z}=path.sample(d,offset)
        ray.origin.set(x,y+.15,z)
        assert.ok(!scene.intersects(ray,1.9,'island'),JSON.stringify({d,offset,x,y,z}))
      }
    })
    for(const route of service.routes)await t.test(station.fi+' track '+route.id,()=>{
      const stop=route.stops.find(s=>s.station===station.id)!
      const track=alignment(directions[route.id],stations)
      const {entry,exit}=track.halls.find(h=>h.station===station.id)!
      const mid=new Vector3(),forward=new Vector3(),right=new Vector3(),up=new Vector3()
      const frame=new Matrix4(),inverse=new Matrix4(),local=new Triangle()
      const half=M300_WIDTH/2,centre=m300CarCentres[3]
      const {cabY,cabZ,partitionZ}=m300CabLayout
      // Sweep the M300 clearance envelope from the partition to the nose.
      const cab=new Box3(new Vector3(-half,.23,centre-M300_LENGTH/2-cabZ),new Vector3(half,3.7,partitionZ-cabZ))
      const ray=new Ray(new Vector3(),new Vector3(0,1,0))
      const issues=new Map<string,number[]>()
      function record(key:string,d:number){
        const list=issues.get(key)??[]
        list.push(d)
        issues.set(key,list)
      }
      for(let d=-105;d<=105;d+=.25){
        m300CarFrame(route,stop.s+d-centre+cabZ,centre,mid,forward,right,up)
        mid.addScaledVector(forward,-cabZ)
        frame.makeBasis(right,up,forward.negate()).setPosition(mid)
        inverse.copy(frame).invert()
        for(const {triangle,source} of scene.near(mid,2.5)){
          local.copy(triangle)
          for(const v of [local.a,local.b,local.c])v.applyMatrix4(inverse)
          if(cab.intersectsTriangle(local)){
            record(source+' collision',d)
            break
          }
        }
        // A passage can pierce the lining without reaching the cab. Check both
        // walls from the rail centre, including the skew transition at the portal.
        const s=stop.s+d
        if(s<entry.s||s>exit.s){
          const {x,y,z,tx,tz}=track.railPose(s)
          ray.origin.set(x,y,z)
          const access=[...scene.near(ray.origin,3)].filter(face=>face.source==='access')
          const hit=new Vector3()
          for(const side of [-1,1])for(const height of [1.5,2.4]){
            ray.origin.set(x,y+height,z)
            ray.direction.set(-tz*side,0,tx*side)
            for(const {triangle:{a,b,c}} of access){
              if(!ray.intersectTriangle(a,b,c,false,hit))continue
              const range=hit.distanceTo(ray.origin)
              if(range<=3&&!scene.intersects(ray,range,'bore')){
                record('access through lining '+side+' at '+height,d)
                break
              }
            }
          }
        }
        for(const side of [-1.5,0,1.5]){
          ray.origin.set(side,cabY,0).applyMatrix4(frame)
          ray.direction.set(0,1,0)
          if(!scene.intersects(ray,10))record('roof gap '+side,d)
          if(Math.min(Math.abs(stop.s+d-entry.s),Math.abs(stop.s+d-exit.s))<10){
            for(const sign of [-1,1]){
              ray.direction.set(0,1,sign).transformDirection(frame)
              if(!scene.intersects(ray,10))record('portal gap '+side+' view '+sign,d)
            }
          }
        }
      }
      assert.deepEqual([...issues].map(([issue,ds])=>({issue,count:ds.length,firstMetresFromStop:ds[0],lastMetresFromStop:ds.at(-1)})),[])
    })
  }
})
