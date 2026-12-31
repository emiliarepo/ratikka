import assert from 'node:assert/strict'
import {test} from 'node:test'
import {PerspectiveCamera} from 'three'
import {createPassage,ways,type Passage} from '../web/life/passages/index.js'
import {asematunneli} from '../web/life/passages/asematunneli.js'
import {centralBankAxis,centralBankFoot,centralBankLocal,centralBankRun,centralBankWorld} from '../web/stations/metro/central/bank-frame.js'
import {createEscalator,escalatorHeight} from '../web/stations/parts/escalator/index.js'
import {arrivals} from '../web/life/passages/arrivals.js'
import {asemaPlanLocal,asemaPlanWorld,onAsemaFloor} from '../web/stations/metro/central/asematunneli-east.js'
import {discColumns} from '../web/stations/metro/central/asematunneli-plan.js'
import type {Bodies} from '../web/life/metro-crowd/bodies.js'

type Drawn=Parameters<Bodies['draw']>[0]
const [ex,ey,ez]=asemaPlanWorld([415,1.6,200]),eye={x:ex,y:ey,z:ez}
function watch(passage:Passage,hour:number,seconds:number,see:(people:Drawn[],clock:number)=>void,camera?:PerspectiveCamera,at=eye){
  const walk=createPassage(passage)
  for(let i=0;i<seconds*10;i++){
    const people:Drawn[]=[]
    walk.update({clock:i/10,hour,eye:at,...camera?{camera}:{},walker:null},{draw(p){people.push({...p})}})
    see(people,i/10)
  }
  return walk
}
test('every way into Asematunneli leads to every other',()=>{
  const route=ways(asematunneli),ends=Object.keys(asematunneli.ends)
  for(const a of ends)for(const b of ends)if(a!==b)assert.ok(route(a,b).length>3,a+' to '+b)
  for(const {near} of asematunneli.windows??[])assert.ok(route('j',near).length>1,near)
})
test('people in Asematunneli keep clear of walls, shops and columns and never jump',()=>{
  const within=new Set(asematunneli.indoors?.map(({at:[x,,z]})=>x+','+z))
  let before=new Map<number,Drawn>(),seen=0,off=0
  watch(asematunneli,13,240,people=>{
    for(const p of people){
      const old=before.get(p.id)
      if(old)assert.ok(Math.hypot(p.x-old.x,p.y-old.y,p.z-old.z)<.35,'a jump at '+[p.x,p.y,p.z])
      const [x,,z]=asemaPlanLocal([p.x,p.y,p.z])
      if(p.y>.27||x<300||z<164||z>698||within.has(p.x+','+p.z))continue
      seen++
      if(!onAsemaFloor(p.x,p.z))off++
      for(const [a,b] of discColumns)assert.ok(Math.hypot(a-x,b-z)*.096>.6,'through the column at '+[a,b])
    }
    before=new Map(people.map(p=>[p.id,p]))
  })
  assert.ok(seen>10_000,'the passage has people: '+seen)
  assert.ok(off<seen*.002,off+' of '+seen+' off the open floor')
})
test('fewer people walk there late in the evening',()=>{
  const count=(hour:number)=>{let n=0;watch(asematunneli,hour,120,people=>{n+=people.length});return n/1200}
  const noon=count(16.5),night=count(23.5)
  assert.ok(noon>18,'by day '+noon)
  assert.ok(night>0&&night<noon/3,'at night '+night)
})
test('nobody comes or goes in front of the camera',()=>{
  const camera=new PerspectiveCamera(74,16/9,.1,500)
  camera.position.set(eye.x,eye.y,eye.z)
  const [x,y,z]=asemaPlanWorld([415,1.2,600])
  camera.lookAt(x,y,z)
  camera.updateMatrixWorld(true)
  const inside=({x,y,z}:Drawn)=>{
    const p=camera.position.clone().set(x,y+1,z),d=p.distanceTo(camera.position)
    p.project(camera)
    return d<60&&Math.abs(p.x)<.95&&Math.abs(p.y)<.95&&p.z<1
  }
  let before:Drawn[]=[]
  watch(asematunneli,13,180,(people,clock)=>{
    if(clock>.05){
      const now=new Set(people.map(p=>p.id)),old=new Set(before.map(p=>p.id))
      const level=(p:Drawn)=>Math.abs(p.y+.8)<.5
      // People come into view from behind the shops, so look at open floor only.
      const [open]=[(p:Drawn)=>{const [x,,z]=asemaPlanLocal([p.x,p.y,p.z]);return level(p)&&x>300&&x<455&&z>230&&z<560}]
      for(const p of before)if(!now.has(p.id))assert.ok(!(inside(p)&&open(p)),'left at '+[p.x,p.y,p.z])
      for(const p of people)if(!old.has(p.id))assert.ok(!(inside(p)&&open(p)),'came at '+[p.x,p.y,p.z])
    }
    before=people
  },camera)
})
test('somebody who comes down from the railway hall walks on through the passage',()=>{
  const walk=watch(asematunneli,13,1,()=>{}),{x,y,z}={x:-247.8,y:.25,z:-101.6}
  arrivals.add(30_000_123,[x,y,z])
  walk.update({clock:1,hour:13,eye,walker:null},{draw(){}})
  const p=walk.people.find(p=>p.id===30_000_123)
  assert.ok(p)
  const from=p.legs[0].path.at(0)
  assert.ok(Math.hypot(from.u-x,from.v-z)<.01)
})
test('a passage needs no more than its ends and the way between them',()=>{
  const passage:Passage={id:'plain',centre:[0,0,0],reach:60,rate:.5,open:()=>true,ends:{a:1,b:1},
    nodes:{a:[-40,4,0,.5],stair:[-20,0,0,.5],b:[40,0,0,.5]},links:[['a','stair'],['stair','b']]}
  let most=0
  watch(passage,16.5,60,people=>{most=Math.max(most,people.length);for(const p of people)assert.ok(p.y>=0&&p.y<=4)},undefined,{x:0,y:1.6,z:6})
  assert.ok(most>5)
})
test('guests sit in the cafés and somebody serves in the shops, all behind the glass',()=>{
  const indoors=asematunneli.indoors??[],seated=indoors.filter(p=>p.seat)
  for(const {at:[x,,z]} of indoors)assert.ok(!onAsemaFloor(x,z),'on the open floor at '+[x,z])
  for(const [i,a] of indoors.entries())for(const b of indoors.slice(i+1))assert.ok(Math.hypot(a.at[0]-b.at[0],a.at[2]-b.at[2])>.5,'two people in one place')
  assert.ok(indoors.length-seated.length>12)
  const [x,,z]=asemaPlanWorld([430,1,300]),sitting=(hour:number)=>{
    let n=0
    watch(asematunneli,hour,1,people=>{n=people.filter(p=>p.pose==='sit').length},undefined,{x,y:.8,z})
    return n
  }
  const noon=sitting(12.5),night=sitting(23.9)
  assert.ok(noon>=4&&noon<seated.length/2,'at noon '+noon)
  assert.equal(night,0)
})
test('people stand on the moving steps of Rautatientori, up on one side and down on the other',()=>{
  const rise=17.8,bank=createEscalator({run:centralBankRun,rise,width:7.2,quality:'light',lanes:4}),[tx,tz]=centralBankAxis
  bank.group.position.set(...centralBankFoot)
  bank.group.rotation.y=Math.atan2(-tz,tx)
  const [x,y,z]=centralBankWorld([centralBankRun/2,rise/2+1.6,0]),before=new Map<number,number[]>()
  let up=0,down=0
  watch(asematunneli,8,120,people=>{
    for(const p of people){
      const [s,h,d]=centralBankLocal([p.x,p.y,p.z]),old=before.get(p.id)
      if(old)assert.ok(Math.hypot(s-old[0],h-old[1],d-old[2])<.35,'a jump at '+[s,h,d])
      before.set(p.id,[s,h,d])
      if(s<.5||s>centralBankRun-.5||h>rise+.5)continue
      assert.ok(Math.abs(h-escalatorHeight(s,centralBankRun,rise))<.02,'off the steps at '+[s,h])
      assert.ok(Math.abs(Math.abs(d)-.9)<.35,'between two lanes at '+[s,d])
      if(old&&s>old[0]){up++;assert.ok(d>0)}
      if(old&&s<old[0]){down++;assert.ok(d<0)}
    }
  },undefined,{x,y,z})
  assert.ok(up>50&&down>50,up+' up and '+down+' down')
  bank.dispose()
})
