import assert from 'node:assert/strict'
import {checkHallRoutes} from './metro-branch-cases.mjs'
import {test} from 'node:test'
import {Group,Raycaster,Texture,Vector3} from 'three'
import {accessPoints} from '../web/metro/entrances/index.js'
import {createStations} from '../web/metro/stations/index.js'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'
import {asematunneli} from '../web/metro/central/arcade.js'
import {centralPlatform} from '../web/metro/central/platform.js'
import {compassFrame} from '../web/metro/central/kompassi.js'
import {centralHall} from '../web/metro/central/hall.js'
import {PassageWalk} from '../web/metro/passage/walk.js'
import {passage} from '../web/metro/passage/layout.js'
import {Batch,stationFrame,type Point,type Station} from '../web/metro/stations/frame.js'

// The six public entrances and existing berths in docs/metro-sources.md.
// Keep coverage available to CI without an archived city.
const kamppi:Station={
  id:'1000102',fi:'Kamppi',sv:'Kampen',
  platform:[[-817.7186,-15,141.4597],[-718.3872,-15,74.1301],[-737.1104,-15,46.2804],[-836.5954,-15,113.3828]],
  entrances:[
    {id:'n14258325022',label:'A',x:-890,z:140,y:16.38,landing:[-826.006,-15,113.847]},
    {id:'n256267084',label:'D',x:-658,z:32,y:10.16,landing:[-746.323,-15,57.921]},
  ],
}
const railway:Station={
  id:'1000103',fi:'Rautatientori',sv:'Järnvägstorget',
  platform:[[-391.8002,-22,-41.3521],[-267.9284,-22,-46.9889],[-268.7324,-22,-73.3304],[-392.6203,-22,-68.0605]],
  entrances:[
    {id:'n189437356',label:'A',x:-317,z:-93,y:4.14,landing:[-342.898,-22,-58.118]},
    {id:'n1369465775',label:'B',x:-305,z:42,y:4.25,landing:[-342.942,-22,-59.21]},
  ],
}
const university:Station={
  id:'1000104',fi:'Helsingin yliopisto',sv:'H:fors universitet',
  platform:[[139.5761,-22,-237.0139],[206.4835,-22,-369.0268],[171.6629,-22,-385.9954],[97.4807,-22,-257.929]],
  entrances:[
    {id:'n4435014124',label:'A',x:87,z:-160,y:6.28,landing:[113.841,-22,-254.267]},
    {id:'n2246154380',label:'B',x:73,z:-254,y:6.01,landing:[113.841,-22,-254.267]},
  ],
}
const routes=(s:Station)=>accessPoints([s]).map(p=>passage(s,p,0))

test('Kompassitaso and the University ticket hall converge; Kamppi entrances descend at opposite ends',()=>{
  for(const station of [railway,university,kamppi]){
    const [a,b]=routes(station)
    for(const delta of [-5,0,9,23]){
      const p=a.sample(a.flights.at(-1)!.s+delta),q=b.sample(b.flights.at(-1)!.s+delta)
      const gap=Math.hypot(p.x-q.x,p.z-q.z,p.y-q.y)
      if(station===kamppi)assert.ok(gap>70)
      else assert.ok(gap<.001,station.fi+' main bank is split by '+gap+'m')
    }
  }
})

test('Asema-aukio has an open street view through the actual walk-in leaves',()=>{
  const [route]=routes(railway)
  const group=new Group(),identity=(p:Point)=>p
  const body=new Batch(identity),floor=new Batch(identity)
  asematunneli(route,body,floor,0,route.flights[0].s,false)
  const destroy=body.finish(group),untile=floor.finish(group)
  group.updateMatrixWorld(true)
  for(const sign of [-1,1]){
    const ray=new Raycaster(new Vector3(),new Vector3(sign,0,0),0,3.8)
    for(const d of [-1.34,0,1.34])for(const y of [.35,1.65,2.24]){
      ray.ray.origin.set(sign>0?-2:1.8,y,d)
      assert.equal(ray.intersectObject(group).length,0,'opaque portal at '+[d,y])
    }
    // A missing model must not satisfy the open-door test.
    ray.ray.origin.set(sign>0?-2:1.8,2.68,0)
    assert.ok(ray.intersectObject(group).length,'missing pavilion header')
  }
  destroy();untile()
})

test('both Asematunneli approaches reach opposite side flights in the same Kompassitaso',()=>{
  const [a,b]=routes(railway)
  assert.equal(a.label,'A')
  assert.equal(b.label,'B')
  const e=a.hall!.end
  const toWorld=compassFrame(a.sample(e),e)
  for(const [route,k] of [[a,1],[b,-1]] as const){
    const flight=route.flights[1]
    assert.equal(flight.run,7.5)
    for(const d of [0,flight.run]){
      const [x,y,z]=toWorld([e-1.6-d,d?0:3.4,k*10.45])
      const p=route.sample(flight.s+d)
      assert.ok(Math.hypot(p.x-x,p.y-y,p.z-z)<.001)
    }
  }
})

