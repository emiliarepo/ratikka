import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import {Ground,hydrate,cellKey} from '../web/core/spatial.js'
import {createItisAApproachStudy,itisAReviewed,itisAStudyThreshold} from '../web/metro/itakeskus/a-approach-study.js'
import {itisWorld,itisLocal,doors} from '../web/metro/itakeskus/layout.js'
import {derivedStreets} from '../web/metro/itakeskus/street-faces.js'
import {itisStreetRoute,streetTie} from '../web/metro/itakeskus/street-proof.js'
import {crossedStreetPortal} from '../web/metro/access/street-portal.js'
import type {Point} from '../web/metro/stations/frame.js'

const dir=process.env.METRO_ITIS_A_CITY
const sha=(data:Buffer)=>createHash('sha256').update(data).digest('hex')
// Stop inside A by 0.53m: the rest of the approach reference overlaps
// the future hall mesh and is not authorized by this floor-only geometry fit.
const aPath=derivedStreets.A.slice(0,-1).map(([x,z])=>itisWorld([x,10.9,z])).concat([itisWorld([-34.562,10.9,5.85])])
const tie=itisWorld([streetTie.at[0],streetTie.packedY,streetTie.at[1]])
const w=(x:number,y:number,z:number):Point=>itisWorld([x,y,z])

test('A fit requires all exact private identities; no other mouth or lower level is lifted',()=>{
  for(const k of Object.keys(itisAReviewed)){
    assert.equal(createItisAApproachStudy({...itisAReviewed,[k]:'0'.repeat(64)}),undefined,k)
  }
  const a=createItisAApproachStudy(itisAReviewed)!
  try {
    assert.ok(a.triangleCount>30&&a.triangleCount<220)
    const p=(x:number,y:number,z:number)=>{const [u,h,v]=w(x,y,z);return a.provider.surface(u,v,h)}
    assert.ok(p(streetTie.at[0],10.49,streetTie.at[1]))
    for(const {at:[x,z]} of [doors.B,doors.C,doors.D])assert.equal(p(x,10.9,z),undefined)
    assert.equal(p(doors.A.at[0],5.21,doors.A.at[1]),undefined)
    assert.equal(p(-34.57,NaN,5.319),undefined)
    assert.equal(p(-37,10.9,4),undefined)
    assert.equal(p(-31,11,4),undefined)
  } finally {a.dispose()}
})

test('the real A aperture accepts both directions but refuses adjacent solid and wrong levels',()=>{
  const [x,z]=doors.A.at
  const crosses=(u:number,y:number)=>{
    const from=w(x+u,y,z-.03),to=w(x+u,y,z+.03)
    return crossedStreetPortal(itisAStudyThreshold,from,to,true)&&crossedStreetPortal(itisAStudyThreshold,to,from,false)
  }
  for(const p of [-.47,0,.47])assert.ok(crosses(p,10.9))
  for(const p of [-.83,.83,1.52])assert.equal(crosses(p,10.9),false)
  for(const y of [5.21,6.305,10.61,11.21])assert.equal(crosses(0,y),false)
})

test('same triangles supply the authored render and contact throughout the bounded A path',()=>{
  const a=createItisAApproachStudy(itisAReviewed)!
  a.group.updateMatrixWorld(true)
  const ray=new Raycaster()
  let count=0,y=tie[1],last=aPath[0]
  try{
    for(const next of aPath.slice(1)){
      const n=Math.ceil(Math.hypot(next[0]-last[0],next[2]-last[2])/.22)
      for(let j=1;j<=n;j++){
        const s=j/n,x=last[0]+(next[0]-last[0])*s,z=last[2]+(next[2]-last[2])*s
        const deck=a.provider.surface(x,z,y)
        assert.ok(deck,JSON.stringify({j,next,y,local:itisLocal([x,y,z])}))
        ray.set(new Vector3(x,deck.y+.5,z),new Vector3(0,-1,0))
        const f=ray.intersectObject(a.mesh)[0]
        assert.ok(f&&Math.abs(f.point.y-deck.y)<.001,JSON.stringify([f?.point.y,deck.y]))
        y=deck.y;count++
      }
      last=next
    }
    assert.ok(count>145&&Math.abs(y-10.9)<.016)
  } finally {a.dispose()}
  console.log(count,'matched native rendered-floor probes on A approach')
})

