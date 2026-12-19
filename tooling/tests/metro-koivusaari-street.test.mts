import {test} from 'node:test'
import assert from 'node:assert/strict'
import {geometry,geometryDir,platformModels,walkingRoom,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {koivusaariPublic} from '../web/metro/access/native-koivusaari.js'
import {bindNativeStreetDoors} from '../web/metro/access/native-activation.js'
import {Raycaster,Vector3} from 'three'
import {berthTolerance} from '../web/metro/journey.js'
import {stockGeometry} from '../web/metro/stock.js'
import {m300DoorFrame,M300_DOORS} from '../web/metro/m300/geometry.js'
import {StationWalkSurface,stationStep,type WalkPose} from '../web/metro/access/walk-surface.js'
import {crossedStreetPortal,streetPavementStep} from '../web/metro/access/street-portal.js'
import {createKoivusaariStreet,sotkatieWorld,sotkatieLocal,sotkatieLifts,sotkatieContains,sotkatieLaneCenters,
  sotkatieThreshold,sotkatieShaftRun,sotkatieShaftRise,sotkatiePavement,sotkatiePlatformCut,
  sotkatieTerrainCut,sotkatieSeaCut,sotkatieDeckJoin,localKoivusaariStreet} from '../web/metro/west/koivusaari-street.js'
import {escalatorHeight} from '../web/metro/escalator/index.js'
import {stationFrame,type Point,type Station} from '../web/metro/stations/frame.js'

const pose=([x,y,z]:Point):WalkPose=>({x,y,z,bearing:.71,pitch:.16})
const foot=(p:WalkPose):Point=>[p.x,p.y,p.z]
const east=sotkatieWorld([1,0,0]),origin=sotkatieWorld([0,0,0])
const tx=east[0]-origin[0],tz=east[2]-origin[2]
const aw=sotkatieWorld([0,0,1]),nx=aw[0]-origin[0],nz=aw[2]-origin[2]
function walk(walker:StationWalkSurface,p:WalkPose,target:Point,hz:number,tol=.118){
  // Scripted movement vectors, no injected pose, terrain correction or
  // camera changes. Browser qualification must use actual user input.
  for(let i=0;i<8000;i++){
    const dx=target[0]-p.x,dz=target[2]-p.z,len=Math.hypot(dx,dz)
    if(len<tol)return
    const a=walker.step(p,{forward:(dx*Math.sin(p.bearing)-dz*Math.cos(p.bearing))/len,
      right:(dx*Math.cos(p.bearing)+dz*Math.sin(p.bearing))/len},1/hz)
    assert.ok(a<.26,'non-input movement')
  }
  assert.fail('blocked: '+JSON.stringify({target:sotkatieLocal(target),where:sotkatieLocal(foot(p))}))
}
const [head,drop]=[sotkatieShaftRun,sotkatieShaftRise]
const bottom=-head-5.22
for(const hz of [15,60])test(`Sotkatie physical walk from public door through hall and shaft at ${hz} Hz`,()=>{
  const {portal,probe,deckJoin}=createKoivusaariStreet(hz===60?'high':'light')
  try {
    const p=pose(sotkatieWorld([-19.75,0,-15.31]))
    const walker=new StationWalkSurface(portal.contact,{x:0,z:0})
    const H=(x:number,d:number)=>sotkatieWorld([x,0,d])
    const aisle=[H(-19.75,-12.71),H(-16.42,-12.79),H(-10.22,-13.6)]
    for(const goal of [...aisle,H(-10,-16.53),H(1.7,-16.53),H(4.7,-16),H(4.7,-3)])walk(walker,p,goal,hz)
    assert.ok(Math.abs(p.y-4.66)<.01)
    assert.ok(sotkatieContains(foot(p)))
    for(const goal of [H(4.7,-17.35),H(1.7,-17.35),H(-9.8,-17.35),H(-10.22,-13.6),
      H(4.94,-13.6),H(4.94,.9),H(1.6,.9)])walk(walker,p,goal,hz)
    for(const s of [-7,-24,-42,-head-.88]){
      walk(walker,p,sotkatieWorld([s,escalatorHeight(s+head,head,drop)-drop,.9]),hz)
      assert.ok(Math.abs(probe.renderedFloor(foot(p),p.x,p.z)!-p.y)<.22)
    }
    walk(walker,p,sotkatieWorld([bottom+.47,-drop,0]),hz)
    assert.ok(Math.abs(p.y-deckJoin[1])<.025)
    walk(walker,p,sotkatieWorld([-head-1.05,-drop,-.9]),hz)
    for(const s of [-head+11,-27,-12,1.48])walk(walker,p,sotkatieWorld([s,escalatorHeight(s+head,head,drop)-drop,-.9]),hz)
    for(const goal of [H(4.94,-.9),H(4.94,-13.6),...aisle.toReversed(),H(-19.75,-15.18)])
      walk(walker,p,goal,hz)
    assert.equal(p.bearing,.71);assert.equal(p.pitch,.16)
    assert.ok(Math.abs(p.y-sotkatieThreshold.point[1])<.015)
  } finally {portal.dispose()}
})
test('real entrance support crosses only open leaf; adjacent wall and glass block',()=>{
  const {portal}=createKoivusaariStreet('light')
  try{
    const outside=sotkatieWorld([-19.75,0,-14.88]),inside=sotkatieWorld([-19.75,0,-14.38])
    assert.equal(crossedStreetPortal(portal.threshold,outside,inside,true),true)
    assert.equal(crossedStreetPortal(portal.threshold,inside,outside,false),true)
    assert.ok(Math.abs(streetPavementStep(portal,outside,inside[0],inside[2]) as number-.34)<.005)
    for(const s of [-21.08,-18.46]){
      const a=sotkatieWorld([s,0,-15.025]),b=sotkatieWorld([s,0,-14.14])
      assert.equal(crossedStreetPortal(portal.threshold,a,b,true),false)
      assert.equal(portal.contact.obstructed(a,b),true)
    }
    for(const s of [3.8,5.2]){
      const a=sotkatieWorld([s,0,-19.67]),b=sotkatieWorld([s,0,-20.3])
      assert.equal(crossedStreetPortal(portal.threshold,a,b,false),false)
      assert.equal(portal.contact.obstructed(a,b),true)
    }
    assert.ok(Math.abs(stationStep(portal.contact,pose(sotkatiePavement),inside[0],inside[2])?.[1]!-.34)<.005)
  } finally {portal.dispose()}
})
test('platform aperture preserves the boarding deck; treatment stays within the station tile',()=>{
  const planes=sotkatiePlatformCut()
  const check=(p:Point)=>planes.every(n=>n.distanceToPoint(new Vector3(...p))<0)
  assert.equal(check(sotkatieWorld([-head-1,-drop+2,0])),true)
  assert.equal(check(sotkatieWorld([-head-1,-drop,0])),false)
  assert.equal(check(sotkatieWorld([-head-1,-drop+5,0])),false)
  assert.equal(check(sotkatieWorld([-head-1,-drop+2,4.2])),false)
  assert.equal(check(sotkatieWorld([-head-9,-drop+2,0])),false)
  assert.match(sotkatieTerrainCut(-5184,576,192),/if\(lobby\|\|well\)discard/)
  assert.equal(sotkatieTerrainCut(-4800,576,192),'')
  assert.match(sotkatieSeaCut(),/if\(lobby\)discard/)
  assert.equal(sotkatieContains(sotkatieWorld([-38,0,0])),false)
  assert.equal(sotkatieContains(sotkatieWorld([-38,escalatorHeight(head-38,head,drop)-drop,0])),true)
  assert.equal(sotkatieContains(sotkatieWorld([-19.75,0,-16])),false)
})
test('the 45° Sotkatie lifts meet a level passage beyond the three escalators',()=>{
  const {portal,probe}=createKoivusaariStreet('high')
  try{
    for(const {head:top,toe,d} of sotkatieLifts){
      const run=Math.hypot(top[0]-toe[0],top[2]-toe[2])
      assert.ok(Math.abs(run-drop)<.01,'Incline run '+run+' m, rise '+drop+' m')
      const [x]=sotkatieLocal(top),[z]=sotkatieLocal(toe)
      assert.ok(x< -10&&x> -12,'the lift doors sit back from the upper comb')
      assert.ok(z-bottom>17&&z-bottom<21,'the level approach is about four passage widths long')
      for(let s=-59;s<-43;s+=.7){
        const p=sotkatieWorld([s,-drop,d])
        assert.ok(sotkatieContains(p))
        assert.ok(Math.abs(probe.renderedFloor(p,p[0],p[2])!-p[1])<.035)
        assert.ok(Math.abs(portal.contact.floor(p,p[0],p[2])!-p[1])<.035)
      }
    }
    const a=sotkatieWorld([-58,-drop,-4.73]),b=sotkatieWorld([-58,-drop,-2.74])
    assert.equal(portal.contact.obstructed(a,b),true)
    const p=sotkatieWorld([-47,-drop,-4.73]),q=sotkatieWorld([-47,-drop,-2.74])
    assert.equal(portal.contact.obstructed(p,q),true)
    assert.equal(sotkatieContains(q),false)
  }finally{portal.dispose()}
})

test('every gauge contact agrees with the animated treads and independent landing shutters',()=>{
  const {portal,probe}=createKoivusaariStreet('high')
  try{
    for(const t of [0,.28,.97]){
      portal.update(t)
      for(const d of sotkatieLaneCenters)for(const s of [-53.8,-49,-39,-23,-10,-1.1]){
        const p=sotkatieWorld([s,escalatorHeight(s+head,head,drop)-drop,d])
        assert.ok(Math.abs(probe.renderedFloor(p,p[0],p[2])!-p[1])<.22,JSON.stringify({s,d,t,p}))
        assert.ok(Math.abs(portal.contact.floor(p,p[0],p[2])!-p[1])<1e-6)
      }
    }
    for(const [index,{d}] of sotkatieLifts.entries()){
      for(const top of [true,false]){
        const sill=top?-10:-42.28,y=top?0:-drop,offset=top?.12:-.12
        const a=sotkatieWorld([sill+offset,y,d]),b=sotkatieWorld([sill-offset,y,d])
        assert.equal(portal.contact.obstructed(a,b),top?index===1:index===0)
      }
    }
    for(const [i,d] of [-12.5,-14.69].entries())for(const h of [0,4.32]){
      const a=sotkatieWorld([8.38,h,d]),b=sotkatieWorld([8.62,h,d])
      assert.equal(portal.contact.obstructed(a,b),h===0?i===1:i===0)
    }
    assert.ok(Math.abs(tx*nx+tz*nz)<1e-9)
  } finally {portal.dispose()}
})

test('only the exact packed island serves the lower foot-radius overlap',()=>{
  const station:Station={
    id:'1000119',fi:'Koivusaari',sv:'Björkholmen',entrances:[],
    platform:[[-5165.2984,-30,688.297],[-5074.5716,-30,719.6762],[-5069.0336,-30,703.9838],[-5159.4551,-30,671.7355]],
  }
  const enabled=createKoivusaariStreet('light',station),unmatched=createKoivusaariStreet('light',{...station,id:'1000118'})
  try{
    const p=pose(sotkatieWorld([bottom+.24,-drop,0])),q=sotkatieWorld([bottom-.12,-drop,0])
    assert.equal(stationStep(enabled.portal.contact,p,q[0],q[2])?.[1],-30)
    assert.equal(stationStep(unmatched.portal.contact,p,q[0],q[2]),undefined)
    const distant=sotkatieWorld([bottom-1.6,-drop,0])
    const side=sotkatieWorld([bottom-.13,-drop,-2.36])
    assert.equal(stationStep(enabled.portal.contact,p,distant[0],distant[2]),undefined)
    assert.equal(stationStep(enabled.portal.contact,p,side[0],side[2]),undefined)
  } finally {enabled.portal.dispose();unmatched.portal.dispose()}
})

test('apron corrects only the physical mouth on the verified low pavement',()=>{
  const {portal}=createKoivusaariStreet('light')
  try{
    const from=sotkatieWorld([-19.75,0,-15.58])
    const sample=(s:number,d:number)=>sotkatieWorld([s,0,d])
    const clear=sample(-19.75,-15.08),flank=sample(-21.08,-15.08),outside=sample(-19.75,-15.64)
    assert.ok(Math.abs((streetPavementStep(portal,from,clear[0],clear[2]) as number)-.34)<.005)
    assert.equal(streetPavementStep(portal,from,flank[0],flank[2]),undefined)
    assert.equal(streetPavementStep(portal,from,outside[0],outside[2]),undefined)
    assert.equal(streetPavementStep(portal,[from[0],from[1]+1,from[2]],clear[0],clear[2]),undefined)
  } finally{portal.dispose()}
  assert.equal(localKoivusaariStreet('127.0.0.1','?qa&koivusaari-street'),true)
  assert.equal(localKoivusaariStreet('ratikka.pages.dev','?qa&koivusaari-street'),false)
  assert.equal(localKoivusaariStreet('127.0.0.1','?koivusaari-street'),false)
})

test('the curved Sotkatie windows meet the yard without moving either zebra crossing',{skip:!geometryDir},async t=>{
  const {ground}=geometry(['-27_3']),tile=ground.tiles.get('-27_3')!
  const {portal}=createKoivusaariStreet('light')
  t.after(()=>portal.dispose())
  const fitted=await portal.fitTile!(tile)
  ground.tiles.set(tile.key,fitted)
  for(const [s,d] of [[-13,-17.5],[-6,-19.45],[1,-20.3],[6,-19.82],[8.9,-19.48]]){
    const [x,y,z]=sotkatieWorld([s,0,d-.45])
    assert.ok(Math.abs(ground.surface(x,z).y-y)<.04,'yard at '+s)
  }
  for(const [kind,x,y,z] of tile.props)if(kind==='zebra')
    assert.ok(Math.abs(ground.surface(x,z).y-y)<.01)
  assert.deepEqual((await portal.fitTile!(fitted)).h,fitted.h)
})

for(const direction of [0,1] as const)test('Sotkatie A pavement, gallery, island and all four cars, direction '+direction,
  {skip:!geometryDir},async ()=>{
    const fixture=geometry(['-27_3'])
    const quality=direction?'high':'light',line=fixture.service.routes[direction].stations
    const doors=withStationCanvas(()=>koivusaariPublic.build(quality,line,{vuorikatuCover:false}))
    const [door]=bindNativeStreetDoors(koivusaariPublic.doors,doors)
    fixture.ground.tiles.set('-27_3',await door.fitTile!(fixture.ground.tiles.get('-27_3')!))
    const side=direction?-.14:.14
    const plan=(s:number,d:number):[number,number]=>{
      const [x,,z]=sotkatieWorld([s,0,d])
      return [x,z]
    }
    const ride=58
    const station=line.find(s=>s.id===door.station)!
    const frame=stationFrame(station)
    const deck=(u:number,v:number):[number,number]=>{
      const [x,,z]=frame.world([u,0,v])
      return [x,z]
    }
    const model=platformModels([station],quality,false,line,new Map([[door.station,[door.stationRoomCut!()]]]))
    const walker=walkingRoom(fixture,doors,undefined,model.obstacles)(door,side*3,direction)
    try{
      const {walk,at,crossings}=walker
      const aisle=[plan(-19.75+side,-12.71),plan(-16.42,-12.79),plan(-10.22,-13.6),plan(4.94,-13.6)]
      const out=direction?-14.69:-12.5,back=direction?-12.5:-14.69
      function galleryRide(d:number,expected:string){
        walk([plan(7.81,d)])
        if(direction){
          assert.equal(walker.j.lift()?.label,'Call lift')
          walker.lift(8)
        }
        walk([plan(9.56,d)])
        assert.equal(walker.j.lift()?.label,expected)
        assert.equal(walker.j.save(),null)
        walker.lift(8)
      }
      walk([plan(-19.75+side,-13.1),plan(-19.75-side,-15.92),...aisle])
      galleryRide(out+side,'Yläkerta · Övre plan')
      walk([plan(6.91,out+side),plan(4.8,-7),plan(3.77,-2.61)])
      assert.ok(Math.abs(at()[1]-4.66)<.01)
      const overlook=at()
      walker.resume()
      assert.deepEqual(at(),overlook)
      walk([plan(4.8,-7),plan(4.8,-16.93+side),plan(-3.45,-16.93+side)])
      const halfwayDown=at()
      assert.ok(halfwayDown[1]>2&&halfwayDown[1]<3)
      walker.resume()
      assert.deepEqual(at(),halfwayDown)
      walk([plan(4.8,-16.93+side),plan(4.8,back-side)])
      galleryRide(back-side,'Lippuhalli · Biljetthall')
      walk([plan(4.94,back-side),plan(4.94,-10+side),plan(11.04,-10+side)])
      const recess=at()
      walker.resume()
      assert.deepEqual(at(),recess)
      walk([plan(4.94,-10+side),plan(4.94,-7.44)])
      assert.ok(Math.abs(at()[1]-.34)<.005)
      const down=sotkatieLifts[direction].d+side,up=sotkatieLifts[1-direction].d-side
      walk([plan(4.94,down),plan(-2,down),plan(-9.2,down)])
      if(direction)walker.lift(ride)
      walk([plan(-10.97,down),ride,plan(-44,down),plan(-51,down+.37),plan(-47,down)])
      const before=at()
      walker.resume()
      assert.deepEqual(at(),before)
      walk([plan(-60,down),plan(-66,down)])
      assert.equal(at()[1],-30)
      const shoulder=direction?3.02:-9.46
      walk([plan(-65,shoulder),plan(-61.8,shoulder)])
      const angle=Math.atan2(tx,-tz)-walker.person.bearing
      for(let i=0;i<38;i++)walker.step({forward:Math.cos(angle),right:Math.sin(angle)})
      const [limit]=sotkatieLocal(at())
      assert.ok(limit> -61.55&&limit< -61,'the island ends beside the lobby')
      walk([plan(-65,shoulder)])
      const route=fixture.service.routes[direction],stop=route.stops.find(s=>s.station===door.station)!
      const cast=new Raycaster(),island=[door.group,model.group]
      for(const group of island)group.updateMatrixWorld(true)
      for(const stock of ['M100','M200','M300'] as const){
        const geometry=stockGeometry(stock),allowed=berthTolerance(station,direction,true,stock)
        const jamb=(offset:number)=>{
          const sign=direction?-1:1,outer=direction?0:geometry.doors.length-1
          const gate=m300DoorFrame(route,stop.s+sign*offset,outer,stop.side,1,geometry)!
          const point=gate.sill.clone().addScaledVector(gate.forward,sign*geometry.doorWidth/2).addScaledVector(gate.out,1.12)
          return sotkatieLocal([point.x,point.y,point.z])[0]
        }
        assert.ok(allowed>0&&jamb(allowed)<limit-.25,stock+' last open doorway clears the lobby')
        assert.ok(jamb(allowed+1)>limit-.25,stock+' keeps the last usable stopping metre')
      }
      const mouths=M300_DOORS.map((_,i)=>{
        const gate=m300DoorFrame(route,stop.s,i,stop.side,1)!
        const foot=gate.sill.clone().addScaledVector(gate.out,1.22)
        cast.near=.04;cast.far=1.38
        for(const h of [.48,1.76]){
          cast.set(gate.sill.clone().add(new Vector3(0,h,0)),gate.out)
          assert.equal(cast.intersectObjects(island,true).length,0,'obstruction at door '+i)
        }
        cast.near=0;cast.far=1.85
        cast.set(foot.clone().setY(-29),new Vector3(0,-1,0))
        const support=cast.intersectObject(model.group,true)[0]
        assert.ok(support&&Math.abs(support.point.y+30)<.03,'no paving at door '+i)
        return [foot.x,foot.z] as const
      })
      if(!direction)mouths.reverse()
      const sideOfIsland=direction?-5:5
      walk([deck(86,sideOfIsland),...mouths,deck(3,sideOfIsland),deck(3,-sideOfIsland),deck(86,-sideOfIsland)])
      assert.equal(at()[1],-30)
      walk([plan(-66,up),plan(-51,up-.35),plan(-43.13,up)])
      if(direction)walker.lift(ride)
      walk([plan(-41.31,up),ride,plan(-2,up)])
      assert.ok(Math.abs(at()[1]-.34)<.005)
      walk([plan(4,up),plan(4,.9+side),plan(1,.9+side),plan(-25,.9+side)])
      const midRide=at(),halfway=midRide[1]
      walker.resume()
      assert.deepEqual(at(),midRide)
      walk([plan(-19,.9+side)])
      assert.ok(at()[1]>halfway+2&&at()[1]<-6)
      walk([plan(-56,.9+side),plan(-57.7,0),plan(-66,0)])
      assert.equal(at()[1],-30)
      const lane=direction?-2.7+side:-.9+side
      walk([plan(-66,lane),plan(-57.7,lane),plan(-55.5,lane),plan(2,lane),plan(4.94,lane),
        ...aisle.toReversed(),plan(-19.75+side,-16.2)])
      assert.deepEqual(crossings,['in A','out A','in A','out A'])
    }finally{model.dispose();door.dispose()}
  })
