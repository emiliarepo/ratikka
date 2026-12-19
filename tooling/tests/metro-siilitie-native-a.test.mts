import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {Group,Scene} from 'three'
import {Ground,hydrate} from '../web/core/spatial.js'
import {easternAccessScene} from '../web/metro/east-access/scene.js'
import {publishedEastDock} from '../web/metro/east-access/dock-study.js'
import {eastRoutes} from '../web/metro/east-access/routes.js'
import {EastWalk} from '../web/metro/east-access/walk.js'
import {siiliWorld,siiliLocal,siiliThresholds as limits,siiliStudyLevels as levels,SIILI_A,SIILI_B,SIILITIE} from '../web/metro/siilitie/survey.js'
import {siiliASignedRoute,siiliASignedLanes} from '../web/metro/siilitie/a-belts.js'
import {siiliAPath} from '../web/metro/siilitie/path.js'
import {siiliApronY,siiliSillY,siiliTerrainTile} from '../web/metro/siilitie/surface.js'
import {localSiiliAPreview,siiliASaveVersion,siiliASlot} from '../web/metro/siilitie/a-preview.js'
import {siiliAReviewed,fitsSiiliAStageLeg,siiliAMountedMouth,siiliAThreshold,siiliAExitGate,siiliARouteDecision,validateSiiliAOwnership} from '../web/metro/siilitie/a-dispatch.js'
import {doors as itisDoors,ITAKESKUS} from '../web/metro/itakeskus/layout.js'
import {itisAReviewed} from '../web/metro/itakeskus/a-approach-study.js'
import {itisARouteDecision,validateItisAOwnership} from '../web/metro/itakeskus/a-dispatch.js'
import {itisASaveVersion,itisASlot} from '../web/metro/itakeskus/a-preview.js'
import {nativeEastPilotSlot} from '../web/metro/east-access/pilot-slot.js'
import {isMetroSaveLike} from '../web/metro/journey.js'
import {crossedStreetPortal} from '../web/metro/access/street-portal.js'
import type {Point} from '../web/metro/stations/frame.js'

import {geometry,geometryDir,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {createSiilitieStudy} from '../web/metro/siilitie/model.js'
import {StationWalkSurface} from '../web/metro/access/walk-surface.js'
import {siiliBThreshold} from '../web/metro/siilitie/b-dispatch.js'

const dir=process.env.SIILI_CITY, sha=(a:Buffer)=>createHash('sha256').update(a).digest('hex')
const A=eastRoutes(true).find(r=>r.id===SIILI_A&&r.deck===0)!
const B=eastRoutes(true).find(r=>r.id===SIILI_B&&r.deck===0)!
const near=(s:number,w=0,h=0)=>siiliWorld([limits.a.glazedPlane+s,levels.a+h,1.146+w])
function canvas(){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document'),noop=()=>{},create=()=>({addColorStop:noop})
  const context=new Proxy({createLinearGradient:create,createRadialGradient:create,
    createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),measureText:()=>({width:18})},
    {get:(a,k)=>Reflect.get(a,k)??noop})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  return ()=>{if(previous)Object.defineProperty(globalThis,'document',previous)
    else Reflect.deleteProperty(globalThis,'document')}
}

