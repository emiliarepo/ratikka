import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Scene} from 'three'
import {createCentralStreetPortals} from '../web/stations/metro/central/street-portals.js'
import {centralQNativeOrigin} from '../web/stations/metro/central/railway-native-depth.js'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import type {WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {asemaPlanWorld,createEastAsematunneli} from '../web/stations/metro/central/asematunneli-east.js'
import {centralQFitFloorY,centralQFitFrame,centralQFitLocal,centralQFitRun,centralQFitSill,centralQFitSurfaceCut} from '../web/stations/metro/central/asematunneli-q-fit.js'

const open=(quality:'light'|'high'='light')=>createEastAsematunneli(quality,true,true,true,true)
const closed=()=>createEastAsematunneli('light',true,true,true)
const pose=([x,y,z]:readonly number[]):WalkPose=>({x,y,z,bearing:.44,pitch:-.17})
const pivot=(u:number,d:number)=>centralQFitFrame(u,centralQFitFloorY(u,d),d)
for(const hz of [15,60])test(`fixed Q treads and real upper sill join the original K1 both ways at ${hz} Hz`,()=>{
  const q=open(hz===60?'high':'light'),base=closed()
  try{
    assert.ok(q.contains([...centralQFitSill]))
    assert.equal(base.contains([...centralQFitSill]),false)
    const w=new StationWalkSurface(q.contact,{x:0,z:0})
    for(const lane of [-.39,0,.39])for(const outward of [true,false]){
      const low=-.55,high=centralQFitRun+.045,p=pose(pivot(outward?low:high,lane))
      const targetPoint=pivot(outward?high:low,lane),direction=outward?1:-1
      const length=()=>Math.hypot(targetPoint[0]-p.x,targetPoint[2]-p.z)
      let maxStep=0,moves=0,last=length()
      while(length()>.047&&moves++<30*hz){
        const distance=Math.min(.7/hz,length()),baseY=p.y
        const [u,d]=centralQFitLocal(p.x,p.z)
        const [a,,b]=centralQFitFrame(u+direction*distance,p.y,d)
        assert.ok(w.move(p,a-p.x,b-p.z),JSON.stringify({outward,lane,p,u,d,previous:last}))
        assert.equal(p.bearing,.44)
        assert.equal(p.pitch,-.17)
        maxStep=Math.max(maxStep,Math.abs(baseY-p.y))
        last=length()
      }
      assert.ok(length()<.05&&maxStep<.205,JSON.stringify({lane,outward,p,maxStep,moves}))
      assert.ok(Math.abs(targetPoint[1]-p.y)<.18)
    }
    assert.equal(centralQFitSurfaceCut(0,0,192),'')
    const left=pivot(centralQFitRun*.63,0),off=pose(left)
    assert.equal(w.move(off,0,1.43),false)
    assert.strictEqual(off.z,left[2])
  }finally{q.dispose();base.dispose()}
})


test('Q meets the same original K1 hall and existing J junction, with no duplicate room or lost retained corner',()=>{
  const q=open(),base=closed()
  try{
    const from=pivot(-.48,0),sharedJ:readonly number[]=[-245.368,-.8,-89.06]
    // West out of the stairs, and north between the shops to the foot of J.
    const points=[from,...([[660,661],[640,640],[640,300],[640,192],[600,184],[530,182]] as const).map(([x,z])=>asemaPlanWorld([x,0,z])),sharedJ]
    for(const reversed of [false,true]){
      const rows=reversed?[...points].reverse():points
      const p=pose(rows[0]),w=new StationWalkSurface(q.contact,{x:0,z:0})
      let moved=0
      for(const next of rows.slice(1)){
        const gap=()=>Math.hypot(next[0]-p.x,next[2]-p.z)
        for(let i=0;i<950&&gap()>.042;i++){
          const step=Math.min(.04,gap())
          assert.ok(w.move(p,(next[0]-p.x)*step/gap(),(next[2]-p.z)*step/gap()),JSON.stringify({p,next,reversed}))
          assert.ok(Math.abs(p.y+.8)<.06)
          assert.equal(p.bearing,.44)
          assert.equal(p.pitch,-.17)
          moved++
        }
        assert.ok(gap()<.047)
      }
      assert.ok(moved>1100)
    }
    // The shop beside the stairs is solid with and without them.
    const outside=asemaPlanWorld([672,0,615]),inside=asemaPlanWorld([688,0,615])
    for(const hall of [base,q])assert.equal(hall.contact.obstructed(outside,inside),true)
    const air=pivot(centralQFitRun-.17,.03)
    assert.equal(base.contact.floor(air,air[0],air[2]),undefined)
    assert.ok(q.contact.floor(air,air[0],air[2])!==undefined)
  }finally{q.dispose();base.dispose()}
})

test('the new private, exact-only Q mount must share real K1 ownership and the independently mounted A balcony',()=>{
  const build=(q?:boolean)=>new StreetPortals(createCentralStreetPortals('light',true,true,true,true,true,true,true,true,true,q),
    new Set(['1000103']),new Set(['12-0']))
  const base=build(),registry=build(true),scene=new Scene()
  const a=registry.doors.find(d=>d.label==='A')!,q=registry.doors.find(d=>d.label==='Q')!
  const k=registry.doors.find(d=>d.label==='K')!,j=registry.doors.find(d=>d.label==='J')!
  try{
    assert.ok(!base.doors.some(d=>d.label==='Q')&&q&&k&&j)
    assert.equal(q.group,k.group)
    assert.equal(q.contact,j.contact)
    const cityP=registry.doors.find(d=>d.label==='P')!
    assert.ok(cityP.fitTile)
    assert.equal(q.fitTile,cityP.fitTile)
    assert.equal(base.doors.find(d=>d.label==='K')?.fitTile,undefined)
    assert.equal(q.replaces,undefined)
    assert.deepEqual(q.threshold.point,[...centralQFitSill])
    for(const mounted of registry.components)scene.add(mounted.group)
    assert.equal(centralQNativeOrigin(scene,registry.doors,q.entrance,true),q)
    assert.equal(centralQNativeOrigin(scene,registry.doors,q.entrance,false),undefined)
    assert.equal(centralQNativeOrigin(scene,registry.doors,j.entrance,true),undefined)
    assert.equal(centralQNativeOrigin(scene,registry.doors.filter(d=>d!==k),q.entrance,true),undefined)
    const [x,y,z]=q.threshold.point,t=q.threshold.outward
    const [u,v]=[Math.sin(t),-Math.cos(t)]
    const outside:[number,number,number]=[x+u*.04,y,z+v*.04]
    const inside=pose([x-u*.04,y,z-v*.04])
    assert.equal(registry.crossing(outside,inside,true)?.entrance,q.entrance)
    assert.equal(registry.crossing([outside[0],y-1,outside[2]],{...inside,y:y-1},true),undefined)
    scene.remove(a.group)
    assert.equal(centralQNativeOrigin(scene,registry.doors,q.entrance,true),undefined)
  }finally{for(const r of [registry,base])for(const m of r.components)m.dispose()}
})

test('reference-led Q gate details leave accepted treads and all sampled contact identical',async()=>{
  const {createCentralQFit}=await import('../web/stations/metro/central/asematunneli-q-fit.js')
  const {Box3,Mesh}=await import('three')
  const plain=createCentralQFit(false),dressed=createCentralQFit(true)
  try{
    const first=(x:typeof plain)=>x.group.children.find((m):m is InstanceType<typeof Mesh>=>m instanceof Mesh)!
    assert.deepEqual(first(plain).geometry.getAttribute('position').array,first(dressed).geometry.getAttribute('position').array)
    const blade=dressed.group.getObjectByName('Q exit blade · Kaivokatu / Brunnsgatan')!
    assert.ok(blade&&!plain.group.getObjectByName(blade.name))
    dressed.group.updateMatrixWorld(true)
    const lowerFinish=blade.parent!
    assert.ok(new Box3().setFromObject(lowerFinish).max.y<2.1,'No external coping or rail in the lower gate art')
    const bounds=new Box3().setFromObject(blade)
    assert.ok(bounds.min.y>1.46&&bounds.max.y<1.81)
    for(const d of [-.70,-.35,0,.35,.70])for(let u=-.05;u<centralQFitRun+.2;u+=.037){
      const y=centralQFitFloorY(u,d),p=centralQFitFrame(u,y,d),to=centralQFitFrame(u+.037,centralQFitFloorY(u+.037,d),d)
      assert.equal(plain.contact.floor(p,p[0],p[2]),dressed.contact.floor(p,p[0],p[2]))
      assert.equal(plain.contact.obstructed(p,to),dressed.contact.obstructed(p,to))
    }
  }finally{plain.dispose();dressed.dispose()}
})
