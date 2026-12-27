import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import type {Direction} from '../web/stations/tunnel/alignment.js'
import {trafficAhead,metroRideSurface,nearDaylight,PORTAL_UNSEAL,SKYLIT_UNSEAL,skylitStations,WARM_LEAD} from '../web/scene/metro-world.js'
import {drawEnclosedMetro,drawSealed} from '../web/scene/stage.js'

const pose=(s:number)=>({x:s,y:-24,z:0,tx:1,tz:0})
const track:Direction={
  id:0,bore:[0,4000],surface:[4000,5000],points:[[0,0,-24,0],[5000,5000,-24,0]],
  stops:[
    {station:'terminus',s:355},
    {station:'sealed',s:1500},
    {station:'skylit',s:2600},
    {station:'sornainen',s:3470},
  ],
  corridorSections:[{fromS:4600,toS:5000,kind:'covered'}],
}
const skylit=new Set(['skylit'])
const view=(s:number,x=s,route=track,opts?:Parameters<typeof metroRideSurface>[4])=>
  metroRideSurface(route,pose,s,{x,y:-21.5,z:0},{skylit,...opts})

test('street traffic starts before a skylit stop without opening the bore early',()=>{
  assert.equal(trafficAhead(track,900,skylit),false)
  assert.equal(trafficAhead(track,1700,skylit),true)
  assert.equal(view(1700),'sealed')
  assert.equal(trafficAhead(track,2700,skylit),false)
  assert.equal(trafficAhead(track,1700,new Set()),false)
})

test('the first street pictures can still share road setup while the tunnel hides daylight',()=>{
  assert.equal(trafficAhead(track,3000,new Set()),true)
  assert.equal(trafficAhead({...track,id:1,surface:[0,1000],bore:[1000,5000]},4500,new Set()),false)
  const inside={enclosed:true,cover:20}
  assert.equal(view(3610,3653,track,inside),'portal')
  assert.equal(view(3610,3653,track,{...inside,cover:6}),'full')
  assert.equal(view(3610,3653,track,{enclosed:true}),'full')
  assert.equal(view(3610,3653,track,{cover:20}),'full')
  assert.equal(view(2600,2600,track,{...inside,skylit}),'full')
})

test('sealed underground stations stay sealed across cab, saloon, and exterior views while skylit halls and portals restore full outdoors',()=>{
  // West dead-end terminus (like Kivenlahti, 355 m from closed rock end bore[0] === points[0][0]) stays sealed.
  assert.equal(view(355,399),'sealed','terminus inside closed rock bore end is sealed')
  // Deep bore >300 m from all stops uses enclosed ('hidden') mode.
  assert.equal(view(900,943),'hidden','mid-bore far from stops uses hidden/enclosed mode')
  // Sealed underground station: cab, seats/aisle (saloon), and exterior platform view all stay sealed.
  assert.equal(view(1500,1543),'sealed','cab at sealed station')
  assert.equal(view(1500,1460),'sealed','rear saloon seat/aisle at sealed station')
  assert.equal(metroRideSurface(track,pose,1500,{x:1543,y:-21.19,z:5.25},{skylit,exterior:true,cover:25}),'sealed','exterior platform view at sealed station')
  assert.equal(metroRideSurface(track,pose,1500,{x:1543,y:-21.19,z:5.25},{skylit,exterior:true,cover:-Infinity}),'sealed','exterior platform view before tile loads stays sealed')
  assert.equal(metroRideSurface(track,pose,1500,{x:1543,y:-21.19,z:5.25},{skylit,exterior:true,cover:6}),'full','shallow overburden fails safe to full')

  // Skylit underground station (like Aalto-yliopisto / Urheilupuisto) warms before and unseals within SKYLIT_UNSEAL.
  assert.equal(view(2150,2193),'warm','deep bore warms ahead of skylit station')
  assert.equal(view(2260,2303),'full','unseals within 300 m of skylit station')
  assert.equal(view(2600,2600),'full','at skylit station')
  assert.equal(view(2940,2897),'full','leaving skylit station within 300 m')
  assert.equal(view(2980,2937),'warm','warming when just past 300 m from skylit station')

  // Last underground station before daylight mouth (like Sörnäinen, 530 m from mouth): sealed while warming.
  assert.equal(view(3470,3513),'sealed-warm','Sörnäinen-like station is sealed while warming for the portal')
  assert.equal(view(3610,3653),'full','restores full outdoors within 350 m of daylight mouth')
  assert.equal(view(4850),'full','eastern covered section stays full')

  // Westbound direction (id = 1): surface mouth at bore[0] = 1000, closed rock end at bore[1] = 5000.
  const west:Direction={
    ...track,id:1,surface:[0,1000],bore:[1000,5000],
    stops:[{station:'sornainen',s:1564},{station:'terminus',s:4645}],
  }
  assert.equal(view(1349,1306,west),'full','westbound within 350 m of daylight mouth')
  assert.equal(view(1450,1407,west),'sealed-warm','westbound near Sörnäinen warms/seals')
  assert.equal(view(2200,2157,west),'hidden','westbound deep bore')
  assert.equal(view(4645,4602,west),'sealed','westbound dead-end terminus stays sealed')
})