test('A runtime permit is local and exact; a B or non-landmark crossing cannot acquire it',()=>{
  assert.ok(localSiiliAPreview(siiliAReviewed.release,'127.0.0.1','?qa&siilitie-a-same-world'))
  assert.equal(localSiiliAPreview(siiliAReviewed.release,'ratikka.emiliarepo.dev','?qa&siilitie-a-same-world'),false)
  assert.equal(localSiiliAPreview(siiliAReviewed.release,'localhost','?siilitie-a-same-world'),false)
  assert.equal(localSiiliAPreview(siiliAReviewed.metro,'localhost','?qa&siilitie-a-same-world'),false)
  const scene=new Scene(),body=new Group()
  scene.add(body)
  const p={station:SIILITIE,entrance:SIILI_A,group:body,threshold:siiliAThreshold(),
    contact:{floor:()=>levels.a,obstructed:()=>false}}
  assert.equal(validateSiiliAOwnership(siiliAReviewed,scene,new Group(),p),undefined)
  assert.equal(validateSiiliAOwnership(siiliAReviewed,scene,body,{...p,entrance:SIILI_B}),undefined)
  assert.equal(validateSiiliAOwnership(siiliAReviewed,scene,body,{...p,threshold:{...p.threshold,point:A.street}}),undefined)
  const mount=validateSiiliAOwnership(siiliAReviewed,scene,body,p)
  assert.ok(mount)
  const target={station:SIILITIE,entrance:SIILI_A},motion=[near(.09),near(-.09)] as const
  assert.equal(siiliARouteDecision({mount,target,motion}).kind,'native-siili-a')
  assert.equal(siiliARouteDecision({mount,target:{...target,entrance:SIILI_B},motion}).kind,'untouched')
  assert.equal(siiliARouteDecision({mount,target,motion:[near(.09,1.2),near(-.09,1.2)]}).kind,'untouched')
  assert.equal(siiliARouteDecision({mount,target,motion:[near(.09,0,-.36),near(-.09,0,-.36)]}).kind,'untouched')
  const b={kind:'legacy-east' as const,route:B}
  assert.equal(siiliARouteDecision({mount,target,motion,active:b}),b)
  assert.ok(B.lift&&B.legs.length===2)
  assert.equal(fitsSiiliAStageLeg(B,B.street,0),false)
  const gate=siiliAExitGate(p.threshold)
  assert.ok(crossedStreetPortal(gate,near(.01),near(.13),false))
  assert.equal(crossedStreetPortal(gate,near(.01,0,7.145),near(.13,0,7.145),false),false)
  scene.remove(body)
  assert.equal(siiliARouteDecision({mount,target,motion}).kind,'untouched')
})

function nearestLane(points:Point[],road:readonly {w:number;p:Point[]}[]){
  let best={metres:Infinity,way:0}
  for(const edge of road)for(let i=1;i<edge.p.length;i++){
    const a=edge.p[i-1],b=edge.p[i]
    if(![a,b].some(([x,,z])=>x>5320&&x<5650&&z>-4200&&z<-3780))continue
    const dx=b[0]-a[0],dz=b[2]-a[2],ll=dx*dx+dz*dz||1
    for(const [x,,z] of points){
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/ll))
      const metres=Math.hypot(x-a[0]-t*dx,z-a[2]-t*dz)
      if(metres<best.metres)best={metres,way:edge.w}
    }
  }
  return best
}