test('exact archived Ground reaches A from the native Turunlinnantie sidewalk at 15/60 Hz and returns', {skip:!dir},()=>{
  assert.ok(dir)
  const f=(path:string)=>readFileSync(join(dir,path))
  const decode=(path:string)=>JSON.parse(gunzipSync(f(path+'.rc')).toString())
  const raw=f('city.json'),g=new Ground(JSON.parse(raw.toString()),decode('paths'))
  const release=f('../release.json'),metro=f('metro.rc'),tile=decode('tiles/37_-24')
  assert.equal(sha(release),itisAReviewed.release)
  assert.equal(sha(raw),itisAReviewed.city)
  assert.equal(sha(metro),itisAReviewed.metro)
  assert.equal(sha(f('paths.rc')),itisAReviewed.paths)
  const b=tile.buildings.find((b:{id:string})=>b.id==='bw15802301')
  assert.ok(b&&b.top===9.94&&sha(Buffer.from(b.tri,'base64'))===itisAReviewed.pavilion)
  const station=decode('metro').stations.find((s:{id:string})=>s.id==='1000111')
  assert.deepEqual(Object.fromEntries(station.entrances.map((e:{label:string;id:string;landings:unknown[]})=>
    [e.label,[e.id,e.landings.map(Boolean)]])),{A:['n663817612',[true,true]],B:['n663817610',[true,true]],C:['n664811218',[false,true]],D:['n11947656005',[true,false]]})
  assert.equal(station.platforms.length,2)
  assert.ok(station.platforms.every((p:Point[])=>p.every(q=>q[1]===6.305)))
  const plane=itisAStudyThreshold.point,e=station.entrances.find((p:{label:string})=>p.label==='A')
  assert.ok(Math.hypot(e.x-plane[0],e.y-plane[1],e.z-plane[2])<.025)
  for(const key of new Set(aPath.map(([x,,z])=>cellKey(x,z))))g.tiles.set(key,hydrate(decode('tiles/'+key)))
  const start=g.surface(tie[0],tie[2]),stock=g.surface(plane[0],plane[2])
  assert.ok(!start.blocked&&Math.abs(start.y-tie[1])<.06,JSON.stringify(start))
  assert.ok(stock.blocked||Math.abs(stock.y-plane[1])>4,JSON.stringify(stock))
  const a=createItisAApproachStudy(itisAReviewed)!
  try {
    g.passageSurface=a.provider
    // Previous rail/under-deck floor stays selected, never a surface portal.
    assert.equal(g.surface(plane[0],plane[2],stock.y).y,stock.y)
    assert.equal(g.surface(plane[0],plane[2]).y,stock.y)
    for(const hz of [15,60]){
      const p={x:start.x,y:start.y,z:start.z}
      let count=0,max=0
      for(const path of [aPath,aPath.toReversed()])for(let i=1;i<path.length;i++){
        const A=path[i-1],B=path[i],dist=Math.hypot(B[0]-A[0],B[2]-A[2]),n=Math.ceil(dist*hz/2.28)
        for(let j=1;j<=n;j++){
          const s=j/n,x=A[0]+(B[0]-A[0])*s,z=A[2]+(B[2]-A[2])*s,y=p.y
          assert.ok(g.move(p,x-p.x,z-p.z),JSON.stringify({i,j,p,local:itisLocal([x,y,z])}))
          assert.equal(g.surface(p.x,p.z,p.y).source,'itis-a-approach-study')
          max=Math.max(max,Math.abs(y-p.y));count++
        }
        if(i===path.length-1&&path===aPath)assert.ok(Math.abs(p.y-10.9)<.016)
      }
      assert.ok(Math.hypot(p.x-start.x,p.z-start.z)<.001&&Math.abs(p.y-start.y)<.06)
      assert.ok(max<.034)
      console.log(hz,'Hz',count,'native Ground ticks, max vertical',max,'native tie',start.y,'unqualified stock sill',stock.y)
    }
  } finally {a.dispose()}
})

test('A does not require deleting the preserved packed west pavilion or neighboring meshes on the raised approach',{skip:!dir},()=>{
  assert.ok(dir)
  const decode=(path:string)=>JSON.parse(gunzipSync(readFileSync(join(dir,path+'.rc'))).toString())
  const world=(p:Point)=>new Vector3(...itisWorld(p))
  const meta=JSON.parse(readFileSync(join(dir,'city.json')).toString())
  const route=itisStreetRoute('A')
  const shellMaterial=new MeshBasicMaterial({side:DoubleSide}),shells:{id:string;mesh:Mesh}[]=[]
  const tiles=new Set(aPath.flatMap(([x,,z])=>[-192,0,192].flatMap(a=>[-192,0,192].map(b=>cellKey(x+a,z+b)))))
  for(const key of tiles){
    if(!meta.cells.includes(key))continue
    const tile=hydrate(decode('tiles/'+key))
    for(const b of tile.buildings){
      const o=new BufferGeometry()
      const v=Array.from(b.tri,(x,i)=>x*.01+(i%3===0?tile.x+96:i%3===2?tile.z+96:0))
      if(!v.length){o.dispose();continue}
      o.setAttribute('position',new Float32BufferAttribute(v,3))
      o.computeBoundingBox()
      if(o.boundingBox!.max.y<10.47||o.boundingBox!.min.y>13.7){o.dispose();continue}
      const mesh=new Mesh(o,shellMaterial)
      mesh.updateMatrixWorld(true)
      shells.push({id:b.id,mesh})
    }
  }
  const a=createItisAApproachStudy(itisAReviewed)!,ray=new Raycaster()
  const check=(a:Point,b:Point)=>{
    const p=world(a),q=world(b).sub(p)
    ray.far=q.length();ray.set(p,q.normalize())
    for(const {id,mesh} of shells){
      if(!ray.ray.intersectsBox(mesh.geometry.boundingBox!))continue
      assert.equal(ray.intersectObject(mesh).length,0,id+' touches the bounded A route')
    }
  }
  let n=0
  try{
    for(let i=1;i<route.length;i++){
      const A=route[i-1],B=route[i]
      const steps=Math.ceil(Math.hypot(B[0]-A[0],B[2]-A[2])/.21)
      for(let j=0;j<steps;j++){
        for(const lane of [-.31,0,.31])for(const h of [.31,.96,1.67,2.24]){
          const p=(s:number):Point=>{
            const x=A[0]+(B[0]-A[0])*s+lane,z=A[2]+(B[2]-A[2])*s
            const [u,,v]=w(x,0,z),y=a.provider.surface(u,v,A[1]+(B[1]-A[1])*s)?.y
            // Side rays are witness rays for the centered body, not independent walk lanes.
            return [x,(y??A[1]+(B[1]-A[1])*s)+h,z]
          }
          check(p(j/steps),p((j+1)/steps));n++
        }
      }
    }
    assert.ok(n>1900)
  } finally {a.dispose();shellMaterial.dispose();shells.forEach(({mesh})=>mesh.geometry.dispose())}
  console.log(n,'archived shell body/eye rays above A approach with zero owner changes')
})

