import test from 'node:test'
import {Raycaster,Vector3} from 'three'
import assert from 'node:assert/strict'
import {keilaniemiDoors,keilaniemiGroup} from '../web/stations/metro/admission/native-keilaniemi.js'
import {bindNativeStreetDoors} from '../web/stations/metro/admission/native-activation.js'
import {keilaEnd} from '../web/stations/metro/keilaniemi/native.js'
import {radians,slide} from '../web/stations/metro/keilaniemi/geometry.js'
import {approach,geometry,geometryDir,platformModels,walkingRoom,withStationCanvas} from './fixtures/metro-geometry.mjs'
import type {Plan} from '../web/stations/parts/access/passage.js'

const tiles=['-34_-3','-34_-4']
test('Keilaniemi A/B/F/G share two halls with physical lift and stair routes to the island',{skip:!geometryDir},async()=>{
  const fixture=geometry(tiles)
  const {ground,data}=fixture
  const doors=withStationCanvas(()=>keilaniemiGroup.build('light',data.stations,{vuorikatuCover:false}))
  bindNativeStreetDoors(keilaniemiDoors,doors)
  for(const key of tiles)ground.tiles.set(key,await doors[0].fitTile!(ground.tiles.get(key)!))
  const model=platformModels([data.stations[2]],'light',false,data.stations)
  const start=walkingRoom(fixture,doors,undefined,model.obstacles)
  const cross=new Map<string,(Plan|number)[]>()
  for(const door of doors){
    const north='BG'.includes(door.label)
    const station=data.stations.find(s=>s.id===door.station)!
    const [x,,z]=station.entrances.find(e=>e.id===door.entrance)!.landing
    const m=(s:number,d=0)=>slide([x,z],radians(north?22.5:202.5),s,north?-d:d)
    const inside=(s:number,d=0)=>approach(door.threshold,-s,-d)
    const side='FG'.includes(door.label)
    const shaft=north?32:32.8,hallJoin=north?-2.6:4.2
    for(const path of (side?[0,1]:[0,1,2])){
      const lift=path>0
      const upperD=path===1?13.67:15.95,lowerD=path===1?5.74:8.02
      const walk=start(door,lift?.43:-.43,lift?1:0)
      const route:(Plan|number)[]=side?
        [inside(1.65),...(lift?[inside(1.65,2.65),inside(3.4,2.65),11,inside(3.4,2.65),inside(18.5,2.65)]:[inside(18.5)]),
          inside(19,1),m(53,hallJoin),m(47,1.5)]:
        [inside(1.7,-.3),inside(6),m(18,16),...(lift?[m(20,upperD),m(23,upperD),11,m(23,upperD),m(36,upperD),m(47,upperD)]:
          [m(19,20),m(40,20),m(47,20)]),m(47,6)]
      if(!lift)cross.set(door.label,route)
      walk.walk(route)
      assert.equal(walk.person.y,north?-2.2:-1.1)
      if(path===2){
        const [outside,gate,inside]=north?[5.12,48.48,1.52]:[6.58,49.5,4.2]
        walk.walk([m(47,outside),m(gate,outside),m(gate,inside)])
        walk.resume()
        walk.walk([m(gate,outside),m(47,outside),m(47,6)])
        if(north){
          walk.walk([m(50,5.9),m(54.5,6),m(57.4,8.2)])
          const alcove=walk.at()
          walk.resume()
          assert.deepEqual(walk.at(),alcove)
          walk.walk([m(54.5,6),m(50,5.9),m(47,6),m(47,11.2),m(42.2,11.2)])
          for(let i=0;i<120;i++)walk.step({forward:1})
          const [u,v]=m(41.22,11.2)
          assert.ok(Math.hypot(walk.person.x-u,walk.person.z-v)<.4,'North service door must stop a walker')
          walk.walk([m(47.2,11.2),m(47.2,8.52),m(44.87,8.52)])
          for(let i=0;i<60;i++)walk.step({forward:1})
          const [sx,sz]=m(44.25,8.52)
          assert.ok(Math.hypot(walk.person.x-sx,walk.person.z-sz)<.4,'North vestibule glazing must stop a walker')
          walk.walk([m(45.2,7)])
        }else{
          walk.walk([m(47,11.3),m(35.1,11.3),m(35.1,9.81)])
          for(let i=0;i<60;i++)walk.step({forward:1})
          const [sx,sz]=m(35.1,9.31)
          assert.ok(Math.hypot(walk.person.x-sx,walk.person.z-sz)<.4,'South lift return must stop a walker')
          walk.walk([m(35.1,10.22),m(37,10.22)])
        }
        const detour=north?[m(45.2,7),m(45.2,13.8)]:[m(35.5,12)]
        walk.walk([m(37,6.65),...detour,m(28.1,14.4)])
        walk.resume()
        walk.walk([m(35.8,14.4),...detour.reverse(),m(37,6.3),m(47,6)])
      }
      const lower:(Plan|number)[]=lift?[m(47,lowerD),m(44,lowerD),m(shaft,lowerD),22,m(shaft,lowerD),m(27,lowerD+.34),m(5.5,lowerD)]:
        [m(45,1.5),m(5.5,1.5)]
      const lane=lift?lowerD+(path===1?.43:-.43):.3
      walk.walk([...lower,m(4,lane),m(-2,lane)])
      assert.equal(walk.person.y,station.platform[0][1])
      if(path===2){
        walk.walk([m(-2,7.27),m(2.6,7.27)])
        for(let i=0;i<60;i++)walk.step({forward:1})
        const [x,z]=m(3.1,7.27)
        assert.ok(Math.hypot(walk.person.x-x,walk.person.z-z)<.4,'The open platform leaves separate the two lift aisles')
        walk.walk([m(2.4,7.27),m(2.4,lowerD)])
      }
      walk.walk([m(4,lane),...lower.reverse(),...route.slice().reverse(),approach(door.threshold,1.6,lift?-.4:.4)])
      assert.deepEqual(walk.crossings,['in '+door.label,'out '+door.label])
    }
  }
  for(const door of doors){
    const partner=doors.find(d=>d.label===({A:'F',F:'A',B:'G',G:'B'} as Record<string,string>)[door.label])!
    const walk=start(door,-.32)
    const out=cross.get(partner.label)!.slice().reverse()
    walk.walk([...cross.get(door.label)!,...out,approach(partner.threshold,1.6,.32)])
    assert.deepEqual(walk.crossings,['in '+door.label,'out '+partner.label])
  }
  const walk=start(doors[0],.35)
  const m=(s:number,d:number)=>slide([-6488.611,-591.374],radians(202.5),s,d)
  walk.walk([...cross.get('A')!,m(45,1.5),m(5.5,1.5),m(2,1.5),m(2,5.74),m(31.1,5.74)])
  const before=walk.at()
  walk.lift(22)
  assert.equal(walk.person.y,before[1])
  walk.walk([m(32.8,5.74),22,m(44,5.74)])
  assert.equal(walk.person.y,-1.1)
  model.dispose()
  doors[0].dispose()
})

