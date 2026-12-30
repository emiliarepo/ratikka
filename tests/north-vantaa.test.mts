import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group} from 'three'
import {mockCanvas} from './station-canvas.mjs'
import {finish} from '../web/stations/rail/ground-cuts.js'
import {StationBatch} from '../web/stations/rail/station-batch.js'
import {northVantaa,northIsland,northOpenings,stations} from '../web/stations/rail/north-vantaa.js'
import {islandPaving} from '../web/stations/rail/main-line.js'
import {Batch,xyz,type Point} from '../web/render/mesh.js'

test('Only common island edges lose their warning stripe',()=>{
  const a:Point=[0,37,0],b:Point=[0,37,10],c:Point=[-5,37,10],d:Point=[5,37,10]
  const west={ids:['w479872576'],points:[a,b,c,a]},east={ids:['w89890674'],points:[b,a,d,b]}
  assert.equal(northIsland(west,[west]),west)
  assert.deepEqual(northIsland(west,[west,east]).seams,[0])
  assert.deepEqual(northIsland(east,[west,east]).seams,[0])
  const split={...east,points:[b,[0,37,4] as Point,a,d,b]}
  assert.deepEqual(northIsland(split,[west,split]).seams,[0,1])
  assert.deepEqual(northIsland(west,[west,split]).seams,[0])
  const unrelated={...west,ids:['w166810743']}
  assert.equal(northIsland(unrelated,[unrelated,east]),unrelated)
})

test('Vehkala leaves both stairways and lift shafts open between continuous boarding lanes',()=>{
  const openings=northOpenings(['w311774580'])
  assert.ok(openings)
  const {pose,holes}=openings,m=new Batch()
  const a=xyz(pose,-5,0,-5),b=xyz(pose,5,0,-5),c=xyz(pose,5,0,75),d=xyz(pose,-5,0,75)
  islandPaving(m,[a,b,c],openings)
  islandPaving(m,[a,c,d],openings)
  function paved([x,,z]:Point){
    for(let i=0;i<m.i.length;i+=3){
      const cross=[0,1,2].map(j=>{
        const u=m.i[i+j]*3,v=m.i[i+(j+1)%3]*3
        return (m.p[v]-m.p[u])*(z-m.p[u+2])-(m.p[v+2]-m.p[u+2])*(x-m.p[u])
      })
      if(cross.every(n=>n>=0)||cross.every(n=>n<=0))return true
    }
    return false
  }
  assert.equal(holes.length,4)
  for(const {r,s} of holes)assert.equal(paved(xyz(pose,r,0,s)),false)
  for(const r of [-4,4])for(let s=0;s<70;s++)assert.ok(paved(xyz(pose,r,0,s)))
  for(const station of stations.filter(s=>s.name!=='Vehkala'))assert.equal(northOpenings(station.ids),undefined)
})

test('Bridge rails stop a sideways step and leave the way to each stair and lift open',()=>{
  mockCanvas()
  for(const station of stations){
    if(station.name==='Kivistö')continue
    const m=new StationBatch(),bridge=finish(northVantaa(new Set(station.ids),m,new Group(),(_x,_z,y)=>y))
    for(const [index,p] of station.entries.entries()){
      const rise=p.street-p.y,cross=p.run+7
      function guarded(r:number,s:number,h=rise){
        const [x,y,z]=xyz(p,r,h,s)
        return m.solid.meets(x,z,y)
      }
      if(rise<0){
        for(const s of [2,8,15]){
          assert.ok(guarded(-2.56,s,0)&&guarded(.06,s,0))
          assert.ok(!guarded(1.35,s,0))
        }
        assert.ok(guarded(-1.25,p.run+.1,0))
        assert.ok(!guarded(-1.25,p.run+.1))
        continue
      }
      assert.ok(guarded(2.7,3,0))
      assert.ok(!guarded(1.35,3,0))
      assert.ok(!guarded(2.7,12,0))
      const streetLift=station.name==='Leinelä'&&index===0
      for(const side of [-1,1]){
        for(const r of [4,12,19,23]){
          assert.ok(!guarded(side*r,cross))
          assert.ok(guarded(side*r,cross-1.94))
          if(!streetLift||side<0||r!==19)assert.ok(guarded(side*r,cross+1.94))
        }
      }
      for(const r of [-1.25,1.35])assert.ok(!guarded(r,cross-1.94))
      if(streetLift)for(const r of [19.35,20,20.65])assert.ok(!guarded(r,cross+1.94))
    }
    bridge.dispose()
  }
})
