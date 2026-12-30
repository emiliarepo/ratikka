import {finish,fitCuts} from '../web/stations/rail/ground-cuts.js'
import {StationBatch} from '../web/stations/rail/station-batch.js'
import assert from 'node:assert/strict'
import {Group} from 'three'
import {haaga} from '../web/stations/rail/haaga.js'
import {Batch,xyz} from '../web/render/mesh.js'
import type {Myyrmaki} from '../web/stations/rail/myyrmaki.js'
import {westVantaa,islands} from '../web/stations/rail/west-vantaa.js'

// Sign labels need a canvas in the browser. The walking fixture only exercises geometry.
Object.defineProperty(globalThis,'document',{configurable:true,value:{
  createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})
}})
for(const a of islands){
  const root=new Group(),m=new StationBatch()
  const make=(ids:string[])=>westVantaa(new Set(ids),undefined,m,root,(_x,_z,y)=>y,undefined)
  assert.deepEqual(make([a.id]).roofs,[])
  const station=make([a.id,a.other])
  assert.deepEqual(station.roofs,[a.roof])
  assert.ok(m.p.every(Number.isFinite))
  const p={...a,tx:a.dx,tz:-Math.sqrt(1-a.dx*a.dx)}
  const atStreet=(r:number,s:number)=>{
    const [x,y,z]=xyz(p,r,a.street-a.y,s)
    return m.solid.meets(x,z,y)
  }
  for(const side of [-1,1]){
    for(const r of [4,8,12,16]){
      assert.ok(atStreet(side*r,-17.9),a.name+' passage back wall')
      assert.ok(atStreet(side*r,-14.1),a.name+' passage front wall')
    }
    for(let r=0;r<=20;r+=.2)assert.ok(!atStreet(side*r,-16),a.name+' pavement to hall')
    assert.ok(atStreet(side*2.83,-9),a.name+' stair hall wall')
  }
  assert.ok(atStreet(0,-17.96),a.name+' wall opposite the stairs')
  assert.ok(!atStreet(-1.27,-14),a.name+' stair foot')
  assert.ok(atStreet(.1,-8),a.name+' wall under the stairs')
  assert.ok(!atStreet(.1,-15),a.name+' turn from the stairs to the lift')
  for(let s=-16;s<=-3.5;s+=.2)assert.ok(!atStreet(1.48,s),a.name+' lift approach')
  for(const hz of [15,60]){
    const [x,y,z]=xyz(p,1.48,0,-2.1),walker={x,y,z}
    assert.equal(station.canSave(walker),false)
    for(const to of [a.street,a.y]){
      assert.ok(station.lift(walker,true)?.handled)
      for(let i=0;i<hz*8;i++)station.advanceStreetLifts(walker,1/hz)
      assert.ok(Math.abs(walker.y-to)<.01)
    }
    let h=a.y
    for(let i=0;i<=150;i++){
      const [x,,z]=xyz(p,-1.27,0,-1-i*.1)
      const hit=station.surface(x,z,h)
      assert.ok(hit&&Math.abs(hit.y-h)<.21)
      h=hit.y
    }
    assert.ok(Math.abs(h-a.street)<.01)
  }
  station.dispose()
}
// The mirrored pavilions share a passage but have separate lift clocks.
const hall:Myyrmaki['hall']={id:'hall',center:[0,29,0],dir:[0,-1],width:18,length:29,bottom:0,top:5}
const my:Myyrmaki={hall,one:hall,two:hall,
  west:{...hall,id:'west',deck:34.8,stairs:[[-12,13],[-12,0]]},
  east:{...hall,id:'east',deck:34.9,stairs:[[12,-13],[12,0]]}}
