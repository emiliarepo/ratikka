import assert from 'node:assert/strict'
import {test} from 'node:test'
import type {Object3D} from 'three'
import {createDisplays} from '../web/stations/parts/displays/index.js'
import {stationFrame} from '../web/stations/parts/platforms/frame.js'
import {metroService} from '../web/travel/metro/service.js'
import {skip} from './fixtures/baseline.mjs'
import {hangers} from './fixtures/hangers.mjs'
import {withStationCanvas} from './fixtures/metro-geometry.mjs'
import {metroRooms} from './fixtures/metro-rooms.mjs'

for(const quality of ['light','high'] as const)
  test('every hanging sign and screen of the Metro touches what is above it at '+quality+' quality',{skip},async()=>{
    const was=Object.getOwnPropertyDescriptor(globalThis,'document')
    Object.defineProperty(globalThis,'document',{configurable:true,value:withStationCanvas(()=>document)})
    try{
      const {rooms,metro,doors}=await metroRooms(quality),roots:Object3D[]=[...rooms.values()]
      assert.equal(metro.stations.length,30)
      const displays=createDisplays(metroService(metro),quality,doors,roots)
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
        if(screen&&through.length)wrong.push(place+' goes through something at '+through.map(y=>(y-bottom+h).toFixed(2)))
      }
      assert.ok(signs>=30&&clocks>=1,signs+' sign rods and '+clocks+' clocks')
      assert.equal(wrong.join('\n'),'')
      displays.dispose()
    }finally{
      if(was)Object.defineProperty(globalThis,'document',was)
      else Reflect.deleteProperty(globalThis,'document')
    }
  })