test('the city stays in sight from stations with an open end, and not from other tunnel mouths',()=>{
  const span=(fromS:number,toS:number,kind:'open'|'bridge'|'covered')=>({fromS,toS,kind})
  // A short station open at both ends, a tunnel with a station deep inside it, and a station that ends the line.
  const line={stops:[1200,2600,4115].map(s=>({s})),corridorSections:[span(0,1000,'open'),span(1000,1320,'covered'),
    span(1320,2000,'bridge'),span(2000,2100,'covered'),span(2100,3200,'covered'),span(3200,4000,'open'),span(4000,4300,'covered')]}
  const seen=(...at:number[])=>at.map(s=>nearDaylight(line,s))
  assert.deepEqual(seen(500,1010,1160,1310,1500),[true,true,true,true,true])
  assert.deepEqual(seen(2010,2150,2600),[false,false,false])
  assert.deepEqual(seen(4010,4115,4189,4200,4290),[true,true,true,false,false])
  // On the way out the last metres show the street, on the way in nothing does.
  assert.deepEqual(seen(3149,3151),[false,true])
  // Myllypuro: the trains stop 67 m from one end and 256 m from the other.
  const long={stops:[{s:3125}],corridorSections:[span(1742,3058,'open'),span(3058,3381,'covered'),span(3381,4093,'open')]}
  assert.deepEqual([3060,3220,3370].map(s=>nearDaylight(long,s)),[true,true,true])
  assert.equal(nearDaylight(line,4500),undefined)
  assert.equal(nearDaylight({stops:[]},10),undefined)
})

test('8x speed expands tile warming lead ahead of daylight mouths and skylit halls, and jumps unseal immediately',()=>{
  // At 1x, 1000 m before the daylight mouth (hi = 3000 -> mouth = 1000) is not warming yet.
  // At 8x, warmLead = 120 * 8 = 960 m, so warming begins at mouth < 350 + 960 = 1310 m.
  const quietTrack:Direction={
    id:0,bore:[0,5000],surface:[5000,6000],points:[[0,0,-24,0],[6000,6000,-24,0]],
    stops:[{station:'sealed',s:3800}],
  }
  assert.equal(view(3800,3843,quietTrack,{rate:1}),'sealed','at 1x, 1157 m before mouth does not warm')
  assert.equal(view(3800,3843,quietTrack,{rate:8}),'sealed-warm','at 8x, 1157 m before mouth warms continuously')
  assert.equal(view(4610,4653,quietTrack,{rate:8}),'full','within PORTAL_UNSEAL (350 m) at 8x is already full')
  assert.ok(PORTAL_UNSEAL>=350&&SKYLIT_UNSEAL>=300&&WARM_LEAD*8>=1200)

  // Jumping straight to a skylit station or portal approach unseals on frame 1 with no hysteresis lag.
  assert.equal(view(2600,2600,track,{rate:8}),'full','jump to skylit station immediately unseals')
  assert.equal(view(3700,3743,track,{rate:8}),'full','jump near portal immediately unseals')
})

