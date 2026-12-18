import assert from 'node:assert/strict'
import {test} from 'node:test'
import {centralPavementStep,crossedCentralStreet,localCentralStreet,streetThresholdSupport} from '../web/metro/central/street-runtime.js'

const portal={point:[-317,4.14,-93] as [number,number,number],outward:-.064,halfWidth:1}
type Point=[number,number,number]
function at(out:number,lat=0,height=0):Point{
  const [x,y,z]=portal.point,s=Math.sin(portal.outward),c=Math.cos(portal.outward)
  return [x+out*s+lat*c,y+height,z-out*c+lat*s]
}

test('Central shared block is loopback-only and separate from the bank fixture',()=>{
  for(const host of ['localhost','127.0.0.1','[::1]'])
    assert.equal(localCentralStreet(host,'?qa&central-street'),true)
  assert.equal(localCentralStreet('ratikka.emiliarepo.dev','?qa&central-street'),false)
  for(const flags of ['?qa','?central-street','?qa&central-bank',''])assert.equal(localCentralStreet('localhost',flags),false)
})

test('crossing is based on direction and the interpolated aperture, not heading',()=>{
  assert.equal(crossedCentralStreet(portal,at(.2,.28),at(-.12,.42),true),true)
  assert.equal(crossedCentralStreet(portal,at(.2,.28),at(-.12,.42),false),false)
  assert.equal(crossedCentralStreet(portal,at(-.11,-.18),at(.16,-.28),false),true)
  assert.equal(crossedCentralStreet(portal,at(.28),at(.11),true),false)
  assert.equal(crossedCentralStreet(portal,at(.14,.81),at(-.14,.91),true),false)
  assert.equal(crossedCentralStreet(portal,at(.14,0,.7),at(-.14,0,.65),true),false)
  assert.equal(crossedCentralStreet(portal,at(2),at(-2),true),false)
})

test('a passage threshold never transfers to unsupported or obstructed footing',()=>{
  const [x,y,z]=at(-.1)
  const p={x,y,z,bearing:2.4,pitch:.42}
  assert.equal(streetThresholdSupport({floor:()=>y,obstructed:()=>false},p),true)
  assert.equal(streetThresholdSupport({floor:()=>y+.2,obstructed:()=>false},p),false)
  assert.equal(streetThresholdSupport({floor:()=>undefined,obstructed:()=>false},p),false)
  assert.equal(streetThresholdSupport({floor:()=>y,obstructed:()=>true},p),false)
  assert.deepEqual(p,{x,y,z,bearing:2.4,pitch:.42})
})

test('street contact owns only the measured overlap, not the pavement or adjacent panels',()=>{
  const geometry={threshold:portal,contact:{floor:()=>portal.point[1],obstructed:()=>false}}
  const step=(out:number,lat:number,from=at(.08))=>{
    const [x,,z]=at(out,lat)
    return centralPavementStep(geometry,from,x,z)
  }
  assert.equal(step(-.08,.32),portal.point[1])
  assert.equal(step(-.08,.95),false)
  assert.equal(step(-.08,1.14),undefined)
  assert.equal(step(.08,.02),undefined)
  assert.equal(step(-.08,.12,at(.1,0,3)),undefined)
  assert.equal(step(-.08,.12,at(5)),undefined)
  geometry.contact.obstructed=()=>true
  assert.equal(step(-.08,.12),false)
})

test('the surface walk keeps its actual actor and separation objects while following the station clock',async()=>{
  const {Session}=await import('../web/core/session.js')
  type Table=ConstructorParameters<typeof Session>[1]
  type Routes=ConstructorParameters<typeof Session>[0]
  const g=new Session({} as Routes,{} as Table)
  assert.equal(g.shareWalk(66277),false)
  g.mode='walk'
  const walker={x:1,y:2,z:3,bearing:.85,pitch:.16}
  g.walker=walker
  const p={x:4,y:5,z:6,bearing:.26,pitch:-.5}
  const dt:number[]=[],ticks:number[]=[]
  // Witness tick order without requiring the city asset. The actual
  // browser replay will use scheduled trams, not these sentinels.
  g.refresh=()=>ticks.push(g.clock)
  g.roads={room:(()=>undefined) as never,advance:step=>dt.push(step)}
  const separation=g.separation,velocity=g.velocity
  assert.equal(g.shareWalk(g.clock+.13,p,{x:.9,z:-1.6}),true)
  assert.equal(g.separation,separation)
  assert.equal(g.walker,walker)
  assert.equal(g.velocity,velocity)
  assert.deepEqual(walker,p)
  assert.deepEqual(velocity,{x:.9,z:-1.6})
  assert.equal(ticks.length,3)
  assert.ok(ticks[0]<ticks[1]&&ticks[1]<ticks[2])
  assert.ok(Math.abs(dt.reduce((a,b)=>a+b,0)-.13)<1e-8)
  const before=g.clock
  assert.equal(g.shareWalk(before-60,p),false)
  assert.equal(g.clock,before)
  assert.equal(g.shareWalk(before+84),true)
  assert.equal(g.separation,separation)
  assert.equal(dt.at(-1),0)
})

