import {createHash} from "node:crypto"
import test from 'node:test'
import assert from 'node:assert/strict'
import {InstancedMesh} from 'three'
import {plan,sample,demand,giveWay} from '../web/matkustajat/flow.js'
import {createTravellers} from '../web/matkustajat/index.js'

const data={pads:Array.from({length:19},(_,i)=>({
  track:i+1,x:-7*i,side:i%2?1:-1,z:i<3?-317:i<11?-142:-271
}))}
const station={stock:[2,5,7,10,13,15,18].map(i=>({pad:data.pads[i-1]})),
  surface:()=>({kind:'platform',blocked:false,y:4.1})}

test('peak demand, late service, waiting groups and occupied tracks',()=>{
  const people=plan(station,data)
  const count=(h:number)=>people.filter(p=>p.rank<demand(h)).length
  assert.ok(count(8)>count(12)&&count(16.5)>count(6)&&count(6)>count(2))
  assert.ok(count(2)>0)
  assert.ok(people.some(p=>p.bag&&people.some(q=>q.id===p.id+1&&q.rank===p.rank)))
  const moving=(track:number)=>people.filter(p=>p.speed&&Math.floor(p.id/1000)===track).length
  assert.ok(moving(5)>moving(6))
  assert.equal(new Set(people.map(p=>p.id)).size,people.length)
  assert.equal(plan(station,null).length,0)
  assert.equal(plan({...station,surface:()=>({kind:'track',blocked:true})},data).length,0)
})

test('15 and 60 Hz agree through turns and loop boundaries',()=>{
  const people=plan(station,data)
  for(const p of people.filter(p=>p.speed&&p.id%1000===0)){
    let a=sample(p,0)
    assert.ok(p.path)
    const duration=Math.ceil(p.path.period/p.speed)
    for(let i=1;i<=duration*60;i++){
      const b=sample(p,i/60)
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<=p.speed/60+1e-10)
      assert.ok(Math.cos(a.yaw-b.yaw)>.99)
      if(i%4===0){
        const slow=sample(p,(i/4)/15)
        assert.equal(slow.x,b.x)
        assert.equal(slow.z,b.z)
      }
      a=b
    }
  }
})

test('player clearance checks walkability, and cannot displace onto a track',()=>{
  const player={x:1,z:1}
  const a={...player,yaw:0}
  assert.ok(giveWay(a,player,station))
  assert.ok(Math.hypot(a.x-player.x,a.z-player.z)>=.9)
  assert.equal(giveWay({...player,yaw:0},player,{surface:()=>null}),false)
  assert.equal(giveWay({...player,yaw:0},player,{...station,blocks:()=>true}),false)
})

test('station-only rendering, camera culling and disposal',()=>{
  const t=createTravellers(station,data),eye={x:-240,y:0,z:-195}
  for(const hz of [15,60]){
    for(let i=0;i<8;i++)t.update({hour:8,clock:28800+i/hz,season:'winter',walker:eye},eye)
    let instances=0
    t.group.traverseVisible(m=>{
      if(!(m instanceof InstancedMesh))return
      instances+=m.count
      assert.ok(m.instanceMatrix.array.subarray(0,m.count*16).every(Number.isFinite))
    })
    assert.ok(instances>0)
  }
  t.update({time:80,hour:14},{x:0,y:0,z:0})
  assert.equal(t.group.visible,false)
  t.dispose()
  assert.equal(t.group.children.length,0)
})
test('fixed-time passenger scenes match the original JS',()=>{
  const eye={x:-240,y:5.7,z:-195}, t=createTravellers(station,data)
  const snapshots=[]
  for(const [hour,time,season] of [[8,28800,'winter'],[8,28800.02,'winter'],[12,43200,'summer']] as const){
    t.update({hour,time,season,walker:eye},eye)
    const h=createHash('sha256')
    t.group.traverseVisible(mesh=>{
      if(!(mesh instanceof InstancedMesh))return
      h.update(String(mesh.count)+':')
      for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
        if(!attr)continue
        const data=attr.array.subarray(0,mesh.count*attr.itemSize)
        h.update(Buffer.from(data.buffer,data.byteOffset,data.byteLength))
      }
    })
    snapshots.push(h.digest('hex'))
  }
  t.dispose()
  assert.deepEqual(snapshots,[
    '7a419f432700b34d078b502e03be6050fcbcdd4696a32f859abfb45d6bcfbbef',
    'b0eed2d719d38e01403f0439f530df508db2e5e0ab10dcfee8a669059043308b',
    'd05efbf7564decacd816b50880c0b1e35ac9a761997120e6d724e8fc08845cd6'
  ])
})
