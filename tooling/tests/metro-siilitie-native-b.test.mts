import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {test} from 'node:test'
import {Group,Raycaster,Scene,Vector3} from 'three'
import {Ground,hydrate} from '../web/core/spatial.js'
import {easternAccessScene} from '../web/metro/east-access/scene.js'
import {publishedEastDock} from '../web/metro/east-access/dock-study.js'
import {eastRoutes} from '../web/metro/east-access/routes.js'
import {EastWalk} from '../web/metro/east-access/walk.js'
import {crossedStreetPortal} from '../web/metro/access/street-portal.js'
import {siiliAReviewed,siiliAMountedMouth} from '../web/metro/siilitie/a-dispatch.js'
import {activeSiiliB,admitsSiiliB,fitsSiiliBStageLeg,localSiiliBPreview,siiliBExitGate,siiliBMountedMouth,
  siiliBNativeRoute,siiliBThreshold,validateSiiliBOwnership} from '../web/metro/siilitie/b-dispatch.js'
import {siiliLiftAccess,siiliLiftCar,siiliLiftMotion} from '../web/metro/siilitie/lift.js'
import {siiliLiftViewFootprint} from '../web/metro/siilitie/lift-view.js'
import {siiliLocal,siiliWorld,siiliStudyLevels as levels,siiliThresholds as limits,SIILI_A,SIILI_B,SIILITIE} from '../web/metro/siilitie/survey.js'
import {siiliTerrainTile} from '../web/metro/siilitie/surface.js'
import type {Point} from '../web/metro/stations/frame.js'

import {nativeEastPilotSlot} from '../web/metro/east-access/pilot-slot.js'
import {localSiiliAPreview,siiliASlot} from '../web/metro/siilitie/a-preview.js'
import {siiliBSlot} from '../web/metro/siilitie/b-dispatch.js'
import {itisASlot} from '../web/metro/itakeskus/a-preview.js'

const dir=process.env.SIILI_CITY,sha=(a:Buffer)=>createHash('sha256').update(a).digest('hex')
const A=eastRoutes(true).find(r=>r.id===SIILI_A&&r.deck===0)!
const B=eastRoutes(true).find(r=>r.id===SIILI_B&&r.deck===0)!
const review=siiliAReviewed
const native=siiliBNativeRoute(B),b=limits.b
const near=(s:number,w=0,h=0)=>siiliWorld([b.walkFrom+s,levels.b+h,b.z+w])
const pose=(p:Point)=>({x:p[0],y:p[1],z:p[2],bearing:3.73,pitch:.104})
function canvas(){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document'),noop=()=>{},make=()=>({addColorStop:noop})
  const context=new Proxy({createLinearGradient:make,createRadialGradient:make,measureText:()=>({width:18}),
    createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})},
    {get:(a,k)=>Reflect.get(a,k)??noop})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  return ()=>{if(previous)Object.defineProperty(globalThis,'document',previous)
    else Reflect.deleteProperty(globalThis,'document')}
}

test('Separate B permit requires paired local launch and the exact original signed recess, not its public pin, A or a clone',()=>{
  const search='?qa&siilitie-b-same-world'
  assert.ok(localSiiliBPreview(review.release,'127.0.0.1',search))
  assert.equal(localSiiliBPreview(review.release,'127.0.0.1',search+'&siilitie-a-same-world'),false)
  assert.equal(localSiiliBPreview(review.release,'ratikka.emiliarepo.dev',search),false)
  assert.equal(localSiiliBPreview(review.release,'localhost','?siilitie-b-same-world'),false)
  assert.equal(localSiiliBPreview(review.metro,'localhost',search),false)
  const original=new Group(),scene=new Scene();scene.add(original)
  const contact={floor:()=>levels.b,obstructed:()=>false}
  const mouth=siiliBMountedMouth(original,contact,B)!
  assert.equal(siiliBMountedMouth(original,contact,A),undefined)
  assert.equal(siiliAMountedMouth(original,contact,B),undefined)
  assert.equal(validateSiiliBOwnership(review.release,review.metro,scene,new Group(),mouth),undefined)
  assert.equal(validateSiiliBOwnership(review.release,review.release,scene,original,mouth),undefined)
  assert.equal(validateSiiliBOwnership(review.release,review.metro,scene,original,{...mouth,threshold:{...mouth.threshold,point:B.street}}),undefined)
  const m=validateSiiliBOwnership(review.release,review.metro,scene,original,mouth)!
  assert.ok(m);assert.ok(admitsSiiliB(m,native,near(.07),near(-.07)))
  assert.equal(admitsSiiliB(m,A,near(.07),near(-.07)),false)
  assert.equal(admitsSiiliB(m,native,near(.07,1.03),near(-.07,1.03)),false)
  assert.equal(admitsSiiliB(m,native,near(.07,0,-.48),near(-.07,0,-.48)),false)
  assert.ok(crossedStreetPortal(siiliBExitGate(mouth.threshold),near(.01),near(.13),false))
  assert.equal(fitsSiiliBStageLeg(A,near(-.2),0),false)
  scene.remove(original);assert.equal(activeSiiliB(m),false)
})

