import {Group,Mesh,Raycaster,Vector3} from 'three'
import {createAalto} from '../web/landmarks/aalto/index.js'
import {aaltoCrown,lightChannel} from '../web/metro/aalto/platform.js'
import {createJokeriSites} from '../web/landmarks/jokeri/index.js'
import {aaltoAOuterContains,aaltoAOuterOwners,aaltoAShellContains,aaltoAShellOwner,aaltoATerrainCut,aaltoAWaterCut,aaltoAWaterOpenings,fitAaltoAPortal,fitAaltoAShell} from '../web/metro/aalto/a-native-clearance.js'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate} from '../web/core/spatial.js'
import {aaltoBThreshold} from '../web/metro/aalto/b-approach.js'
import {aaltoACrossed,aaltoAFits,aaltoATestedCity,aaltoAPavement,aaltoAThreshold,localAaltoAApproach} from '../web/metro/aalto/a-approach.js'
import {AALTO_SOUTHEAST,aaltoSouthCrossed,aaltoSouthPaving,aaltoSouthThreshold,allowAaltoSouth,fitAaltoSouthPassage} from '../web/metro/aalto/south-approach.js'
import {aaltoSouthTerrainCut,aaltoSouthTerrainProbe,aaltoSouthWallOpening,fitAaltoSouthFacade} from '../web/metro/aalto/south-render.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {accessPoints} from '../web/metro/entrances/index.js'
import {passage} from '../web/metro/passage/index.js'
import {aaltoApron} from '../web/metro/aalto/apron.js'
import {nativePoint,nativeEnvelope} from '../web/metro/aalto/passage.js'
import {PassageWalk} from '../web/metro/passage/walk.js'
import {createStations} from '../web/metro/stations/index.js'
import {Batch,stationFrame,type Point,type Station} from '../web/metro/stations/frame.js'
import {getStationProfile} from '../web/metro/stations/index.js'

const station:Station={
  id:'2000102',fi:'Aalto-yliopisto',sv:'Aalto-universitetet',
  platform:[[-6831.2532,-16.5,-1634.1731],[-6741.5351,-16.5,-1627.0562],[-6740.4091,-16.5,-1641.8955],[-6830.17,-16.5,-1648.4511]],
  entrances:[
    {id:'n4050038154',label:'A',x:-6666,z:-1673,y:6.69,landing:[-6744.821,-16.5,-1636.612]},
    {id:'n4104851062',label:'B',x:-6947,z:-1720,y:8.89,landing:[-6826.526,-16.5,-1643.607]}
  ],
}
const points=accessPoints([station])
const fit=(direction:0|1)=>points.map(p=>passage(station,p,direction))
const norm=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))

test('A Bloc below-street hall and Tietotie street hall model the HSL levels rather than mirrored banks',()=>{
  const [a,b]=fit(0)
  assert.equal(getStationProfile(station.id)?.concourse.zone,'B')
  assert.deepEqual([a.hall?.activeExit,b.hall?.activeExit],['A','B'])
  for(const [route,y] of [[a,-.5],[b,8.89]] as const){
    const hall=route.hall!
    assert.equal(hall.stationId,station.id)
    assert.ok(hall.end-hall.start>12)
    assert.ok(route.aalto)
    for(let s=hall.start+.05;s<hall.end;s+=.39){
      assert.deepEqual([route.sample(s).y,route.sample(s).carry],[y,0])
    }
  }
  assert.equal(a.aalto!.flights[0].lanes,3)
  assert.equal(a.aalto!.flights[1].lanes,3)
  assert.equal(b.aalto!.flights[0].lanes,3)
  assert.equal(b.aalto!.flights[1].lanes,3)
  assert.deepEqual(a.flights.map(f=>f.run),[17.586,27.338])
  assert.deepEqual(b.flights.map(f=>f.run),[34.504,11.652])
  const [first,second]=b.flights
  const forecourt=aaltoApron(b).s-(second.s+second.run)
  assert.ok(forecourt>3&&forecourt<3.6,'B escalator foot to platform '+forecourt)
  const landing=b.breaks.at(-2)!
  const connector=landing-(first.s+first.run)
  assert.ok(second.s-landing>18&&second.s-landing<19)
  assert.ok(connector>74&&connector<77)
  const lift=second.s-b.aalto!.flights[1].liftLead
  const aisle=aaltoApron(b).s-(lift+2)
  assert.ok(aisle>26&&aisle<27)
  assert.ok(nativeEnvelope(b,b.aalto!,lift-.5).pos<3)
  assert.ok(nativeEnvelope(b,b.aalto!,lift+1).pos<3)
  assert.ok(nativeEnvelope(b,b.aalto!,lift+3).pos>7)
  assert.ok(nativeEnvelope(b,b.aalto!,lift+8).pos>7)
  assert.ok(nativeEnvelope(b,b.aalto!,lift+9).pos<3)
  for(let s=first.s+first.run+.01;s<second.s;s+=.39)assert.equal(b.sample(s).y,-12)
  const frame=stationFrame(station)
  const [east,west]=station.entrances.map(e=>frame.local(e.landing)[0])
  assert.ok(east>frame.length*.9&&west<frame.length*.1)
  assert.equal(b.aalto!.machines.filter(m=>m.s>=b.hall!.start&&m.s<=b.hall!.end).length,1)
  assert.equal(b.aalto!.machines.filter(m=>m.s>first.s+first.run&&m.s<second.s).length,1)
  assert.deepEqual(fit(1).map(r=>r.sample(r.length)),fit(0).map(r=>r.sample(r.length)))
})

