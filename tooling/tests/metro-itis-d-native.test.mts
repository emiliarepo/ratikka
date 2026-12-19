import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Ray,Scene,Vector3} from 'three'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'
import {cellKey,Ground,hydrate} from '../web/core/spatial.js'
import {nativeEastPilotSlot} from '../web/metro/east-access/pilot-slot.js'
import {cutExactItisShell} from '../web/metro/east-access/masks.js'
import {eastRoutes} from '../web/metro/east-access/routes.js'
import {easternAccessScene} from '../web/metro/east-access/scene.js'
import {EastWalk,fitsEastLeg} from '../web/metro/east-access/walk.js'
import {itisAReviewed} from '../web/metro/itakeskus/a-approach-study.js'
import {itisAExitGate,itisARouteDecision,observedItisADeck,validateItisAOwnership} from '../web/metro/itakeskus/a-dispatch.js'
import {itisDSlot,localItisDPreview} from '../web/metro/itakeskus/a-preview.js'
import {fitsItisDLeg,itisDLeaves,stepItisDInner} from '../web/metro/itakeskus/d-native.js'
import {dStudyCut,fitItisMallPlatform} from '../web/metro/itakeskus/d-study-cut.js'
import {doors,ITAKESKUS,itisLocal,itisWorld,streetY} from '../web/metro/itakeskus/layout.js'
import {itisStreetRoute,streetTie} from '../web/metro/itakeskus/street-proof.js'
import type {Point} from '../web/metro/stations/frame.js'
import type {StreetThreshold} from '../web/metro/access/street-portal.js'

const city=process.env.METRO_ITIS_A_CITY,route=eastRoutes().find(x=>x.key==='Itis D')!
const pair=itisDLeaves(route)!
const target={station:ITAKESKUS,entrance:route.id}
const shift=({point:[x,y,z],outward}:StreetThreshold,s:number,d=0,h=0):Point=>
  [x+s*Math.sin(outward)+d*Math.cos(outward),y+h,z-s*Math.cos(outward)+d*Math.sin(outward)]