test('Keilaniemi side mats and their ribs follow the sloping pavement',{skip:!geometryDir},()=>{
  const {ground,data}=geometry(tiles)
  const doors=withStationCanvas(()=>keilaniemiGroup.build('light',data.stations,{vuorikatuCover:false}))
  doors[0].group.updateMatrixWorld(true)
  for(const {threshold,entrance,label} of doors.filter(d=>'FG'.includes(d.label))){
    const pavilion=doors[0].group.getObjectByName(entrance)!
    function gap(s:number,d:number){
      const [x,z]=approach(threshold,s,d),{y}=ground.surface(x,z)
      const ray=new Raycaster(new Vector3(x,y+.1,z),new Vector3(0,-1,0),0,.2)
      const hit=ray.intersectObject(pavilion,true)[0]
      assert.ok(hit,label+' missing mat at '+s+', '+d)
      const h=hit.point.y-y
      assert.ok(h>.001&&h<.018,label+' mat clearance '+h+' at '+s+', '+d)
      return h
    }
    for(const s of [.04,.38,.72,.95,1.20]){
      for(const d of [-.95,-.5,0,.25,.5,.75,.95])gap(s,d)
      if(s>.2)for(const d of [-1.44,-1.23,1.23,1.44])gap(s,d)
    }
    for(const d of [-.93,0,.93])for(let i=0;i<7;i++){
      const s=.08+i*.108
      assert.ok(gap(s,d)>gap(s+.054,d)+.001,label+' buried rib at '+s+', '+d)
    }
  }
  doors[0].dispose()
})