test('Tietotie follows the long window to the transverse flight beside the two inclined lifts',()=>{
  const {point:[x,y,z],outward}=aaltoBThreshold
  const b=passage(station,{entrance:'n4104851062',x,y,z,bearing:outward},0)
  const plan=b.aalto!,flight=plan.flights[0]
  const local=(s:number,d:number)=>{
    const p=nativePoint(b,s,d)
    return [(p.x-x)*Math.cos(outward)+(p.z-z)*Math.sin(outward),
      (p.z-z)*Math.cos(outward)-(p.x-x)*Math.sin(outward)]
  }
  for(const s of [5,10,15,20]){
    const {neg,pos}=nativeEnvelope(b,plan,s)
    const [l]=local(s,-neg),[r]=local(s,pos)
    assert.ok(l>3&&l<3.48&&r< -2.96&&r> -3.55,`Room at ${s} m runs from ${l} to ${r}`)
  }
  for(const d of [0,.9,4.72,6.78]){
    const [u,v]=local(flight.s,d)
    assert.ok(u> -5.15&&u< -1.6,`Bank setback at ${d} m is ${u}`)
    assert.ok(d<4?v>29&&v<33.7:v>23&&v<29)
  }
})

test('each public Aalto threshold points outward; landings stay on the same continuous deck',()=>{
  for(const [i,r] of fit(0).entries()){
    const p=points[i],f=r.sample(0),last=r.sample(r.length),d=station.entrances[i]
    assert.deepEqual([f.x,f.y,f.z],[p.x,p.y,p.z])
    assert.deepEqual([last.x,last.y,last.z],d.landing)
    assert.ok(Math.cos(f.bearing-p.bearing)<-1+1e-8)
    assert.ok(i===0?Math.sin(last.bearing)<-.95:Math.sin(last.bearing)>.95)
    assert.ok(r.breaks.every((s,j)=>!j||s>r.breaks[j-1]))
    for(let s=.021;s<r.length;s+=.015){
      const a=r.sample(s),b=r.sample(s-.015)
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.0150001,r.label+': discontinuity at '+s)
      assert.ok(Math.abs(a.y-b.y)<.012)
      assert.ok(Math.abs(norm(a.bearing,b.bearing))<.006)
    }
  }
})

test('A and B remain distinct with real sustained walks at 15 and 60 Hz and no bogus level switch',()=>{
  for(const hz of [15,60])for(const direction of [0,1] as const)for(const inbound of [true,false]){
    const routes=fit(direction)
    for(const [i,r] of routes.entries()){
      const p={...r.sample(inbound?0:r.length),pitch:0}
      const w=new PassageWalk(r,r.entrance,inbound,p)
      let inHall=false,flightMarkers=new Set<number>()
      for(let ticks=0;!w.reached&&ticks<hz*185;ticks++){
        const py=p.y, x=p.x,z=p.z
        w.step(p,{forward:1},1/hz)
        assert.ok(Math.hypot(p.x-x,p.z-z)<.19&&Math.abs(py-p.y)<.125,r.label+': walk motion at '+w.s)
        r.flights.forEach((f,i)=>{if(w.s>f.s+1&&w.s<f.s+f.run-1)flightMarkers.add(i)})
        if(w.s>r.hall!.start+1.5&&w.s<r.hall!.end-1.5){
          assert.equal(w.atExitChoice,false)
          assert.equal(w.branch(routes[1-i],routes[1-i].entrance),undefined)
          inHall=true
        }
      }
      assert.equal(w.reached,inbound?'platform':'street')
      assert.equal(w.exitEntrance,r.entrance)
      assert.ok(inHall&&flightMarkers.size===2)
    }
  }
})


