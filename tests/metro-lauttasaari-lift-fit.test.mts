import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Raycaster,Vector3} from 'three'
import {seaFragmentWithCut} from '../web/render/weather.js'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {section} from '../web/town/bridges/index.js'
import {readReleasedEastService} from '../web/travel/metro/data.js'
import {releasedEast} from '../web/stations/metro/admission/release.js'
import {streetPavementStep} from '../web/stations/parts/access/street-portal.js'
import {M300_WIDTH} from '../web/vehicles/m300/index.js'
import {createLauttasaariPublic,gyldenUpper,otavantieMain,otavantieThreshold} from '../web/stations/metro/lauttasaari/street.js'
import {StationWalkSurface} from './fixtures/walk-surface.mjs'
import {createOtavantieIncline,otavantieIncline as incline,otavantieInclineDryAt,otavantieInclineSeaCut} from '../web/stations/metro/lauttasaari/incline-b.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'
import {otavantieInclineCandidate,otavantieLandingNormal,otavantieLiftEnvelope as shape,otavantieLiftWitness as B2} from './fixtures/lauttasaari-b-incline.mjs'

const archive=process.env.LAUTTA_LIFT_CITY
const digest=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
const within=(a:number,b:number,r=.0002)=>assert.ok(Math.abs(a-b)<r,`${a} != ${b}`)
function exact(dir:string){
  const marker=readFileSync(join(dir,'..','release.json'))
  assert.equal(digest(marker),'94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7')
  const roles=JSON.parse(marker.toString()) as Record<string,string>
  const read=(n:string)=>{
    const b=readFileSync(join(dir,n));assert.equal(digest(b),roles[n],n)
    return JSON.parse((n.endsWith('.rc')?gunzipSync(b):b).toString())
  }
  const data=readReleasedEastService(read('metro.rc'),{
    manifestSha256:releasedEast.manifest,inventorySha256:releasedEast.world,fitSha256:releasedEast.branchFit,
  },roles['tiles/-41_-3.rc'])
  const station=data.stations.find(v=>v.id==='1000118')!
  assert.ok(station);assert.equal(station.entrances.length,2)
  assert.ok(station.platform.every(p=>p[1]===B2.lower[1]))
  const ground=new Ground(read('city.json'),read('paths.rc'),section)
  for(const k of ['-19_5','-20_5','-20_6','-21_6'])ground.tiles.set(k,hydrate(read(`tiles/${k}.rc`)))
  return {station,ground,data}
}

const point=(a:Readonly<Point>,b:Readonly<Point>,t:number)=>a.map((v,i)=>v+(b[i]-v)*t) as Point
const horizontal=(a:Readonly<Point>,b:Readonly<Point>)=>Math.hypot(a[0]-b[0],a[2]-b[2])
test('Otavantie has a true opposite-end incline, not a street plunger or the mall escalator',()=>{
  within(shape.horizontal,35.51538)
  within(horizontal(B2.lower,B2.protectedEnd),18.38754)
  within(horizontal(B2.protectedEnd,B2.lobbyBend),3.50073)
  within(B2.upper[1]-B2.lower[1],29.69)
  assert.equal(B2.upper[1],otavantieThreshold.point[1])
  assert.ok(otavantieMain.local([B2.upper[0],B2.upper[2]])[1]<-6.3)
  const n=otavantieLandingNormal(0),m=otavantieLandingNormal(1)
  assert.ok(n[0]>.95&&n[1]<-.3);assert.ok(m[0]<-.95&&m[1]>.3)
  within(n[0]+m[0],0);within(n[1]+m[1],0)
})

test('Gyldénintie rises nine metres from ticket hall to street per the 2017 section',()=>{
  // Länsimetro/CJN AR 1335_209 OPA, sheets 1 and 3, October 2017.
  // A constant survey datum conversion cannot change this relative rise.
  const drawingRise=3.40-(-5.60)
  within(drawingRise,9)
  within(gyldenUpper.rise,drawingRise)
})

