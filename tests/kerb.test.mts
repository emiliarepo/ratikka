import test from 'node:test'
import assert from 'node:assert/strict'
import {Flow,type Body} from '../web/life/traffic/flow/index.js'
import {build} from '../web/life/traffic/flow/net.js'
import type {Way} from '../web/life/traffic/flow/map.js'
import {Streets} from '../web/life/traffic/flow/streets.js'
import {coachworks,parkedLook} from '../web/vehicles/cars/coachwork.js'
import {carInBay} from '../web/town/streets/bay.js'
import {overlaps} from '../web/life/traffic/index.js'
import type {Tile} from '../web/town/ground/spatial.js'

const way=(p:number[],rank=2,daily=300):Way=>({p,rank,speed:9,daily,oneway:false,forward:1,back:1,bridge:false,ring:false})
const site={surface:()=>({y:0}),deck:()=>undefined,relief:()=>0,paving:()=>7}
const noon=12*3600,focus={x:96,z:130}
type Prop=Tile['props'][number]
/** Cars in a row at the right kerb of a street along x, at these places. */
const stage=(at:readonly number[],daily=1)=>{
  const dim=194,props=at.map((x):Prop=>['parked_car',x,0,103.9,0,1,'bay:'+x] as unknown as Prop)
  const tile={i:0,k:0,key:'0_0',x:0,z:0,h:new Float32Array(193**2),dim,factor:1,ground:new Uint8Array(dim*dim).fill(7),blocked:new Uint8Array(8000),buildings:[],props} as unknown as Tile
  const flow=new Flow(build([way([-400,100,600,100],2,daily)],[-400,-400,600,600]),site,{fast:480,street:330},0)
  const streets=new Streets(flow,{},undefined,new Map([['0_0',tile]]))
  return {tile,flow,streets}
}
/** Each car at the kerb, until the street and then the kerb are ready. */
const settle=({streets}:ReturnType<typeof stage>,from=noon)=>{for(let i=0;i<30;i++)streets.advance(.1,[],focus,from+i/10)}
const departures=({streets,tile}:ReturnType<typeof stage>,from:number,seconds:number,others:readonly Body[]=[])=>{
  const gone:{clock:number;x:number}[]=[],was=new Map<number,number>()
  for(let i=0;i<seconds*10;i++){
    const clock=from+i/10
    streets.others=others
    streets.advance(.1,[],focus,clock)
    for(const a of streets.kerb.visible(clock,focus))was.set(a.id,a.x)
    for(const a of streets.flow.visible(clock,focus.x,focus.z))if(a.look&&was.has(a.id)){gone.push({clock,x:was.get(a.id)!});was.delete(a.id)}
  }
  return {gone,tile}
}

for(const hz of [15,60])test('a parked car signals, pulls out without a jump and leaves its bay empty at '+hz+' Hz',()=>{
  const all=stage([100]),{streets,tile}=all
  const car=carInBay(tile,tile.props[0]),due=Math.ceil((noon-car.h%1500)/1500)*1500+car.h%1500,start=due-60
  settle(all,start)
  assert.deepEqual([...tile.liveBays??[]],['bay:100'],'it is drawn with the traffic before it leaves')
  let last:{x:number;z:number;yaw:number}|undefined,signalled=0,left=0,end=NaN
  for(let i=0;i<100*hz;i++){
    const clock=start+3+i/hz
    streets.advance(1/hz,[],focus,clock)
    const kerb=[...streets.kerb.visible(clock,focus)],road=streets.flow.visible(clock,focus.x,focus.z).filter(a=>a.look)
    assert.ok(kerb.length+road.length<2,'there is only one of it')
    const now=kerb[0]??road[0]
    if(!now){assert.ok(left,'it does not vanish at the kerb');break}
    if(last){
      assert.ok(Math.hypot(now.x-last.x,now.z-last.z)<10/hz+.03,`it jumps ${Math.hypot(now.x-last.x,now.z-last.z)} m`)
      assert.ok(Math.abs(now.yaw-last.yaw)<.12,'it turns on the spot')
    }
    if(kerb.length){
      assert.ok(Math.hypot(now.x-car.x,now.z-car.z)<1e-6)
      if(now.signal===-1)signalled+=1/hz
    }else{left||=clock;end=now.z}
    assert.equal(now.look?.paint,car.paint)
    last={x:now.x,z:now.z,yaw:now.yaw}
  }
  assert.ok(signalled>5&&signalled<8,'the driver signals first: '+signalled)
  assert.ok(Math.abs(left-due)<1.5,'and leaves on time')
  assert.ok(end<102.5,'it drives in its lane: '+end)
  assert.ok(streets.flow.parking.empty(tile)?.has('bay:100'),'the bay is empty')
})