test('Only the reviewed A campus sill moves to its mapped position in a loopback fit',()=>{
  const localhost={hostname:'127.0.0.1',search:'?qa&aalto-a-street'}
  assert(localAaltoAApproach(localhost))
  assert(!localAaltoAApproach({...localhost,hostname:'ratikka.emiliarepo.dev'}))
  assert(!localAaltoAApproach({...localhost,search:'?aalto-a-street'}))
  assert(!aaltoAFits([station]))
  const exactFixture=Array.from({length:16},(_,i)=>i===3?station:{...station,id:String(i)})
  assert(aaltoAFits(exactFixture))
  assert(!aaltoAFits(exactFixture.map(s=>s===station?{...s,entrances:[{...s.entrances[0],x:-6665.97},s.entrances[1]]}:s)))
  const [a,b]=accessPoints([station],false,true)
  assert.deepEqual([a.x,a.y,a.z],aaltoAThreshold.point)
  assert.deepEqual(b,points[1])
  const before:Point=[-6665.89,6.6802,-1672.03],after:Point=[-6665.903,6.68,-1671.95]
  assert(aaltoACrossed(before,after))
  assert(!aaltoACrossed(after,before))
  assert(!aaltoACrossed([before[0],5.6,before[2]], [after[0],5.6,after[2]]))
  assert(!aaltoACrossed([before[0]+1.7,before[1],before[2]+1.69],[after[0]+1.7,after[1],after[2]+1.69]))
})

test('The fitted A layout keeps the original floor schedule, platform and player view on both legs',()=>{
  const point=accessPoints([station],false,true)[0],route=passage(station,point,0)
  assert.deepEqual(route.flights.map(f=>[f.run,f.base,f.rise]),[[17.586,6.69,-7.19],[27.338,-.5,-16]])
  assert.equal(route.hall!.ceiling,7.46)
  assert.equal(route.sample(route.length).y,-16.5)
  for(const hz of [15,30,60])for(const sign of [1,-1])for(const lane of [-.7,0,.7]){
    const p={...route.sample(sign>0?0:route.length,lane),pitch:-.09}
    p.bearing+=sign<0?Math.PI:0
    const w=new PassageWalk(route,point.entrance,sign>0,p,undefined,true)
    for(let i=0;i<180*hz&&!w.reached;i++){
      const here=route.sample(w.s),s=Math.max(0,Math.min(route.length,w.s+sign*1.8)),near=route.sample(s)
      const sample=route.sample(s,here.carry||near.carry?(Math.abs(w.offset)>.15?Math.sign(w.offset):sign)*.68:0)
      const distance=Math.hypot(sample.x-p.x,sample.z-p.z)
      const target=distance>.25?Math.atan2(sample.x-p.x,p.z-sample.z):here.bearing+(sign<0?Math.PI:0)
      const turn=norm(target,p.bearing)*hz
      const old={...p}
      w.step(p,{forward:1,turn,run:true},1/hz)
      assert(Math.abs(norm(p.bearing,target))<1e-7)
      assert.equal(p.pitch,old.pitch)
      assert(Math.hypot(p.x-old.x,p.y-old.y,p.z-old.z)<.63,[hz,sign,lane,w.s].join('/'))
    }
    assert.equal(w.reached,sign>0?'platform':'street',[hz,sign,lane,w.s].join('/'))
  }
})