function fixture(quality:'light'|'high',use:(atlas: ReturnType<typeof easternAccessScene>,scene:Scene)=>void){
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({
    getContext:()=>new Proxy({}, {get:(_t,k)=>k==='createLinearGradient'||k==='createRadialGradient'?
      ()=>({addColorStop(){}}):()=>{}})
  })}})
  const atlas=easternAccessScene(quality),scene=new Scene()
  try{scene.add(atlas.group);use(atlas,scene)}
  finally{
    atlas.dispose()
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  }
}
test('public D route retains its inner timetable key but the two perpendicular leaves are not interchangeable',()=>{
  assert.equal(route.id,doors.D.id)
  assert.equal(route.deck,0)
  assert.equal(pair.outer.id,'n663817614')
  assert.equal(pair.inner.id,'n11947656005')
  assert.ok(Math.abs(Math.cos(pair.inner.threshold.outward-pair.outer.threshold.outward))<.05)
  assert.ok(!itisDLeaves({...route,id:pair.outer.id})&&!itisDLeaves({...route,street:pair.inner.threshold.point})&&
            !itisDLeaves({...route,deck:1})&&!itisDLeaves({...route,legs:[[route.legs[0][0],...route.legs[0].slice(2)]]}))
  const flags='?qa&itakeskus-d-same-world',release=itisAReviewed.release
  assert.ok(localItisDPreview(release,'localhost',flags))
  assert.ok(!localItisDPreview(release,'ratikka.emiliarepo.dev',flags)&&!localItisDPreview(undefined,'localhost',flags))
  assert.equal(nativeEastPilotSlot({itisAPilot:false,itisDPilot:true,siiliAPilot:false}),itisDSlot)
  assert.equal(nativeEastPilotSlot({itisAPilot:true,itisDPilot:true,siiliAPilot:false}),itisDSlot) // combined storage is quarantined, never a new slot
})
for(const quality of ['light','high'] as const){
  test('D distinct finite leaves share original real floors; no inner street pickup nor mall-through, '+quality,()=>fixture(quality,(atlas,scene)=>{
    const contact=atlas.walker(ITAKESKUS,route)!
    const portal=(leaf:typeof pair.outer)=>({station:ITAKESKUS,entrance:leaf.id,threshold:leaf.threshold,group:atlas.itisArtwork,contact})
    const outer=portal(pair.outer),inner=portal(pair.inner)
    const valid=validateItisAOwnership(itisAReviewed,scene,atlas.itisArtwork,outer,'D',inner)
    assert.ok(valid)
    assert.equal(validateItisAOwnership(itisAReviewed,scene,atlas.itisArtwork,outer,'D'),undefined)
    assert.equal(validateItisAOwnership(itisAReviewed,scene,atlas.itisArtwork,inner,'D',outer),undefined)
    assert.equal(validateItisAOwnership(itisAReviewed,scene,atlas.itisArtwork,outer,'D',{...inner,contact:{...contact}}),undefined)
    assert.equal(validateItisAOwnership(itisAReviewed,new Scene(),atlas.itisArtwork,outer,'D',inner),undefined)
    function prove(t:StreetThreshold,d:number=0,h:number=0){return [shift(t,.13,d,h),shift(t,-.13,d,h)] as const}
    for(const offset of [-.60,0,.60]){
      const motion=prove(outer.threshold,offset)
      assert.deepEqual(itisARouteDecision({mount:valid,target,motion}),{kind:'normal-itis-d',phase:'enter',mount:valid},String(offset))
      const [before,after]=prove(inner.threshold,offset)
      assert.equal(itisARouteDecision({mount:valid,target,motion:[before,after]}).kind,'untouched','inner leaf is not a street start')
      assert.equal(stepItisDInner(inner.threshold,contact,before,after,false),true)
      assert.equal(stepItisDInner(inner.threshold,contact,after,before,true),false)
    }
    for(const [d,h] of [[0,-5.8],[0,3.0],[-.96,0],[.96,0]]){
      const motion=prove(outer.threshold,d,h),[before,after]=prove(inner.threshold,d,h)
      assert.equal(itisARouteDecision({mount:valid,target,motion}).kind,'untouched')
      assert.equal(stepItisDInner(inner.threshold,contact,before,after,false),false)
    }
    assert.equal(itisARouteDecision({mount:valid,target:{...target,entrance:pair.outer.id},motion:prove(outer.threshold)}).kind,'untouched')
    const lobby=itisWorld([112.55,11.008,21.31]),behind=itisWorld([112.55,11.008,21.80])
    assert.ok(contact.obstructed(lobby,behind),'solid front of unqualified shopping branch')
    assert.ok(!fitsItisDLeg(route,behind,0))
    // A player who only entered the vestibule is free to change their mind.
    const [x,y,z]=shift(outer.threshold,-.30),q={x,y,z,bearing:outer.threshold.outward,pitch:.13}
    const turnaround=new EastWalk(route,true,contact,undefined,undefined,itisAExitGate(outer.threshold),fitsItisDLeg)
    for(let i=0;i<45&&!turnaround.finished;i++)turnaround.step(q,{forward:1},1/60)
    assert.equal(turnaround.finished,'street')
    assert.ok(q.pitch===.13&&q.bearing===outer.threshold.outward)
  }))
  for(const hz of [15,60] as const)test('D traverses both real leaves, genuine eastbound deck and same exterior at '+quality+' '+hz+'Hz',()=>fixture(quality,(atlas)=>{
    const c=atlas.walker(ITAKESKUS,route)!
    const [mouth,corner,inner,...hall]=route.legs[0]
    const spurs=[itisWorld([102.18,streetY,22.51]),itisWorld([92.84,streetY,17.33])]
    assert.ok(spurs.every(p=>!fitsEastLeg(route,p,0)&&fitsItisDLeg(route,p,0)&&c.floor(p,p[0],p[2])!==undefined))
    const inward=[mouth,corner,inner,...spurs,...hall]
    const outward=[...inward.toReversed().slice(1),route.outside]
    const yaw=-1.2,pitch=.08
    function walk(inbound:boolean){
      const [x,y,z]=inbound?route.outside:route.landing
      const p={x,y,z,bearing:yaw,pitch},w=new EastWalk(route,inbound,c,undefined,undefined,itisAExitGate(pair.outer.threshold),fitsItisDLeg)
      let inHall=!inbound,innerCross=0
      for(const [tx,,tz] of inbound?inward:outward){
        for(let i=0;i<hz*35&&!w.finished;i++){
          const dx=tx-p.x,dz=tz-p.z,d=Math.hypot(dx,dz)
          if(d<.032)break
          assert.ok(i+1<hz*35,JSON.stringify({inbound,p:itisLocal([p.x,p.y,p.z]),target:itisLocal([tx,p.y,tz]),hit:c.debug()}))
          const before:Point=[p.x,p.y,p.z],k=Math.min(1,d*4)/d
          w.step(p,{forward:k*(dx*Math.sin(yaw)-dz*Math.cos(yaw)),right:k*(dx*Math.cos(yaw)+dz*Math.sin(yaw))},1/hz)
          const next=stepItisDInner(pair.inner.threshold,c,before,[p.x,p.y,p.z],inHall)
          if(next!==inHall)innerCross++
          inHall=next
        }
        if(w.finished)break
      }
      assert.equal(p.bearing,yaw);assert.equal(p.pitch,pitch);assert.equal(innerCross,1)
      assert.equal(w.finished,inbound?'platform':'street');assert.equal(inHall,inbound)
      return [p.x,p.y,p.z] as Point
    }
    const at=walk(true)
    assert.equal(observedItisADeck(at,(side,p)=>atlas.platform(ITAKESKUS,side,p)),0)
    const outside=walk(false)
    assert.ok(Math.hypot(outside[0]-route.street[0],outside[2]-route.street[2])<.19)
    assert.equal(atlas.street.surface(outside[0],outside[2],outside[1])?.source,'east-access')
  }))
}
test('exact archived Tallinnanaukio D Ground route passes the real outer sill and retains the rest of the mall',{skip:!city},()=>fixture('light',atlas=>{
  assert.ok(city)
  const read=(n:string)=>readFileSync(join(city,n))
  const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
  const manifest=read('../release.json')
  assert.equal(sha(manifest),itisAReviewed.release)
  const inventory=JSON.parse(String(manifest)) as Record<string,string>
  const decode=(n:string)=>{
    const b=read(n)
    assert.equal(sha(b),inventory[n])
    return JSON.parse((b[0]===31?gunzipSync(b):b).toString())
  }
  const g=new Ground(decode('city.json'),decode('paths.rc'))
  const way=itisStreetRoute('D').slice(0,-2).map(itisWorld)
  // Test World Ground into the verified outer leaf. Beyond it, the
  // native Stage vestibule owns the physical second threshold.
  way.push(shift(pair.outer.threshold,-.12))
  const needed=new Set<string>()
  for(let j=1;j<way.length;j++){
    const [a,b]=[way[j-1],way[j]],n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/4)
    for(let i=0;i<=n;i++)needed.add(cellKey(a[0]+(b[0]-a[0])*i/n,a[2]+(b[2]-a[2])*i/n))
  }
  for(const k of needed){
    let tile=hydrate(decode('tiles/'+k+'.rc'))
    if(k===dStudyCut.tile){
      assert.equal(inventory['tiles/'+k+'.rc'],'809b30c59a950eb7e2f9bf1fab19b2d0f3172ce8d7722c5716c35d8d1ce0703f')
      const source=tile.buildings.find(b=>b.id===dStudyCut.owner)!
      assert.equal(sha(Buffer.from(source.tri.buffer,source.tri.byteOffset,source.tri.byteLength)),dStudyCut.originalTriangleSha)
      tile=cutExactItisShell(tile)
      const cut=tile.buildings.find(b=>b.id===dStudyCut.owner)!
      assert.equal(cut.tri,source.tri)
      assert.deepEqual([...new Set(cut.renderSource)].sort((a,b)=>a-b),Array.from({length:dStudyCut.faceCount},(_,i)=>i))
    }
    g.tiles.set(k,tile)
  }
  const tie=itisWorld([streetTie.at[0],streetTie.packedY,streetTie.at[1]]),native=g.surface(tie[0],tie[2])
  assert.ok(!native.blocked&&!native.missing&&Math.abs(native.y-tie[1])<.06)
  g.eastAccess=atlas.street
  let steps=0
  for(const hz of [15,60]){
    const p={x:native.x,y:native.y,z:native.z}
    for(const points of [way,way.toReversed()])for(let j=1;j<points.length;j++){
      const [a,b]=[points[j-1],points[j]],n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])*hz/2.2)
      for(let i=1;i<=n;i++){
        const x=a[0]+(b[0]-a[0])*i/n,z=a[2]+(b[2]-a[2])*i/n
        assert.ok(g.move(p,x-p.x,z-p.z),JSON.stringify({j,i,hz,local:itisLocal([x,p.y,z])}))
        assert.equal(g.surface(p.x,p.z,p.y).source,'east-access')
        steps++
      }
    }
  }
  console.log(steps,'actual archived Ground movements from Turunlinnantie around Tallinnanaukio to D and back')
}))