import {Group,Scene} from 'three'
import {fitItisGroupPlan,itisStageMouthProbe,itisWalkGroups,itisLiftGroups} from '../web/metro/itakeskus/world-groups.js'
import {localWalk} from '../web/metro/itakeskus/layout.js'
import {buildItisHalls} from '../web/metro/itakeskus/halls.js'
import {buildItisInterchange} from '../web/metro/itakeskus/surface.js'
import {buildItisPlatforms} from '../web/metro/itakeskus/platform.js'
import {eastMeshProbe} from '../web/metro/east-access/mesh-probe.js'
import {stationStep} from '../web/metro/access/walk-surface.js'
import {eastRoutes} from '../web/metro/east-access/routes.js'

test('the 4 actual walking groups cover both west banks and the two separate eastern approaches',()=>{
  const keys=itisWalkGroups.map(p=>[p.entry,p.deck,p.exit])
  assert.deepEqual(keys,[['A',1,'B'],['B',0,'A'],['C',1,'C'],['D',0,'D']])
  for(const g of itisWalkGroups){
    const deck=g.deck===0?'eastbound':'westbound'
    assert.ok(localWalk(g.entry,deck)&&localWalk(g.exit,deck))
  }
  assert.equal(localWalk('C','eastbound'),undefined)
  assert.equal(localWalk('D','westbound'),undefined)
  assert.ok(itisLiftGroups.every(g=>g.witness.includes('not')||g.witness.includes('distinguish')))
  assert.equal(itisLiftGroups.reduce((s,g)=>s+g.labels.length,0),4)
})

test('the exact archive cannot count C/D on the wrong side, swap their labels, or open a third deck',{skip:!dir},()=>{
  assert.ok(dir)
  const file=readFileSync(join(dir,'metro.rc'))
  assert.equal(sha(file),itisAReviewed.metro)
  const station=JSON.parse(gunzipSync(file).toString()).stations.find((s:{id:string})=>s.id==='1000111')
  const groups=fitItisGroupPlan(station)
  assert.ok(groups)
  assert.deepEqual(groups.states.map(g=>[g.label,g.key,g.physicalMouth,g.directions]),[
    ['A','n663817612','n663817612',[0,1]],['B','n663817610','n663817610',[0,1]],
    ['C','n664811218','n664811218',[1]],['D','n11947656005','n663817614',[0]],
  ])
  const copy=()=>JSON.parse(JSON.stringify(station))
  const wrongDeck=copy(),wrongA=copy(),twoD=copy()
  wrongDeck.entrances.find((p:{label:string})=>p.label==='C').landings.reverse()
  wrongA.entrances.find((p:{label:string})=>p.label==='A').y=5.185
  twoD.entrances.push(twoD.entrances[2])
  assert.equal(fitItisGroupPlan(wrongDeck),undefined)
  assert.equal(fitItisGroupPlan(wrongA),undefined)
  assert.equal(fitItisGroupPlan(twoD),undefined)
  assert.equal(fitItisGroupPlan({...station,platforms:[...station.platforms,station.platforms[0]]}),undefined)
})

test('proof in a separate scene, an unmounted model or a solid mouth cannot satisfy the normal-map presence check',()=>{
  const normal=new Scene(),foreign=new Scene(),group=new Group()
  const a=createItisAApproachStudy(itisAReviewed)!
  try {
    const p={station:'1000111',entrance:'n663817612',threshold:itisAStudyThreshold,group,contact:{
      floor:([,y]:Point,x:number,z:number)=>a.provider.surface(x,z,y)?.y,obstructed:()=>false
    }}
    assert.equal(itisStageMouthProbe('A',normal,[]),'unmounted-or-ambiguous')
    assert.equal(itisStageMouthProbe('A',normal,[p]),'foreign-stage-parent')
    foreign.add(group)
    assert.equal(itisStageMouthProbe('A',normal,[p]),'foreign-stage-parent')
    normal.add(group)
    assert.equal(itisStageMouthProbe('A',normal,[p]),'mounted-threshold-only')
    assert.equal(itisStageMouthProbe('A',normal,[p,p]),'unmounted-or-ambiguous')
    assert.equal(itisStageMouthProbe('A',normal,[{...p,threshold:{...p.threshold,point:w(-34.57,5.185,5.319)}}]),'wrong-threshold')
    assert.equal(itisStageMouthProbe('A',normal,[{...p,contact:{...p.contact,obstructed:()=>true}}]),'missing-shared-contact')
    assert.equal(itisStageMouthProbe('B',normal,[p]),'unmounted-or-ambiguous')
    assert.equal(itisStageMouthProbe('D street',normal,[{...p,entrance:doors.D.id}]),'unmounted-or-ambiguous')
  }finally{a.dispose()}
})