const cityRoot=process.env.METRO_AALTO_CITY
test('Actual frozen tiles walk A’s surveyed public setts but reject B’s occupied sill',{skip:!cityRoot},()=>{
  const f=(path:string)=>readFileSync(`${cityRoot}/${path}`),role=(path:string)=>JSON.parse(gunzipSync(f(path)).toString('utf8'))
  const city=new Ground(JSON.parse(f('city.json').toString('utf8')),role('paths.rc'))
  for(const k of ['-35_-9','-37_-9'])city.tiles.set(k,hydrate(role(`tiles/${k}.rc`)))
  const person={...aaltoAPavement,y:6.69}
  const [x,y,z]=aaltoAThreshold.point,t=[x-person.x,z-person.z]
  for(let n=0;n<30;n++){
    const q=city.move(person,t[0]/30,t[1]/30)
    assert(q,JSON.stringify(person))
    Object.assign(person,q)
    const support=city.surface(person.x,person.z,person.y)
    assert.equal(support.kind,'setts')
    assert.equal(support.blocked,false)
    assert(Math.abs(support.y-y)<.14)
  }
  assert(Math.hypot(person.x-x,person.z-z)<.0001)
  assert.equal(city.surface(-6946.544,-1721.102,8.89).blocked,true)
  assert.equal(city.surface(-6947,-1720,8.89).blocked,false)
})


test('The actual original landmark facade is opened only within the visible A campus gallery',()=>{
  const a=createAalto(true),group=a.group
  group.updateMatrixWorld()
  const {point,outward:b}=aaltoAThreshold
  const [x,y,z]=point
  for(const u of [-1.2,0,1.2])for(const step of [.15,1.63,2.49]){
    const ray=new Raycaster(new Vector3(x+Math.cos(b)*u,y+step,z+Math.sin(b)*u),new Vector3(-Math.sin(b),0,Math.cos(b)),.04,22)
    const hits=ray.intersectObject(group,true)
    assert(hits.length>0)
    assert(hits.every(h=>h.object.name===aaltoAShellOwner&&aaltoAShellContains(h.point)))
  }
  for(const s of [24,28,31,34])for(const u of [-2,1.3,5.4,6.52]){
    const at=new Vector3(x-s*Math.sin(b)+u*Math.cos(b),1.11,z+s*Math.cos(b)+u*Math.sin(b))
    const hits=new Raycaster(at,new Vector3(0,1,0),.04,5).intersectObject(group)
    if(s<33)assert.ok(hits.length)
    for(const h of hits)assert(h.object.name===aaltoAShellOwner&&aaltoAShellContains(h.point))
    assert(!aaltoAShellContains({x:at.x,y:8.11,z:at.z}))
  }
  assert(!aaltoAShellContains({x:x-1,y:y+1,z:z+1}))
  assert(!aaltoAShellContains({x:x-6.9,y:y+4.5,z:z+8.4}))
  assert(!aaltoAShellContains({x:-6946.5,y:10,z:-1721}))
  assert.equal(aaltoATerrainCut(-7104,-1728,192),'')
  assert(aaltoATerrainCut(-6720,-1728,192).includes('discard'))
  const before=group.children.map(o=>o instanceof Mesh&&!Array.isArray(o.material)?o.material.customProgramCacheKey():null)
  fitAaltoAShell(group)
  assert.deepEqual(group.children.filter((o,i)=>o instanceof Mesh&&!Array.isArray(o.material)&&o.material.customProgramCacheKey()!==before[i]).map(o=>o.name),[aaltoAShellOwner])
  a.dispose()
})