for(const hz of [15,30,60])test(`Incline geometry I/O at ${hz} Hz: both door leaves shut, real XZ and grade retained`,()=>{
  const car=otavantieInclineCandidate(),p:Point=[B2.upper[0]+.1,4.69,B2.upper[2]-.16]
  assert.equal(car.request(1,[B2.upper[0],-25,B2.upper[2]]),false)
  assert.equal(car.request(1,[B2.hall[0],B2.hall[1],B2.hall[2]]),false)
  assert.equal(car.request(1),true) // Empty summoned car doesn't acquire a rider.
  assert.equal(car.step(60).passenger,undefined)
  assert.equal(car.state().level,1)
  assert.equal(car.request(0),true);assert.deepEqual(car.step(60).center,[...B2.upper])
  assert.equal(car.request(1,p),true)
  let before=car.state(),moved=0
  for(let i=0;i<(shape.seconds+4)*hz;i++){
    const after=car.step(1/hz)
    if(after.phase==='moving'){
      assert.deepEqual(after.door,[0,0])
      assert.ok(after.center[0]<=before.center[0]&&after.center[1]<=before.center[1]&&after.center[2]>=before.center[2])
      assert.ok(Math.hypot(...after.center.map((v,j)=>v-before.center[j]))<1.615/hz)
      assert.equal(car.disembark(),false);moved++
    }
    assert.ok(after.passenger)
    after.passenger.forEach((v,j)=>within(v-after.center[j],p[j]-B2.upper[j],1e-10))
    assert.ok(after.door[0]===0||after.door[1]===0)
    before=after
  }
  assert.ok(moved>40*hz);assert.equal(before.level,1);assert.deepEqual(before.door,[0,1])
  const q=before.passenger!
  assert.equal(car.disembark(),true);assert.equal(car.request(0,q),true)
  const end=car.step(60)
  assert.deepEqual(end.door,[1,0]);assert.deepEqual(end.passenger,p)
})

test('exact B upper pavement exists; mapped platform walkway is missing and its current apron rim blocks',{skip:!archive},()=>{
  assert.ok(archive)
  const {station,ground}=exact(archive)
  const outside=ground.surface(-3648.03,1112.79,4.69)
  const rawSill=ground.surface(otavantieThreshold.point[0],otavantieThreshold.point[2],4.69)
  assert.ok(!outside.blocked&&outside.kind==='setts')
  within(outside.y,4.734,.001)
  // Bare city mesh lies under a different vestibule finish. The verified
  // door owns the small existing apron overlap; don't flatten terrain.
  within(rawSill.y,4.915,.001)
  const owner=ground.identify(B2.upper[0],B2.upper[2]).feature?.id
  assert.equal(owner,'b793163') // Surface building retained above the deep station fit.
  for(const q of ['high','light'] as const){
    const {a,b}=createLauttasaariPublic(q,station)
    const body=b.probe.body
    try{
      const seam=streetPavementStep(b.portal,[-3648.03,outside.y,1112.79],
        otavantieThreshold.point[0]+.16,otavantieThreshold.point[2])
      assert.equal(typeof seam,'number')
      if(typeof seam==='number')within(seam,4.69)
      for(let i=0;i<=20;i++){
        const p=point(B2.hall,B2.upper,i/20)
        within(b.portal.contact.floor(p,p[0],p[2])!,4.69)
        if(i<20)assert.equal(body(p,point(B2.hall,B2.upper,(i+1)/20),false),false)
      }
      for(let i=0;i<=184;i++){
        const p=point(B2.lower,B2.protectedEnd,i/184)
        assert.equal(b.portal.contact.floor(p,p[0],p[2]),undefined)
        assert.equal(b.portal.contains(p),false)
      }
      assert.equal(body([...B2.stockWall],[...B2.stockBeyond],false),true)
      assert.equal(body([...B2.upper],[-3644.746,4.24,1120.966],false),true)
      within(b.portal.contact.floor([...B2.firstSafeApron],B2.firstSafeApron[0],B2.firstSafeApron[2])!,-25)
      assert.ok(b.portal.contains([...B2.firstSafeApron]))
      assert.equal(b.mallPortals.length,2);assert.ok(b.mallPortals.every(p=>p.contact===b.portal.contact))
    }finally{a.portal.dispose();b.portal.dispose()}
  }
})

