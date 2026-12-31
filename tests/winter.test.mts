import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,BufferAttribute,Group,Texture,InstancedBufferGeometry,Mesh} from 'three'
import {Cab,SANDING,STEP} from '../web/travel/drive.js'
import {Route,type Point} from '../web/core/route.js'
import {bankSurface,createBanks,layBanks,railMap,type Raised} from '../web/life/winter/banks.js'
import {Levels} from '../web/town/ground/spatial.js'
import {roofLip} from '../web/life/winter/roofs.js'
import {exhales} from '../web/life/winter/breath.js'
import {clearsSnow} from '../web/life/winter/plough.js'
import {overlaps,type Foreign} from '../web/life/traffic/index.js'
import {Crossing,pavement} from '../web/life/winter/crossing.js'
import {findSite,LATERAL,ParkedCar,type Cue,type Street} from '../web/life/winter/parked.js'
import {createPuffs} from '../web/life/winter/puffs.js'
import {skyUniforms} from '../web/render/weather.js'

const air=()=>({...skyUniforms(),grains:{value:new Texture()}})

const line=(stops=[10,1490])=>new Route('test-0',{line:'12',destination:'Test',length:1500,first:10,last:1490,
  points:Array.from({length:1501},(_,x):Point=>[x,0,0]),speed:Array(1501).fill(50),
  stops:stops.map((s,i)=>({s,side:1,code:'H'+i,name:'Stop '+i})),serviceCount:stops.length})

// One tile: tracks along z=60, a street from z=64 to 76, lawns on both sides
// and a platform between x=100 and 130. A zebra crosses at x=40.
function tile(){
  const factor=1,dim=196,ground=new Uint8Array(dim*dim)
  for(let k=0;k<192;k++)for(let i=0;i<192;i++){
    const id=k>=58&&k<62?13:k>=64&&k<76?7:i>=100&&i<130&&k>=62&&k<64?16:0
    ground[(k+1)*dim+i+1]=id
  }
  return {key:'0_0',x:0,z:0,dim,factor,h:new Int16Array(193*193),ground,blocked:new Uint8Array(Math.ceil(193**2/8)),
    props:[['zebra',40,0,70,0,12,1]]} as unknown as Parameters<typeof layBanks>[0]
}

test('a plough leaves banks beside the street and never on the rails, a crossing or a platform',()=>{
  const t=tile(),rails=railMap({'12-0':{points:Array.from({length:193},(_,x)=>[x,0,60])}}),heaps=layBanks(t,rails)
  assert(heaps.length>150,String(heaps.length))
  for(const h of heaps){
    assert(Math.abs(h.z-60)-h.wide>=1.2,'too close to the rails')
    assert(h.z<64||h.z>76,'in the carriageway')
    assert(Math.hypot(h.x-40,h.z-70)>8,'on the crossing')
    assert(h.x<100||h.x>=130||h.z<61||h.z>64,'on the platform')
    assert(heaps.some(o=>o!==h&&Math.hypot(o.x-h.x,o.z-h.z)<3),'a mound on its own')
  }
  assert.deepEqual(layBanks(t,rails),heaps,'the same snow on every visit')
})

test('a straight kerb has distinct loads of snow with low gaps between them',()=>{
  const heaps=layBanks(tile(),railMap({})).filter(h=>h.z>76&&h.x>60&&h.x<180&&h.next)
  const top=heaps.map(h=>h.y+h.high)
  assert.ok(top.some(y=>y<=0),'the blade runs empty')
  assert.ok(top.some(y=>y>.28),'full heaps remain')
  assert.ok(heaps.filter(h=>h.next&&Math.abs(h.y+h.high-h.next.y-h.next.high)>.07).length>10)
})

