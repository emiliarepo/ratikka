import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {webcrypto} from 'node:crypto'
import {test} from 'node:test'
import {Group,PerspectiveCamera,Raycaster,Scene,Vector3} from 'three'
import {releasedMetroFiles} from '../web/metro/east-access/release.js'
import {activateReleasedEast,decodeEastAsset} from '../web/metro/east-access/contract.js'
import {openLocalCorridorBase} from '../web/metro/access/signed-local-corridor.js'
import {gradePrototype} from '../web/metro/kulosaari/native-underpass.js'
import {westCutBounds,westKulosaariOwnerStudy} from '../web/metro/access/west-kulosaari-rail-owner.js'
import {createMetrosilta} from '../web/metrosilta/index.js'
import {findManualPassengerOwner,manualSpanInventory} from '../web/metro/access/manual-span-inventory.js'
import {drawMetroInNativeStage} from '../web/metro/access/native-stage-frame.js'
import {createM300} from '../web/metro/m300/index.js'
import {MetroJourney} from '../web/metro/journey.js'
import {metroEastCabPractice} from '../web/metro/service.js'
import {hydrate,localSurface} from '../web/core/spatial.js'
import {routesFrom} from '../web/core/route.js'
import {Session} from '../web/core/session.js'
import {DutyTable,dutyRoutes} from '../web/core/duties.js'
import {fitBridges} from '../web/bridges/index.js'

