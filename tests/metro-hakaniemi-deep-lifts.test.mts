import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Raycaster,Vector3,type Object3D} from 'three'
import {metroService} from '../web/travel/metro/service.js'
import {readReleasedEastService,type MetroReleaseWorld} from '../web/travel/metro/data.js'
import {MetroJourney} from '../web/travel/metro/journey.js'
import {hakaniemiNativeSeaContains,hakaniemiNativeSeaCut} from '../web/stations/metro/hakaniemi/native-frame.js'
import {hakaniemiNorthBank,hakaniemiNorthFlightFit} from '../web/stations/metro/hakaniemi/north-fit.js'
import {createHakaniemiNorthGeometry} from '../web/stations/metro/hakaniemi/north-geometry.js'
import {createHakaniemiNorthPortals} from '../web/stations/metro/hakaniemi/north-portal.js'
import {hakaniemiDeepCars,hakaniemiDeepFloor,hakaniemiDeepLevels,hakaniemiDeepOpening} from '../web/stations/metro/hakaniemi/deep-lifts.js'
import {stationStep,type WalkPose} from '../web/stations/parts/access/walk-surface.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const [hall,deck]=hakaniemiDeepLevels, at=(p:WalkPose):Point=>[p.x,p.y,p.z]
const [west,east]=hakaniemiDeepCars
const visible=(o:Object3D):boolean=>o.visible&&(!o.parent||visible(o.parent))
const start=(x:number,y:number,z:number):WalkPose=>({x,y,z,bearing:.91,pitch:-.21})
type Geometry=ReturnType<typeof createHakaniemiNorthGeometry>
function checks(g:Geometry){
  const c=g.contact,deep=g.deepStates!
  function go(p:WalkPose,points:readonly Point[]){
    let walked=0
    for(const v of points){
      const a=at(p),n=Math.max(1,Math.ceil(Math.hypot(a[0]-v[0],a[2]-v[2])/.031))
      for(let i=1;i<=n;i++){
        const x=a[0]+(v[0]-a[0])*i/n,z=a[2]+(v[2]-a[2])*i/n
        const q=stationStep(c,p,x,z)
        assert(q,JSON.stringify({v,i,n,status:deep(),from:at(p),next:[x,z],floor:c.floor(at(p),x,z)}))
        ;[p.x,p.y,p.z]=q
        walked++
      }
    }
    return walked
  }
  function gates(i:0|1,f:0|1,blocked:boolean){
    const {x,z}=hakaniemiDeepCars[i],s=f===0?-1:1
    g.update()
    for(const w of [-.26,0,.26])for(const h of [.32,1.04,1.69]){
      const a=new Vector3(x+w,hakaniemiDeepLevels[f]+h,z+s*1.42)
      const rays=new Raycaster(a,new Vector3(0,0,-s),.006,.65).intersectObjects(g.group.children,true)
        .filter(r=>visible(r.object))
      assert.equal(rays.length>0,blocked,JSON.stringify({i,f,w,h,blocked,hit:rays.map(r=>[r.object.parent?.name,r.point.toArray()])}))
    }
  }
  function travel(i:0|1,p:WalkPose,direction:0|1,dt=1/60,empty=false){
    const status=deep()[i],other=deep()[i?0:1]
    assert.notEqual(status.level,direction)
    const s=at(p),bearing=p.bearing,pitch=p.pitch
    const request=c.interaction?.(s,true)
    assert.equal(request?.handled,true,JSON.stringify({p,status,request}))
    let closed=0,number=0
    for(;number<1300&&deep()[i].phase!=='ready';number++){
      const y=c.advanceSupport?.(at(p),dt)
      if(empty)assert.equal(y,undefined)
      else{assert(y!==undefined);p.y=y}
      assert.deepEqual(deep()[i?0:1],other,'the real cars have independent circuits')
      assert.deepEqual([p.x,p.z,p.bearing,p.pitch],[s[0],s[2],bearing,pitch])
      if(number%37===0&&deep()[i].phase==='travelling'){
        gates(i,0,true);gates(i,1,true);closed++
        assert.deepEqual(deep()[i].doors,[0,0])
      }
    }
    assert(closed>2&&number>0)
    assert.equal(deep()[i].level,direction)
    assert.equal(p.y,empty?s[1]:hakaniemiDeepLevels[direction])
    gates(i,direction,false);gates(i,direction?0:1,true)
  }
  return {c,go,gates,travel}
}
for(const q of ['high','light'] as const)test('both public Haka deep lift paths physically connect the same old platform · '+q,()=>{
  const g=createHakaniemiNorthGeometry(q,true,true),{c,go,gates,travel}=checks(g)
  for(const [i,l] of [west,east].entries()){
    for(const x of [l.x-.45,l.x,l.x+.45])for(const z of [l.z-.61,l.z,l.z+.56]){
      const ray=new Raycaster(new Vector3(x,hall-.09,z),new Vector3(0,-1,0),.005,20.2)
      const hits=ray.intersectObjects(g.group.children,true).filter(r=>visible(r.object)&&!r.object.parent?.name.startsWith('Metro platform lift'))
      assert.deepEqual(hits.map(r=>[r.object.parent?.name,r.point.toArray()]),[],'shaft clear of every static floor '+JSON.stringify([x,z]))
    }
    const seat=i as 0|1
    gates(seat,0,i===1);gates(seat,1,i===0)
    const p=start(222.40,hall,-1281.75)
    const front:[number,number,number]=[l.x,hall,l.z-1.57]
    go(p,[front])
    if(i===1)travel(seat,p,0,1/30,true)
    go(p,[[l.x,hall,l.z]])
    assert.equal(c.canSave?.(at(p)),false)
    assert.equal(c.interaction?.(at(p))?.label,'Ride lift')
    travel(seat,p,1,1/60)
    const row:Point[]=[[l.x,deck,l.z+1.59],[l.x,deck,-1276.17],[224.79,deck,-1276.18],
      [224.82,deck,-1274.10],[224.87,deck,-1270.29],[224.89,deck,-1268.59]]
    assert(go(p,row)>290)
    assert.equal(c.ownsFloor?.(at(p)),true)
    go(p,[...row.slice(0,-1).reverse(),[l.x,deck,l.z]])
    travel(seat,p,0,1/30)
    go(p,[front])
    assert.equal(c.canSave?.(at(p)),true)
    // Above or below the supported landings, all unsupported paths stay out.
    assert(!g.contains([224.88,-16.6,-1274.1]))
    assert(c.interaction?.([l.x,-16.6,l.z],true)===undefined)
  }
  g.dispose()
})
test('the island ends at the two lift doors with a clear floor and solid returns',()=>{
  const open=createHakaniemiNorthPortals('light',true,true),prior=createHakaniemiNorthPortals('light',true)
  const describe=(a:typeof open)=>a.map(x=>[x.entrance,x.label,x.threshold])
  assert.deepEqual(describe(open),describe(prior))
  assert(open[0].group===open[1].group)
  assert.equal(open[0].additionalStationRoomCuts?.().length,1)
  assert.equal(prior[0].additionalStationRoomCuts,undefined)
  const clips=(at:Point)=>hakaniemiDeepOpening().every(p=>p.distanceToPoint(new Vector3(...at))<0)
  for(const {x,z} of hakaniemiDeepCars){
    assert(clips([x,-19.38,z+.98]))
    assert(!clips([x,-21,z+.98]))
  }
  assert(!clips([224.87,-19.38,-1269.41]))
  assert(!clips([221.3,-19.38,-1278.02]))
  assert(!clips([225.9,-19.38,-1278.18]))
  assert(!clips([226,-19.38,-1217.91]))
  assert(!hakaniemiDeepFloor(219.2,-1276.5))
  assert(!hakaniemiDeepFloor(229.2,-1276.5))
  assert(!hakaniemiDeepFloor(226.91,-1278.039))
  assert(!hakaniemiDeepFloor(220.45,-1277.70))
  open[0].dispose();prior[0].dispose()
})