test('street furniture keeps clear across cell boundaries and on a return to the same square',()=>{
  const points=[[-1,1,0],[1,1,0],[23,1,0],[25,3,0],[25,3,12],[23,3,12],[1,3,12]]
  const make=(vehicle:string)=>createBanks(air(),{route:{points,vehicle}})
  const tram=make('tram'),train=make('sm5')
  assert.equal(tram.clearOfTracks(-1,1,-1),false)
  assert.equal(tram.clearOfTracks(24,2,0),false)
  assert.equal(tram.clearOfTracks(24,6,0),true,'another level')
  assert.equal(tram.clearOfTracks(2,3,12),false,'last segment after returning')
  assert.equal(tram.clearOfTracks(10,1,4),true)
  assert.equal(train.clearOfTracks(10,1,4),false,'the train needs more room')
})

test('a bank is one ridge that breaks only at a crossing or a platform',()=>{
  const t=tile(),cells=layBanks(t,railMap({}))
  const at=new Map(cells.map(h=>[h.x+'_'+h.z,h]))
  assert.equal(at.size,cells.length,'the same snow twice')
  for(const h of cells)if(h.next&&h.next.x<192){
    const {next:_a,...end}=h.next,{next:_b,...same}=at.get(end.x+'_'+end.z)??assert.fail('the ridge runs on to nothing')
    assert.deepEqual(end,same,'neighbouring steps disagree about where they meet')
    assert(!(Math.min(h.x,end.x)<40&&Math.max(h.x,end.x)>40),'a ridge over the crossing')
  }
  // The far kerb breaks at the crossing, the near one also at the platform. Each end runs out into the ground.
  const ends=(far:boolean)=>cells.filter(h=>h.high===0&&h.z>70===far).map(h=>Math.round(h.x)).sort((a,b)=>a-b)
  assert.equal(ends(true).length,2)
  assert.equal(ends(false).length,4)
  assert(ends(true)[1]-ends(true)[0]>8,'no gap at the crossing')
})

test('banks stand far ahead of the eye, and rise from the ground where they come in late',()=>{
  const street=tile(),far={...tile(),key:'1_0',x:192},banks=createBanks(air(),{})
  const shown=()=>banks.group.children.filter((o):o is Mesh<InstancedBufferGeometry>=>o instanceof Mesh&&o.visible)
  const beyond=(o:Mesh)=>o.geometry.boundingSphere!.center.x>192
  const eye={x:-20,z:70}
  let now=0
  const step=(active:Map<string,{tile:typeof street}>)=>{banks.update(eye,active,true,true,now+=1000/60);return shown()}
  // The first tile is there at once, as after a jump.
  const first=step(new Map([['0_0',{tile:street}]]))
  assert.ok(first.length&&first.every(o=>o.matrixWorld.elements[13]===0))
  // Only the quarters close by have clods, and every bank is drawn once.
  const corners=(o:Mesh)=>o.geometry.index!.count
  const plain=Math.min(...banks.group.children.map(o=>corners(o as Mesh)))
  assert.ok(first.some(o=>corners(o)>plain))
  for(const o of first)assert.equal(corners(o)>plain,o.geometry.boundingSphere!.center.x<96)
  assert.equal(first.reduce((sum,o)=>sum+o.geometry.instanceCount,0),banks.heaps)
  const ridge=layBanks(street,railMap({})).find(h=>h.high>.3&&h.next)!
  assert.ok(bankSurface(street,ridge.x,ridge.y,ridge.z)>ridge.y+.1)
  assert.equal(bankSurface(street,40,0,70),0)
  // The next one is 212 m away. It has one draw, and never jumps.
  const both=new Map([['0_0',{tile:street}],['1_0',{tile:far}]])
  let before:number|undefined
  for(let n=0;n<600&&before!==0;n++){
    const next=step(both).find(beyond)
    if(!next)continue
    const y=next.matrixWorld.elements[13]
    if(before===undefined)assert(y<-1,'it starts below the ground')
    else assert(y>=before&&y-before<.1,`a jump from ${before} to ${y}`)
    before=y
  }
  assert.equal(before,0,'it stands at last')
  assert.equal(shown().filter(beyond).length,1,'one draw for a tile far away')
  const laid=banks.heaps
  assert(laid>200)
  // Nothing is left of a tile that goes, or of a street without winter.
  step(new Map([['0_0',{tile:street}]]))
  assert(banks.heaps<laid*.6)
  banks.update(eye,both,false,true,now)
  assert.equal(banks.group.children.length,0)
  assert.equal(bankSurface(street,ridge.x,ridge.y,ridge.z),ridge.y)
  banks.dispose()
})