const pack=process.env.RATIKKA_SIGNED_MANUAL_PACKAGE
const fixture='d91720630f03cd159ab4585d88644915d3318ef5'
type Paths=Parameters<typeof routesFrom>[0]&{metrosilta:unknown;bridges:Parameters<typeof fitBridges>[0];turns:Parameters<typeof dutyRoutes>[1];routes:Parameters<typeof fitBridges>[1]}
test('westbound Kulosaari exact original rail objects, ordinary controls at 15/60 Hz, independent cab-view terrain hold',
  {skip:!pack},async t=>{
    if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto})
    const metadata=JSON.parse(readFileSync(join(pack!,'delivery/local-only.json'),'utf8'))
    assert.equal(metadata.publishCommit,fixture)
    assert.equal(metadata.revision,'9d188efcf0ef4097342d533c2d59263f91b7885709953095b64fa2943f7fbba6')
    const raw=(name:string)=>Uint8Array.from(readFileSync(join(pack!,name))).buffer
    const load=async(name:string)=>raw('delivery/'+(name==='release.json'?name:'city/'+name))
    const original=async()=>raw('package/dist/metro/access/local-base-companion.rc')
    const host={hostname:'127.0.0.1',pathname:'/',search:'',hash:''}
    const files=await releasedMetroFiles(metadata.revision,metadata.appSource,load)
    assert.ok(files)
    const proof=await openLocalCorridorBase(files,original,host)
    const metro=await activateReleasedEast(proof.original),fit=gradePrototype(metro)
    metro.stations=fit.stations;metro.directions=fit.directions
    const read=async(name:string)=>decodeEastAsset(await proof.original.checked(name))
    const paths=await read('paths.rc') as Paths
    const scene=new Scene(),outer=new Scene(),root=new Group(),camera=new PerspectiveCamera(64,16/9,.045,8000)
    scene.add(root)
    const line=createMetrosilta(root,paths.metrosilta,true,metro.directions,true)
    assert.ok(line)
    const args={data:metro,approaches:paths.metrosilta,scene,root,metrosilta:line}
    const owner=await westKulosaariOwnerStudy(proof,args)
    assert.ok(owner)
    assert.equal(owner.renderQualified,false)
    assert.equal(owner.publicationApproved,false)
    const inv=manualSpanInventory(metro,paths.metrosilta),[first,last]=westCutBounds
    const active=findManualPassengerOwner(inv,1,first+.1)!
    const parts=owner.originals(active,first+.1)!
    assert.equal(parts.length,3)
    assert.equal(owner.originals({...active,dir:0},first+.1),undefined)
    assert.equal(owner.originals({...active,key:active.key+'-wrong'},first+.1),undefined)
    assert.equal(owner.originals({...active,b:active.b+.01},first+.1),undefined)
    assert.equal(owner.originals({...active,environment:'mixed-portal'},first+.1),undefined)
    assert.equal(owner.originals(active,NaN),undefined)
    assert.equal(owner.originals(active,first-.1),undefined)
    assert.equal(owner.originals(active,last),undefined)
    assert.equal(await westKulosaariOwnerStudy({...proof},args),undefined)
    assert.equal(await westKulosaariOwnerStudy(proof,{...args,metrosilta:{...line}}),undefined)
    assert.equal(await westKulosaariOwnerStudy(proof,{...args,scene:outer}),undefined)
    assert.equal(await westKulosaariOwnerStudy(proof,{...args,approaches:structuredClone(paths.metrosilta)}),undefined)
    const badFiles=await releasedMetroFiles(metadata.revision,metadata.appSource,async k=>{
      if(k!=='tiles/18_-12.rc')return load(k)
      const b=new Uint8Array(await load(k));b[64]^=1;return b.buffer
    })
    assert.ok(badFiles)
    const badProof=await openLocalCorridorBase(badFiles,original,host)
    assert.ok(badProof.accepted,'companion is still signed; the later tile check must independently refuse')
    assert.equal(await westKulosaariOwnerStudy(badProof,args),undefined)
    outer.add(parts[0]);assert.equal(owner.originals(active,first+.1),undefined);root.add(parts[0])
    const twin=parts[0].clone()
    scene.add(twin);assert.equal(owner.originals(active,first+.1),undefined);twin.removeFromParent()
    const context=new Proxy({}, {get:(_o,k)=>k==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
      k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k==='measureText'?()=>({width:160}):()=>{}})
    const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
    t.after(()=>{if(prior)Object.defineProperty(globalThis,'document',prior);else Reflect.deleteProperty(globalThis,'document')})
    const service=metroEastCabPractice(metro),model=createM300({detail:'far'})
    t.after(()=>{model.dispose();for(const p of root.children)p.userData.dispose?.()})
    outer.add(model.group)
    paths.bridges=fitBridges(paths.bridges,paths.routes)
    const routes=dutyRoutes(routesFrom(paths),paths.turns)
    const table=new DutyTable(routes,await read('timetable.rc'),paths.turns)
    const west=service.routes[1],from=west.stops.findIndex(s=>s.station==='1000109'),
      berth=west.stops.findIndex(s=>s.station==='1000108')
    assert.equal(berth,from+1)
    assert.equal(west.stops[berth].code,'H0028')
    const tile=hydrate(await read('tiles/18_-12.rc'))
    const x=3480.8554037930976,z=-2121.866624696812
    const terrain=localSurface(tile,x,z)
    const ray=new Raycaster(new Vector3(x,16,z),new Vector3(0,-1,0))
    scene.updateMatrixWorld(true)
    const steel=ray.intersectObject(parts[0]).find(hit=>Math.abs(hit.point.y-12.155)<.025)
    assert.ok(steel)
    assert.ok(Math.abs(terrain.y-steel.point.y-.39811)<.001)
    assert.equal(line.terrainCut?.(tile.x,tile.z,192),'','historical bridge-mouth cut does not clear the active Kulo view')
    const out=[]
    for(const hz of [15,60]){
      const j=new MetroJourney(service,[]),g=new Session(routes,table),dt=1/hz
      j.start({mode:'drive',direction:1,line:'M1',index:from,time:302400})
      const train=j.train!,run=train.run
      assert.equal(train.s,west.stops[from].s)
      assert.ok(j.toggleDoors())
      model.update(west,train.s,train.doors,'left')
      const lease=g.beginMetroSurface(j.clock,model.cab())
      assert.ok(lease)
      const pocket=g.train,titleClock=g.clock,stageActors=new Group(),host=new Group()
      scene.add(stageActors)
      let departKulo=false,metBerth=false,openSeconds=0,draws=0,travelling=0,visibilityHold=0,lastS=train.s,peak=0
      const scopes=new Set<string>()
      for(let k=0;k<Math.ceil(330*hz)&&train.s<last+2;k++){
        if(train.stop===berth&&!metBerth){
          assert.ok(Math.abs(train.s-west.stops[berth].s)<2.1)
          assert.equal(train.speed,0);assert.equal(train.doors,0)
          assert.ok(j.toggleDoors());metBerth=true
        }
        const distance=west.stops[berth].s-train.s,vel=train.speed
        const next=Math.min(west.limit(train.s),vel+1.12*dt)
        const now=vel*vel/(2*1.25),later=(vel+next)*dt/2+next*next/(2*1.25)
        if(metBerth&&!departKulo){
          j.advance(dt,{})
          if(train.doors>=.999){openSeconds+=dt;if(openSeconds>=2){assert.ok(j.toggleDoors());departKulo=true}}
        }else{
          const braking=!metBerth&&(distance<290&&vel>11||distance<=(now+later)/2+.75)
          j.advance(dt,braking?{brake:1}:{power:1})
        }
        assert.equal(train.run,run)
        assert.equal(train.path,undefined)
        assert.ok(train.s>=lastS-1e-6&&train.speed<=west.limit(train.s)+.15)
        if(train.speed>.01)assert.equal(train.doors,0)
        lastS=train.s;peak=Math.max(peak,train.speed)
        // Simulate all true cab input ticks; record the native consumer at
        // natural 0.2 s checkpoints without needing a browser or renderer.
        if(k%(hz/5)!==0)continue
        model.update(west,train.s,train.doors,'left')
        const eye=model.cab()
        assert.ok(g.stepMetroSurface(lease,j.clock,eye))
        line.update(eye)
        if(train.s<first||train.s>=last)continue
        const identity=findManualPassengerOwner(inv,1,train.s)!
        assert.equal(owner.originals(identity,train.s),parts)
        assert.equal(parts[0].visible,true)
        assert.equal(parts[1].visible,true)
        scopes.add(identity.environment)
        const display={localClippingEnabled:false}
        camera.position.set(eye.x,eye.y,eye.z)
        camera.rotation.set(-.12,Math.atan2(-eye.tx,-eye.tz),0,'YXZ')
        const actualView=camera
        assert.ok(drawMetroInNativeStage(display,scene,host,[model.group],()=>{
          assert.equal(actualView,camera)
          assert.equal(model.group.parent?.parent,scene)
          assert.ok(parts.every(p=>p.parent===root))
          assert.equal(stageActors.parent,scene)
          assert.equal(g.clock,j.clock)
          assert.equal(g.walker,null);assert.equal(g.train,pocket)
          return true
        }))
        assert.equal(model.group.parent,outer)
        assert.equal(display.localClippingEnabled,false)
        draws++
        if(train.speed>.01)travelling++
        const ahead=(x-eye.x)*eye.tx+(z-eye.z)*eye.tz
        const sideways=(x-eye.x)*eye.tz-(z-eye.z)*eye.tx
        if(train.s>4885&&train.s<4930&&ahead>8&&Math.abs(sideways)<ahead*.85){
          for(const near of [.75,.86,.93,.97,.99]){
            const sx=eye.x+(x-eye.x)*near,sz=eye.z+(z-eye.z)*near
            if(sx<tile.x||sx>=tile.x+192||sz<tile.z||sz>=tile.z+192)continue
            const y=eye.y+(steel.point.y-eye.y)*near
            if(localSurface(tile,sx,sz).y>y+.025){visibilityHold++;break}
          }
        }
      }
      assert.ok(g.clock>titleClock&&g.releaseMetroSurface(lease))
      stageActors.removeFromParent()
      assert.ok(metBerth&&departKulo&&train.s>=last&&travelling>100&&peak>12&&visibilityHold>0)
      assert.deepEqual([...scopes],['shared-city-at-grade','mixed-portal'])
      out.push({hz,draws,travelling,visibilityHold,actualStop:west.stops[berth].code,throughTo:train.s,maxKmh:peak*3.6})
    }
    t.diagnostic(JSON.stringify({stamps:{app:metadata.publishCommit,city:metadata.revision},terrainAboveSteel:terrain.y-steel.point.y,
      location:[x,z],originalOwners:parts.map(p=>p.name),cpu:out,renderQualified:false}))
  })