test('archived Ground and original published atlas support A doorway, ascent and return without accepting B or the road',{skip:!dir},async()=>{
  assert.ok(dir);const restore=canvas()
  const f=(p:string)=>readFileSync(join(dir,p)),j=(p:string)=>JSON.parse((p.endsWith('.rc')?gunzipSync(f(p)):f(p)).toString())
  assert.equal(sha(f('../release.json')),siiliAReviewed.release)
  assert.equal(sha(f('metro.rc')),siiliAReviewed.metro)
  assert.equal(sha(f('paths.rc')),'4d35b6e8b6aa869c3782c155f6db3dbb1e8dc3012f0245c6add3669900feb9e1')
  assert.equal(sha(f('traffic.rc')),'69341ed468368c7f9f218dbb855dbd7b8e763c19931611a18a04bc5b5da9ced0')
  const traffic=j('traffic.rc'), ap=[...A.legs[0],siiliWorld([limits.a.outside,5.722,limits.a.z])]
  for(const kind of ['car','bus'] as const){
    const nearest=nearestLane(ap,traffic.modes[kind])
    assert.equal(nearest.way,159919211)
    assert.ok(nearest.metres>5.65&&nearest.metres<5.80,JSON.stringify(nearest))
  }
  const meta=j('city.json'),paths=j('paths.rc'),g=new Ground(meta,paths),raw=new Ground(meta,paths)
  for(const [key,digest] of [
    ['28_-21','45267af2f0219a8aceec62dde5516c049ac865f9dbcdb4588eae1d300433347b'],
    ['28_-22','71ee23fbfbc3e0793c302d2c4137f9bc06698a97c923f496a3a1a48a0fccd311']
  ]){
    const name='tiles/'+key+'.rc';assert.equal(sha(f(name)),digest)
    const t=hydrate(j(name)),fit=siiliTerrainTile(t)
    for(const field of ['roads','paths','rails','buildings','ground','blocked'] as const)assert.equal(t[field],fit[field],field)
    raw.tiles.set(key,t);g.tiles.set(key,fit)
  }
  const {fit}=await publishedEastDock(),atlas=easternAccessScene('high',fit,true,true),scene=new Scene()
  scene.add(atlas.group)
  g.eastAccess=atlas.street
  try{
    const body=atlas.walker(SIILITIE,A,g)!
    assert.ok(body)
    const mouth=siiliAMountedMouth(atlas.siiliArtwork,body,A)
    assert.ok(mouth)
    assert.deepEqual(mouth.threshold,siiliAThreshold())
    assert.ok(Math.abs(siiliLocal(A.street)[0]-siiliLocal(mouth.threshold.point)[0]-1.461088)<.0001)
    const siiliOwner=validateSiiliAOwnership(siiliAReviewed,scene,atlas.siiliArtwork,mouth)
    assert.ok(siiliOwner)
    assert.notEqual(atlas.itisArtwork,atlas.siiliArtwork)
    assert.equal(atlas.itisArtwork.parent,atlas.group);assert.equal(atlas.siiliArtwork.parent,atlas.group)
    const end=eastRoutes(true).find(r=>r.station===ITAKESKUS&&r.id===itisDoors.A.id&&r.deck===1)!
    const itisBody=atlas.walker(ITAKESKUS,end,g)!
    const itisPortal={station:ITAKESKUS,entrance:end.id,group:atlas.itisArtwork,contact:itisBody,
      threshold:{point:end.street,outward:end.outward,halfWidth:.97}}
    const south=validateItisAOwnership(itisAReviewed,scene,atlas.itisArtwork,itisPortal)
    assert.ok(south)
    const motion=[near(.09),near(-.09)] as const
    const d1={station:SIILITIE,entrance:SIILI_A},d2={station:ITAKESKUS,entrance:end.id}
    assert.equal(itisARouteDecision({mount:south,target:d1,motion}).kind,'untouched')
    assert.equal(siiliARouteDecision({mount:siiliOwner,target:d2,motion}).kind,'untouched')
    assert.equal(siiliARouteDecision({mount:siiliOwner,target:d1,motion}).kind,'native-siili-a')
    atlas.itisArtwork.visible=false
    assert.equal(itisARouteDecision({mount:south,target:d2}).kind,'untouched')
    assert.equal(siiliARouteDecision({mount:siiliOwner,target:d1,motion}).kind,'native-siili-a')
    atlas.itisArtwork.visible=true
    assert.equal(siiliAMountedMouth(atlas.siiliArtwork,body,B),undefined)
    assert.ok(body.obstructed(near(.2,1.17),near(-.2,1.17)))
    assert.ok(Math.abs(body.floor(near(0,0,-.7),near(0)[0],near(0)[2])!-5.47)<.001)
    assert.equal(g.eastAccess!.surface(near(0)[0],near(0)[2],levels.a-.7),null)
    assert.equal(crossedStreetPortal(siiliAThreshold(),near(.1,0,-.7),near(-.1,0,-.7),true),false)
    for(const v of [-.69,.69]){
      const outer=near(.09,v),inner=near(-.09,v)
      assert.ok(crossedStreetPortal(siiliAThreshold(),outer,inner,true))
      assert.ok(!body.obstructed(outer,inner),body.debug())
      assert.ok(fitsSiiliAStageLeg(A,inner,0))
      const p={x:inner[0],y:inner[1],z:inner[2],bearing:0,pitch:0}
      const lane=new EastWalk(A,true,body,undefined,0,siiliAExitGate(siiliAThreshold()),fitsSiiliAStageLeg)
      for(let q=1;q<=14;q++){
        const [x,,z]=near(-.09-q*.06,v*(1-q/14))
        assert.ok(lane.move(p,x-p.x,z-p.z),JSON.stringify([v,q,body.debug()]))
      }
      assert.equal(fitsSiiliAStageLeg(B,inner,0),false)
    }
    const old=B.street
    assert.equal(raw.surface(old[0],old[2],old[1]).blocked,true)
    const oldA=near(0)
    assert.equal(raw.surface(oldA[0],oldA[2],oldA[1]).blocked,true)
    const path=siiliAPath(A.street,A.landing,levels)
    const pose=(p:Point)=>({x:p[0],y:p[1],z:p[2],bearing:3.7,pitch:.1})
    for(const lane of [-.26,0,.26]){
      const d=limits.a.z+lane,[x,,z]=siiliWorld([limits.a.outside,6,d]),h=g.surface(x,z,6)
      for(const hz of [15,60]){
        const p=pose([x,h.y,z])
        for(const outward of [false,true]){
          const end=outward?limits.a.outside:limits.a.glazedPlane-.2
          const start=siiliLocal([p.x,p.y,p.z])[0],n=Math.ceil(Math.abs(end-start)/(1.95/hz))
          for(let i=1;i<=n;i++){
            const [x,,z]=siiliWorld([start+(end-start)*i/n,6,d])
            assert.ok(g.move(p,x-p.x,z-p.z),JSON.stringify([outward,hz,lane,i,p]))
          }
        }
      }
    }
    for(const rate of [15,60])for(const inbound of [true,false]){
      const start=inbound?0:path.length-.05,q=path.sample(start),p=pose([q.x,q.y,q.z]),w=new EastWalk(A,inbound,body)
      const d=.035*60/rate
      let n=0,max=0
      for(let s=start+(inbound?d:-d);inbound?s<path.length:s>0;s+=inbound?d:-d){
        const q=path.sample(s),h=p.y
        assert.ok(w.move(p,q.x-p.x,q.z-p.z),JSON.stringify([rate,s,p,body.debug()]))
        max=Math.max(max,Math.abs(p.y-h));n++
      }
      assert.ok(n>(rate===60?1370:340)&&max<.112)
    }
    // The pilot reuses the original signed outer lane in each direction.
    // The route footprint and contact factory are the ones passed to play.
    for(const rate of [15,60])for(const inbound of [true,false]){
      const route=siiliASignedRoute(A,inbound),signed=atlas.walker(SIILITIE,route,g,true)!
      const lane=inbound?siiliASignedLanes.inbound:siiliASignedLanes.outbound
      const markers=route.legs[0].map(siiliLocal)
      assert.ok(markers.filter(([u])=>u>=30.8&&u<=40).every(([, ,z])=>Math.abs(z-lane.lateral)<.008))
      const q=inbound?route.legs[0]:route.legs[0].toReversed(),p=pose(q[0])
      const w=new EastWalk(route,inbound,signed,undefined,0,siiliAExitGate(siiliAThreshold()),fitsSiiliAStageLeg)
      const step=rate===60?.033:.132
      let checks=0,max=0
      for(let i=1;i<q.length;i++){
        const a=q[i-1],b=q[i],n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/step)
        if(i%47===0)atlas.animate(i*.071+rate)
        for(let k=1;k<=n;k++){
          const x=a[0]+(b[0]-a[0])*k/n,z=a[2]+(b[2]-a[2])*k/n,h=p.y
          assert.ok(w.move(p,x-p.x,z-p.z),JSON.stringify({rate,inbound,i,k,pose:siiliLocal([p.x,p.y,p.z]),
            intended:siiliLocal([x,h,z]),debug:signed.debug()}))
          max=Math.max(max,Math.abs(p.y-h));checks++
        }
      }
      assert.ok(checks>560&&max<.13)
    }
    // Original island is common to the two directions, not a fabricated pair.
    assert.ok(atlas.platform(SIILITIE,0,A.landing)&&atlas.platform(SIILITIE,1,A.landing))
    for(const side of [-2,2])for(const u of [-8,-40,-75,-100]){
      const p=siiliWorld([u,levels.platform,side]);assert.ok(atlas.platform(SIILITIE,0,p)&&atlas.platform(SIILITIE,1,p))
    }
    const v=siiliWorld([-40,levels.platform,4.55])
    assert.equal(atlas.platform(SIILITIE,0,v),false)
  }finally{atlas.dispose();restore()}
})