test('Keilaniemi pairs have two clear crossings separated by a solid pier',{skip:!geometryDir},async()=>{
  const fixture=geometry(tiles)
  const {ground,data}=fixture
  const doors=withStationCanvas(()=>keilaniemiGroup.build('high',data.stations,{vuorikatuCover:false}))
  for(const key of tiles)ground.tiles.set(key,await doors[0].fitTile!(ground.tiles.get(key)!))
  const start=walkingRoom(fixture,doors)
  for(const door of doors.filter(d=>'AB'.includes(d.label))){
    const t=door.threshold,offset=t.secondOffset!
    const north=door.label==='B',partner=doors.find(d=>d.label===(north?'G':'F'))!
    const end=withStationCanvas(()=>keilaEnd(data.stations.find(s=>s.id===door.station)!,north,t,partner.threshold,'high'))
    const {at}=end.m
    for(const delta of [-.64,.64]){
      const walk=start(door,offset+delta)
      const outer=(north?-1:1)*(delta<0?1.64:1.97)
      const [guide]=end.m.local(approach(t,-1.3,offset))
      const turn=delta<0?[approach(t,-4.3,offset),at(17,15.3)]:[at(guide,14.81),at(guide,20+outer)]
      walk.walk([approach(t,-1.7,offset+delta),...turn,at(19,20+outer),
        at(40,20+outer),at(47,20+outer),at(47,6),at(46,1.5-outer),at(5.5,1.5-outer),at(5.5,.3),at(4,.3),at(-2,.3)])
      walk.resume()
      walk.walk([at(4,.3),at(5.5,.3),at(5.5,1.5+outer),at(46,1.5+outer),at(47,6),at(47,20-outer),at(40,20-outer),at(19,20-outer),at(17,15.3),
        approach(t,-4),approach(t,-1.56,-delta),approach(t,1.53,-delta)])
      assert.deepEqual(walk.crossings,['in '+door.label,'out '+door.label])
    }
    const blocked=start(door,offset/2)
    for(let i=0;i<150;i++)blocked.step({forward:1})
    assert.deepEqual(blocked.crossings,[])
    const [x,z]=approach(t,-1,offset/2)
    assert.ok(Math.hypot(blocked.person.x-x,blocked.person.z-z)>.94)
    const hall=north?-2.2:-1.1
    const shaft=north?32:32.8
    for(const d of [5.74,8.02])for(const offset of [-.86,0,.86]){
      const [x,z]=at(shaft,d+offset)
      assert.ok(end.volumes.some(v=>v.contains([x,0,z])),'Water inside the lower lift at '+door.label)
      assert.ok(!end.volumes.some(v=>v.contains([x,ground.surface(x,z).y,z])),'Street missing above lower lift')
    }
    const rail=(s:number)=>end.m.world([s,hall,north?2.8:5.45])
    const [post,gap]=north?[47.81,48.48]:[48.82,49.5]
    assert.ok(end.contact.obstructed(rail(gap),rail(post)))
    assert.ok(!end.contact.obstructed(rail(gap),rail(gap)))
    door.group.updateMatrixWorld(true)
    const pavilion=door.group.getObjectByName(door.entrance)
    assert.ok(pavilion)
    for(const d of [17.5,19.25,20,20.75,22.5]){
      const [hx,hz]=at(48,d),[tx,tz]=at(38.1,d)
      const line=new Vector3(tx-hx,0,tz-hz)
      const ray=new Raycaster(new Vector3(hx,hall+3.08,hz),line.clone().normalize(),0,line.length())
      assert.equal(ray.intersectObject(pavilion,true).length,0,'Pavilion cuts the ceiling over '+door.label)
    }
    for(let run=0;run<=16;run+=.1)for(const d of [17.36,18.19,19.93,21.8,22.64]){
      const [x,z]=at(22+run,d),{y}=ground.surface(x,z)
      const tread=t.point[1]+(hall-t.point[1])*run/16
      if(y>tread-.05&&y<tread+2.18)assert.ok(end.volumes.some(v=>v.contains([x,y,z])),'Terrain on '+door.label+' at '+run)
    }
    const [u,v]=end.b.at(10.85)
    assert.ok(!end.volumes.some(c=>c.contains([u,ground.surface(u,v).y,v])),'Street missing above '+partner.label)
    end.dispose()
  }
  doors[0].dispose()
})
