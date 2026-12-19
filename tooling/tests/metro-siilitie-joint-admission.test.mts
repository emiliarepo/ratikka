import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {Group,Scene} from 'three'
import {Ground,hydrate} from '../web/core/spatial.js'
import {siiliAMountedMouth,siiliAReviewed,siiliAThreshold,validateSiiliAOwnership} from '../web/metro/siilitie/a-dispatch.js'
import {siiliBMountedMouth,siiliBThreshold,validateSiiliBOwnership} from '../web/metro/siilitie/b-dispatch.js'
import {localSiiliJointPreview,siiliJointAdmission,siiliJointCheckpoint,siiliJointReturn} from '../web/metro/siilitie/joint-admission.js'
import {readSiiliJointContinue,siiliJointCheckpoints,siiliJointContinueSlot,siiliJointSaveKind} from '../web/metro/siilitie/joint-checkpoints.js'
import {localSiiliAPreview,siiliASlot} from '../web/metro/siilitie/a-preview.js'
import {localSiiliBPreview,siiliBSlot} from '../web/metro/siilitie/b-dispatch.js'
import {privateSiiliBCabinTerrain} from '../web/metro/siilitie/b-floor-cut.js'
import type {MetroSave} from '../web/metro/journey.js'
import type {SessionSave} from '../web/core/session.js'
import {SIILITIE,SIILI_A,SIILI_B} from '../web/metro/siilitie/survey.js'
import {publishedEastDock} from '../web/metro/east-access/dock-study.js'
import {eastRoutes} from '../web/metro/east-access/routes.js'
import {easternAccessScene} from '../web/metro/east-access/scene.js'
import type {StreetThreshold} from '../web/metro/access/street-portal.js'
import type {Point} from '../web/metro/stations/frame.js'

const dir=process.env.SIILI_CITY
test('the simultaneous pilot is opt-in exact loopback only; standalone behavior and clip scope stay unchanged',()=>{
  const {release,metro}=siiliAReviewed,flag='?qa&siilitie-joint-same-world'
  for(const host of ['localhost','127.0.0.1','[::1]']){
    assert(localSiiliJointPreview(release,host,flag))
    assert.equal(localSiiliAPreview(release,host,flag),false)
    assert.equal(localSiiliBPreview(release,host,flag),false)
    assert(privateSiiliBCabinTerrain(release,metro,host,flag))
    assert.equal(privateSiiliBCabinTerrain(release,'bad',host,flag),undefined)
  }
  assert(!localSiiliJointPreview(release,'ratikka.emiliarepo.dev',flag))
  assert(!localSiiliJointPreview(undefined,'localhost',flag))
  assert(!localSiiliJointPreview(release,'localhost','?siilitie-joint-same-world'))
  assert(!localSiiliJointPreview(release,'localhost','?qa&siilitie-a-same-world&siilitie-b-same-world'))
})

test('only the explicit private pointer can select an actual A/street checkpoint; B preserves both but cannot Continue',()=>{
  const street={mode:'walk',time:100,key:'12-0'} as SessionSave,
    a={kind:'metro',siiliA:{entrance:SIILI_A}} as MetroSave,
    regular={kind:'metro',mode:'ride'} as MetroSave,
    b={kind:'metro',eastAccess:{entrance:SIILI_B}} as MetroSave
  const read=(k:string)=>store.get(k),validate=(v:unknown)=>[street,a,regular,b].includes(v as SessionSave|MetroSave)?v as SessionSave|MetroSave:null
  const store=new Map<string,unknown>([[siiliJointCheckpoints.street,street],[siiliJointCheckpoints.a,a],[siiliJointCheckpoints.regular,regular],
    [siiliASlot,a],[siiliBSlot,b],['session',regular]])
  assert.equal(readSiiliJointContinue(read,validate),null)
  for(const [k,v] of [['street',street],['a',a],['regular',regular]] as const){
    store.set(siiliJointContinueSlot,k)
    assert.equal(siiliJointSaveKind(v),k)
    assert.equal(readSiiliJointContinue(read,validate),v)
  }
  const slots=[...store.entries()].filter(([k])=>k!==siiliJointContinueSlot)
  store.set(siiliJointContinueSlot,siiliJointSaveKind(b))
  assert.equal(siiliJointSaveKind(b),'blocked-b')
  assert.equal(readSiiliJointContinue(read,validate),null)
  assert.deepEqual([...store.entries()].filter(([k])=>k!==siiliJointContinueSlot),slots)
  for(const k of ['street','a','regular'] as const){
    store.set(siiliJointCheckpoints[k],b)
    store.set(siiliJointContinueSlot,k)
    assert.equal(readSiiliJointContinue(read,validate),null,'cannot restore B from '+k)
  }
})

const turn=(f:StreetThreshold,side:number,w=0,raise=0):Point=>{
  const {point:[x,y,z],outward:o}=f
  return [x+Math.sin(o)*side+Math.cos(o)*w,y+raise,z-Math.cos(o)*side+Math.sin(o)*w]
}
function canvas(){
  const before=Object.getOwnPropertyDescriptor(globalThis,'document'),noop=()=>{},ramp=()=>({addColorStop:noop})
  const context=new Proxy({createLinearGradient:ramp,createRadialGradient:ramp,measureText:()=>({width:18}),
    createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})},
    {get:(a,k)=>Reflect.get(a,k)??noop})
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  return ()=>{if(before)Object.defineProperty(globalThis,'document',before)
    else Reflect.deleteProperty(globalThis,'document')}
}

