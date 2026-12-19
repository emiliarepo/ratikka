import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Ground,hydrate} from '../web/core/spatial.js'
import {stepWalker} from '../web/core/stride.js'
import {MetroClient} from '../web/metro/client.js'
import {accessPoints} from '../web/metro/entrances/index.js'
import {passage} from '../web/metro/passage/layout.js'
import {KEILA_A,KEILA_B,KEILA_F,KEILA_G,KEILANIEMI,slide,type XZ} from '../web/metro/keilaniemi/geometry.js'
import {fitKeilaFWallTile,keilaFCrossed,keilaFFits,keilaFPavement,keilaFTerrainCut,keilaFThreshold,localKeilaFApproach,reviewedKeilaFStation} from '../web/metro/keilaniemi/f-approach.js'
import {keilaATestedCity} from '../web/metro/keilaniemi/a-approach.js'
import type {Point,Station} from '../web/metro/stations/frame.js'
import {PassageWalk} from '../web/metro/passage/walk.js'

const root=process.env.METRO_KEILA_F_CITY
const read=(path:string)=>{
  const b=readFileSync(join(root!,path))
  return JSON.parse((b[0]===31?gunzipSync(b):b).toString())
}
const [tx,ty,tz]=keilaFThreshold.point,yaw=keilaFThreshold.outward
const at=(s:number,d=0,up=0):Point=>{
  const [x,z]=slide([tx,tz],yaw,s,d)
  return [x,ty+up,z]
}

test('F remains exact-loopback only and rejects unrelated threshold histories',()=>{
  assert(localKeilaFApproach({hostname:'127.0.0.1',search:'?qa&keilaniemi-f-street'}))
  assert(!localKeilaFApproach({hostname:'localhost',search:'?qa&keilaniemi-g-street'}))
  assert(!localKeilaFApproach({hostname:'localhost',search:'?keilaniemi-f-street'}))
  assert(!localKeilaFApproach({hostname:'ratikka.emiliarepo.dev',search:'?qa&keilaniemi-f-street'}))
  assert(keilaFCrossed(at(.032,.40),at(-.034,.40)))
  for(const [a,b] of [[at(-.04),at(.05)],[at(.05,1.04),at(-.05,1.04)],
    [at(.03,0,.45),at(-.03,0,.45)],[at(3),at(-.1)]])assert(!keilaFCrossed(a,b))
  assert.equal(keilaFTerrainCut(-6590,-816,50),'')
  const cut=keilaFTerrainCut(-6528,-576,192)
  assert.notEqual(cut,'')
  // F is in the negative cosine quadrant. String-prefixing '-' produced
  // the invalid GLSL decrement token '--0.9…' in the first real High run.
  assert(!/--[0-9.]/.test(cut))
  const printed=/float along=dot\(kf,vec2\(([^,]+),([^,]+)\)\)/.exec(cut)
  assert(printed)
  assert(Math.abs(Number(printed[1])-Math.sin(yaw))<1e-8)
  assert(Math.abs(Number(printed[2])+Math.cos(yaw))<1e-8)
  assert.equal(cut.match(/dot\(kf-vec2/g)?.length,6)
})

function exact(fit:boolean){
  const g=new Ground(read('city.json'),read('paths.rc'))
  for(let x=-35;x<=-33;x++)for(let z=-4;z<=-2;z++){
    const key=x+'_'+z,tile=hydrate(read('tiles/'+key+'.rc'))
    if(tile.key!=='-34_-3')assert(!tile.walls?.some(([id])=>id==='bw408848204'))
    g.tiles.set(key,fit?fitKeilaFWallTile(tile):tile)
  }
  return g
}
const arc=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))
type Walker={x:number;y:number;z:number;bearing:number;pitch:number}
const stepGap=(a:Walker,b:Walker)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)