test('a slanted kerb leaves no hole in the bank',()=>{
  for(const slope of [.2,.4,.6,.8,1,1.3]){
    const t=tile()
    t.props=[]
    for(let k=0;k<192;k++)for(let i=0;i<192;i++)t.ground[(k+1)*t.dim+i+1]=Math.abs(i-30-k*slope)<9?7:0
    const cells=layBanks(t,railMap({}))
    const middle=(h:{x:number;z:number})=>h.z>8&&h.z<184&&h.x>8&&h.x<184
    // A short side row may start or stop, but only beside a ridge that carries on at full height.
    const led=new Set(cells.flatMap(h=>h.next?[h.next.x+'_'+h.next.z]:[]))
    const loose=cells.filter(h=>middle(h)&&(!h.next||!led.has(h.x+'_'+h.z)||h.high===0))
    const passed=(h:(typeof cells)[number])=>cells.some(a=>a!==h&&a.next&&a.high>0&&a.next.high>0&&(a.next.x!==h.x||a.next.z!==h.z)&&
      [0,.25,.5,.75,1].some(f=>Math.hypot(a.x+(a.next!.x-a.x)*f-h.x,a.z+(a.next!.z-a.z)*f-h.z)<1))
    assert.deepEqual(loose.filter(h=>!passed(h)).map(h=>[h.x,h.z]),[],'the bank dips at slope '+slope)
    // Every point of the kerb has a step of the ridge passing close by.
    for(let z=10;z<182;z++)for(const side of [-9,9]){
      const x=30+z*slope+side
      if(middle({x,z}))assert(cells.some(({next,...h})=>next&&Math.hypot((h.x+next.x)/2-x,(h.z+next.z)/2-z)<2.4),'hole at '+x+', '+z)
    }
  }
})

test('no snow lies on a wall beside the street',()=>{
  const lay=(t:ReturnType<typeof tile>)=>layBanks(t,railMap({}))
  const wall=tile(),bank=tile(),far=(h:{x:number;z:number})=>h.z>70&&h.x>90&&h.x<150
  // Beyond the far kerb the ground stands four metres up, or climbs a gentle verge.
  for(let k=77;k<=192;k++)for(let i=90;i<=150;i++){
    wall.h[k*193+i]=400
    bank.h[k*193+i]=Math.min(400,(k-76)*20)
  }
  const laid=lay(wall)
  assert.deepEqual(laid.filter(h=>far(h)||h.y>.7),[])
  for(const {next,...h} of laid)if(next)assert(Math.abs(next.y-h.y)<=.6*Math.hypot(next.x-h.x,next.z-h.z),'a ridge climbs the wall')
  assert(laid.some(h=>h.z>70&&h.x>155),'the bank goes on past the wall')
  assert(lay(bank).filter(far).length>20,'a verge keeps its snow')
})