test('A can physically join both packed deck heights through the existing authored western hall in the combined geometry fixture',()=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  const fakeCanvas={getContext:()=>({fillRect(){},fillText(){},arc(){},beginPath(){},ellipse(){},fill(){}})}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>fakeCanvas}})
  try {
    for(const quality of ['high','light'] as const){
      const a=createItisAApproachStudy(itisAReviewed)!
      const h=buildItisHalls(a.group,quality),disposeDeck=buildItisPlatforms(a.group,quality)
      a.group.updateMatrixWorld(true)
      const mesh=eastMeshProbe(a.group)
      // No interpolated stair heights: actual rendered triangles and
      // physical body reach supply the step at every point.
      const contact={floor:mesh.contact,obstructed:mesh.body}
      try {
        for(const route of eastRoutes().filter(r=>r.key==='Itis A'))for(const hz of [15,60]){
          const initial=route.legs[0][0]
          const p={x:initial[0],y:initial[1],z:initial[2],bearing:1.04,pitch:-.11}
          let n=0,maxY=0
          for(const chain of [route.legs[0],route.legs[0].toReversed()])for(let i=1;i<chain.length;i++){
            const start=chain[i-1],dest=chain[i],count=Math.ceil(Math.hypot(dest[0]-start[0],dest[2]-start[2])*hz/1.76)
            for(let tick=1;tick<=count;tick++){
              const s=tick/count,y=p.y, x=start[0]+(dest[0]-start[0])*s,z=start[2]+(dest[2]-start[2])*s
              const q=stationStep(contact,p,x,z)
              assert.ok(q,JSON.stringify({quality,deck:route.deck,i,tick,at:itisLocal([p.x,p.y,p.z]),to:itisLocal([x,p.y,z]),blocked:mesh.debug()}))
              ;[p.x,p.y,p.z]=q
              maxY=Math.max(maxY,Math.abs(y-p.y));n++
            }
            if(chain===route.legs[0]&&i===chain.length-1)
              assert.ok(Math.hypot(p.x-route.landing[0],p.y-route.landing[1],p.z-route.landing[2])<.025)
          }
          assert.ok(Math.abs(p.y-initial[1])<.025&&maxY<.204&&p.bearing===1.04&&p.pitch===-.11)
          console.log(quality,hz,'Hz, direction',route.deck,':',n,'native station-contact moves')
        }
      } finally {disposeDeck();h.dispose();a.dispose()}
    }
  } finally {
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  }
})


test('raw exact west pavilion blocks both lower A flights, so authorized replacement must be mounted',{skip:!dir},()=>{
  assert.ok(dir)
  const read=(key:string)=>readFileSync(join(dir,'tiles',key+'.rc'))
  const pavilion=read('37_-24')
  assert.equal(sha(pavilion),'1d7966ecd415966d31976c435c03f57c65949295e924df5477acac73db3ed53b')
  const material=new MeshBasicMaterial({side:DoubleSide})
  const rooms:{key:string,mesh:Mesh}[]=[]
  for(const key of ['37_-24','38_-24','37_-23','38_-23','36_-24','37_-25']){
    const tile=hydrate(JSON.parse(gunzipSync(read(key)).toString()))
    for(const n of tile.buildings){
      const b=Array.from(n.tri,(x,i)=>x*.01+(i%3===0?tile.x+96:i%3===2?tile.z+96:0))
      if(!b.length)continue
      const geometry=new BufferGeometry()
      geometry.setAttribute('position',new Float32BufferAttribute(b,3))
      geometry.computeBoundingBox()
      const mesh=new Mesh(geometry,material)
      mesh.updateMatrixWorld(true)
      rooms.push({key:key+'/'+n.id,mesh})
    }
  }
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>({fillRect(){},fillText(){},arc(){},beginPath(){},ellipse(){},fill(){}})})}})
  const a=createItisAApproachStudy(itisAReviewed)!
  try {
    const hall=buildItisHalls(a.group,'light'),deck=buildItisPlatforms(a.group,'light')
    try {
      a.group.updateMatrixWorld(true)
      const probe=eastMeshProbe(a.group),ray=new Raycaster()
      for(const path of eastRoutes().filter(x=>x.key==='Itis A')){
        const leg=path.legs[0], hit=new Map<string,number>()
        let prev=leg[0]
        for(let i=1;i<leg.length;i++){
          const from=leg[i-1],to=leg[i],dx=to[0]-from[0],dz=to[2]-from[2],dist=Math.hypot(dx,dz),n=Math.ceil(dist/.04)
          for(let j=1;j<=n;j++){
            const x=from[0]+dx*j/n,z=from[2]+dz*j/n,y=probe.contact(prev,x,z)
            assert.notEqual(y,undefined)
            for(const wide of [-.26,0,.26])for(const height of [.31,1.02,1.67]){
              const u=wide*dz/dist,v=wide*dx/dist
              const origin=new Vector3(prev[0]-u,prev[1]+height,prev[2]+v)
              const delta=new Vector3(x-u,y!+height,z+v).sub(origin)
              ray.far=delta.length()+.001
              ray.set(origin,delta.normalize())
              for(const {key,mesh} of rooms)if(ray.ray.intersectsBox(mesh.geometry.boundingBox!)&&ray.intersectObject(mesh).length)
                hit.set(key,(hit.get(key)??0)+1)
            }
            prev=[x,y!,z]
          }
        }
        assert.deepEqual([...hit],[['37_-24/bw15802301',18]])
      }
    } finally {deck();hall.dispose()}
  } finally {
    a.dispose();material.dispose();rooms.forEach(({mesh})=>mesh.geometry.dispose())
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  }
})