test('an unproven bore, an open far bore end, or an eye off the train keeps the whole city',()=>{
  assert.equal(view(1200,1200,{...track,bore:undefined}),'full')
  assert.equal(view(1200,1200,{...track,surface:[4100,5000]}),'full')
  // Open bore at bore[0] (track begins at 0, bore begins at 500 -> bore[0] is also a mouth).
  const openBothEnds:Direction={...track,bore:[500,4000],stops:[]}
  assert.equal(view(800,757,openBothEnds),'full','open far bore end unseals within 350 m')
  assert.equal(view(1200,1300),'full')
  assert.equal(metroRideSurface(track,pose,1200,{x:1200,y:8,z:0}),'full')
  assert.equal(metroRideSurface(track,pose,1200,{x:1200,y:-21.5,z:5}),'full')
})

test('skylitStations detects skylit underground platforms from portal and west-room predicates',()=>{
  const stations=[
    {id:'sealed',platform:[[-100,-20,-10],[-10,-20,-10],[-10,-20,10],[-100,-20,10]] as const},
    {id:'aalto',platform:[[-6831,-16.5,-1648],[-6740,-16.5,-1648],[-6740,-16.5,-1628],[-6831,-16.5,-1628]] as const},
    {id:'urheilu',platform:[[-9174,-20,-550],[-9083,-20,-550],[-9083,-20,-530],[-9174,-20,-530]] as const},
  ]
  const portals={componentsAt:(id:string)=>id==='aalto'?[{skylit:([x]:readonly [number,number,number])=>x>-6760}]:[]}
  const westRooms=[{station:'urheilu',skylit:([x]:readonly [number,number,number])=>x<-9173.1559}]
  const found=skylitStations(stations,portals,westRooms)
  assert.deepEqual([...found].sort(),['aalto','urheilu'])
  const door={componentsAt:(id:string)=>id==='sealed'?[{contains:()=>true,streetSight:()=>true}]:[]}
  assert.deepEqual([...skylitStations(stations,door)],['sealed'],'a street door in sight of the platform counts too')
})

test('the enclosed pass keeps actors and lights and restores the street even if drawing throws',()=>{
  const scene=new T.Scene(),root=new T.Group(),actor=new T.Mesh(),street=new T.Mesh()
  const sky={sun:new T.DirectionalLight(),fill:new T.HemisphereLight()}
  const layers={objects:new T.Group(),landmarks:new T.Group()}
  layers.landmarks.visible=false
  const shadow={autoUpdate:true,needsUpdate:true}
  root.add(actor)
  scene.add(street,sky.sun,sky.sun.target,sky.fill,root,layers.objects,layers.landmarks)
  const original=scene.children
  for(const fail of [false,true]){
    const render=()=>drawEnclosedMetro(scene,root,sky,layers,shadow,()=>{
      const visible=new Set<T.Object3D>()
      scene.traverseVisible(o=>visible.add(o))
      assert.ok(visible.has(actor)&&visible.has(sky.sun)&&visible.has(sky.fill))
      assert.ok(!visible.has(street)&&!layers.objects.visible&&!layers.landmarks.visible)
      assert.equal(root.parent,scene)
      assert.deepEqual(shadow,{autoUpdate:false,needsUpdate:false})
      if(fail)throw Error('interrupted draw')
    })
    if(fail)assert.throws(render,/interrupted draw/)
    else render()
    assert.equal(scene.children,original)
    assert.ok(scene.children.includes(street)&&layers.objects.visible&&!layers.landmarks.visible)
    assert.deepEqual(shadow,{autoUpdate:true,needsUpdate:true})
  }
})

test('a sealed station draws without the outdoors or sun shadows and restores only what was showing',()=>{
  const sky=new T.Mesh(),street=new T.Group(),off=new T.Group(),room=new T.Group()
  off.visible=false
  const shadow={autoUpdate:true,needsUpdate:true}
  for(const fail of [false,true]){
    const render=()=>drawSealed([sky,street,off],()=>{
      assert.ok(!sky.visible&&!street.visible&&!off.visible&&room.visible)
      assert.deepEqual(shadow,{autoUpdate:false,needsUpdate:false})
      if(fail)throw Error('interrupted draw')
    },shadow)
    if(fail)assert.throws(render,/interrupted draw/)
    else render()
    assert.ok(sky.visible&&street.visible&&!off.visible)
    assert.deepEqual(shadow,{autoUpdate:true,needsUpdate:true})
  }
})