test('no snow lies under a stop platform or pokes through it',()=>{
  const t=tile(),track=Array.from({length:193},(_,x)=>[x,0,60,1,0]),rails=railMap({'12-0':{points:track}})
  const lay=(raised?:Raised)=>layBanks(t,rails,raised)
  // The platform is a slab beside the track, over plain lawn.
  const levels=new Levels({bridges:[],platforms:[{track:'12-0',code:'H1',s:160,side:-1,width:2.4,start:140,end:180,points:track.slice(140,181)}]})
  const under=(h:{x:number;z:number})=>h.x>140&&h.x<180&&h.z<60&&h.z>60-1.35-2.4
  const before=lay(),after=lay((x,z,y)=>levels.at(x,z,y))
  assert(before.some(under),'the bank beside the rails runs under the platform')
  const reach=(h:(typeof after)[number])=>[h.z-h.wide,h.z,h.z+h.wide].some(z=>under({x:h.x,z}))
  assert.deepEqual(after.filter(reach),[])
  const away=(h:{x:number;z:number})=>h.z>60||h.x<130||h.x>190
  assert.deepEqual(after.filter(away).map(h=>[h.x,h.z]),before.filter(away).map(h=>[h.x,h.z]),'the other banks stay')
})

test('snow hangs over the open edges of a roof and nowhere else',()=>{
  const roof=new BoxGeometry(10,4,8),n=roof.getAttribute('position').count
  roof.setAttribute('houseInfo',new BufferAttribute(new Float32Array(n*4).fill(-1),4))
  const {position,index}=roofLip(roof,0,0)
  assert(index.length>0)
  let out=0
  for(let i=0;i<position.length;i+=3){
    assert(position[i+1]>1.9&&position[i+1]<2.5,'at roof height')
    assert(Math.abs(position[i])<5.2&&Math.abs(position[i+2])<4.2,'close to the wall')
    if(Math.abs(position[i])>5.01||Math.abs(position[i+2])>4.01)out++
  }
  assert(out>0,'overhangs the wall')
  for(const i of index)assert(i<position.length/3)
  roof.getAttribute('houseInfo').array.fill(1)
  assert.equal(roofLip(roof,0,0).index.length,0,'walls stay bare')
})

test('sand stops the wheels slipping for a while and only where it helps',()=>{
  const run=(sand:boolean)=>{
    const cab=new Cab(line(),50,{holding:false})
    cab.rail=()=>'leaves'
    for(let i=0;i<120*3&&cab.slip<=.35;i++)cab.step(STEP,{power:1})
    assert(cab.slip>.35)
    if(sand)assert.equal(cab.dropSand(),true)
    for(let i=0;i<120*5;i++)cab.step(STEP,{power:1})
    return cab
  }
  const bare=run(false),sanded=run(true)
  assert(sanded.slip<.05,String(sanded.slip))
  // The bare one gets sand too, a moment later, from its slip control.
  assert(sanded.speed>bare.speed+.1,`${sanded.speed} after ${bare.speed}`)
  assert.equal(sanded.dropSand(),true,'more sand while it runs out')
  assert.equal(sanded.dropSand(),false,'not twice at once')
  for(let i=0;i<120*(SANDING+1);i++)sanded.step(STEP,{power:1})
  assert.equal(sanded.sand,0)
  const dry=new Cab(line(),50,{speed:5,holding:false})
  assert.equal(dry.dropSand(),false,'dry rails need none')
  assert.equal('sand' in bare.save(),false,'saves keep their shape')
})

test('everyone breathes at a steady pace, and faster when they run',()=>{
  const count=(speed:number)=>{let n=0;for(let t=0;t<60;t+=.05)n+=Number(exhales(7,speed,t,t+.05));return n}
  assert(count(0)>=11&&count(0)<=17,String(count(0)))
  assert(count(4)>count(0)*1.6)
  const puffs=createPuffs()
  puffs.add('breath',500000,0,0,0,0,0,0,1,.1,.3,.5)
  puffs.update(500000.5,0);assert.equal(puffs.mesh.visible,true)
  puffs.update(500002,0);assert.equal(puffs.mesh.visible,false,'no draw call without anything to draw')
  puffs.dispose()
})