import {observedItisADeck,itisARouteDecision,validateItisAOwnership} from '../web/metro/itakeskus/a-dispatch.js'
import {easternAccessScene} from '../web/metro/east-access/scene.js'
import {itisVestibule} from '../web/metro/itakeskus/street-proof.js'

test('A ownership cannot steal original B/C/D admission or walking exits, including D outside its packed key',()=>{
  const scene=new Scene(),otherScene=new Scene()
  const original=createItisAApproachStudy(itisAReviewed)!
  const portal={station:'1000111',entrance:doors.A.id,threshold:itisAStudyThreshold,group:original.group,contact:{
    floor:([,y]:Point,x:number,z:number)=>original.provider.surface(x,z,y)?.y,obstructed:()=>false
  }}
  scene.add(original.group)
  const mount=validateItisAOwnership(itisAReviewed,scene,original.group,portal)
  assert.ok(mount)
  assert.equal(validateItisAOwnership(itisAReviewed,scene,new Group(),portal),undefined)
  assert.equal(validateItisAOwnership(itisAReviewed,otherScene,original.group,portal),undefined)
  const [u,v]=doors.A.at, out=w(u,10.9,v-.12),inside=w(u,10.9,v+.12)
  const requestedA={station:'1000111',entrance:doors.A.id}
  const enter=itisARouteDecision({mount,target:requestedA,motion:[out,inside]})
  assert.equal(enter.kind,'normal-itis-a')
  if(enter.kind!=='normal-itis-a')assert.fail('actual A motion did not choose A')
  assert.equal(enter.phase,'enter')
  assert.equal(itisARouteDecision({mount,target:requestedA,motion:[w(u,5.2,v-.12),w(u,5.2,v+.12)]}).kind,'untouched')
  assert.equal(itisARouteDecision({mount,target:requestedA,motion:[w(u+.96,10.9,v-.12),w(u+.96,10.9,v+.12)]}).kind,'untouched')
  const active={kind:'normal-itis-a',mount} as const
  assert.deepEqual(itisARouteDecision({active,target:requestedA,motion:[inside,out]}),{...active,phase:'exit'})
  for(const r of eastRoutes().filter(x=>x.station==='1000111'&&x.door!=='A')){
    const name={station:'1000111',entrance:r.door==='D'?itisVestibule.outer.id:r.id}
    const [x,y,z]=r.street, u=Math.sin(r.outward),v=Math.cos(r.outward)
    const p0:Point=[x+.09*u,y,z-.09*v],p1:Point=[x-.09*u,y,z+.09*v]
    assert.equal(itisARouteDecision({mount,target:name,motion:[p0,p1]}).kind,'untouched',r.key)
    assert.equal(itisARouteDecision({mount,target:{...name,entrance:r.id},motion:[p0,p1]}).kind,'untouched',r.key)
    const legacy={kind:'legacy-east',route:r} as const
    // After B/C/D has entered, an A threshold candidate cannot swallow
    // or nominate its actual reverse path. Preserve the same route object.
    assert.equal(itisARouteDecision({mount,active:legacy,target:name,motion:[p1,p0]}),legacy,r.key)
    assert.equal(itisARouteDecision({mount,active:legacy,target:requestedA,motion:[inside,out]}),legacy,r.key)
    assert.deepEqual(itisARouteDecision({active,target:name,motion:[p1,p0]}),{...active,phase:'continue'},r.key)
  }
  otherScene.add(original.group)
  assert.equal(itisARouteDecision({mount,target:requestedA,motion:[out,inside]}).kind,'untouched')
  original.dispose()
})

test('old atlas art stays at the same Stage placement; positive A geometry selects only the observed +6.305m deck',()=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  const c={createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})}
  const canvas={getContext:()=>new Proxy(c,{get:(o,k)=>Reflect.get(o,k)??(()=>{})})}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>canvas}})
  try {
    const scene=new Scene(),landmarks=new Group(),atlas=easternAccessScene('light')
    scene.add(landmarks)
    landmarks.add(atlas.group)
    atlas.group.updateMatrixWorld(true)
    const original=atlas.group.children[0]
    assert.ok(original instanceof Group)
    const before={parent:original.parent, position:original.matrixWorld.toArray(),mesh:original.children.length,
      firstSceneChild:scene.children[0],firstLandmark:landmarks.children[0]}
    const scout=createItisAApproachStudy(itisAReviewed)!
    try {
      // The unmounted study is not the existing Itis atlas object. No
      // speculative remount, additive deck art or loss of B/C/D rendering.
      const wrong={entrance:doors.A.id,station:'1000111',threshold:itisAStudyThreshold,
        contact:atlas.walker('1000111')!,group:scout.group}
      assert.equal(validateItisAOwnership(itisAReviewed,scene,original,wrong),undefined)
      assert.equal(itisARouteDecision({target:{station:'1000111',entrance:doors.A.id}}).kind,'untouched')
      const mounted={...wrong,group:original}
      const own=validateItisAOwnership(itisAReviewed,scene,original,mounted)
      assert.ok(own)
      const [x,z]=doors.A.at,from=w(x,10.9,z-.12),to=w(x,10.9,z+.12)
      const intent={mount:own,target:{station:'1000111',entrance:doors.A.id},motion:[from,to] as const}
      assert.equal(itisARouteDecision(intent).kind,'normal-itis-a')
      landmarks.visible=false
      assert.equal(itisARouteDecision(intent).kind,'untouched')
      landmarks.visible=true
      assert.equal(original.parent,before.parent)
      assert.deepEqual(original.matrixWorld.toArray(),before.position)
      assert.equal(original.children.length,before.mesh)
      assert.equal(scene.children[0],before.firstSceneChild)
      assert.equal(landmarks.children[0],before.firstLandmark)
      for(const path of eastRoutes().filter(x=>x.station==='1000111')){
        const owns=(dir:0|1,q:Point)=>atlas.platform('1000111',dir,q)
        assert.equal(observedItisADeck(path.landing,owns),path.deck,path.key)
        assert.equal(observedItisADeck([path.landing[0],5.205,path.landing[2]],owns),undefined,path.key)
        assert.equal(observedItisADeck(path.landing,()=>true),undefined,path.key)
      }
    } finally {scout.dispose();atlas.dispose()}
  } finally {
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  }
})