test('only the reviewed F owner changes; existing A/B/G points, paving, rail and island do not',{skip:!root},()=>{
  const stations:Station[]=read('metro.rc').stations, station=stations.find(s=>s.id===KEILANIEMI)!
  assert(keilaFFits(stations,keilaATestedCity));assert(!keilaFFits(stations,undefined))
  assert(!keilaFFits(stations.slice(0,15),keilaATestedCity))
  const selection={hostname:'127.0.0.1',search:'?qa&keilaniemi-f-street'}
  assert.equal(reviewedKeilaFStation(selection,stations,keilaATestedCity),station)
  assert.equal(reviewedKeilaFStation(selection,stations,undefined),undefined)
  assert.equal(reviewedKeilaFStation({...selection,search:''},stations,keilaATestedCity),undefined)
  const old=accessPoints([station]),fit=accessPoints([station],false,false,false,true)
  for(const id of [KEILA_A,KEILA_B,KEILA_G])assert.deepEqual(fit.find(x=>x.entrance===id),old.find(x=>x.entrance===id))
  const r=passage(station,fit.find(x=>x.entrance===KEILA_F)!,0,false,false,true),f=r.keila!
  const a=passage(station,old.find(x=>x.entrance===KEILA_A)!,0).keila!
  assert.deepEqual(f.hall.exits,['A','F']);assert.equal(f.link.stairs.length,3)
  for(const u of [0,.2,.4,.6,.8,1])assert.deepEqual(f.sample(f.length*u),a.sample(a.length*u))
  assert.deepEqual(f.link.street(KEILA_A),a.link.street(KEILA_A))
  const tile=hydrate(read('tiles/-34_-3.rc')),newTile=fitKeilaFWallTile(tile)
  assert.throws(()=>fitKeilaFWallTile({...tile,walls:[]}),/Missing reviewed/)
  assert.equal(tile.h,newTile.h);assert.equal(tile.ground,newTile.ground);assert.equal(tile.props,newTile.props)
  assert.equal(tile.buildings,newTile.buildings)
  const aGround=exact(false),bGround=exact(true)
  for(const d of [-.6,0,.6])for(const s of [-.55,-.2,0,.4,1]){
    const [x,,z]=at(s,d)
    const a=aGround.surface(x,z,ty),b=bGround.surface(x,z,ty)
    assert.equal(a.y,b.y);assert.equal(a.id,b.id);assert.equal(b.blocked,false)
    if(s<0)assert.equal(a.blocked,true)
  }
  for(const d of [-1.53,1.53]){
    const [x,,z]=at(-.42,d)
    assert.equal(bGround.surface(x,z,ty).blocked,true)
  }
})