test('exact ordinary MetroJourney walks both ways to the lifts without boarding or waiting beyond the boarding area',
  {skip:!process.env.HAKANIEMI_PACK},()=>{
    const bytes=readFileSync(process.env.HAKANIEMI_PACK!)
    assert.equal(createHash('sha256').update(bytes).digest('hex'),'abf4c2ba56e5ff651af7ebf65b68fa2bc95e5d7afa034bb98fe7b467d196fafa')
    const rawData=JSON.parse(gunzipSync(bytes).toString()) as {releaseWorld:MetroReleaseWorld}
    const service=metroService(readReleasedEastService(rawData,rawData.releaseWorld,'a'.repeat(64))),g=createHakaniemiNorthGeometry('high',true,true)
    const j=new MetroJourney(service,[],undefined,new Map([['1000105',{contact:g.contact,contains:g.contains}]]))
    const i=service.routes[0].stations.findIndex(s=>s.id==='1000105')
    j.start({mode:'walk',direction:0,index:i,time:302400})
    const raw=j.station
    // Begin on genuine original native footing, not on a mocked platform.
    Object.assign(j.person,start(225.04,deck,-1265.96))
    assert(!j.aboveMappedPlatform)
    const points:Point[]=[[224.89,deck,-1268.63],[224.87,deck,-1270.29],[224.82,deck,-1274.1],[224.79,deck,-1276.18]]
    function drive(to:Point){
      const p=j.person,a=at(p),n=Math.ceil(Math.hypot(a[0]-to[0],a[2]-to[2])/.028)
      for(let s=1;s<=n;s++){
        assert(j.move(p,(to[0]-a[0])/n,(to[2]-a[2])/n),JSON.stringify({current:at(p),to,s,n}))
        assert.deepEqual([p.y,p.bearing,p.pitch],[deck,.91,-.21])
      }
    }
    for(const p of points)drive(p)
    assert(j.aboveMappedPlatform&&!j.canBoard())
    assert.equal(j.wait(),false)
    const save=j.save()
    assert(save)
    drive([221.31,deck,-1276.18])
    assert(j.restore(JSON.parse(JSON.stringify(save))))
    assert.deepEqual(j.person,save.person)
    for(const p of [...points.slice(0,-1).reverse(),[225.04,deck,-1265.96] as Point])drive(p)
    assert.equal(j.station,raw)
    assert(!j.aboveMappedPlatform)
    g.dispose()
})

test('native Haka cuts only the two deep footprints and first descending bank segment at the water plane',()=>{
  for(const c of hakaniemiDeepCars){
    assert(hakaniemiNativeSeaContains(c.x,c.z))
    assert(!hakaniemiNativeSeaContains(c.x,c.z+1.23))
  }
  const f=hakaniemiNorthBank[2],m=hakaniemiNorthFlightFit(f)
  const [x,,z]=m.frame(f.flatAtEachEnd+2)
  const [sideX,,sideZ]=m.frame(f.flatAtEachEnd+2,f.halfWidth+.08)
  assert(hakaniemiNativeSeaContains(x,z))
  assert(!hakaniemiNativeSeaContains(sideX,sideZ))
  assert(!hakaniemiNativeSeaContains(220.1341,-1278.9383),'the original short public lift stops above +0.20m')
  assert(!hakaniemiNativeSeaContains(225.04,-1265.96),'original deep island needs no sea cut')
  assert(!hakaniemiNativeSeaContains(176,-1180),'preserve other water in the bay')
  const generated=hakaniemiNativeSeaCut()
  assert.equal(generated.match(/discard;/g)?.length,3)
  assert.match(generated,/float hkS/)
})