import {Route} from '../web/core/route.js'
import type {SessionSave} from '../web/core/session.js'
import {isMetroSaveLike,type MetroSave} from '../web/metro/journey.js'
import {itisASlot,itisBSlot,localItisAPreview,localItisBPreview,makeItisASnapshot,readItisASnapshot} from '../web/metro/itakeskus/a-preview.js'

test('only the exact loopback private A preview can use the new checkpoint envelope',()=>{
  const enable='/?qa&itakeskus-a-same-world'
  assert.equal(localItisAPreview(itisAReviewed.release,'127.0.0.1',enable.slice(1)),true)
  for(const [revision,host,query] of [
    [itisAReviewed.release,'ratikka.emiliarepo.dev',enable],
    ['not-an-exact-release','127.0.0.1',enable],
    [itisAReviewed.release,'localhost','?itakeskus-a-same-world'],
    [itisAReviewed.release,'localhost','?qa'],
  ])assert.equal(localItisAPreview(revision,host,query.replace(/^\//,'')),false)
  assert.notEqual(itisASlot,'session')
  assert.notEqual(itisASlot,'session-east-trunk')
})

test('route-owned A hall and both-deck checkpoints keep a real surface anchor and fail closed on mismatches',()=>{
  const routes={'12-0':new Route('12-0',{length:40,first:0,last:40,
    points:Array.from({length:41},(_,x):Point=>[x,0,0]),speed:Array(41).fill(30),
    stops:[{s:0,side:1,code:'H1'},{s:40,side:1,code:'H2'}]})}
  const time=43200, park:SessionSave={v:1,mode:'walk',view:'walk',time,point:{x:0,y:0,z:0,bearing:.5,pitch:-.07},
    key:'12-0',number:638,s:0,displaced:null,meters:23,seat:3,queue:[],rider:null,manual:null,parked:null}
  const walking=(q:Point,direction:0|1):MetroSave=>({v:1,kind:'metro',mode:'walk',direction,station:'1000111',
    stationName:'Itäkeskus',time,person:{x:q[0],y:q[1],z:q[2],bearing:.7,pitch:-.07}})
  for(const route of eastRoutes().filter(r=>r.key==='Itis A')){
    const deck=walking(route.landing,route.deck),hall=walking(route.legs[0][3],route.deck)
    hall.eastAccess={v:1,asset:itisAReviewed.metro,entrance:route.id,deck:route.deck,inbound:true,leg:0}
    for(const s of [deck,hall]){
      const mark=makeItisASnapshot(s,park,route)
      assert.ok(mark)
      assert.equal(mark.surface.time,time)
      assert.deepEqual([mark.surface.point.x,mark.surface.point.y,mark.surface.point.z],route.outside)
      s.itisA=mark
      assert.equal(isMetroSaveLike(s),true)
      const own=(d:0|1)=>d===route.deck
      assert.ok(readItisASnapshot(JSON.parse(JSON.stringify(s)),routes,route,true,own))
      assert.equal(readItisASnapshot(s,routes,route,false,own),undefined)
      assert.equal(readItisASnapshot({...s,itisA:{...mark,asset:'0'.repeat(64)}},routes,route,true,own),undefined)
      assert.equal(readItisASnapshot({...s,direction:route.deck?0:1},routes,route,true,own),undefined)
      assert.equal(readItisASnapshot({...s,itisA:{...mark,entrance:doors.B.id}},routes,route,true,own),undefined)
      const wrongSurface={...mark.surface,point:{...mark.surface.point,y:5.2}}
      assert.equal(readItisASnapshot({...s,itisA:{...mark,surface:wrongSurface}},routes,route,true,own),undefined)
      assert.equal(readItisASnapshot({...s,time:time+1},routes,route,true,own),undefined)
      if(s.eastAccess){
        assert.equal(readItisASnapshot({...s,eastAccess:{...s.eastAccess,entrance:doors.B.id}},routes,route,true,own),undefined)
        assert.equal(readItisASnapshot({...s,person:{...s.person,y:25}},routes,route,true,own),undefined)
      }else{
        assert.equal(readItisASnapshot(s,routes,route,true,()=>true),undefined)
        assert.equal(readItisASnapshot(s,routes,route,true,()=>false),undefined)
      }
    }
  }
})

import {EastWalk} from '../web/metro/east-access/walk.js'
import {nativeEastPilotSlot} from '../web/metro/east-access/pilot-slot.js'
import {itisAExitGate,fitsItisWestLeg} from '../web/metro/itakeskus/a-dispatch.js'

test('finite western exit admits both A and B banks at 15/60 Hz, preserving C/D legacy motion',()=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  const context={createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})}
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({
    getContext:()=>new Proxy(context,{get:(o,k)=>Reflect.get(o,k)??(()=>{})})})
  }})
  try {
    for(const quality of ['light','high'] as const){
    const atlas=easternAccessScene(quality), contact=atlas.walker('1000111')
    assert.ok(contact)
    try {
      for(const route of eastRoutes().filter(x=>x.station==='1000111'))for(const hz of [15,60]){
        const heading=-.87, pitch=.13
        function run(inbound:boolean, physical:boolean){
          assert.ok(contact)
          const premise=physical?itisAExitGate({point:route.street,outward:route.outward,halfWidth:.97}):undefined
          const leg=inbound?[...route.legs[0]]:[...route.legs[0].toReversed().slice(1),route.outside]
          const [x,y,z]=inbound?route.outside:route.landing
          const p={x,y,z,bearing:heading,pitch},w=new EastWalk(route,inbound,contact,undefined,undefined,premise,physical&&route.door==='B'?fitsItisWestLeg:undefined)
          for(const [u,,v] of leg){
            for(let i=0;i<hz*35&&!w.finished;i++){
              const dx=u-p.x,dz=v-p.z,d=Math.hypot(dx,dz)
              if(d<.034)break
              assert.ok(i+1<hz*35,JSON.stringify({route:route.key,hz,deck:route.deck,inbound,u,v,p,hit:contact.debug()}))
              const gain=Math.min(1,d*4)/d
              w.step(p,{forward:gain*(dx*Math.sin(heading)-dz*Math.cos(heading)),
                right:gain*(dx*Math.cos(heading)+dz*Math.sin(heading))},1/hz)
            }
            if(w.finished)break
          }
          assert.equal(p.bearing,heading)
          assert.equal(p.pitch,pitch)
          return {kind:w.finished,p}
        }
        const native=route.door==='A'||route.door==='B'
        const incoming=run(true,native),out=run(false,native)
        const physicalDistance=(p:{x:number;z:number})=>Math.hypot(p.x-route.street[0],p.z-route.street[2])
        assert.equal(incoming.kind,'platform',route.key)
        assert.equal(observedItisADeck([incoming.p.x,incoming.p.y,incoming.p.z],
          (dir,p)=>atlas.platform('1000111',dir,p)),route.deck)
        assert.equal(out.kind,'street',route.key)
        assert.ok(physicalDistance(out.p)<.20,route.key)
        if((route.door==='A'&&route.deck===1)||(route.door==='B'&&route.deck===0)){
          const baseline=run(true,false)
          assert.equal(baseline.kind,'street')
          assert.ok(physicalDistance(baseline.p)>15)
        }
      }
    }finally{atlas.dispose()}
    }
  }finally{
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  }
})

