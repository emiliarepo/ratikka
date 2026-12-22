import assert from 'node:assert/strict'
import {test} from 'node:test'
import {stationStep,type StationContact,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {StreetPortals,crossedStreetPortal,joinStationContact} from '../web/stations/parts/access/street-portal.js'
import {createCentralStreetPortals} from '../web/stations/metro/central/street-portals.js'
import {createCentralUpperAccess} from '../web/stations/metro/central/upper-access.js'
import {createCentralKaivotaloAccess} from '../web/stations/metro/central/kaivotalo-access.js'
import {centralOApron,centralOContains,centralOId,centralOLocal,centralOTerrainCut,
  centralOThreshold,centralOWorld,createCentralTramIslandAccess,westBalcony} from '../web/stations/metro/central/tram-island-access.js'

for(const hz of [15,60])test(`normal walk from the actual O tram island to its lower arcade and back at ${hz} Hz`,()=>{
  const geometry=createCentralTramIslandAccess()
  try{
    const [x,y,z]=centralOApron,[u,v]=centralOThreshold.outward
    const bearing=Math.atan2(-u,v)
    const p={x,y,z,bearing,pitch:.16}
    const w=new StationWalkSurface(geometry.contact,{x:0,z:0})
    const start=centralOLocal([p.x,p.y,p.z])[0]
    for(const dir of [1,-1]){
      let lastY=p.y,passed=false
      for(let f=0;f<18*hz;f++){
        // Brake and briefly reverse partway, without replacing the input or pose.
        const time=f/hz,forward=dir*(time>.75&&time<1.1?-.3:1)
        w.step(p,{forward},1/hz)
        const [s,,d]=centralOLocal([p.x,p.y,p.z])
        assert.equal(p.bearing,bearing);assert.equal(p.pitch,.16)
        assert.ok(Math.abs(d)<1e-4)
        assert.ok(Math.abs(lastY-p.y)<.174,'skipped a visible tread')
        const seen=geometry.renderedFloor([p.x,p.y,p.z],p.x,p.z)
        assert.ok(seen!==undefined&&Math.abs(seen-p.y)<.002,'the tread differs from the contact floor')
        lastY=p.y
        if(dir>0?s<-.54:s>start-.11){passed=true;break}
      }
      assert.ok(passed,JSON.stringify(p))
      for(let j=0;j<hz/2;j++)w.step(p,{},1/hz)
    }
  }finally{geometry.dispose()}
})

test('normal walking from O shares one balcony rather than different station scenes',()=>{
  const o=createCentralTramIslandAccess(),a=createCentralUpperAccess('light',true),
    b=createCentralKaivotaloAccess('light',true)
  try{
    const contacts=[o.contact,a.contact,b.contact]
    const merged:StationContact={
      floor:(p,x,z)=>contacts.map(c=>c.floor(p,x,z)).find(y=>y!==undefined),
      obstructed:(p,q)=>contacts.some(c=>c.obstructed(p,q)),
    }
    const p:WalkPose={x:-333.65,y:-.8,z:-51.27,bearing:2.33,pitch:.16}
    const w=new StationWalkSurface(merged,{x:0,z:0})
    for(const [x,z] of [[-334.85,-51.27],[-334.85,-53.63],[-334.85,-58.2],[-315.69,-58.2],
      [westBalcony.northJoin[0],-73.63],[-316.24,-73.95],
      [-315.68,-72.2],[-315.59,-49.65],[westBalcony.southJoin[0],westBalcony.southJoin[2]],[-313.1,-49.6]]){
      for(let attempts=0;Math.hypot(x-p.x,z-p.z)>.045;attempts++){
        const d=Math.hypot(x-p.x,z-p.z),n=Math.min(d,.027)
        assert.ok(attempts<900)
        assert.ok(w.move(p,(x-p.x)*n/d,(z-p.z)*n/d),`blocked near ${p.x},${p.y},${p.z} toward ${x},${z}`)
        assert.ok(Math.abs(p.y+.8)<.004)
      }
    }
    assert.equal(p.bearing,2.33);assert.equal(p.pitch,.16)
  }finally{o.dispose();a.dispose();b.dispose()}
})

test('O does not widen its open well to the side or rail, or erase nearby tiles',()=>{
  const geometry=createCentralTramIslandAccess()
  try{
    const first=centralOLocal(centralOThreshold.point)[0],p=centralOWorld([first-.61,4.45+.8,0])
    const side=centralOWorld([first-.61,4.45+.8,1.56])
    assert.equal(centralOId,'n1003278927')
    assert.ok(centralOContains(p));assert.equal(centralOContains(side),false)
    assert.equal(stationStep(geometry.contact,{x:p[0],y:p[1],z:p[2],bearing:0,pitch:0},side[0],side[2]),undefined)
    assert.match(centralOTerrainCut(-384,-192,192),/abs\(w\)<1.14/)
    assert.equal(centralOTerrainCut(-192,-192,192),'')
  }finally{geometry.dispose()}
})

test('with O restricted to geometry, its original gallery supports both A/B directions without giving O to HUD, map or street crossing',()=>{
  const station='1000103',a='n189437356',b='n2261292458'
  const doors=createCentralStreetPortals('light',true,true,false,false,false,true,false,true)
  const registry=new StreetPortals(doors,new Set([station]),new Set(['12-0']),new Set([b]),new Set([centralOId]))
  try{
    const o=doors.find(p=>p.entrance===centralOId)
    assert(o&&registry.componentsAt(station).includes(o),'O dry room and its original contact remain mounted by the same factory')
    assert.match(o.terrainCut(-384,-192,192),/abs\(w\)<1.14/)
    assert.equal(registry.canEnter(centralOId),false)
    assert.equal(registry.canExit(centralOId),false)
    assert.equal(registry.canEnter(b),false)
    assert.equal(registry.canExit(b),true)
    assert.equal(registry.canEnter(a),true)
    const door=registry.atStation(station).find(d=>d.entrance===b)!
    const sample=(p:typeof door,side:number):[number,number,number]=>{
      const {point:[x,y,z],outward}=p.threshold
      return [x+.098*Math.sin(outward)*side,y,z-.098*Math.cos(outward)*side]
    }
    const walk=(p:[number,number,number]):WalkPose=>({x:p[0],y:p[1],z:p[2],bearing:2.33,pitch:.16})
    const before=sample(o,1),after=sample(o,-1)
    assert(crossedStreetPortal(o.threshold,before,after,true));assert(crossedStreetPortal(o.threshold,after,before,false))
    assert.equal(registry.crossing(before,walk(after),true,station),undefined)
    assert.equal(registry.crossing(after,walk(before),false,station),undefined)
    assert.equal(registry.pavement(before,after[0],after[2]),false)
    assert.equal(registry.crossing(sample(door,-1),walk(sample(door,1)),false,station),door)
    assert.deepEqual(registry.nearby(walk(after)),[])
    assert(registry.ownsArtwork(station,centralOId),'The packed legacy marker cannot replace a closed physical door')
    assert(!registry.mapPoints([{station,entrance:centralOId,label:'O',x:0,y:0,z:0,bearing:0,key:'12-0'}])
      .some(p=>p.entrance===centralOId))
    const held:[number,number,number]=[-315.353,-.8,-57.834]
    assert(o.contains(held)&&!registry.roomExits(station,held).includes(o))
    const contact=registry.componentsAt(station).map(p=>p.contact).reduce(joinStationContact)
    // Entering from either valid gallery branch can return the same way;
    // at the reported former cue position the original floor is retained.
    for(const track of [
      [[-316.24,-73.95],[-315.68,-72.2],[-315.69,-57.834],[-315.59,-49.65],[-313.1,-49.6]],
      [[-313.1,-49.6],[-315.59,-49.65],[-315.69,-57.834],[-315.68,-72.2],[-316.24,-73.95]],
    ]){
      const p=walk([track[0][0],-.8,track[0][1]]),w=new StationWalkSurface(contact,{x:0,z:0})
      for(const [x,z] of track.slice(1))for(let loops=0;Math.hypot(x-p.x,z-p.z)>.041;loops++){
        const d=Math.hypot(x-p.x,z-p.z),n=Math.min(d,.026)
        assert.ok(loops<1200&&w.move(p,(x-p.x)*n/d,(z-p.z)*n/d),
          JSON.stringify({p,x,z}))
        assert.ok(Math.abs(p.y+.8)<.004)
      }
      assert.equal(p.bearing,2.33);assert.equal(p.pitch,.16)
    }
  }finally{
    const groups=new Set()
    for(const p of doors)if(!groups.has(p.group)){groups.add(p.group);p.dispose()}
  }
})