test('facing the exits from the University metro bank, A continues ahead and B diverges right',()=>{
  const [a,b]=routes(university)
  const p=a.sample(a.hall!.start)
  function local(route:typeof a,distance:number){
    const q=route.sample(route.hall!.start-distance)
    return (q.x-p.x)*Math.cos(p.bearing)+(q.z-p.z)*Math.sin(p.bearing)
  }
  assert.ok(Math.abs(local(a,9))<.002)
  assert.ok(local(b,9)<-2.1)
})

test('University boarding strips connect at the landing, not through the spine or around the far tip',()=>{
  const frame=stationFrame(university),b=new Batch(frame.world)
  const landings=university.entrances.map(e=>frame.local(e.landing))
  const colliders:{x:number;z:number;radius:number}[]=[]
  const noop=()=>{}
  centralPlatform({station:university,frame,landings,solid:b,
    block:(x,z,radius)=>colliders.push({x,z,radius}),bench:noop,sign:noop,diagram:0,high:true})
  const group=new Group(),dispose=b.finish(group)
  group.updateMatrixWorld(true)
  function blocked(x:number,z:number){
    return colliders.some(o=>Math.hypot(o.x-x,o.z-z)<o.radius+.25)
  }
  const swept=(x:number)=>{
    for(let d=-frame.half(x)+1;d<frame.half(x)-.8;d+=.14)if(blocked(x,d))return false
    return true
  }
  for(const x of [6.1,10,14])assert.ok(swept(x),'no crossing at '+x)
  for(let x=16.95;x<=frame.length-.55;x+=.19)assert.ok(blocked(x,0),'unblocked division at '+x)
  for(const x of [17,34,40.05,52,68,74.95,85,96,109.85,120,136,144,frame.length-.62]){
    assert.ok(blocked(x,0),'phantom passage behind glazing at '+x)
    const world=frame.world([x,1.66,frame.half(x)-2])
    const target=frame.world([x,1.66,0])
    const ray=new Raycaster(new Vector3(...world),new Vector3(...target).sub(new Vector3(...world)).normalize())
    assert.ok(ray.intersectObject(group).length,'missing rendered wall at '+x)
  }
  for(let x=6.1;x<frame.length-.55;x+=.26)for(const side of [-1,1])
    assert.ok(!blocked(x,side*(frame.half(x)-2.5)),'obstructed through boarding aisle at '+x)
  dispose()
})

test('the Vilhonkatu approach descends continuously without carrying a stationary player',()=>{
  const [,b]=routes(university)
  const [a,e]=[b.breaks[2],b.breaks[3]]
  assert.ok(e-a>40)
  assert.ok(b.sample(a).y-b.sample(e).y>5)
  for(let s=a+.1;s<e;s+=.2){
    assert.equal(b.sample(s).carry,0)
    assert.ok(b.sample(s).slope<0)
    assert.ok(b.sample(s).y<b.sample(s-.05).y)
  }
})

test('turning round on the deck must not select the other Rautatientori exit',()=>{
  for(const r of routes(railway)){
    const p=r.sample(r.length)
    const x=p.x+1.2*Math.sin(p.bearing),z=p.z-1.2*Math.cos(p.bearing)
    const dist=({landing:[u,,v]}:Station['entrances'][number])=>Math.hypot(x-u,z-v)
    const closest=railway.entrances.slice().sort((a,b)=>dist(a)-dist(b))[0]
    assert.equal(r.label,closest.label)
  }
})

