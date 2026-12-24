import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Raycaster,Vector3} from 'three'
import {seaFragmentWithCut} from '../web/render/weather.js'
import {gyldenUpper,otavantieMain,otavantieThreshold} from '../web/stations/metro/lauttasaari/street.js'
import {createOtavantieIncline,otavantieIncline as incline,otavantieInclineDryAt,otavantieInclineSeaCut} from '../web/stations/metro/lauttasaari/incline-b.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'
import {otavantieInclineCandidate,otavantieLandingNormal,otavantieLiftEnvelope as shape,otavantieLiftWitness as B2} from './fixtures/lauttasaari-b-incline.mjs'

const within=(a:number,b:number,r=.0002)=>assert.ok(Math.abs(a-b)<r,`${a} != ${b}`)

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