test('A stairs and B lift reference the same exact native atlas, retain route on island and keep independent checkpoint policy',{skip:!dir},async t=>{
  const f=(part:string)=>readFileSync(join(dir!,part)),
    role=(name:string)=>JSON.parse((name.endsWith('.rc')?gunzipSync(f(name)):f(name)).toString()),
    hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
  assert.equal(hash(f('../release.json')),siiliAReviewed.release)
  assert.equal(hash(f('metro.rc')),siiliAReviewed.metro)
  const stage=new Scene(),g=new Ground(role('city.json'),role('paths.rc')),restore=canvas()
  const {fit}=await publishedEastDock(),atlas=easternAccessScene('high',fit,true,true)
  stage.add(atlas.group);g.eastAccess=atlas.street
  for(const k of ['28_-21','28_-22']){const tile=hydrate(role('tiles/'+k+'.rc'));g.tiles.set(k,tile)}
  const original=atlas.siiliArtwork,context={scene:stage,original}
  try{
    const routes=eastRoutes(true)
    for(const deck of [0,1] as const){
      const a=routes.find(r=>r.id===SIILI_A&&r.deck===deck)!,b=routes.find(r=>r.id===SIILI_B&&r.deck===deck)!
      const fa=siiliAMountedMouth(original,atlas.walker(SIILITIE,a,g)!,a)!,
        fb=siiliBMountedMouth(original,atlas.walker(SIILITIE,b,g)!,b)!
      const ma=validateSiiliAOwnership(siiliAReviewed,stage,original,fa)!,
        mb=validateSiiliBOwnership(siiliAReviewed.release,siiliAReviewed.metro,stage,original,fb)!
      assert(ma&&mb)
      const endpoints={A:{kind:'A',route:a,mount:ma},B:{kind:'B',route:b,mount:mb}} as const
      for(const name of ['A','B'] as const){
        const bound=name==='A'?siiliAThreshold():siiliBThreshold(),s=turn(bound,.11),e=turn(bound,-.11)
        const enter=siiliJointAdmission(context,endpoints,s,e)
        assert.equal(enter.kind,'owned')
        if(enter.kind!=='owned')throw Error('missing original mouth '+name)
        assert.equal(enter.owner,endpoints[name])
        assert.equal(siiliJointAdmission(context,name==='A'?{B:endpoints.B}:{A:endpoints.A},s,e).kind,'unclaimed')
        assert.equal(siiliJointAdmission(context,endpoints,e,s).kind,'unclaimed','exit motion cannot claim again')
        assert.equal(siiliJointAdmission(context,endpoints,[Infinity,s[1],s[2]],e).kind,'unclaimed')
        assert.equal(siiliJointAdmission(context,endpoints,turn(bound,.11,0,-.5),turn(bound,-.11,0,-.5)).kind,'unclaimed')
        assert.equal(siiliJointAdmission(context,endpoints,turn(bound,.11,bound.halfWidth),turn(bound,-.11,bound.halfWidth)).kind,'unclaimed')
        const support=(d:0|1,p:Point)=>atlas.platform(SIILITIE,d,p)===true
        assert(support(deck,enter.owner.route.landing))
        const landing=enter.owner.route.landing
        const [x,y,z]=landing,[cx,,cz]=enter.owner.route.legs.at(-1)!.at(-2)!
        const dx=cx-x,dz=cz-z,length=Math.hypot(dx,dz)
        // A real input step toward the return throat, not a pin or idle pose.
        const from:Point=[x-dx/length*.06,y,z-dz/length*.06]
        assert.strictEqual(siiliJointReturn(context,enter.owner,from,landing,deck,support),enter.owner.route)
        assert.strictEqual(siiliJointReturn(context,enter.owner,landing,landing,deck,support),undefined)
        assert.strictEqual(siiliJointReturn(context,enter.owner,[from[0],y-3,from[2]],landing,deck,support),undefined)
        assert.strictEqual(siiliJointReturn(context,enter.owner,[NaN,y,z],landing,deck,support),undefined)
        assert.strictEqual(siiliJointReturn(context,enter.owner,[x-dx/length*3,y,z-dz/length*3],landing,deck,support),undefined)
        assert.strictEqual(siiliJointReturn(context,enter.owner,[x+dx/length*.06,y,z+dz/length*.06],landing,deck,support),undefined)
        assert.strictEqual(siiliJointReturn(context,enter.owner,from,landing,deck?0:1,support),undefined)
        assert.strictEqual(siiliJointReturn(context,enter.owner,from,[x,y+4,z],deck,support),undefined)
        const other=endpoints[name==='A'?'B':'A'].route
        assert.deepEqual(other.landing,landing,'both doors truly share the original island lip')
        assert.notStrictEqual(siiliJointReturn(context,enter.owner,from,other.landing,deck,support),other,
          'identical platform geometry does not let the other physical route steal the origin')
        assert.equal(siiliJointCheckpoint(enter.owner),name==='A'?'private-A-only':'unavailable-while-B-active')
        assert.equal(siiliJointAdmission({scene:stage,original:new Group()},endpoints,s,e).kind,'unclaimed')
        stage.remove(atlas.group)
        assert.equal(siiliJointAdmission(context,endpoints,s,e).kind,'unclaimed')
        assert.equal(siiliJointReturn(context,enter.owner,from,landing,deck,support),undefined)
        stage.add(atlas.group)
      }
      assert.equal(siiliJointAdmission(context,endpoints,turn(siiliAThreshold(),.11),turn(siiliBThreshold(),-.11)).kind,'unclaimed',
        'no long movement between the two actual entrances may acquire either route')
      t.diagnostic(JSON.stringify({deck,thresholds:[fa.threshold.point,fb.threshold.point],stairOwner:fa.entrance,liftOwner:fb.entrance}))
    }
    assert.equal(siiliJointCheckpoint(undefined),'private-street-only')
  }finally{atlas.dispose();restore()}
})