for(const hz of [15,60])test('F real setts → three stairs → A/F shared bank and old island → same setts, '+hz+' Hz',{skip:!root},async()=>{
  const stations:Station[]=read('metro.rc').stations, station=stations.find(s=>s.id===KEILANIEMI)!
  const points=accessPoints([station],false,false,false,true)
  const lateral=hz===60?.39:0
  const [x,z]=slide([keilaFPavement.x,keilaFPavement.z],yaw,0,lateral)
  const p:Walker={x,z,bearing:keilaFPavement.bearing,y:ty,pitch:.12},witness={scene:{},fallthrough:0}
  const g=exact(true),oldGround=exact(false)
  p.y=g.surface(p.x,p.z,p.y).y
  const game={walker:p,clock:3600,view:'walk',walking:true,pace:2.2,shareWalk(t:number,target:Walker){
    assert.equal(t,journey.clock)
    assert.strictEqual(target,p)
    const floor=g.surface(p.x,p.z,p.y)
    assert(!floor.blocked&&!floor.missing)
    exits++
    return true
  }}
  const journey: {station:Station;person:Walker;clock:number;direction:0;access?:PassageWalk}={station,person:p,clock:3600,direction:0}
  let entered=0,exits=0,end=0,max=0,n=0
  const scenes:unknown[]=[]
  const stage={scene:witness.scene,lens:{bird:false,free:false},camera:{position:{}},ctx:{night:0},city:{ground:g},
    emerge(){witness.fallthrough++},prepareEmergence:async()=>{}}
  type TestClient={surface():void;stepAccess(x:number,z:number,y:number):void;passageAt(point:typeof points[number],inbound:boolean):void}
  const c=Object.assign(Object.create(MetroClient.prototype),{
    app:{stage,game,playing:true,play(){},save(){},hidden:false,settings:{}},
    sign:{hidden:false,disabled:false,textContent:''},points,data:{stations},
    entrances:{update(){}},keilaFArt:{group:{parent:witness.scene},update(){}},nativeKeilaG:false,
    fitKeilaA:false,fitAaltoA:false,fitKeilaG:false,fitKeilaF:true,world:{journey},
    eastRoutes:()=>[],mapLink:()=>undefined,hall:{clear(){},draw(){witness.fallthrough++}},
    begin:(options:{entrance:string},person:Walker)=>{
      assert.equal(options.entrance,KEILA_F);assert.strictEqual(person,p)
      Object.assign(c,{streetSession:true,nativeKeilaF:true})
      c.passageAt(points.find(q=>q.entrance===options.entrance)!,true)
      entered++
      scenes.push(stage.scene)
    },
    end(keep:boolean){assert(keep);end++;scenes.push(stage.scene)}
  }) as unknown as TestClient
  const dt=1/hz,dx=Math.sin(p.bearing)*2.2*dt,dz=-Math.cos(p.bearing)*2.2*dt,old={...p}
  const initial={...p}
  c.surface()
  for(let i=0;i<6*hz&&!entered;i++){
    assert(g.move(p,dx,dz,true))
    oldGround.move(old,dx,dz,true)
    c.surface()
  }
  assert.equal(entered,1);assert(!keilaFCrossed([initial.x,initial.y,initial.z],[old.x,old.y,old.z]))
  assert.equal(keilaFCrossed(at(.4),[old.x,old.y,old.z]),false)
  assert.equal(p.bearing,initial.bearing);assert.equal(p.pitch,initial.pitch)
  const admission={...p}
  const first=journey.access!,r=first.route,f=r.keila!,l=f.link
  let firstStep=undefined as number|undefined
  const move=async(w:PassageWalk,until:()=>boolean,sgn=1,strafe=0)=>{
    for(let i=0;i<150*hz&&!until();i++){
      const before={...p},a=w.inSideCorridor?l.side(w.s):f.sample(w.s)
      const wanted=a.bearing+(strafe?strafe*l.sign*Math.PI/2:sgn<0?Math.PI:0)
      const turn=arc(wanted,p.bearing)/dt
      w.step(p,{forward:1,turn},dt)
      assert(Math.abs(arc(wanted,p.bearing))<1e-8)
      assert.equal(p.pitch,initial.pitch)
      const step=stepGap(p,before)
      if(!n)firstStep=step
      max=Math.max(max,step);assert(max<.24)
      journey.clock+=dt
      c.stepAccess(before.x,before.z,before.y)
      if(i%90===0)await Promise.resolve()
      n++
    }
    assert(until(),JSON.stringify({s:w.s,d:w.offset,via:w.exitEntrance,result:w.reached}))
  }
  await move(first,()=>!first.inSideCorridor)
  assert(Math.abs(p.y+1.1)<.001)
  await move(first,()=>Math.abs(first.offset)<1.8,1,-1)
  await move(first,()=>first.reached==='platform')
  assert.equal(p.y,-20);assert.equal(journey.access,undefined)
  assert(Math.hypot(p.x-f.deck[0],p.z-f.deck[1])<=.080001)
  const facing=f.sample(f.length).bearing+Math.PI
  // A regular reverse walking tick on the real island towards the shared
  // throat; the actual client must select F (not nearest same-landing A).
  p.bearing=facing
  const oldX=p.x,oldZ=p.z
  p.x+=Math.sin(facing)*2.2*dt;p.z-=Math.cos(facing)*2.2*dt
  c.stepAccess(oldX,oldZ,p.y)
  const back=journey.access as PassageWalk|undefined
  assert(back);assert.equal(back.entrance,KEILA_F)
  await move(back,()=>back.s<l.gateS,-1)
  await move(back,()=>back.inSideCorridor,1,1)
  await move(back,()=>back.reached==='street',-1)
  if(!end)c.stepAccess(p.x,p.z,p.y)
  assert.equal(back.exitEntrance,KEILA_F);assert.equal(end,1);assert.equal(exits,1)
  const returnAt={...p}
  for(let i=0;i<Math.round(1.2*hz);i++)assert(g.move(p,-dx,-dz,true))
  assert(stepGap(p,returnAt)>2.6)
  assert.equal(g.surface(p.x,p.z,p.y).kind,'setts')
  assert(scenes.every(s=>s===witness.scene));assert.equal(witness.fallthrough,0)
  assert(n>200)
  console.log(JSON.stringify({station:KEILANIEMI,entrance:KEILA_F,hz,entered,exit:back.exitEntrance,startLateral:lateral,walkFrames:n,maxIndoorStep:max,firstIndoorStep:firstStep,sillHeightDelta:ty-admission.y,
    sharedHallY:-1.10,islandY:-20,returnMeters:stepGap(p,returnAt),fittedSill:ty,rawSill:g.surface(tx,tz,ty).y,cameraPitchUnchanged:true}))
})

