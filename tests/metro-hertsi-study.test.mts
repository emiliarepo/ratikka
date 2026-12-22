import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {
  HERTSI_BANKS,HERTSI_HALLS,HERTSI_LEVELS,HERTSI_PORTALS,hertsiArtEdge,hertsiFloorTiles,hertsiLocal,hertsiWorld,
} from '../web/stations/metro/hertsi/survey.js'

test('survey model keeps A and B on opposite street faces and both C doors in a separate volume',()=>{
  const local=(k:keyof typeof HERTSI_PORTALS)=>hertsiLocal(HERTSI_PORTALS[k].position)
  const [a,b,c1,c2]=(['A','B','C1','C2'] as const).map(local)
  assert.ok(a[2]>9&&b[2]<-9)
  assert.ok(c1[0]<-110&&c2[0]<-110&&c1[2]>3&&c2[2]<-2.9)
  assert.equal(HERTSI_PORTALS.C1.label,HERTSI_PORTALS.C2.label)
  for(const p of Object.values(HERTSI_PORTALS)){
    const fit=hertsiWorld(hertsiLocal(p.position))
    assert.ok(fit.every((n,i)=>Math.abs(n-p.position[i])<1e-8))
    assert.ok(Math.abs(fit[1]-HERTSI_LEVELS.hall)<=.071)
  }
})

test('six stair lanes clear the distinct slab openings and stairs do not exceed a plausible rise',()=>{
  assert.equal(HERTSI_BANKS.length,3)
  assert.equal(HERTSI_BANKS.flatMap(bank=>bank.lanes).length,6)
  assert.equal(HERTSI_BANKS.flatMap(bank=>bank.lanes).filter(lane=>lane.shape==='escalator').length,2)
  const inside=([a,b,c,d]:readonly number[],x:number,z:number)=>x>a&&x<b&&z>c&&z<d
  for(const [name,section] of Object.entries(HERTSI_HALLS)){
    const banks=HERTSI_BANKS.filter(bank=>(bank.id==='C')===(name==='C'))
    const cut=banks.map(bank=>bank.cut)
    const surface=hertsiFloorTiles([section.x1,section.x2+(name==='C'?6.1:0),section.z1,section.z2],cut)
    for(const bank of banks){
      const height=HERTSI_LEVELS.hall-HERTSI_LEVELS.platform
      assert.ok(Math.atan2(height,Math.abs(bank.upper-bank.lower))<Math.PI/6+.01)
      for(const lane of bank.lanes)for(const d of [-.30,.30])for(const x of [bank.upper,bank.lower]){
        assert.ok(inside(bank.cut,x,lane.z+d))
        assert.ok(!surface.some(r=>inside(r,x,lane.z+d)))
      }
    }
  }
})

test('private boarding surface meets both distinct alignment planes without a symmetric fake island',()=>{
  const reference=[
    [1,4642.5382,-2710.4858],[1,4735.2222,-2798.7675],
    [-1,4635.2238,-2717.9482],[-1,4727.3584,-2806.8032],
  ]
  for(const [side,x,z] of reference){
    const p=hertsiLocal([x,HERTSI_LEVELS.platform,z])
    assert.ok(Math.abs(p[2]-hertsiArtEdge(p[0],side))<1e-8)
  }
  for(const x of [-115,-110,0,17,20]){
    assert.ok(hertsiArtEdge(x,-1)<-4.6&&hertsiArtEdge(x,1)>5.7)
    assert.ok(hertsiArtEdge(x,1)+hertsiArtEdge(x,-1)>.9)
  }
})

import {hertsiRoute,hertsiWalkingPlan,HERTTONIEMI} from '../web/stations/metro/hertsi/access.js'
test('each physical threshold has a single continuous signed path to the fitted island',()=>{
  for(const name of ['A','B','C1','C2'] as const){
    const routes=([0,1] as const).map(d=>hertsiRoute(name,d))
    const {id,street,outside,outward,landing,legs}=routes[0]
    assert.equal(routes[0].station,HERTTONIEMI)
    assert.equal(id,HERTSI_PORTALS[name].id)
    assert.deepEqual(street,HERTSI_PORTALS[name].position)
    assert.deepEqual(routes[1].landing,landing)
    const route=hertsiWalkingPlan(name)
    assert.equal(route.legs.filter(x=>x.stairs).length,1)
    assert.ok(legs[0].every(p=>p.every(Number.isFinite)))
    for(let i=1;i<legs[0].length;i++){
      const a=legs[0][i-1],b=legs[0][i],run=Math.hypot(a[0]-b[0],a[2]-b[2])
      assert.ok(run>.06)
      assert.ok(Math.abs(a[1]-b[1])/run<.59)
    }
    const p=hertsiLocal(landing)
    assert.ok(p[2]>hertsiArtEdge(p[0],-1)+.32&&p[2]<hertsiArtEdge(p[0],1)-.32)
    assert.ok(Math.abs(Math.atan2(outside[0]-street[0],street[2]-outside[2])-outward)<1e-10)
    assert.equal(landing[1],6.9)
  }
  assert.deepEqual(hertsiRoute('A',0).landing,hertsiRoute('B',0).landing)
  assert.deepEqual(hertsiRoute('C1',0).landing,hertsiRoute('C2',0).landing)
})