test('Only modeled A room volumes that bisect the sea drape receive a dry rendering cut',()=>{
  const [a,b]=accessPoints([station],false,true).map(p=>passage(station,p,0))
  const boxes=aaltoAWaterOpenings(a)
  assert(boxes.length>13&&boxes.length<36)
  assert(boxes.every(p=>p.x<-6688&&p.y<.36&&p.y>-4.85&&p.z>-1650))
  assert.equal(aaltoAWaterOpenings(b).length,0)
  assert.equal(aaltoAWaterCut(b),'')
  assert(aaltoAWaterCut(a).includes('discard'))
  const hits=({x,z}:{x:number;z:number})=>boxes.some(p=>{
    const dx=x-p.x,dz=z-p.z,s=dx*Math.sin(p.b)-dz*Math.cos(p.b),u=dx*Math.cos(p.b)+dz*Math.sin(p.b)
    return Math.abs(s)<p.long&&u>-p.neg&&u<p.pos
  })
  const [first,second]=a.aalto!.flights
  const start=first.s+first.run,end=second.s
  const wall=(s:number,side:number)=>{
    const {pos,neg}=nativeEnvelope(a,a.aalto!,s)
    return nativePoint(a,s,side<0?-neg:pos)
  }
  for(let s=start;s<end;s+=.045){
    const room=nativeEnvelope(a,a.aalto!,s)
    assert(room.pos+room.neg>=10.33)
    for(const side of [-1,1]){
      const p=wall(start,side),q=wall(end,side),r=wall(s,side),t=(s-start)/(end-start)
      assert(Math.hypot(p.x+t*(q.x-p.x)-r.x,p.z+t*(q.z-p.z)-r.z)<.001)
    }
    for(const u of [-.985*room.neg,-1,0,1,.985*room.pos])assert(hits(nativePoint(a,s,u)), s+'/'+u)
  }
  for(const f of a.flights){
    const sill=f===a.flights[0]?f.s+f.run:f.s
    for(let s=sill-2.25;s<sill+2.25;s+=.055){
      const shape=nativeEnvelope(a,a.aalto!,s)
      if(a.sample(s).y>.04)continue
      for(const d of [.98*shape.pos,-.98*shape.neg])assert(hits(nativePoint(a,s,d)), 'wet landing at '+s+'/'+d)
    }
  }
  for(const s of [.1,8,25,a.length-2])assert(!hits(a.sample(s)))
})


test('Only the two real Väre facade owners are fitted at their witnessed A door aperture',()=>{
  const a=createJokeriSites(true),group=a.group
  group.updateMatrixWorld()
  const {point,outward:b}=aaltoAThreshold,[x,y,z]=point
  const beam=(u:number,h:number)=>new Raycaster(new Vector3(x+Math.cos(b)*u+Math.sin(b)*.65,y+h,z+Math.sin(b)*u-Math.cos(b)*.65),
    new Vector3(-Math.sin(b),0,Math.cos(b)),0,2.5).intersectObject(group,true)
  for(const u of [-1.3,-.6,0,.6,1.3])for(const h of [.15,1.63,2.49]){
    const hits=beam(u,h)
    assert(hits.length>0)
    assert(hits.every(q=>aaltoAOuterOwners.includes(q.object.name as typeof aaltoAOuterOwners[number])&&aaltoAOuterContains(q.point)))
  }
  assert(!aaltoAOuterContains({x,y:9.75,z}))
  assert(!aaltoAOuterContains({x:-6946.5,y:8.98,z:-1721}))
  assert(!aaltoAOuterContains({x:-6674,y:8,z:-1663}))
  const before=group.children.map(o=>o instanceof Mesh&&!Array.isArray(o.material)?o.material.customProgramCacheKey():null)
  fitAaltoAPortal(group)
  assert.deepEqual(group.children.filter((o,i)=>o instanceof Mesh&&!Array.isArray(o.material)&&o.material.customProgramCacheKey()!==before[i])
    .map(o=>o.name).sort(),[...aaltoAOuterOwners].sort())
  a.dispose()
})


test('A opens beside a fixed glass leaf and keeps the existing island furniture and B contacts',()=>{
  // CPU witness for geometry compiled from the runtime room; a minimal
  // texture canvas stub is enough because the test only raycasts meshes.
  const previous=globalThis.document
  const gradient=()=>({addColorStop(){}})
  const pixels=(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})
  const ctx=new Proxy({measureText:()=>({width:200}),createLinearGradient:gradient,createRadialGradient:gradient,
    createImageData:pixels,getImageData:(_x:number,_y:number,w:number,h:number)=>pixels(w,h)},
    {get:(o,k)=>Reflect.has(o,k)?Reflect.get(o,k):()=>{}})
  globalThis.document={createElement:()=>({width:1024,height:1024,getContext:()=>ctx})} as unknown as Document
  try{
    const legacy=createStations([station],'light')
    const integrated=createStations([station],'light',false,[station],new Map(),true)
    for(const x of [legacy,integrated])x.group.updateMatrixWorld()
    const frame=stationFrame(station)
    const pane=integrated.obstacles.filter(o=>frame.local([o.x,0,o.z])[0]>frame.length-.2)
    assert.deepEqual(legacy.obstacles,integrated.obstacles.filter(o=>!pane.includes(o)))
    assert.equal(pane.length,4)
    for(const z of [.35,.61,.92,1.35]){
      const [x,,v]=frame.world([frame.length-.04,0,z])
      assert(pane.some(o=>Math.hypot(o.x-x,o.z-v)<=o.radius))
    }
    const [route,bRoute]=accessPoints([station],false,true).map(p=>passage(station,p,0))
    function hits(set:typeof legacy,path:typeof route,h:number,u:number){
      const p=path.sample(path.length-4.3,u),q=path.sample(path.length-.15,u)
      const v=new Vector3(q.x-p.x,q.y-p.y,q.z-p.z)
      return new Raycaster(new Vector3(p.x,p.y+h,p.z),v.clone().normalize(),0,v.length()).intersectObject(set.group,true).length
    }
    for(const h of [.15,1.63,2.49])for(const u of [-.8,0,.8]){
      assert(hits(legacy,route,h,u)>0)
      assert.equal(hits(integrated,route,h,u),0)
      assert.equal(hits(legacy,bRoute,h,u),hits(integrated,bRoute,h,u))
    }
    legacy.dispose();integrated.dispose()
  }finally{globalThis.document=previous}
})