test('the physically evidenced inclined route and level protected landing clear both packed rail envelopes',{skip:!archive},()=>{
  assert.ok(archive)
  const {data}=exact(archive)
  const sections=data.directions.map(d=>d.points.filter(([,x,,z])=>x>=-3730&&x<=-3630&&z>=1080&&z<=1180))
  const fit=[B2.upper,B2.lower,B2.protectedEnd,B2.lobbyBend,B2.firstSafeApron]
  const gaps=sections.map(()=>Infinity),counts=sections.map(()=>0)
  for(let i=1;i<fit.length;i++){
    const a=fit[i-1],b=fit[i],sample=Math.ceil(horizontal(a,b)/.05)
    for(let j=0;j<=sample;j++){
      const [x,y,z]=point(a,b,j/sample)
      for(const [dir,rows] of sections.entries()){
        let local=Infinity
        for(let j=1;j<rows.length;j++){
          const [,ax,ay,az]=rows[j-1],[,bx,by,bz]=rows[j],dx=bx-ax,dz=bz-az
          const dot=((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)
          if(dot<0||dot>1)continue
          const rail=ay+(by-ay)*dot
          if(y+.3<=rail||y>=rail+4)continue
          local=Math.min(local,Math.hypot(x-ax-dot*dx,z-az-dot*dz))
        }
        if(Number.isFinite(local)){gaps[dir]=Math.min(gaps[dir],local);counts[dir]++}
      }
    }
  }
  assert.ok(counts.every(n=>n>420))
  const gap=Math.min(...gaps)
  assert.ok(gap>5.54&&gap<5.58)
  // Reserve the bounded player's gallery, half the M300 body and 20 cm
  // beyond the swept centre line. This checks plan clearance, not dispatch.
  assert.ok(gap-shape.landingHalfWidth-M300_WIDTH/2-.2>2.49)
})


test('Otavantie sea rejection covers the narrow real dry shaft only',()=>{
  const a=incline.head,b=incline.toe,s=point(a,b,.2),len=horizontal(a,b)
  const nx=-(b[2]-a[2])/len,nz=(b[0]-a[0])/len
  assert.ok(otavantieInclineDryAt(s[0],.2,s[2]))
  assert.ok(!otavantieInclineDryAt(s[0]+nx*1.01,.2,s[2]+nz*1.01))
  assert.ok(!otavantieInclineDryAt(s[0],4,s[2]))
  assert.ok(!otavantieInclineDryAt(s[0],-3,s[2]))
  assert.ok(!otavantieInclineDryAt(a[0],a[1]+.75,a[2]))
  assert.ok(!otavantieInclineDryAt(b[0],b[1]+.75,b[2]))
})

for(const hz of [15,30,60])test(`exact B street to native island and back uses the physical Otavantie car at ${hz}Hz`,{skip:!archive},()=>{
  assert.ok(archive)
  const {station}=exact(archive),t=otavantieThreshold
  const {a,b}=createLauttasaariPublic(hz===30?'light':'high',station)
  const {portal,join}=b,contact=portal.contact
  const start:Point=[t.point[0]+Math.sin(t.outward),t.point[1],t.point[2]-Math.cos(t.outward)]
  const street:Point[]=[start,[...t.point],[-3644.21,4.69,1112.12],[-3644.04,4.69,1116.15],[-3642.5105,4.69,1120.1729],[...incline.head]]
  const deck:Point[]=[...([incline.corner,incline.lobby] as const).map(([x,z]):Point=>[x,-25,z]),
    otavantieMain.xyz(-.61,-2.68),otavantieMain.xyz(-.72,-1.28),otavantieMain.xyz(-1,0),otavantieMain.xyz(-10.3,0),join]
  const p={x:start[0],y:start[1],z:start[2],bearing:0,pitch:.13}
  const walk=new StationWalkSurface(contact,{x:0,z:0})
  function move(q:Point){
    for(let f=0;f<20*hz;f++){
      const dx=q[0]-p.x,dz=q[2]-p.z,d=Math.hypot(dx,dz)
      if(d<.11&&Math.abs(p.y-q[1])<.13)return
      if(d<1e-4)break
      p.bearing=Math.atan2(dx,-dz)
      walk.step(p,{forward:Math.min(1,Math.max(.36,d/.32))},1/hz)
    }
    assert.fail(`cannot walk to ${q} from ${p.x},${p.y},${p.z}`)
  }
  const at=():Point=>[p.x,p.y,p.z]
  function ride(target:number){
    const bearing=p.bearing,start=at(),direction=Math.sign(target-p.y)
    assert.equal(contact.interaction?.(start,true)?.handled,true)
    let moves=0
    for(let f=0;f<55*hz;f++){
      const q=at()
      walk.step(p,{},1/hz)
      const n=at(),delta=Math.hypot(...n.map((v,i)=>v-q[i]))
      assert.ok(delta<2.05/hz+.0001);assert.ok(portal.contains(n))
      assert.equal(p.bearing,bearing);assert.equal(p.pitch,.13)
      if(delta>.001){
        assert.ok(direction*(n[1]-q[1])>=0)
        moves++
      }
      if(Math.abs(p.y-target)<.001&&contact.interaction?.(n)?.label)break
    }
    within(p.y,target);assert.ok(moves>30*hz)
    within(horizontal(at(),start),horizontal(incline.head,incline.toe),.15)
  }
  try{
    assert.equal(a.portal.contact.advanceCarrier,undefined)
    street.slice(1).forEach(move);ride(-25)
    deck.forEach(move)
    deck.slice(0,-1).reverse().forEach(move);move([...incline.toe]);ride(4.69)
    street.slice(0,-1).reverse().forEach(move)
    assert.ok(horizontal(at(),start)<.11)
  }finally{a.portal.dispose();b.portal.dispose()}
})


test('The moving Otavantie cabin clears the shaft floor and sea in both directions and seals both door seams',()=>{
  const {group,contact,dispose}=createOtavantieIncline()
  const car=group.getObjectByName('Lauttasaari B incline cabin')!
  const p:Point=[...incline.head]
  function hasPanel(end:number,z:number){
    const from=car.position.clone().add(new Vector3(0,1.62,0))
    const delta=new Vector3(.97*end,1.62,z).applyMatrix4(car.matrixWorld).sub(from)
    const ray=new Raycaster(from,delta.clone().normalize(),0,delta.length()+.025)
    return ray.intersectObject(car,true).some(({object})=>object.visible&&object.parent?.visible)
  }
  const advance=()=>{
    const d=contact.advanceCarrier!(p,1/60)
    d?.forEach((v,i)=>{p[i]+=v})
  }
  function until(y:number,sign:number){
    for(let i=0;i<55*60&&(p[1]-y)*sign>0;i++)advance()
    assert.ok(Math.abs(p[1]-y)<.025)
  }
  function checkFloor(){
    for(const x of [-.8,.8])for(const z of [-.45,0,.49]){
      const eye=new Vector3(x,1.62,z).applyMatrix4(car.matrixWorld)
      const ray=new Raycaster(eye,new Vector3(0,-1,0))
      within(ray.intersectObject(group,true)[0].distance,1.62,.001)
      assert.ok(otavantieInclineDryAt(eye.x,.2,eye.z),'water crosses the level cabin floor')
    }
  }
  function opaque(){
    for(const end of [-1,1])for(let mm=-740;mm<=740;mm+=5)
      assert.ok(hasPanel(end,mm/1000),`leak at face ${end}, lateral ${mm}mm`)
  }
  try{
    assert.equal(hasPanel(-1,0),false);assert.equal(hasPanel(1,0),true)
    assert.equal(contact.interaction!(p,true)?.handled,true)
    until(.1,1);opaque();checkFloor()
    until(-25,1);for(let i=0;i<90;i++)advance()
    assert.equal(hasPanel(-1,0),true);assert.equal(hasPanel(1,0),false)
    assert.equal(contact.interaction!(p,true)?.handled,true)
    until(-.1,-1);opaque();checkFloor()
    until(4.69,-1);for(let i=0;i<90;i++)advance()
    assert.equal(hasPanel(-1,0),false);assert.equal(hasPanel(1,0),true)
  }finally{dispose()}
})


test('B mask references the actual interpolated world position in the assembled sea fragment',()=>{
  const mask=otavantieInclineSeaCut(),glsl=seaFragmentWithCut(mask)
  assert.ok(glsl.includes(mask))
  assert.match(glsl,/varying vec3 vSurface, vSun;/)
  assert.match(mask,/vSurface\.xz/)
  assert.match(mask,/vSurface\.y>bLevel/)
  assert.doesNotMatch(glsl,/\bworldPos\b/)
  assert.ok(glsl.indexOf('varying vec3 vSurface, vSun;')<glsl.indexOf(mask))
  assert.ok(glsl.indexOf(mask)<glsl.indexOf('vec3 v=cameraPosition-vSurface;'))
})