test('B can only own its exact raised original stage sill, never A, other floors or a cloned atlas',()=>{
  const prev=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({
    getContext:()=>new Proxy({}, {get:(_t,k)=>k==='createLinearGradient'||k==='createRadialGradient'?
      ()=>({addColorStop(){}}):()=>{}})
  })}})
  const scene=new Scene(),wrong=new Scene(),atlas=easternAccessScene('light')
  try {
    scene.add(atlas.group)
    const b=eastRoutes().find(x=>x.key==='Itis B'&&x.deck===0)!
    const a=eastRoutes().find(x=>x.key==='Itis A'&&x.deck===0)!
    assert.ok(b&&a)
    const contact=atlas.walker('1000111',b)!
    assert.equal(contact,atlas.walker('1000111',a))
    const threshold={point:b.street,outward:b.outward,halfWidth:.97}
    const door={station:b.station,entrance:b.id,threshold,contact,group:atlas.itisArtwork}
    const own=validateItisAOwnership(itisAReviewed,scene,atlas.itisArtwork,door,'B')
    assert.ok(own)
    assert.equal(validateItisAOwnership(itisAReviewed,scene,atlas.itisArtwork,door),undefined)
    assert.equal(validateItisAOwnership(itisAReviewed,wrong,atlas.itisArtwork,door,'B'),undefined)
    assert.equal(validateItisAOwnership(itisAReviewed,scene,atlas.itisArtwork.clone(),door,'B'),undefined)
    assert.equal(validateItisAOwnership({...itisAReviewed,metro:'0'.repeat(64)},scene,atlas.itisArtwork,door,'B'),undefined)
    const n=Math.sin(threshold.outward),m=Math.cos(threshold.outward)
    const pad=(s:number,d=0,y=0):Point=>[b.street[0]+s*n+d*m,b.street[1]+y,b.street[2]-s*m+d*n]
    const target={station:b.station,entrance:b.id}
    for(const d of [-.64,-.53,0,.53,.64]){
      const enter=itisARouteDecision({mount:own,target,motion:[pad(.12,d),pad(-.12,d)]})
      assert.deepEqual(enter,{kind:'normal-itis-b',phase:'enter',mount:own},String(d))
      const exit=itisARouteDecision({active:{kind:'normal-itis-b',mount:own},target,motion:[pad(-.12,d),pad(.12,d)]})
      assert.deepEqual(exit,{kind:'normal-itis-b',phase:'exit',mount:own},String(d))
      assert.ok(fitsItisWestLeg(b,pad(-.12,d),0),String(d))
    }
    for(const [d,y] of [[-.70,0],[.70,0],[-.78,0],[.78,0],[0,-5.7],[0,3.1],[16.8,0]]){
      assert.equal(itisARouteDecision({mount:own,target,motion:[pad(.12,d,y),pad(-.12,d,y)]}).kind,'untouched')
    }
    assert.equal(itisARouteDecision({mount:own,target:{station:a.station,entrance:a.id},motion:[pad(.12),pad(-.12)]}).kind,'untouched')
    atlas.itisArtwork.visible=false
    assert.equal(itisARouteDecision({mount:own,target,motion:[pad(.12),pad(-.12)]}).kind,'untouched')
  }finally{
    atlas.dispose()
    if(prev)Object.defineProperty(globalThis,'document',prev)
    else Reflect.deleteProperty(globalThis,'document')
  }
})