test('Aalto southeast follows the separately mapped footpath to the existing A gallery, without a new bank or floor',()=>{
  const [campus]=accessPoints([station],false,true)
  const a=passage(station,campus,0),trial=fitAaltoSouthPassage(a),{route:r,arc,campusDistance}=trial
  assert.deepEqual([r.sample(0).x,r.sample(0).y,r.sample(0).z],aaltoSouthThreshold.point)
  assert.deepEqual(r.sample(arc.length),a.sample(campusDistance))
  assert(arc.length>12&&arc.length<16.5,arc.length.toString())
  assert.deepEqual(r.sample(r.length),a.sample(a.length))
  const opening=aaltoSouthWallOpening(a,trial)
  assert(opening[0]>14.59&&opening[1]<17.1&&opening[1]-opening[0]>2.1)
  assert(a.flights[0].s-opening[1]>4.4)
  // A fitted smooth junction stays adjacent to the mapped F1 corridor
  // and approaches the exact shared floor without a disguised vertical step.
  for(let s=.08;s<arc.length;s+=.08){
    const p=r.sample(s),old=r.sample(s-.08)
    assert(Math.hypot(p.x-old.x,p.z-old.z)<.08001,'motion '+s)
    assert.equal(p.y,old.y)
  }
  for(let s=arc.length;s<r.length;s+=.20){
    const a0=a.sample(s-trial.delta),b=r.sample(s)
    assert.deepEqual(b,a0)
  }
  assert.deepEqual(r.aalto!.flights.map(({run,rise,lanes})=>({run,rise,lanes})),
    a.aalto!.flights.map(({run,rise,lanes})=>({run,rise,lanes})))
  for(const hz of [15,60])for(const inbound of [true,false]){
    const p={...r.sample(inbound?0:r.length),pitch:0}
    const k=new PassageWalk(r,r.entrance,inbound,p,undefined,true)
    let ticks=0,far=0,branchStep=0
    for(;!k.reached&&ticks<hz*170;ticks++){
      const q=r.sample(k.s),dir=inbound?0:Math.PI
      const d=norm(q.bearing+dir,p.bearing)
      const prev={...p},priorS=k.s
      k.step(p,{forward:1,turn:d*hz},1/hz)
      const jump=Math.hypot(p.x-prev.x,p.y-prev.y,p.z-prev.z)
      far=Math.max(far,jump)
      if(k.s<arc.length+.5&&k.s>.19&&priorS>.19)branchStep=Math.max(branchStep,jump)
    }
    assert.equal(k.reached,inbound?'platform':'street',[hz,inbound,k.s].join('/'))
    assert(far<.22&&branchStep<.19,[far,branchStep].join('/'))
    assert.equal(k.exitEntrance,AALTO_SOUTHEAST)
  }
})