test('separate private proof and ordinary Continue slots cannot accept a dual A-journey envelope',()=>{
  const none={itisAPilot:false,siiliAPilot:false},both={itisAPilot:true,siiliAPilot:true}
  assert.equal(nativeEastPilotSlot(none),undefined)
  assert.equal(nativeEastPilotSlot({...none,itisAPilot:true}),itisASlot)
  assert.equal(nativeEastPilotSlot({...none,siiliAPilot:true}),siiliASlot)
  assert.ok(nativeEastPilotSlot(both)&&![itisASlot,siiliASlot].includes(nativeEastPilotSlot(both)!))
  const surface={mode:'walk'}
  const itisA={v:itisASaveVersion,asset:itisAReviewed.release,entrance:itisDoors.A.id,surface}
  const siiliA={v:siiliASaveVersion,asset:siiliAReviewed.release,entrance:SIILI_A,surface}
  const base={v:1,kind:'metro',mode:'walk',station:SIILITIE,stationName:'Siilitie',direction:0,time:1500,
    person:{x:0,y:1,z:0,bearing:0,pitch:0}}
  assert.equal(isMetroSaveLike({...base,siiliA}),true)
  assert.equal(isMetroSaveLike({...base,station:ITAKESKUS,stationName:'Itäkeskus',itisA}),true)
  assert.equal(isMetroSaveLike({...base,siiliA,itisA}),false)
})