test('the first steam cloud asks for its upload at the door, then fades from the shared batch',()=>{
  const puffs=createPuffs()
  puffs.add('steam',61217,551,20,-1920,0,1.3,-2.6,2.4,.8,2,.97)
  puffs.update(61217.5,0)
  assert.deepEqual(puffs.mesh.geometry.boundingSphere?.center.toArray(),[551,20,-1920])
  assert.equal(puffs.mesh.visible,true)
  puffs.update(61220,0)
  assert.equal(puffs.mesh.visible,false)
  puffs.dispose()
})

test('about one car in forty clears snow',()=>{
  let n=0
  for(let id=0;id<8000;id++)n+=Number(clearsSnow({id,type:'car'}))
  assert(n>130&&n<270,String(n))
  assert.equal(clearsSnow({id:1,type:'cycle'}),false)
})

// A street with a house wall 11 m to the right of the track.
const street:Street={surface:(_x,z)=>({y:0,id:z>5?6:7,blocked:z>11}),crossing:()=>Infinity}

test('a parked car stands beside a straight street, clear of stops and crossings',()=>{
  const route=line([10,400,1490]),site=findSite(route,street,300,700)
  assert(site)
  assert(Math.abs(site.s-400)>=44)
  assert(site.way[0][1]>9&&site.way[0][1]<11,'the owner lives by the wall')
  assert.equal(findSite(route,{...street,crossing:()=>3},300,700),null)
  assert.equal(findSite(route,{...street,surface:()=>({y:0,id:0})},300,700),null,'not on a lawn')
  assert.equal(findSite(route,{...street,surface:(_x,z)=>({y:0,id:7,blocked:z>2.5})},300,700),null,'no room')
})

function approach(hz:number,act:(car:ParkedCar,time:number)=>void,tram={s:500,speed:0}){
  const route=line(),site=findSite(route,street,700,900)
  assert(site)
  const cues:Cue[]=[],car=new ParkedCar(route,site,c=>cues.push(c)),cab=new Cab(route,tram.s,{holding:false})
  let time=0
  for(;time<400&&car.phase!=='gone';time+=1/hz){
    const room=car.room(cab.s,17),v=cab.speed
    for(let i=0;i<120/hz;i++)cab.step(STEP,room<v*v/1.8+v*1.6+2?{brake:1}:{power:cab.speed<9?.6:0})
    act(car,time)
    car.update(1/hz,cab)
    if(car.phase!=='leaving')assert(cab.s+17<=car.s-2.25,'the tram stops short of the car')
  }
  return {time,cues,car,cab}
}

for(const hz of [15,60])test(`a reported car is gone within a minute at ${hz} Hz`,()=>{
  let stopped=NaN
  const {time,cues,car}=approach(hz,(c,t)=>{if(c.waiting&&!c.rings){stopped=t;c.ring();assert.equal(c.report(),true)}})
  assert.equal(car.phase,'gone')
  assert(time-stopped<60,String(time-stopped))
  assert.deepEqual(cues,['seen','stopped','window','report','sauna','engine','away'])
  assert.equal(car.room(0,17),Infinity)
})
test('the car also goes when the driver only rings, does nothing or never arrives',()=>{
  assert(approach(15,c=>{if(c.waiting)c.ring()}).time<200)
  assert.equal(approach(15,()=>{}).car.phase,'gone')
  const route=line(),site=findSite(route,street,700,900)
  assert(site)
  const car=new ParkedCar(route,site)
  let t=0
  for(;t<400&&car.phase!=='gone';t+=.1)car.update(.1,{s:500,speed:0})
  assert(t<320,String(t))
  const other=new ParkedCar(route,site)
  other.hurry()
  for(t=0;t<60&&other.phase!=='gone';t+=.1)other.update(.1,{s:500,speed:0})
  assert(t<35,'makes way at once for another line')
})
test('the car blocks the track and its owner walks from the wall to the door',()=>{
  const route=line(),site=findSite(route,street,700,900)
  assert(site)
  assert(LATERAL-.93<1.2,'reaches into the tram’s path')
  const car=new ParkedCar(route,site)
  car.report()
  let last:{x:number;z:number}|null=null,steps=0
  for(let t=0;t<14;t+=1/30){
    car.update(1/30,{s:site.s-25,speed:0})
    const o=car.owner()
    if(o&&last){
      const dx=o.x-last.x,dz=o.z-last.z,d=Math.hypot(dx,dz)
      assert(d<.2,'no jumps')
      if(d>.05&&steps++>0)assert((dx*-Math.sin(o.yaw)+dz*-Math.cos(o.yaw))/d>.6,'faces the way')
    }
    if(o)last=o
  }
  assert(steps>20&&last)
  assert(Math.hypot(last.x-site.s,last.z)<1.6)
})

