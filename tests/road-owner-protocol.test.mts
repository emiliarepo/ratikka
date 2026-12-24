import test from 'node:test'
import assert from 'node:assert/strict'
import {Flow,type Body} from '../web/life/traffic/flow/index.js'
import {exchange,type Streets} from '../web/life/traffic/flow/region.js'
import {drivenLanes} from '../web/life/traffic/flow/roads.js'
import {build} from '../web/life/traffic/flow/net.js'
import type {Way} from '../web/life/traffic/flow/map.js'
import type {Site} from '../web/life/traffic/flow/lanes.js'
import {createTraffic} from '../web/life/traffic/index.js'

// Every road has cars of exactly one layer, on the compiled layers. Both of them know all the
// roads of a small town with a tram street and a side road. The town is moved about under the
// cells in which the layers look roads up, and the player stands still or rides past, so lanes
// open and close and cars change hands meanwhile.
type Point=[number,number,number]
type Edge={p:Point[];v:number;w:number;d:number;next:[number,Point[]][]}
const site:Site={surface:()=>({y:10}),deck:()=>undefined,relief:()=>10,paving:()=>7}
const way=(p:number[],rank:number):Way=>({p,rank,speed:12,daily:12000,oneway:false,forward:1,back:1,bridge:false,ring:false})
const start=17*3600