test('Siilitie A and B share a walkable hall, with two up belts, one down and a callable perpendicular lift',
  {skip:!geometryDir},async()=>{
  const {ground}=geometry(['28_-21','28_-22'])
  for(const [key,tile] of ground.tiles)ground.tiles.set(key,siiliTerrainTile(tile))
  const {fit}=await publishedEastDock(),restore=canvas()
  try{
    for(const hz of [15,60]){
      const model=createSiilitieStudy(hz===15?'light':'high',levels,fit.siili)
      const {contact}=model,walk=new StationWalkSurface(contact,{x:0,z:0})
      const seam=siiliWorld([47.592,6.09,.796])
      assert.ok(contact.floor(seam,seam[0],seam[2])!==undefined)
      const lateral=hz===15?.105:-.105,up=hz===15?.066:1.146
      const start=siiliWorld([48.5,0,1.146+lateral]),f=ground.surface(start[0],start[2])
      assert.ok(!f.blocked&&!f.missing)
      const p={x:start[0],y:f.y,z:start[2],bearing:1.74,pitch:.16}
      const at=():Point=>[p.x,p.y,p.z]
      const cross:string[]=[]
      function go(s:number,d:number){
        const [x,,z]=siiliWorld([s,0,d]),n=Math.ceil(Math.hypot(p.x-x,p.z-z)*hz/1.82)
        for(let i=n;i>0;i--){
          const from=at()
          assert.ok(walk.move(p,(x-p.x)/i,(z-p.z)/i),siiliLocal(from)+' to '+[s,d]+' '+model.probe.debug())
          for(const [name,door] of [['A',siiliAThreshold()],['B',siiliBThreshold()]] as const)
            for(const entering of [true,false])
              if(crossedStreetPortal(door,from,at(),entering))cross.push((entering?'in ':'out ')+name)
        }
      }
      function ride(){
        const before=at()
        assert.ok(contact.interaction?.(before,true)?.handled)
        for(let i=0;i<12*hz;i++){
          const prev=p.y
          walk.step(p,{},1/hz)
          assert.ok(Math.abs(p.y-prev)<1.17/hz)
          if(siiliLocal(before)[2]<0)assert.equal(model.lift.cab.position.y,p.y)
          assert.equal(p.x,before[0]);assert.equal(p.z,before[2])
          assert.equal(p.bearing,1.74);assert.equal(p.pitch,.16)
        }
      }
      function belt(direction:1|-1){
        const [s,,d]=siiliLocal(at())
        for(let i=0;i<23*hz;i++){
          model.update(i/hz)
          walk.step(p,{},1/hz)
        }
        const [end,,side]=siiliLocal(at())
        assert.ok((end-s)*direction>10,'carry from '+s+' to '+end)
        assert.ok(Math.abs(side-d)<.003)
      }
      go(44,1.146+lateral)
      go(44,5.93)
      assert.ok(contact.obstructed(at(),siiliWorld([45.37,levels.a,5.93])))
      go(42.54,5.93)
      assert.ok(contact.obstructed(at(),siiliWorld([41.37,levels.a,5.93])))
      go(44,9.3);go(44,1.146+lateral)
      assert.ok(contact.obstructed(at(),siiliWorld([44,levels.a,-3])))
      go(42.4,up+lateral);go(41,up+lateral);belt(-1)
      go(28,up+lateral);go(22,.7);go(9,.72);go(-.91,.16)
      assert.ok(Math.abs(p.y-levels.platform)<.02)
      const island=(x:number,z:number)=>siiliWorld([x,levels.platform,z])
      assert.ok(contact.obstructed(island(-60.5,-1),island(-60.5,1.3)))
      for(const z of [-.92,1.24])assert.ok(!contact.obstructed(island(-61,z),island(-58,z)))
      go(8.52+lateral,.46)
      assert.equal(contact.interaction?.(at())?.label,'Call lift')
      assert.ok(contact.obstructed(at(),siiliWorld([8.52+lateral,levels.platform,-1.28])))
      ride()
      assert.ok(Math.abs(p.y-levels.platform)<.02)
      go(8.52+lateral,-1.28+lateral);ride()
      assert.equal(p.y,levels.b)
      go(11.9,-1.28+lateral)
      go(12.1,9.79)
      const foot=siiliWorld([12.1,0,10.36]),pavement=ground.surface(foot[0],foot[2])
      assert.ok(!pavement.blocked&&Math.abs(p.y-pavement.y)<.12)
      go(11.9,-1.28+lateral)
      go(8.52+lateral,-1.28+lateral);ride()
      assert.equal(p.y,levels.platform)
      go(8.52+lateral,.72);go(-.91,.16);go(19,.74)
      go(27,2.226+lateral);go(30.6,2.226+lateral);belt(1)
      go(42.3,2.226+lateral);go(45,1.146+lateral);go(48.5,1.146+lateral)
      assert.deepEqual(cross,['in A','out B','in B','out A'])
      assert.ok(Math.abs(p.y-f.y)<.15)
      model.dispose()
    }
  }finally{restore()}
})

test('Siilitie keeps the glass wings and cycle shelter obstacles out of the street approaches',()=>{
  const model=withStationCanvas(()=>createSiilitieStudy('light'))
  try{
    const blocked=(s:number,z:number)=>model.streetBlocked(
      siiliWorld([s,(s>35?siiliSillY:siiliApronY)(s,z,levels),z]))
    for(const [s,z] of [[45.97,-.21],[45.97,2.52],[45.97,2.04],[10.45,-.49],[10.45,3.01],
      [18.41,1.93],[15.2,3.4],[15.26,6.11],[27.49,-4],[47.06,-1.524]])assert.ok(blocked(s,z),[s,z].join())
    for(const side of [-1,1]){
      for(let s=45.6;s<48.8;s+=.065)assert.ok(!blocked(s,1.146+side*.66))
      for(let s=10.16;s<12;s+=.065)assert.ok(!blocked(s,-1.268+side*.48))
      for(let z=-8;z<9.5;z+=.065)assert.ok(!blocked(12+side*.61,z))
    }
  }finally{model.dispose()}
})