test('the local F pilot can turn back on the unqualified A branch, never terminate into an unowned room',{skip:!root},()=>{
  const station:Station=read('metro.rc').stations.find((s:Station)=>s.id===KEILANIEMI)!
  const point=accessPoints([station],false,false,false,true).find(p=>p.entrance===KEILA_F)!
  const route=passage(station,point,0,false,false,true)
  const p:Walker={...route.sample(.32),pitch:.12}
  const walk=new PassageWalk(route,KEILA_F,false,p,undefined,true,KEILA_F)
  // Isolate the last few ordinary locomotion steps on the wrong branch.
  walk.s=.32
  p.bearing+=Math.PI
  for(let i=0;i<150;i++)walk.step(p,{forward:1,turn:0},1/60)
  assert.equal(walk.s,0);assert.equal(walk.reached,undefined)
  p.bearing-=Math.PI
  for(let i=0;i<38;i++)walk.step(p,{forward:1,turn:0},1/60)
  assert(walk.s>.5);assert.equal(walk.reached,undefined);assert.equal(p.pitch,.12)
})

test('detached F has no legacy E/button bypass',{skip:!root},()=>{
  const station:Station=read('metro.rc').stations.find((s:Station)=>s.id===KEILANIEMI)!
  const entry=accessPoints([station],false,false,false,true).find(p=>p.entrance===KEILA_F)!
  const controls=Object.assign(Object.create(MetroClient.prototype),{
    app:{playing:true,game:{walking:true},stage:{scene:{}}},
    pickup:entry,fitKeilaF:true,keilaFArt:{group:{parent:null}},
    begin(){assert.fail('Detached F must not start any room')}
  }) as MetroClient
  assert.equal(controls.action('transfer'),false)
  assert.equal(controls.action('enter-metro'),false)
})

test('the native ordinary stride does not confuse sliding round stock F with crossing the exact notched sill',{skip:!root},()=>{
  for(const fit of [false,true]){
    const ground=exact(fit)
    const start={...keilaFPavement,y:ty,pitch:.12}
    start.y=ground.surface(start.x,start.z,start.y).y
    const velocity={x:0,z:0}
    let crossings=0
    for(let i=0;i<210;i++){
      const before:Point=[start.x,start.y,start.z]
      stepWalker<Walker>(start,velocity,{forward:1},1/120,ground)
      if(keilaFCrossed(before,[start.x,start.y,start.z]))crossings++
    }
    assert.equal(crossings,fit?1:0)
  }
})