test('a parked car waits for whoever comes, and for a car parked close ahead',()=>{
  const free=stage([100]),car=carInBay(free.tile,free.tile.props[0]),due=Math.ceil((noon-car.h%1500)/1500)*1500+car.h%1500
  settle(free,due-60)
  assert.equal(departures(free,due-57,70).gone.length,1)
  // Somebody rides along beside it.
  const busy=stage([100]),rider:Body={x:88,y:0,z:101.5,tx:1,tz:0,h:.9,w:.4,speed:4,cycle:true}
  settle(busy,due-60)
  assert.equal(departures(busy,due-57,70,[rider]).gone.length,0)
  // A tram comes up behind in the same lane.
  const tram=stage([100]),front:Body={x:30,y:0,z:101.5,tx:1,tz:0,h:7,w:1.2,speed:8,tram:true}
  settle(tram,due-60)
  const leave=tram.flow.leave.bind(tram.flow)
  tram.flow.leave=(...a)=>{tram.flow['bodies']=[front];return leave(...a)}
  assert.equal(departures(tram,due-57,70).gone.length,0)
  // The next one stands 75 cm ahead, so nobody gets out in one go.
  const row=stage([100,105.6])
  settle(row,due-60)
  assert.deepEqual([...row.tile.liveBays??[]].filter(id=>id==='bay:100'),[])
  // The way out keeps clear of a car farther ahead.
  const wide=stage([100,111.5]),other={x:111.5,y:0,z:103.9,tx:1,tz:0,h:2.43,w:.95}
  settle(wide,due-60)
  let gone=0
  for(let i=0;i<700;i++){
    const clock=due-57+i/10
    wide.streets.advance(.1,[],focus,clock)
    for(const a of wide.streets.flow.visible(clock,focus.x,focus.z))if(a.look&&a.x<111){
      gone++
      assert.ok(!overlaps({x:a.x,y:0,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:2.25,w:.9},other))
    }
  }
  assert.ok(gone>10)
})

test('a van flashes by a shop in working hours only, one to a stretch of street, and keeps its looks',()=>{
  // Vans stand in so many of these places.
  const places=Array.from({length:4000},(_,i)=>12+i*.04).filter(x=>{
    const tile={key:'0_0',x:0,z:0,h:new Float32Array(193**2),dim:194,factor:1,ground:new Uint8Array(194**2),blocked:new Uint8Array(8000)} as unknown as Tile
    const car=carInBay(tile,['parked_car',x,0,103.9,0,1,'bay:'+x] as unknown as Prop)
    return coachworks[car.shape].van&&!(car.h>>>9&3)
  })
  assert.ok(places.length>20)
  const flashing=(hour:number,shop:boolean)=>{
    const all=stage(places)
    all.streets.kerb.shop=()=>shop
    settle(all,hour*3600)
    return [...all.streets.kerb.visible(hour*3600+3,focus)].filter(a=>a.signal===2)
  }
  const day=flashing(10,true)
  assert.ok(day.length>0&&day.length<=2,'one or two on 160 m: '+day.length)
  for(const a of day)assert.ok(a.look?.off&&a.look.shape===4&&a.speed===0)
  assert.equal(flashing(10,false).length,0)
  assert.equal(flashing(22,true).length,0)
  assert.ok(parkedLook(0,0,0))
})