function town(dx:number,dz:number){
  const path=(...p:[number,number][]):Point[]=>p.map(([x,z])=>[x+dx,10,z+dz])
  const along=(x0:number,z0:number,x1:number,z1:number)=>path(...Array.from({length:81},(_,i):[number,number]=>[x0+(x1-x0)*i/80,z0+(z1-z0)*i/80]))
  const edge=(p:Point[],...next:[number,Point[]][]):Edge=>({p,v:11,w:1,d:1.5,next})
  const bend=(x:number,z:number,s:number)=>path(...[0,1,2,3,4].map((i):[number,number]=>[x+s*8*Math.sin(i*Math.PI/4),z*Math.cos(i*Math.PI/4)]))
  const data={version:1,modes:{car:[
    edge(along(-700,3.4,-5,3.4),[1,path([-5,3.4],[5,3.4])],[4,path([-5,3.4],[-2.6,4.8],[-1.7,8])]),
    edge(along(5,3.4,700,3.4),[2,bend(700,3.4,1)]),
    edge(along(700,-3.4,5,-3.4),[3,path([5,-3.4],[-5,-3.4])],[4,path([5,-3.4],[0,0],[-1.7,8])]),
    edge(along(-5,-3.4,-700,-3.4),[0,bend(-700,-3.4,-1)]),
    edge(along(-1.7,8,-1.7,900),[5,path([-1.7,900],[0,902],[1.7,900])]),
    edge(along(1.7,900,1.7,8),[1,path([1.7,8],[2.6,4.8],[5,3.4])],[3,path([1.7,8],[0,0],[-5,-3.4])])]}}
  const rails:number[]=[]
  for(let x=-700;x<=700;x+=10)rails.push(x+dx,dz)
  const ways=[way([-700+dx,dz,dx,dz,700+dx,dz],4),way([dx,dz,dx,1000+dz],1)]
  return {data,net:build(ways,rails,[-1000+dx,-1000+dz,1000+dx,1000+dz],true,drivenLanes(data,rails))}
}
function watch(dx:number,dz:number,ride:boolean){
  const {data,net}=town(dx,dz),flow=new Flow(net,site),traffic=createTraffic(data,{surface:()=>({y:10})},{},undefined,1.5)
  const streets:Streets={open:traffic.open,close:traffic.close,cede:traffic.cede,enter:traffic.enter,leaving:traffic.leaving,release:traffic.release}
  // Forty metres of each road at a time, and the layers that had a car there.
  const seen=new Map<string,Set<string>>(),name=`moved by ${dx}, ${dz}`+(ride?', riding past':'')
  for(let i=0;i<=(ride?900:1500);i++){
    const clock=start+i/10,x=ride?-260+i*.6:0,focus={x:x+dx,z:30+dz}
    exchange(flow,streets)
    const actors=traffic.update({dt:i?.1:0,clock,focus,limit:Infinity,range:320})
    flow.advance(clock,focus.x,focus.z,actors.map((a):Body=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:2.4,w:.97,speed:a.speed})))
    const cars=flow.visible(clock,focus.x,focus.z)
    traffic.around(cars.map(a=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:2.25,w:1,speed:a.speed})))
    const ids=new Set(actors.map(a=>a.id))
    for(const a of cars)if(ids.has(a.id))assert.fail(name+': '+a.id+' exists twice')
    // A car that crosses over is still on its way through the junction for the first metres.
    for(const [layer,all] of [['street',actors],['side',cars]] as const)for(const a of all){
      const u=a.x-dx,v=a.z-dz
      if(Math.abs(u)<45&&Math.abs(v)<45||Math.hypot(u-x,v-30)>300)continue
      const tx=-Math.sin(a.yaw),tz=-Math.cos(a.yaw),driven=flow.drives(a.x,a.z,tx,tz)
      if(driven!==(layer==='side'))assert.fail(`${name}: ${a.id} of the ${layer} layer is on a road of the other at ${u.toFixed()},${v.toFixed()}`)
      const place=(Math.abs(v)<10?'street '+Math.round(u/40)*Math.sign(tx):'side '+Math.round(v/40)*Math.sign(tz))
      if(!seen.has(place))seen.set(place,new Set())
      seen.get(place)!.add(layer)
    }
  }
  for(const [place,layers] of seen)assert.equal(layers.size,1,name+': both layers drove on '+place)
  // Nobody may be missing either: both ways along the street and along the side road.
  if(!ride)for(const [road,far] of [['street',4],['side',5]] as const)for(const sign of [1,-1])
    assert.ok([...Array(far).keys()].slice(2).some(n=>[...seen.keys()].includes(road+' '+n*sign)),`${name}: nobody drives on the ${road}, way ${sign}`)
}
// The other roads can load after the player has looked at the street for a while, or behind a cut.
for(const seen of [true,false])test(`the other layer takes over its roads ${seen?'and nobody in view vanishes or appears':'at once behind a cut'}`,()=>{
  const {data,net}=town(0,0),flow=new Flow(net,site),traffic=createTraffic(data,{surface:()=>({y:10})},{},undefined,3),focus={x:0,z:250}
  const streets:Streets={open:traffic.open,close:traffic.close,cede:traffic.cede,enter:traffic.enter,leaving:traffic.leaving,release:traffic.release}
  const step=(i:number)=>traffic.update({dt:i?.1:0,clock:start+i/10,focus,limit:Infinity,range:320})
  for(let i=0;i<30;i++)step(i)
  const side=(a:{x:number;z:number})=>Math.abs(a.x)<10&&a.z>45,before=step(30).filter(side)
  assert.ok(before.length>1,before.length+' cars on the side road')
  flow.seen=seen
  let known=new Map(step(31).map(a=>[a.id,a]))
  for(let i=32;i<600;i++){
    if(flow.door!==streets)exchange(flow,streets)
    const actors=step(i)
    flow.advance(start+i/10,focus.x,focus.z,actors.map((a):Body=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:2.4,w:.97,speed:a.speed})))
    const cars=flow.visible(start+i/10,focus.x,focus.z)
    traffic.around(cars.map(a=>({x:a.x,y:a.y,z:a.z,tx:-Math.sin(a.yaw),tz:-Math.cos(a.yaw),h:2.25,w:1,speed:a.speed})),()=>exchange(flow,streets))
    if(!seen){
      assert.deepEqual(actors.filter(side).map(a=>a.id),[],'the street gave the side road up')
      assert.ok(cars.some(side),'the side road is not empty')
      return
    }
    const now=new Map([...actors,...cars].map(a=>[a.id,a] as const))
    for(const [id,a] of known)if(!now.has(id)&&Math.hypot(a.x-focus.x,a.z-focus.z)<300)assert.fail(`${id} vanishes at ${a.x.toFixed()},${a.z.toFixed()} after ${i/10} s`)
    for(const [id,a] of now)if(!known.has(id)&&Math.hypot(a.x-focus.x,a.z-focus.z)<200)assert.fail(`${id} appears at ${a.x.toFixed()},${a.z.toFixed()} after ${i/10} s`)
    known=now as typeof known
  }
})
// The flow layer sorts roads into cells of 200 m, the controller into cells of 40 m.
const shifts=[0,1.7,95,104,191,199]
for(const ride of [false,true])for(let part=0;part<2;part++)test(`one layer drives each road${ride?' while the player rides past':''}, part ${part+1}`,()=>{
  shifts.forEach((dx,i)=>{if(i%2===part)watch(dx,shifts[(i*5+2)%shifts.length],ride)})
})