test('registered public doors augment the historical map without confusing same-letter entrances',async()=>{
  const {StreetPortals}=await import('../web/metro/access/street-portal.js')
  const {Group}=await import('three')
  const factory=(station:string,entrance:string,x:number,supersedes?:string[])=>({
    station,entrance,label:'A',surfaceKey:'12-0',supersedes,
    group:new Group(),contact:{floor:()=>4.14,obstructed:()=>false},
    threshold:{point:[x,4.14,-93] as Point,outward:0,halfWidth:1},
    contains:()=>true,update(){},dispose(){},terrainCut:()=>'',
  })
  const a=factory('central','public-1',-317)
  const b=factory('central','public-2',-326,['historic-proxy'])
  const old=[
    {entrance:'historic-proxy',label:'B',station:'central',x:0,y:0,z:0,key:'12-0',bearing:0},
    {entrance:'separate-a',label:'A',station:'central',x:9,y:0,z:4,key:'12-0',bearing:0},
    {entrance:'elsewhere',label:'A',station:'other',x:0,y:0,z:0,key:'12-0',bearing:0},
  ]
  const registry=new StreetPortals([a,b],new Set(['central']),new Set(['12-0']))
  assert.deepEqual(registry.mapPoints(old).map(p=>p.entrance),['separate-a','elsewhere','public-1','public-2'])
  assert.deepEqual(registry.mapPoints(old).at(-1),{entrance:'public-2',label:'A',station:'central',x:-326,y:4.14,z:-93,key:'12-0',bearing:0,physicalPortal:{streetName:undefined}})
  assert.equal(registry.crossing([-317,4.14,-93.14],{x:-317,y:4.14,z:-92.9,bearing:2,pitch:.2},true),a)
  assert.equal(registry.crossing([-326,4.14,-92.9],{x:-326,y:4.14,z:-93.14,bearing:2,pitch:.2},false,'central'),b)
  assert.equal(registry.crossing([-326,4.14,-92.9],{x:-326,y:4.14,z:-93.14,bearing:2,pitch:.2},false,'other'),undefined)
  assert.throws(()=>new StreetPortals([a,a],new Set(['central']),new Set(['12-0'])),/overlapping/)
  const ambiguous=new StreetPortals([a,{...a,entrance:'overlap'}],new Set(['central']),new Set(['12-0']))
  assert.equal(ambiguous.crossing([-317,4.14,-93.14],{x:-317,y:4.14,z:-92.9,bearing:2,pitch:.2},true),undefined)
})

test('two actual public doors may share one station component and fit a tile only once',async()=>{
  const {StreetPortals}=await import('../web/metro/access/street-portal.js')
  const {Group}=await import('three')
  const group=new Group(),contact={floor:()=>6,obstructed:()=>false}
  let fits=0
  const common={group,contact,station:'1000103',surfaceKey:'12-0',contains:()=>true,
    update(){},dispose(){},terrainCut:()=>'',fitTile:async(tile:import('../web/core/spatial.js').Tile)=>{fits++;return tile}}
  const door=(label:string,x:number)=>({...common,entrance:label.toLowerCase(),label,
    threshold:{point:[x,6,-29] as Point,outward:0,halfWidth:1}})
  const e=door('E',-407),s=door('S',-400)
  const registry=new StreetPortals([e,s],new Set(['1000103']),new Set(['12-0']))
  assert.equal(registry.atStation('1000103').length,2)
  assert.equal(registry.componentsAt('1000103').length,1)
  assert.deepEqual(registry.roomExits('1000103',[-406.8,6,-28.5]).map(p=>p.label),['E'])
  assert.deepEqual(registry.roomExits('1000103',[-400.2,6,-28.5]).map(p=>p.label),['S'])
  assert.deepEqual(registry.roomExits('1000103',[-403,6,-30]).map(p=>p.label),['E','S'])
  assert.deepEqual(registry.roomExits('other',[-400,6,-29]),[])
  const tile={key:'-3_-1'} as unknown as Parameters<typeof registry.fitTile>[0]
  assert.equal(await registry.fitTile(tile),tile)
  assert.equal(fits,1)
})