test('the visitors must have an unbroken path to a pavement',()=>{
  const route=line()
  assert.ok(pavement(route,street,500)!>5)
  assert.equal(pavement(route,{...street,surface:(_x,z)=>({y:0,id:z>5?6:7,blocked:z>3&&z<4})},500),undefined)
  assert.equal(pavement(route,{...street,surface:()=>({y:0,id:7})},500),undefined)
})

for(const kind of ['geese','movers'] as const)for(const hz of [15,60])test(kind+' clear the track with or without a bell at '+hz+' Hz',()=>{
  const route=line()
  for(const ring of [true,false]){
    const crossing=new Crossing(route,500,kind,6),tram={s:480,speed:0}
    assert.equal(crossing.room(484,14),0)
    crossing.update(1/hz,tram)
    if(ring)crossing.ring()
    for(let i=0;i<hz*5;i++)crossing.update(1/hz,tram)
    assert.equal(crossing.clear,ring)
    for(let i=0;i<hz*40;i++)crossing.update(1/hz,tram)
    assert.equal(crossing.room(484,14),Infinity)
  }
})

test('street traffic waits along the crossing and gets the road back afterwards',()=>{
  const route=line(),crossing=new Crossing(route,500,'geese',7)
  const boxes:Foreign[]=[],streetLife={group:new Group(),wildlife:{crossing:[]},extra:{people:[],boxes}}
  const car={...route.pose(500,4),w:.9,h:2.1}
  crossing.draw(streetLife,street)
  assert.ok(boxes.some(box=>overlaps(box,car)))
  crossing.hurry()
  crossing.update(5,{s:460,speed:0})
  boxes.length=0
  crossing.draw(streetLife,street)
  assert.equal(boxes.length,0)
})

import {movers} from '../web/life/winter/movers.js'
import {moverId} from '../web/life/winter/crossing.js'

test('the same movers rest clear of the doors, and never appear beside their crossing',()=>{
  const stop={track:'test-0',code:'H0102',side:1,width:4.17,start:470,end:530,s:500,points:[]}
  const move=movers([stop],{'test-0':line()},{surface:()=>({source:stop.code,y:.27,kind:'platform',blocked:false})})
  const eye={x:492,y:2,z:0},tram={...eye,y:0,speed:0,doors:1}
  let sofa:ReturnType<typeof move>
  function at(t:number,near=false){
    const people:Parameters<typeof move>[2]=[]
    sofa=move(43200+t,eye,people,t>=14?[tram]:[],near?eye:undefined)
    return people
  }
  const carrying=at(0)
  assert.deepEqual(carrying.map(p=>p.id),[moverId(-1),moverId(1)])
  assert(carrying.every(p=>p.pose==='walk'&&p.hands))
  const height=sofa!.y
  const rest=at(13)
  assert(sofa!.y<height-.4)
  assert(rest.every(p=>p.pose==='sit'&&p.z>4&&p.speed===0))
  assert.notDeepEqual(at(14)[0].look,rest[0].look)
  assert(at(17).every(p=>p.pose==='sit'&&p.look![1]<-.6))
  assert.deepEqual(at(23),rest)
  assert.equal(at(24,true).length,0)
  assert.equal(sofa,undefined)
})