const batch=new StationBatch()
const station=westVantaa(new Set(),my,batch,new Group(),(_x,_z,y)=>y,undefined)
// The moving steps and lift cars can be elsewhere when the ground is fitted.
const {removed}=finish(fitCuts(station.cuts,[],{x:-96,z:-96,h:new Int16Array(193*193).fill(3500)}))
for(const side of [-1,1]){
  assert.ok(removed(side*12,side*2.61),'lift shaft')
  for(const offset of [1.76,2.96])for(let s=1.86;s<11.92;s+=.25)
    assert.ok(removed(side*(12-offset),-side*s),'moving steps')
  assert.ok(!removed(side*14,side*2.61),'outside the pavilion')
}

// Halfway up each Liesikuja ramp, the rails stop a sideways step but leave the centre clear.
for(const [x,y,z] of [[-5051.04,33.22,-10320.07],[-5036.82,33.09,-10320.68]]){
  assert.ok(!batch.solid.meets(x,z,y))
  for(const side of [-1,1])assert.ok(batch.solid.stops([x,y,z],x+side,z),'Liesikuja ramp railing')
}
for(const side of [-1,1]){
  const walker={x:side*12,y:side<0?34.8:34.9,z:side*2.61}
  const top=walker.y
  for(const [hz,target] of [[15,29],[60,top]]){
    assert.ok(station.lift(walker,true)?.handled)
    for(let i=0;i<hz*8;i++)station.advanceStreetLifts(walker,1/hz)
    assert.equal(walker.y,target)
  }
  for(const hz of [15,60]){
    for(const direction of [1,-1]){
      const x=side*(12-2.36+direction*.62)
      const rider={x,y:direction>0?29:top,z:-side*(direction>0?1.9:11.9)}
      for(let i=0;i<hz*25;i++){
        station.advanceStreetLifts(rider,1/hz)
        const floor=station.surface(x,rider.z,rider.y)
        assert.ok(floor&&!floor.blocked&&Math.abs(floor.y-rider.y)<.01)
      }
      assert.equal(rider.y,direction>0?top:29)
      assert.ok(Math.abs(rider.z+side*(direction>0?11.92:1.86))<.05)
    }
    const stairs={x:side*12,y:32,z:-side*6.5}
    station.advanceStreetLifts(stairs,1/hz)
    assert.equal(stairs.z,-side*6.5)
  }
  assert.equal(station.surface(side*9,side*.55,top)?.y,top)
}
assert.equal(station.surface(0,29,29)?.kind,'passage')
assert.equal(station.surface(0,29,34),undefined)
station.dispose()

// Packed Uomatie lindens on either side of the south entrance.
{
  const a=islands[0]
  const station=(ids:string[])=>westVantaa(new Set(ids),undefined,new StationBatch(),new Group(),(_x,_z,y)=>y,undefined)
  const open=station([a.id,a.other]),absent=station([])
  for(const tree of [[-5078.06,31.58,-11188.2,12.5],[-5108.7,32.14,-11174.08,12.4],[-5106.66,31.81,-11172.7,11.2]] as const){
    assert.equal(open.keepPlant(tree),false)
    assert.equal(absent.keepPlant(tree),true)
  }
  assert.equal(open.keepPlant([-5110.6,32.41,-11183.41,10.4]),true)
}

// The eastern Kannelmäki platform climbs past the sill. A walker meets glass but can leave through the gap.
{
  const m=new StationBatch(),glass=new Batch()
  const p={x:-3800.71,z:-7764.3,y:24.56,tx:-.841,tz:-Math.sqrt(1-.841**2)}
  haaga(new Set(['w22889185']),m,new Group(),glass,()=>p.y+.15)
  assert.ok(glass.i.length>0)
  const blocked=(r:number,s:number)=>{
    const [x,y,z]=xyz(p,r,.15,s)
    return m.solid.meets(x,z,y)
  }
  assert.ok(blocked(7.33,34))
  assert.ok(!blocked(5.5,34))
  assert.ok(!blocked(7.33,4.4))
}
Reflect.deleteProperty(globalThis,'document')