test('a car whose street comes later than its bay is looked at again before the tram is there',()=>{
  const all=stage([100]),car=carInBay(all.tile,all.tile.props[0]),due=Math.ceil((noon-car.h%1500)/1500)*1500+car.h%1500
  const flow=all.streets.flow,beside=flow.laneBeside.bind(flow),far={x:-120,z:0},clock=due-200
  const look=(from:number,to:number)=>{for(let t=from;t<to;t+=.5)all.streets.kerb.update(t,far);return [...all.streets.kerb.visible(to,focus)].length}
  flow.advance(clock,0,0)
  flow.laneBeside=()=>undefined
  assert.equal(look(clock,clock+5),0)
  flow.laneBeside=beside
  assert.equal(look(clock+5,clock+30),1)
})

test('a driver who finds the way in taken waits for the next gap, and gives up after a while',()=>{
  const flow=new Flow(build([way([-1500,0,1500,0],4,9000)],[-1500,-1500,1500,1500]),site,{fast:480,street:330})
  flow.advance(noon,0,0)
  const link=flow['ways'][0].link,clear=flow['clear'].bind(flow)
  let taken=true
  flow['clear']=(...a:number[])=>!taken&&clear(...a)
  const put=flow['put'].bind(flow)
  let came=0
  flow['put']=(...a:number[])=>{const r=put(...a);if(r&&a[0]===link)came++;return r}
  const run=(from:number,to:number)=>{for(let i=from*10;i<to*10;i++)flow.advance(noon+i/10,0,0)}
  let t=0
  while(!flow['waiting'].get(link)?.length){run(t,t+1);t++;assert.ok(t<120)}
  assert.equal(came,0)
  taken=false
  // Nobody joins a street that already holds what its count asks for.
  const load=flow['load'].bind(flow)
  flow['load']=()=>99
  run(t,t+1);t++
  assert.equal(came,0)
  flow['load']=load
  // Nor sets out close to a queue that stands on the tracks, where a tram may come up behind it.
  const count=flow['countMissing'].bind(flow),queueAt=(block:string)=>{flow['countMissing']=()=>{count();flow['stuck'].add(block)};flow['countMissing']()}
  queueAt(flow['block'](link,1,-1))
  run(t,t+1);t++
  assert.equal(came,0)
  queueAt(flow['block'](link,2,0))
  run(t,t+2)
  assert.equal(came,1,'it drives in once there is room')
  taken=true
  run(t+2,t+200)
  const due=flow['waiting'].get(link)??[]
  assert.ok(due.length<6,'nobody waits for ever: '+due.length)
})

test('cars come into a far main street from a side street behind houses, but not in plain sight',()=>{
  const at=(hidden:boolean)=>{
    const flow=new Flow(build([way([-1500,0,1500,0],4,9000)],[-1500,-1500,1500,1500]),{...site,hidden:()=>hidden},{fast:900,street:330})
    flow.advance(noon,0,0)
    flow.seen=true
    const l=flow.links,link=flow['ways'].map((w:{link:number})=>w.link).sort((a:number,b:number)=>Math.abs(l.x[l.first[b]])-Math.abs(l.x[l.first[a]]))[0]
    return (x:number)=>{l.x[l.first[link]]=x;return flow['entersUnseen'](link)}
  }
  const behind=at(true),open=at(false)
  assert.deepEqual([behind(600),open(600)],[true,false])
  assert.deepEqual([behind(200),open(200)],[true,false])
  assert.deepEqual([behind(100),open(100)],[false,false],'nobody starts close by, houses or not')
  assert.deepEqual([behind(1200),open(1200)],[true,true])
})

test('an ordinary wait at a junction keeps nobody away, and a long one does',()=>{
  const flow=new Flow(build([way([-900,0,0,0],4,9000),way([0,0,900,0],4,9000),way([0,-900,0,0])],[-900,-900,900,900]),site,{fast:480,street:330})
  flow.advance(noon,0,0)
  const i=flow['cars'].link.findIndex(k=>k>=0)
  assert.ok(i>=0)
  const jammed=(wait:number)=>{flow['wait'].fill(0);flow['wait'][i]=wait;flow['findJams']();return flow['jam'].size}
  assert.equal(jammed(35),0)
  assert.ok(jammed(70)>0)
})