test('Exact archive holds the ordinary approach, both perpendicular doors and original hall, including empty calls and occupied return', {skip:!dir},async t=>{
  assert.ok(dir);const restore=canvas()
  const f=(p:string)=>readFileSync(join(dir,p)),j=(p:string)=>JSON.parse((p.endsWith('.rc')?gunzipSync(f(p)):f(p)).toString())
  assert.equal(sha(f('../release.json')),review.release)
  for(const [file,digest] of [['metro.rc',review.metro],['paths.rc','4d35b6e8b6aa869c3782c155f6db3dbb1e8dc3012f0245c6add3669900feb9e1'],
    ['traffic.rc','69341ed468368c7f9f218dbb855dbd7b8e763c19931611a18a04bc5b5da9ced0']])assert.equal(sha(f(file)),digest)
  const raw=new Ground(j('city.json'),j('paths.rc')),g=new Ground(j('city.json'),j('paths.rc'))
  for(const [key,digest] of [['28_-21','45267af2f0219a8aceec62dde5516c049ac865f9dbcdb4588eae1d300433347b'],
    ['28_-22','71ee23fbfbc3e0793c302d2c4137f9bc06698a97c923f496a3a1a48a0fccd311']]){
    const name='tiles/'+key+'.rc';assert.equal(sha(f(name)),digest)
    const tile=hydrate(j(name)),fit=siiliTerrainTile(tile)
    for(const field of ['roads','paths','rails','buildings','ground','blocked'] as const)assert.equal(tile[field],fit[field],field)
    raw.tiles.set(key,tile);g.tiles.set(key,fit)
  }
  const {fit,rows}=await publishedEastDock(),atlas=easternAccessScene('high',fit,true,true),scene=new Scene()
  scene.add(atlas.group);g.eastAccess=atlas.street
  try{
    const shape=atlas.walker(SIILITIE,native,g)!,mouth=siiliBMountedMouth(atlas.siiliArtwork,shape,B)!,gate=siiliBExitGate(mouth.threshold)
    assert.ok(shape&&mouth)
    const m=validateSiiliBOwnership(review.release,review.metro,scene,atlas.siiliArtwork,mouth)
    assert.ok(m);assert.deepEqual(mouth.threshold,siiliBThreshold())
    const sill=near(0),height=g.surface(sill[0],sill[2],sill[1]);assert.equal(height.kind,'metro-access');assert.equal(height.blocked,false)
    assert.equal(raw.surface(sill[0],sill[2],sill[1]).blocked,true)
    assert.ok(shape.obstructed(near(.14,1.12),near(-.14,1.12)))
    assert.equal(g.eastAccess!.surface(sill[0],sill[2],levels.platform),null)
    assert.ok(Math.abs(siiliLocal(native.street)[0]-siiliLocal(B.street)[0]-1.211928)<.0001)
    const best=rows.map(({direction,edges})=>{
      const e=edges.find(e=>e.stationId===SIILITIE)!,l=e.points.map(([,x,y,z])=>siiliLocal([x,y,z])).filter(([s])=>s>5.5&&s<12)
      return {direction,approach:l.length,centreline:Math.min(...l.map(([, ,z])=>direction===0?z-siiliLiftViewFootprint.right:siiliLiftViewFootprint.left-z))}
    })
    assert.ok(best.every(w=>w.approach>=3&&w.centreline>2.9),JSON.stringify(best))
    t.diagnostic('minimum horizontal shaft-to-rail centre distances (pre-existing render witness): '+JSON.stringify(best))
    // Original roof/platform/room/slabs must not cut through the fixed
    // passenger sweep during carriage. Test both vertical ray directions
    // so single-sided drawing materials cannot hide a crossing surface.
    const car=atlas.siiliArtwork.getObjectByName('Siilitie lift B')
    assert.ok(car&&car.parent===atlas.siiliArtwork)
    const surrounding=atlas.siiliArtwork.children.filter(o=>o!==car)
    const lower=levels.b+.27,upper=levels.platform+1.78
    for(const x of [-.23,0,.23])for(const z of [-.23,0,.23])for(const direction of [-1,1]){
      const origin=siiliWorld([siiliLiftCar.x+x,direction<0?upper:lower,siiliLiftCar.z+z])
      const ray=new Raycaster(new Vector3(...origin),new Vector3(0,direction,0),0,upper-lower)
      const hits=ray.intersectObjects(surrounding,true)
      assert.equal(hits.length,0,JSON.stringify({x,z,direction,first: hits[0]?.point.toArray()}))
    }
    const street=siiliWorld([12.02,6.03,10.34]),side=siiliWorld([12.02,6.12,3]),common=B.outside
    assert.notEqual(g.surface(street[0],street[2],street[1]).kind,'metro-access')
    const last=near(-.22),checks=(hz:number,from:Point,to:Point,fun:(x:number,z:number)=>boolean,debug:()=>unknown)=>{
      const n=Math.ceil(Math.hypot(to[0]-from[0],to[2]-from[2])/(2/hz))
      for(let i=1;i<=n;i++)assert.ok(fun(from[0]+(to[0]-from[0])*i/n,from[2]+(to[2]-from[2])*i/n),JSON.stringify({from:siiliLocal(from),to:siiliLocal(to),i,hz,debug:debug()}))
    }
    for(const hz of [15,60])for(const reverse of [false,true]){
      const points=[street,side,common,last];if(reverse)points.reverse()
      const [x,y,z]=points[0],p=pose([x,g.surface(x,z,y).y,z])
      for(let i=1;i<points.length;i++)checks(hz,points[i-1],points[i],(x,z)=>g.move(p,x-p.x,z-p.z),()=>({p}))
    }
    const parked=(which:'street'|'hall')=>siiliLiftMotion(levels,which).state()
    for(const place of ['street','hall'] as const){
      const opposite=place==='street'?'hall':'street',floor=lift(place,0),cab=lift(place,1),closed=lift(opposite,0),hole=lift(opposite,1)
      shape.lift?.(parked(place));assert.equal(shape.obstructed(floor,cab),false,shape.debug());assert.equal(shape.obstructed(cab,floor),false,shape.debug())
      assert.ok(shape.obstructed(closed,hole));assert.equal(shape.floor(hole,hole[0],hole[2]),undefined)
      // The upper aperture centre is 7.5 cm off the cabin centre;
      // player centre beyond the real jamb plus body margin must fail.
      for(const u of [-.10,.10]){
        const D=(p:Point)=>{const [x,y,z]=siiliLocal(p);return siiliWorld(place==='street'?[x,y,z+u]:[x+u,y,z])}
        assert.ok(shape.floor(D(cab),D(cab)[0],D(cab)[2])!==undefined)
        assert.equal(shape.obstructed(D(floor),D(cab)),false,shape.debug())
      }
      const edge=(p:Point)=>{const [x,y,z]=siiliLocal(p);return siiliWorld(place==='street'?[x,y,z+.32]:[x+.27,y,z])}
      assert.ok(shape.obstructed(edge(floor),edge(cab)))
    }
    for(const hz of [15,60])for(const inward of [true,false]){
      const from=inward?'street':'hall',to=inward?'hall':'street',dt=1/hz
      const car=siiliLiftMotion(levels,to),w=new EastWalk(native,inward,shape,car,undefined,gate,fitsSiiliBStageLeg),d=(p:ReturnType<typeof pose>)=>[p.x,p.y,p.z,p.bearing,p.pitch]
      const p=pose(inward?near(-.07):B.landing),move=(q:Point)=>{
        const at:Point=[p.x,p.y,p.z]
        checks(hz,at,q,(x,z)=>w.move(p,x-p.x,z-p.z),()=>[siiliLocal([p.x,p.y,p.z]),shape.debug()])
      }
      if(!inward)for(const r of native.legs[1].slice(1,-1).reverse())move(r)
      move(lift(from,0));const call=d(p);assert.equal(w.prompt(p),'Call lift');assert.ok(w.useLift(p))
      for(let i=0;!car.state().available&&i<hz*15;i++)w.step(p,{},dt)
      assert.deepEqual(d(p),call);assert.equal(car.state().available,from)
      move(lift(from,1));assert.ok(w.prompt(p)?.startsWith('Ride lift'));assert.ok(w.useLift(p))
      const [x, ,z,bearing,pitch]=d(p);let frames=0,peak=0,y=p.y
      while(car.state().available===undefined||frames===0){
        if(car.state().phase!=='idle')assert.equal(w.checkpoint(review.metro,p),undefined)
        w.step(p,{},dt);frames++
        assert.ok(frames<hz*15)
        assert.equal(p.x,x);assert.equal(p.z,z);assert.equal(p.bearing,bearing);assert.equal(p.pitch,pitch)
        peak=Math.max(peak,Math.abs(y-p.y));y=p.y
      }
      assert.ok(peak<=1.161*dt);assert.equal(car.state().available,to);assert.equal(p.y,inward?levels.platform:levels.b)
      move(lift(to,0));assert.equal(car.state().passengerY,undefined)
      if(inward){
        for(const r of native.legs[1].slice(2))move(r)
        const p0:Point=[p.x,p.y,p.z];assert.ok(atlas.platform(SIILITIE,0,p0)&&atlas.platform(SIILITIE,1,p0))
        for(const offset of [-2,2])assert.ok(atlas.platform(SIILITIE,0,siiliWorld([-30,levels.platform,offset])))
      }else{
        move(near(-.18))
        p.bearing=native.outward
        for(let i=0;i<hz&&w.finished!=='street';i++)w.step(p,{forward:1},dt)
        assert.equal(w.finished,'street')
        const exited=g.surface(p.x,p.z,p.y);assert.equal(exited.kind,'metro-access');assert.equal(exited.blocked,false);assert.ok(Math.abs(exited.y-p.y)<.025)
      }
    }
  }finally{atlas.dispose();restore()}
})
const lift=(which:'street'|'hall',progress:number)=>siiliLiftAccess(which,levels,progress)


test('private Siilitie B has an isolated checkpoint slot and cannot replace opted-in signed A',()=>{
  const none={itisAPilot:false,siiliAPilot:false,siiliBPilot:false}
  const A='?qa&siilitie-a-same-world',B='?qa&siilitie-b-same-world'
  assert.equal(nativeEastPilotSlot(none),undefined)
  assert.equal(nativeEastPilotSlot({...none,siiliBPilot:localSiiliBPreview(review.release,'localhost',B)}),siiliBSlot)
  assert.equal(nativeEastPilotSlot({...none,siiliAPilot:localSiiliAPreview(review.release,'localhost',A)}),siiliASlot)
  const both=A+'&siilitie-b-same-world'
  const a=localSiiliAPreview(review.release,'localhost',both),b=localSiiliBPreview(review.release,'localhost',both)
  assert(a&&!b);assert.equal(nativeEastPilotSlot({...none,siiliAPilot:a,siiliBPilot:b}),siiliASlot)
  const mixed=nativeEastPilotSlot({...none,siiliBPilot:true,itisAPilot:true})
  assert(mixed&&![siiliBSlot,siiliASlot,itisASlot].includes(mixed))
})