test('the mall shell clears the eastbound train and D platform but retains the street wall around the door',{skip:!geometryDir},()=>{
  const {ground,sha}=geometry([dStudyCut.tile])
  assert.equal(sha('tiles/38_-25.rc'),'809b30c59a950eb7e2f9bf1fab19b2d0f3172ce8d7722c5716c35d8d1ce0703f')
  const tile=ground.tiles.get(dStudyCut.tile)!
  const source=tile.buildings.find(o=>o.id===dStudyCut.owner)!
  assert.equal(createHash('sha256').update(source.tri).digest('hex'),dStudyCut.originalTriangleSha)
  assert.throws(()=>fitItisMallPlatform(tile))
  const cut=fitItisMallPlatform(cutExactItisShell(tile))
  assert.throws(()=>fitItisMallPlatform(cut))
  const mall=cut.buildings.find(o=>o.id===dStudyCut.owner)!
  assert.equal(mall.tri,source.tri)
  const mesh=mall.renderTri!
  const point=(i:number)=>new Vector3(tile.x+96+mesh[i]*.01,mesh[i+1]*.01,tile.z+96+mesh[i+2]*.01)
  function wall(a:Point,b:Point){
    const from=new Vector3(...itisWorld(a)),to=new Vector3(...itisWorld(b))
    const ray=new Ray(from,to.clone().sub(from).normalize()),hit=new Vector3()
    for(let i=0;i<mesh.length;i+=9)
      if(ray.intersectTriangle(point(i),point(i+3),point(i+6),false,hit)&&hit.distanceTo(from)<from.distanceTo(to))return true
    return false
  }
  for(const h of [6.61,7.96,8.48]){
    for(const z of [16.95,18.82,20.24])assert.ok(!wall([50,h,z],[53,h,z]))
    for(const x of [52,65,88,89.3,112.55,130])assert.ok(!wall([x,h,14.4],[x,h,16.3]))
  }
  assert.ok(wall([50,7.96,21],[53,7.96,21]))
  assert.ok(wall([52,10,14],[52,10,16]))
  assert.ok(wall([133,7.96,14],[133,7.96,16]))
  for(const x of [110.9,112.55,114.3])assert.equal(wall([x,12,14],[x,12,16]),x!==112.55)
})
