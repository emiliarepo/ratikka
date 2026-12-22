import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group} from 'three'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {eastMeshProbe} from '../web/stations/metro/admission/mesh-probe.js'
import {publishedEastDock} from '../web/stations/metro/admission/dock-study.js'
import {eastRoutes} from '../web/stations/metro/admission/routes.js'
import {buildItisHalls} from '../web/stations/metro/itakeskus/halls.js'
import {buildItisPlatforms} from '../web/stations/metro/itakeskus/platform.js'
import {buildItisStreetProof} from '../web/stations/metro/itakeskus/street-proof.js'
import {banks,escalatorWidth,lifts,itisDeckAt,itisLocal,itisWorld,platformY,streetY,type XY} from '../web/stations/metro/itakeskus/layout.js'
import {stationStep} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {joinStationContact} from '../web/stations/parts/access/street-portal.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

test('all four Itäkeskus cars can be called from the hall, ridden to their own deck and ridden back',{skip:!geometryDir},async()=>{
  const {ground}=geometry(['37_-24','38_-24'])
  const group=new Group(),h=buildItisHalls(group,'light')
  const deck=buildItisPlatforms(group,'light',(await publishedEastDock()).fit.itis)
  const street=buildItisStreetProof(group)
  try{
    const mesh=eastMeshProbe(group,h.dynamic)
    const contact=joinStationContact(h.contact,{floor:mesh.contact,obstructed:mesh.body})
    const walker=new StationWalkSurface(contact,{x:0,z:0})
    for(const [door,side,approach,cx,cz,platform] of [
      ['A',1,[[-34.34,10.6],[-12.38,10.6]],-14.4,2.52,[[-16,.87],[7,.87]]],
      ['B',0,[[-34.34,10.6],[-12.38,10.6]],-14.4,18.86,[[-16,17.1],[7,17.1]]],
      ['C',1,[[91.2,1.3]],89.5,3.98,[[87.9,4.52],[65,4.52]]],
      ['D',0,[[112.35,20.23],[88.25,20.23]],86.6,17.5,[[85,17.04],[64,17.04]]],
    ] as const){
      const route=eastRoutes().find(r=>r.key==='Itis '+door&&r.deck===side)!
      const [x,y,z]=route.outside,p={x,y,z,bearing:.873,pitch:-.119}
      assert.ok(ground.tiles.has(ground.surface(x,z,y).tile))
      const point=():Point=>[p.x,p.y,p.z]
      function walk([x,z]:XY){
        const [u,,v]=itisLocal(point()),n=Math.ceil(Math.hypot(u-x,v-z)/.138)
        for(let i=1;i<=n;i++){
          const [a,,b]=itisWorld([u+(x-u)*i/n,0,v+(z-v)*i/n])
          const q=stationStep(contact,p,a,b)
          assert.ok(q,door+' blocked at '+itisLocal(point())+' '+mesh.debug())
          assert.ok(Math.abs(q[1]-p.y)<.06)
          ;[p.x,p.y,p.z]=q
        }
      }
      function ride(target:number){
        const [a,,b]=point()
        assert.ok(contact.interaction!(point(),true)?.handled)
        for(let i=0;i<130;i++){
          const before=p.y
          walker.step(p,{},1/15)
          assert.ok(Math.abs(before-p.y)<.085)
          assert.deepEqual([p.x,p.z,p.bearing,p.pitch],[a,b,.873,-.119])
        }
        assert.ok(Math.abs(p.y-target)<.025)
      }
      const start=itisLocal(point()),cab:XY=[cx,cz+.14]
      const entry:XY[]=[[start[0],start[2]],...approach,[cx+1.58,cz+.14]]
      const exit:XY[]=[[cx-1.58,cz+.14],...platform]
      entry.forEach(walk)
      assert.equal(contact.interaction!(point())?.label,'Call lift')
      ride(streetY)
      walk(cab)
      assert.equal(contact.canSave!(point()),false)
      ride(platformY)
      exit.forEach(walk)
      assert.equal(itisDeckAt(point()),side)
      exit.toReversed().forEach(walk)
      walk(cab)
      ride(streetY)
      entry.toReversed().forEach(walk)
      assert.ok(Math.abs(p.y-y)<.025)
    }
  }finally{street();h.dispose();deck()}
})

test('the west hall carries riders down to the centre-bound platform and up from the eastern services',()=>{
  const hall=buildItisHalls(new Group(),'light')
  try{
    for(const bank of [banks.westW,banks.westE]){
      const x=(bank.top+bank.bottom)/2,y=(streetY+platformY)/2
      const lane=bank.z-bank.half+escalatorWidth(bank)/2
      const [u,h,v]=itisWorld([x,y,lane])
      const speed=hall.contact.carry!([u,h,v])
      assert.ok(speed)
      const [next,,z]=itisLocal([u+speed.x,h,v+speed.z])
      assert.ok(bank===banks.westW?next>x:next<x)
      assert.ok(Math.abs(z-lane)<.001)
      assert.equal(hall.contact.carry!(itisWorld([x,y,bank.z+bank.half-bank.stairWidth/2])),undefined)
    }
  }finally{hall.dispose()}
})

