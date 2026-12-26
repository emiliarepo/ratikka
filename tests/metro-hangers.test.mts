import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Box3,BoxGeometry,Group,Mesh,type BufferAttribute} from 'three'
import {complete} from '../web/core/works.js'
import {hang,Rods} from '../web/stations/parts/displays/overhead.js'
import {createDisplays} from '../web/stations/parts/displays/index.js'
import {stationFrame} from '../web/stations/parts/platforms/frame.js'
import {metroService} from '../web/travel/metro/service.js'
import {skip} from './fixtures/baseline.mjs'
import {hangers} from './fixtures/hangers.mjs'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'
import {metroRooms} from './fixtures/metro-rooms.mjs'

const slab=(y:number,x=0)=>{
  const slab=new Mesh(new BoxGeometry(6,.1,6))
  slab.position.set(x,y+.05,0)
  return slab
}
const top=(screen:Group)=>{
  return new Box3().setFromObject(screen).max.y
}

test('a rod finds the new ceiling of a hall built again, and never itself, its screen or another one',()=>{
  const screen=new Group(),other=new Group(),room=new Group(),rods=new Rods(screen,p=>p,[1,0],[{foot:[0,3,0],width:.05}],0)
  other.add(slab(3.5))
  screen.add(new Mesh(new BoxGeometry(2,.4,.1)))
  room.add(screen,other,slab(6))
  const look=(place=room)=>{complete(hang(place,[rods],new Set([screen,other])))}
  look()
  assert.ok(Math.abs(top(screen)-6)<.02,'at '+top(screen))
  look()
  assert.equal(screen.children.length,2,'nothing new to draw')
  room.children.at(-1)!.position.y=7.05
  look()
  assert.ok(Math.abs(top(screen)-7)<.02,'at '+top(screen))
  assert.equal(screen.children.length,2,'the old rod is gone')
  // A second hall with a lower beam wins, and one that is far away changes nothing.
  const beam=new Group(),far=new Group()
  beam.add(slab(5));far.add(slab(4,40))
  look(beam);look(far)
  assert.ok(Math.abs(top(screen)-5)<.02,'at '+top(screen))
})

test('a hall whose numbers are gone leaves the rods as they are',()=>{
  const screen=new Group(),room=new Group(),ceiling=slab(6),rods=new Rods(screen,p=>p,[1,0],[{foot:[0,3,0],width:.05}],0)
  room.add(ceiling,slab(6.5))
  const look=()=>{complete(hang(room,[rods],new Set([screen])))}
  look()
  const {position}=ceiling.geometry.attributes,kept=screen.children[0]
  for(const gone of [new Float32Array(0),undefined,null]){
    Object.defineProperty(position as BufferAttribute,'array',{value:gone,configurable:true})
    look()
    assert.deepEqual(screen.children,[kept])
  }
})

for(const quality of ['light','high'] as const)
  test('every hanging sign and screen of the Metro touches what is above it at '+quality+' quality',{skip},async()=>{
    const was=Object.getOwnPropertyDescriptor(globalThis,'document')
    Object.defineProperty(globalThis,'document',{configurable:true,value:withStationCanvas(()=>document)})
    try{
      const {rooms,metro,doors}=await metroRooms(quality),roots=[...rooms.values()]
      assert.equal(metro.stations.length,30)
      const displays=createDisplays(metroService(metro),quality,doors,
        // The game does not look in the tunnels.
        [...rooms].flatMap(([name,room])=>name==='tunnels'||name==='eastern lining'?[]:room))
      const frames=metro.stations.map(station=>({station,frame:stationFrame(station)}))
      const boards=[...displays.group.children,...doors.flatMap(d=>d.group.children.filter(o=>/ · (departures|buses)$/.test(o.name)))]
      for(const {frame:{centre:[x,y,z]}} of frames)displays.update({x,y,z},0)
      for(const d of doors)for(const {at:[x,y,z]} of d.departureScreens??[])displays.update({x,y,z},0)
      let signs=0,clocks=0
      const wrong:string[]=[],near=(x:number,z:number)=>frames.reduce((a,b)=>
        Math.hypot(a.frame.centre[0]-x,a.frame.centre[2]-z)<Math.hypot(b.frame.centre[0]-x,b.frame.centre[2]-z)?a:b)
      const hung=hangers([...roots,displays.group]),screens=hangers(boards)
      assert.equal(displays.group.children.length,60)
      // Two rods or more for each of the sixty screens over the platforms.
      assert.ok(screens.length>=120,screens.length+' rods hold the screens')
      // A sign that hangs right over a screen would hold it.
      const feet=hung.filter(({size:[a,b],bottom,floor})=>Math.abs(a-.026)<.003&&Math.abs(b-.026)<.003&&Math.abs(bottom-floor-2.67)<.05)
      // At the Compass, six rods meet the mesh and two meet a beam. Neither surface may be pierced.
      const compass=feet.filter(({x,z})=>x>-310&&x<-303&&z>-69&&z<-52)
      assert.equal(compass.length,8)
      for(const {x,z,gap,through} of compass)
        assert.ok(Math.abs(gap)<.001&&!through.length,`Compass rod at ${x}, ${z} misses the underside by ${gap} m`)
      for(const s of screens)assert.ok(!feet.some(f=>Math.hypot(f.x-s.x,f.z-s.z)<2&&f.bottom>s.bottom&&s.top<f.bottom),'a screen hangs from a sign')
      for(const {x,z,size,floor,bottom,top,gap,through} of hung){
        const screen=screens.some(s=>Math.hypot(s.x-x,s.z-z)<.01&&Math.abs(s.top-top)<.01)
        const {station,frame}=near(x,z),[u,h,v]=frame.local([x,bottom,z])
        // Halls are full of other thin uprights. These are the rods of the shared signs and clocks.
        const is=(a:number,b:number)=>Math.abs(size[0]-a)<.003&&Math.abs(size[1]-b)<.003
        const sign=is(.026,.026)&&Math.abs(bottom-floor-2.67)<.05
        const clock=Math.abs(top-bottom-.12)<.003&&(is(.047,.064)||is(.064,.047))
        if(sign)signs++
        if(clock)clocks++
        if(!screen&&!sign&&!clock)continue
        const place=station.fi+' '+[u,v,h].map(n=>n.toFixed(1)).join(', ')+' ('+x.toFixed(2)+', '+z.toFixed(2)+')'
        if(gap>.03)wrong.push(place+(sign?' sign':clock?' clock':' screen')+' ends '+gap.toFixed(2)+' m below the ceiling')
        // A sign may end just above a thin ceiling.
        const past=sign&&through.every(y=>top-y<.25)
        if((screen||sign)&&through.length&&!past)wrong.push(place+' goes through something at '+through.map(y=>(y-bottom+h).toFixed(2)))
      }
      assert.ok(signs>=30&&clocks>=1,signs+' sign rods and '+clocks+' clocks')
      assert.equal(wrong.join('\n'),'')
      displays.dispose()
    }finally{
      if(was)Object.defineProperty(globalThis,'document',was)
      else Reflect.deleteProperty(globalThis,'document')
    }
  })