test('Aalto southeast pavement reaches the exact fitted mouth without removing a stock collision ring',{skip:!cityRoot},()=>{
  const f=(p:string)=>readFileSync(cityRoot+'/'+p),read=(p:string)=>JSON.parse(gunzipSync(f(p)).toString())
  const city=new Ground(JSON.parse(f('city.json').toString()),read('paths.rc'))
  city.tiles.set('-35_-9',hydrate(read('tiles/-35_-9.rc')))
  const p={x:aaltoSouthPaving.x,y:6.71,z:aaltoSouthPaving.z}
  const [x,y,z]=aaltoSouthThreshold.point
  const distance=Math.hypot(p.x-x,p.z-z),along=[(x-p.x)/distance,(z-p.z)/distance],step=.04
  let crossed=false
  for(let s=0;s<distance+.12;s+=step){
    const before:Point=[p.x,p.y,p.z]
    assert(city.move(p,step*along[0],step*along[1]),[s,p.x,p.y,p.z].join('/'))
    if(aaltoSouthCrossed(before,[p.x,p.y,p.z]))crossed=true
    const h=city.surface(p.x,p.z,p.y)
    assert(!h.blocked&&!h.missing&&Math.abs(h.y-y)<.042)
  }
  assert(crossed)
  const flags='?qa&aalto-a-street&aalto-southeast-street'
  const pack=[station,...Array.from({length:15},(_,i)=>({...station,id:'filler'+i}))]
  assert(allowAaltoSouth(pack,aaltoATestedCity,{hostname:'127.0.0.1',search:flags}))
  assert(!allowAaltoSouth(pack,aaltoATestedCity,{hostname:'ratikka.emiliarepo.dev',search:flags}))
  assert(!allowAaltoSouth(pack,'other',{hostname:'localhost',search:flags}))
  assert(!allowAaltoSouth(pack,aaltoATestedCity,{hostname:'localhost',search:'?qa&aalto-a-street'}))
})


test('the southeast facade cut composes with campus A and affects only the four measured surface owners',()=>{
  const a=createAalto(true)
  fitAaltoAShell(a.group)
  const before=a.group.children.map(o=>o instanceof Mesh&&!Array.isArray(o.material)?o.material.customProgramCacheKey():null)
  fitAaltoSouthFacade(a.group)
  const changed=a.group.children.filter((o,i)=>o instanceof Mesh&&!Array.isArray(o.material)&&o.material.customProgramCacheKey()!==before[i])
  assert.deepEqual(changed.map(o=>o.name).sort(),['Aalto campus facade trim','bhsy103532949J','bhsy103532949J curtain glazing','bhsy103532949J windows'])
  const main=a.group.children.find(o=>o.name===aaltoAShellOwner) as Mesh
  assert(!Array.isArray(main.material)&&main.material.customProgramCacheKey().includes('aS>9.55'))
  a.dispose()
})


test('southeast grass shave follows the actual curved branch skirt and stays out of both public aprons',()=>{
  const [campus]=accessPoints([station],false,true),a=passage(station,campus,0)
  const fit=fitAaltoSouthPassage(a),cut=aaltoSouthTerrainCut(fit)
  assert(cut(-6720,-1728,192).includes('discard'))
  assert.equal(cut(-6912,-1728,192),'')
  assert.equal(cut(-6720,-1536,192),'')
  let count=0
  const origin=a.sample(0)
  const isExistingA=(p:{x:number;z:number})=>{
    const x=p.x-origin.x,z=p.z-origin.z
    const s=x*Math.sin(origin.bearing)-z*Math.cos(origin.bearing)
    const u=x*Math.cos(origin.bearing)+z*Math.sin(origin.bearing)
    const wide=Math.max(0,Math.min((s-.7)/3.3,(19.9-s)/3.8,1))
    return s>.09&&s<32&&u>-(1.79+2.55*wide)&&u<1.79+2.97*wide
  }
  for(let s=.16;s<fit.arc.length-.24;s+=.04)for(const d of [-1,1]){
    const w=fit.drawWidth(s)
    for(const slack of [.018,.046,.075,.12]){
      const p=fit.route.sample(s,d*(w-slack))
      assert(isExistingA(p)||aaltoSouthTerrainProbe(fit,p.x,7.13,p.z),[s,d,slack].join('/'))
      assert(!aaltoSouthTerrainProbe(fit,p.x,7.57,p.z))
      count++
    }
    const o=fit.route.sample(s,d*(w+.18))
    assert(!aaltoSouthTerrainProbe(fit,o.x,7.13,o.z),[s,d,'beyond the wall'].join('/'))
  }
  assert(count>2600)
  for(const q of [aaltoSouthPaving,aaltoAPavement,campus])for(const x of [-.46,0,.46])for(const z of [-.46,0,.46])
    assert(!aaltoSouthTerrainProbe(fit,q.x+x,7.13,q.z+z),[q.x+x,q.z+z,'public'].join('/'))
})