test('all four WC doors have a clear approach and stop the walker before the enclosure',async()=>{
  const group=new Group(),hall=buildItisHalls(group,'light')
  const deck=buildItisPlatforms(group,'light',(await publishedEastDock()).fit.itis)
  try{
    const mesh=eastMeshProbe(group,hall.dynamic)
    for(const [x,y,z,dx,dz] of [[-21.42,streetY,15.16,0,1],[-15.27,platformY,4.44,1,0],
        [-11.94,platformY,18.04,0,1],[-39.86,platformY,20.33,0,1]]){
      const step=(d:number)=>itisWorld([x-dx*d,y,z-dz*d])
      const front=step(.51)
      assert.ok(mesh.contact(front,front[0],front[2]))
      assert.ok(!mesh.body(step(1.12),front),String(x))
      assert.ok(mesh.body(front,step(-.21)),String(x))
    }
  }finally{hall.dispose();deck()}
})

test('the C escalator carries a stationary passenger up and the outside D belt carries one down',()=>{
  const group=new Group(),h=buildItisHalls(group,'light')
  try{
    const mesh=eastMeshProbe(group,h.dynamic)
    const contact=joinStationContact(h.contact,{floor:mesh.contact,obstructed:mesh.body})
    for(const [x,z,height,target,landing] of [[70.26,.79,platformY,streetY,87.66],[82.18,18.19,streetY,platformY,68.61]]){
      const [a,y,b]=itisWorld([x,height,z])
      const p={x:a,y,z:b,bearing:.7,pitch:-.116}
      const walker=new StationWalkSurface(contact,{x:0,z:0})
      for(let i=0;i<475;i++){
        h.update(i/15)
        walker.step(p,{},1/15)
      }
      const [u,,v]=itisLocal([p.x,p.y,p.z])
      assert.ok(Math.abs(u-landing)<.05&&Math.abs(v-z)<.001&&Math.abs(p.y-target)<.01)
      assert.deepEqual([p.bearing,p.pitch],[.7,-.116])
    }
  }finally{h.dispose()}
})

test('the C escalator landing has platform under both sides of the comb and along the trackside skirt',async()=>{
  const group=new Group()
  const dispose=buildItisPlatforms(group,'light',(await publishedEastDock()).fit.itis)
  try{
    const mesh=eastMeshProbe(group)
    for(const s of [68.85,69.75,70.15,78,87])for(const offset of [-.4,.17,1.72]){
      const foot=itisWorld([s,platformY,offset])
      assert.ok(mesh.contact(foot,foot[0],foot[2]),'Missing support at '+[s,offset])
    }
  }finally{dispose()}
})

test('the moving cab is the only floor inside each lift at the platform landing',async()=>{
  const group=new Group()
  const dispose=buildItisPlatforms(group,'light',(await publishedEastDock()).fit.itis)
  try{
    const platform=eastMeshProbe(group),hall=buildItisHalls(group,'light')
    try{
      const station=eastMeshProbe(group,hall.dynamic)
      for(const {x,z} of lifts)for(const d of [-.45,0,.45]){
        const foot=itisWorld([x,platformY,z+d])
        assert.equal(platform.renderedFloor(foot,foot[0],foot[2]),undefined)
        const floor=station.renderedFloor(foot,foot[0],foot[2])
        assert.ok(floor!==undefined&&Math.abs(floor-platformY)<.001)
      }
    }finally{hall.dispose()}
  }finally{dispose()}
})

test('the eastbound A/B lift has room to pass both flights without walking under the steps',async()=>{
  const group=new Group(),h=buildItisHalls(group,'light')
  const dispose=buildItisPlatforms(group,'light',(await publishedEastDock()).fit.itis)
  try{
    const mesh=eastMeshProbe(group,h.dynamic)
    for(const z of [17.36,17.46]){
      const west=itisWorld([-30,platformY,z]),east=itisWorld([6,platformY,z])
      assert.ok(!mesh.body(west,east))
      assert.ok(!mesh.body(east,west))
    }
    assert.ok(mesh.body(itisWorld([-11,platformY,18.86]),itisWorld([-7,platformY,18.86])))
    const contact=joinStationContact(h.contact,{floor:mesh.contact,obstructed:mesh.body})
    for(const z of [18.13,18.54,19.24,19.65]){
      const [x,y,v]=itisWorld([3.63,platformY,z]),p={x,y,z:v,bearing:0,pitch:0}
      for(const [to,level] of [[-10,streetY],[3.63,platformY]]){
        const from=itisLocal([p.x,p.y,p.z])[0]
        for(let i=1;i<=110;i++){
          const [u,,w]=itisWorld([from+(to-from)*i/110,0,z])
          const step=stationStep(contact,p,u,w)
          assert.ok(step,'A/B flight at '+z+' '+mesh.debug())
          ;[p.x,p.y,p.z]=step
        }
        assert.ok(Math.abs(p.y-level)<.03)
      }
    }
  }finally{dispose();h.dispose()}
})