for(const station of [kamppi,railway,university]){
  for(const route of routes(station))test(station.fi+' '+route.label+' has a walkable level hall leading straight onto its bank',()=>{
    const {flights,hall,sample}=route
    assert.ok(hall)
    assert.equal(hall.activeExit,route.label)
    assert.equal(flights.length,station===railway?3:station===university&&route.label==='A'?2:1)
    assert.equal(hall.hasCompass,station===railway)
    assert.equal(flights.at(-1)!.s,hall.end)
    assert.ok(hall.obstacles.every(o=>Math.abs(o.offset)-o.halfOffset>1.65))
    const world=hall.hasCompass?compassFrame(sample(hall.end),hall.end):([s,h,d]:Point):Point=>{
      const p=sample(s,d)
      return [p.x,p.y+h,p.z]
    }
    const group=new Group(),t=new Texture()
    const buffers={plain:new Batch(world),tiles:new Batch(world,t),lining:new Batch(world,t),
      studs:new Batch(world,t),hallSigns:new Batch(world,t)}
    centralHall(hall,buffers,true)
    const dispose=Object.values(buffers).map(b=>b.finish(group))
    group.updateMatrixWorld(true)
    const down=new Raycaster(new Vector3(),new Vector3(0,-1,0))
    const p=sample(hall.start)
    for(const d of [-1.34,0,1.34]){
      if(hall.hasCompass){
        // The turning area is shared geometry, not a second ribbon floor.
        for(let s=flights[1].s+flights[1].run+.24;s<hall.start;s+=.37){
          const {x,y,z}=sample(s,d)
          down.ray.origin.set(x,y+hall.ceiling+.2,z)
          const heights=down.intersectObject(group).map(hit=>hit.point.y-y)
          assert.ok(heights.some(h=>Math.abs(h)<.03)&&heights.every(h=>h<.03||h>2.33),
            'obstructed lower turn at '+[s,d,heights])
        }
      }
      for(let s=hall.start+.2;s<hall.end;s+=.97){
        const {x,y,z,bearing,carry}=sample(s,d)
        assert.equal(carry,0)
        assert.equal(y,p.y)
        assert.equal(bearing,p.bearing)
        down.ray.origin.set(x,y+hall.ceiling+.2,z)
        const hits=down.intersectObject(group).map(hit=>hit.point.y-y)
        assert.ok(hits.some(h=>Math.abs(h)<.03))
        assert.ok(hits.some(h=>h>2.33)&&hits.every(h=>h<.03||h>2.33))
      }
      const a=sample(hall.start-.12,d)
      const ray=new Raycaster(new Vector3(a.x,a.y+1.66,a.z),new Vector3(Math.sin(a.bearing),0,-Math.cos(a.bearing)),0,hall.end-hall.start+.24)
      assert.equal(ray.intersectObject(group).length,0,'obstructed through lane at '+d)
    }
    dispose.forEach(f=>f())
    t.dispose()
  })
}

test('only the shared University hall supports switching A ↔ B, not Kamppi or Kompassi',()=>{
  checkHallRoutes(routes(university))
  for(const station of [kamppi,railway])for(const path of routes(station)){
    assert.ok(path.hall)
    const walk=new PassageWalk(path,path.entrance,true,{...path.sample(0),pitch:0})
    walk.s=(path.hall.start+path.hall.end)/2
    assert.equal(walk.atExitChoice,false)
  }
})

test('solid city centre cores leave the boarding aisles and the crossing at each bank clear',()=>{
  for(const station of [railway,kamppi]){
    const frame=stationFrame(station),b=new Batch(frame.world)
    const blocks:((x:number,z:number)=>boolean)[]=[]
    centralPlatform({station,frame,landings:station.entrances.map(e=>frame.local(e.landing)),solid:b,
      block:(x,z,r)=>blocks.push((u,v)=>Math.hypot(u-x,v-z)<r+.25),bench(){},sign(){},diagram:5,high:false,mappedBank:true})
    const clear=(x:number,z:number)=>!blocks.some(block=>block(x,z))
    for(const x of station===railway?[12,28,58,102,112]:[24,38,64,90])assert.equal(clear(x,0),false,station.fi+' '+x)
    for(const x of station===railway?[42,46,95]:[14,50,80,103]){
      for(let d=-frame.half(x)+1;d<frame.half(x)-1;d+=.14)assert.ok(clear(x,d),station.fi+' '+[x,d])
    }
    for(let x=1;x<frame.length-1;x+=.24)for(const k of [-1,1])assert.ok(clear(x,k*(frame.half(x)-2.5)))
  }
})

test('a street tram leaves deep platforms unbuilt and a walker gets them one frame at a time',()=>withStationCanvas(()=>{
  const line=[kamppi,railway],halls=createStations(line,'light',false,line,new Map(),false,undefined,false,undefined,true)
  const built=()=>halls.group.children.filter(o=>o.children.length).map(o=>o.name)
  // Within reach of both, but Rautatientori is still too far to draw.
  const street={x:-575,y:6,z:23}
  halls.update(street,true)
  assert.deepEqual(built(),[])
  halls.update(street)
  assert.deepEqual(built(),['Kamppi'])
  halls.update(street)
  assert.deepEqual(built(),['Kamppi','Rautatientori'])
  // Boarding again keeps what is already there, and a train below gets its hall at once.
  halls.update(street,true)
  assert.equal(built().length,2)
  halls.update({x:-5000,y:6,z:0})
  assert.deepEqual(built(),[])
  halls.update({x:-777,y:-13,z:94},true)
  assert.deepEqual(built(),['Kamppi'])
  halls.dispose()
}))