test('Aalto’s folded ceiling seals both bore portals and keeps the track clearance, dark reveal and cross recesses',()=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  const ctx=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{
    get:(o,k)=>Reflect.has(o,k)?Reflect.get(o,k):()=>{}})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}})
  try{
    const frame=stationFrame(station), k=frame.length/Math.ceil(frame.length/4.6)
    for(const high of [true,false]){
      const group=new Group(),solid=new Batch(frame.world),rock=new Batch(frame.world)
      const free=aaltoCrown(frame,solid,rock,high,group)
      const freeSolid=solid.finish(group),freeRock=rock.finish(group)
      try{
        group.updateMatrixWorld(true)
        const crown=group.getObjectByName('Aalto platform folded Cor-Ten ceiling')
        assert(crown instanceof Mesh)
        for(const x of [0,frame.length])for(const side of [-1,1]){
          const inward=x===0?1:-1
          const at=(u:number,h:number,r:number)=>new Vector3(...frame.world([x+inward*u,h,side*(frame.half(x)+r)]))
          const eye=at(-5,1.67,1.68)
          for(const r of [.01,.4,1.68,3.2,4.68])for(const h of [1.67,2.6,3.7,3.76,3.95,4.14]){
            const aim=at(0,h,r).sub(eye),distance=aim.length()
            const hit=new Raycaster(eye,aim.normalize(),0,distance+.01).intersectObject(group)[0]
            assert.equal(!!hit,h>3.75,JSON.stringify({high,x,side,r,h}))
          }
        }
        for(const x of [6,22,44,74])for(const side of [-1,1]){
          const half=frame.half(x),at=(height:number,d:number)=>new Vector3(...frame.world([x,height,side*d]))
          const eye=at(4.8,0),aim=at(4.8,half).sub(eye).normalize()
          const panel=new Raycaster(eye,aim,0,half+.1).intersectObject(group,true)[0]
          assert(panel&&Math.abs(panel.distance-(half-.07))<.035,JSON.stringify([x,side,panel?.distance]))
          for(const d of [.09,1.68,3.27]){
            const top=new Raycaster(at(.1,half+d),new Vector3(0,1,0),0,4).intersectObject(group,true)[0]
            assert(top&&Math.abs(top.distance-3.65)<.01,JSON.stringify([x,side,d,top?.distance]))
          }
        }
        function ray(x:number,z:number){
          const r=new Raycaster(new Vector3(...frame.world([x,6.7,z])),new Vector3(0,1,0),0,1.25)
          const hit=r.intersectObject(group,true)[0]
          assert(hit&&hit.object instanceof Mesh&&hit.face,JSON.stringify([x,z]))
          assert(hit.distance>.07 && hit.distance<1.17,JSON.stringify([x,z,hit.distance]))
          return {hit,red:hit.object.geometry.getAttribute('color').getX(hit.face.a)}
        }
        for(const row of [1,3,7,13,17]){
          const start=lightChannel(frame.length,row,-1),end=lightChannel(frame.length,row,1)
          assert(Math.abs(start-end)>3.5)
          assert.equal(start<end,row%4===1)
          // Three probes within every panel, including the diagonals
          // that used to break up the recessed black lamp channels.
          for(let j=0;j<6;j++)for(const n of [.09,.27,.91]){
            const t=(j+n)/3-1,x=lightChannel(frame.length,row,t),z=(frame.half(x)-.578)*t
            const {hit,red}=ray(x,z)
            assert(hit.object!==crown&&red<.04,JSON.stringify([high,row,j,n,red]))
          }
        }
        for(const row of [2,6,12,16])for(const side of [-1,1]){
          const x=(row+.35)*k,w=frame.half(x)-.038
          const outer=ray(x,side*(w-.23)),inner=ray(x,side*(w-.81))
          assert(outer.hit.object!==crown&&outer.red<.045&&inner.hit.object===crown,JSON.stringify([row,side,outer.red,inner.red]))
        }
      }finally{free();freeSolid();freeRock()}
    }
  }finally{
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  }
})