test('private B preview rejects upcoming or live releases and owns a distinct save slot',()=>{
  const query='?qa&itakeskus-b-same-world',release=itisAReviewed.release
  assert.equal(localItisBPreview(release,'127.0.0.1',query),true)
  assert.equal(localItisBPreview(release,'ratikka.emiliarepo.dev',query),false)
  assert.equal(localItisBPreview(release,'localhost','?itakeskus-b-same-world'),false)
  assert.equal(localItisBPreview('0'.repeat(64),'localhost',query),false)
  assert.equal(localItisAPreview(release,'localhost',query),false)
  assert.equal(nativeEastPilotSlot({itisAPilot:false,itisBPilot:true,siiliAPilot:false}),itisBSlot)
  assert.ok(![itisASlot,itisBSlot,'session'].includes(
    nativeEastPilotSlot({itisAPilot:true,itisBPilot:true,siiliAPilot:false})!))
})

test('exact original Ground supports the public raised forecourt route to B and back at 15/60 Hz',{skip:!dir},()=>{
  assert.ok(dir)
  const read=(p:string)=>readFileSync(join(dir,p)),release=read('../release.json')
  assert.equal(sha(release),itisAReviewed.release)
  const inventory=JSON.parse(String(release)) as Record<string,string>
  const decoded=(p:string)=>{
    const file=read(p)
    assert.equal(sha(file),inventory[p],p)
    return JSON.parse((file[0]===31?gunzipSync(file):file).toString())
  }
  const prev=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({
    getContext:()=>new Proxy({}, {get:(_t,k)=>k==='createLinearGradient'||k==='createRadialGradient'?
      ()=>({addColorStop(){}}):()=>{}})
  })}})
  const atlas=easternAccessScene('light')
  try {
    const g=new Ground(decoded('city.json'),decoded('paths.rc')),witness=itisStreetRoute('B').map(itisWorld)
    for(const k of new Set(witness.map(([x,,z])=>cellKey(x,z))))g.tiles.set(k,hydrate(decoded('tiles/'+k+'.rc')))
    const packedNative=g.surface(tie[0],tie[2])
    assert.ok(!packedNative.blocked&&Math.abs(packedNative.y-tie[1])<.06)
    const [bx,by,bz]=witness.at(-1)!
    const below=g.surface(bx,bz)
    assert.ok(Math.abs(below.y-by)>4)
    g.eastAccess=atlas.street
    assert.equal(g.surface(bx,bz,below.y).y,below.y)
    let steps=0
    for(const hz of [15,60]){
      const p={x:packedNative.x,y:packedNative.y,z:packedNative.z}
      for(const route of [witness,witness.toReversed()])for(let i=1;i<route.length;i++){
        const A=route[i-1],B=route[i],n=Math.ceil(Math.hypot(B[0]-A[0],B[2]-A[2])*hz/2.2)
        for(let tick=1;tick<=n;tick++){
          const t=tick/n,x=A[0]+t*(B[0]-A[0]),z=A[2]+t*(B[2]-A[2]),y=p.y
          assert.ok(g.move(p,x-p.x,z-p.z),JSON.stringify({i,tick,local:itisLocal([x,y,z])}))
          assert.equal(g.surface(p.x,p.z,p.y).source,'east-access')
          assert.ok(Math.abs(p.y-y)<.035)
          steps++
        }
        if(i===route.length-1&&route===witness)
          assert.ok(Math.hypot(p.x-bx,p.y-by,p.z-bz)<.035)
      }
      assert.ok(Math.hypot(p.x-packedNative.x,p.y-packedNative.y,p.z-packedNative.z)<.06)
    }
    console.log(steps,'actual archived Ground movement ticks through B bus forecourt')
  }finally{
    atlas.dispose()
    if(prev)Object.defineProperty(globalThis,'document',prev)
    else Reflect.deleteProperty(globalThis,'document')
  }
})

test('the canopy posts and benches leave room beside the centre of each public approach',()=>{
  const group=new Group(),dispose=buildItisInterchange(group,true,false)
  try{
    const mesh=eastMeshProbe(group)
    for(const door of ['A','B','C','D'] as const){
      const path=itisStreetRoute(door)
      for(let i=1;i<path.length;i++){
        const [x,y,z]=path[i-1],[u,h,v]=path[i],length=Math.hypot(u-x,v-z)
        for(const offset of [-.25,0,.25]){
          const a=offset*(v-z)/length,b=offset*(x-u)/length
          assert.ok(!mesh.body(w(x+a,y,z+b),w(u+a,h,v+b)),door+' '+mesh.debug())
        }
      }
    }
  }finally{dispose()}
})
