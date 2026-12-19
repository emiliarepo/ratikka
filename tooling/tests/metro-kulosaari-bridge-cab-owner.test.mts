import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {webcrypto} from 'node:crypto'
import {test} from 'node:test'
import {Group,PerspectiveCamera,Raycaster,Scene,Vector3} from 'three'
import {releasedMetroFiles,verifyMetroCompanion} from '../web/metro/east-access/release.js'
import {activateReleasedEast,decodeEastAsset} from '../web/metro/east-access/contract.js'
import {openLocalCorridorBase} from '../web/metro/access/signed-local-corridor.js'
import {gradePrototype} from '../web/metro/kulosaari/native-underpass.js'
import {drawMetroInNativeStage} from '../web/metro/access/native-stage-frame.js'
import {createMetrosilta,originalKulosaariBridge} from '../web/metrosilta/index.js'
import {createRedi,originalRediMetro} from '../web/landmarks/redi/index.js'
import {createM300} from '../web/metro/m300/index.js'
import {metroEastCabPractice} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'
import {fitBridges} from '../web/bridges/index.js'
import {cellKey,hydrate,localSurface} from '../web/core/spatial.js'
import {kulosaariBridgeCabStudy} from '../web/metro/access/kulosaari-bridge-cab-owner.js'
import {manualSpanInventory} from '../web/metro/access/manual-span-inventory.js'
import {M300_LENGTH} from '../web/metro/m300/geometry.js'
import {routesFrom} from '../web/core/route.js'
import {Session} from '../web/core/session.js'
import {DutyTable,dutyRoutes} from '../web/core/duties.js'

const sealed=process.env.RATIKKA_MANUAL_BRIDGE_PACKAGE
type Paths=Parameters<typeof routesFrom>[0]&{metrosilta:unknown;bridges:Parameters<typeof fitBridges>[0];
  turns:Parameters<typeof dutyRoutes>[1];routes:Parameters<typeof fitBridges>[1]}
test('exact Kulosaari bridge uses original running rail and each adjoining Stage seam both ways at 15 and 60 Hz',
  {skip:!sealed},async t=>{
    if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto})
    const meta=JSON.parse(readFileSync(join(sealed!,'delivery/local-only.json'),'utf8'))
    const raw=(name:string)=>Uint8Array.from(readFileSync(join(sealed!,name))).buffer
    const load=async(name:string)=>raw('delivery/'+(name==='release.json'?name:'city/'+name))
    const files=await releasedMetroFiles(meta.revision,meta.appSource,load);assert.ok(files)
    const host={hostname:'127.0.0.1',pathname:'/',search:'',hash:''}
    const original=async()=>raw('package/dist/metro/access/local-base-companion.rc')
    const proof=await openLocalCorridorBase(files,original,host)
    await assert.rejects(verifyMetroCompanion(files,await files.checked('metro-world.rc')),/Missing reviewed companion approval/)
    const data=await activateReleasedEast(proof.original),grade=gradePrototype(data)
    data.stations=grade.stations;data.directions=grade.directions
    const read=async(name:string)=>decodeEastAsset(await proof.original.checked(name))
    const paths=await read('paths.rc') as Paths
    const context=new Proxy({}, {get:(_o,k)=>k==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
      k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k==='measureText'?()=>({width:160}):()=>{}})
    const desc=Object.getOwnPropertyDescriptor(globalThis,'document')
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
    const stage=new Scene(),detached=new Scene(),crossings=new Group(),landmarks=new Group(),world=new Group()
    const fixedTraffic=new Group(),fixedTram=new Group(),cabStageSlot=new Group(),camera=new PerspectiveCamera(64,16/9,.045,8000)
    stage.add(world,landmarks,fixedTraffic,fixedTram);world.add(crossings)
    const metrosilta=createMetrosilta(crossings,paths.metrosilta,true,data.directions,true)
    assert.ok(metrosilta)
    const redi=createRedi(true,true,true,true),model=createM300({detail:'far'})
    landmarks.add(redi.group);detached.add(model.group)
    t.after(()=>{
      model.dispose();redi.dispose()
      for(const o of crossings.children)o.userData.dispose?.()
      if(desc)Object.defineProperty(globalThis,'document',desc);else Reflect.deleteProperty(globalThis,'document')
    })
    const args={data,approaches:paths.metrosilta,stage,detached,crossings,landmarks,metrosilta,redi}
    const owner=await kulosaariBridgeCabStudy(proof,args)
    assert.ok(owner);assert.equal(owner.publicationApproved,false);assert.equal(owner.matchedOptics,false)
    assert.equal(await kulosaariBridgeCabStudy({...proof},args),undefined)
    assert.equal(await kulosaariBridgeCabStudy(proof,{...args,stage:detached}),undefined)
    assert.equal(await kulosaariBridgeCabStudy(proof,{...args,metrosilta:{...metrosilta}}),undefined)
    assert.equal(await kulosaariBridgeCabStudy(proof,{...args,redi:{...redi}}),undefined)
    assert.equal(await kulosaariBridgeCabStudy(proof,{...args,approaches:structuredClone(paths.metrosilta)}),undefined)
    const badFile=await releasedMetroFiles(meta.revision,meta.appSource,async k=>{
      if(k!=='tiles/12_-10.rc')return load(k)
      const a=new Uint8Array(await load(k));a[51]^=1;return a.buffer
    });assert.ok(badFile)
    assert.equal(await kulosaariBridgeCabStudy(await openLocalCorridorBase(badFile,original,host),args),undefined)
    const actual=originalKulosaariBridge(metrosilta,data.directions,paths.metrosilta,stage,crossings)
    const rediParts=originalRediMetro(redi,stage,landmarks)
    assert.ok(actual&&rediParts)
    const bridge=actual.bridge[0],cut=actual.cut[0],deck=rediParts.rail
    const geometry=[bridge,cut,deck].map(p=>(p as typeof deck).geometry)
    const parents=crossings.children.slice(),stationChildren=redi.group.children.slice()
    const inventory=manualSpanInventory(data,paths.metrosilta),service=metroEastCabPractice(data)
    const gRef=new Map<string,ReturnType<typeof hydrate>>()
    for(const k of ['10_-10','11_-10','12_-10','13_-10'])gRef.set(k,hydrate(await read('tiles/'+k+'.rc')))
    const sight=new Raycaster(),eye=new Vector3(),down=new Vector3(0,-1,0)
    stage.updateMatrixWorld(true)
    paths.bridges=fitBridges(paths.bridges,paths.routes)
    const routes=dutyRoutes(routesFrom(paths),paths.turns)
    const table=new DutyTable(routes,await read('timetable.rc'),paths.turns)
    const runtimeRows=[]
    for(const d of [0,1] as const){
      const route=service.routes[d],spans=inventory.spans[d].filter(p=>p.rail==='city-kulosaari-bridge')
      const a=spans[0].a,b=spans.at(-1)!.b
      assert.deepEqual([a,b],d===0?[14842.252155952412,15570.97027]:[5844.54628,6572.020267755598])
      const [previous,next]=d===0?[deck,cut]:[cut,deck]
      const hits=(s:number,l:number,o:typeof bridge)=>{
        const p=route.pose(s),x=p.x-p.tz*l,z=p.z+p.tx*l
        sight.near=.001;sight.far=2.14;sight.set(eye.set(x,p.y+2,z),down)
        return sight.intersectObject(o).find(h=>Math.abs(h.point.y-p.y)<.025)
      }
      let groundProbes=0,minGround=Infinity,maxRail=0
      for(let s=a+.1;s<b-.1;s+=1){
        const p=route.pose(s)
        for(const l of [-.762,.762]){
          const rail=hits(s,l,bridge);assert.ok(rail)
          maxRail=Math.max(maxRail,Math.abs(rail.point.y-p.y))
          const {x,z}=rail.point,k=cellKey(x,z),tile=gRef.get(k);assert.ok(tile,'wrong archive tile '+k)
          minGround=Math.min(minGround,rail.point.y-localSurface(tile,x,z).y)
          groundProbes++
        }
      }
      assert.ok(minGround>0,'report an existing terrain obstruction, not a rail ownership failure')
      const steps=[]
      for(const [s,first,second] of [[a,previous,bridge],[b,bridge,next]] as const){
        const transitions=[]
        for(const l of [-.762,.762]){
          let split:number|undefined
          for(let i=-20;i<=20;i++){
            const lhit=hits(s+i*.001,l,first),rhit=hits(s+i*.001,l,second)
            assert.notEqual(!!lhit,!!rhit,'a rail head gap or duplicate at '+d+'/'+s+'/'+l+'/'+i)
            if(rhit&&split===undefined)split=i
            if(split!==undefined)assert.ok(rhit)
          }
          transitions.push(split)
        }
        steps.push(transitions)
      }
      assert.deepEqual(steps,d===0?[[-4,5],[-8,9]]:[[10,-9],[-3,4]])
      for(const hz of [15,60]){
        const line=(d===0)===(hz===15)?'M1':'M2'
        const j=new MetroJourney(service,[]),g=new Session(routes,table),dt=1/hz
        j.start({mode:'drive',direction:d,index:d===0?11:3,line,time:302400})
        const f=j.train!,run=f.run,offset=f.offset
        assert.equal(f.run.trip.line,line)
        const update=()=>{
          model.update(route,f.s,f.doors,route.stops[f.stop??f.next].side)
          const p=model.cab()
          camera.position.set(p.x,p.y,p.z);camera.rotation.set(-.12,Math.atan2(-p.tx,-p.tz),0,'YXZ')
          metrosilta.update(p);redi.update({night:.42},camera)
          return p
        }
        const lease=g.beginMetroSurface(j.clock,update());assert.ok(lease)
        const moving={views:0,beginConsist:0,endConsist:0,mainOnly:0,nearRediOn:0,nearRediOff:0,bridgeDetailOn:0,surfaceFleetOn:0}
        assert.equal(owner.at(j,f),undefined,'station is not within this bridge owner')
        assert.ok(j.toggleDoors())
        for(let i=0;i<hz*210&&f.s<b+48;i++){
          j.advance(dt,{power:1})
          assert.equal(f.run,run);assert.equal(f.offset,offset)
          if(f.speed>0)assert.equal(f.doors,0)
          if(i%(hz/5)!==0)continue
          const p=update();assert.ok(g.stepMetroSurface(lease,j.clock,p))
          if(rediParts.near.some(o=>o.visible))moving.nearRediOn++;else moving.nearRediOff++
          if(g.traffic.some(car=>!car.parked))moving.surfaceFleetOn++
          const q=owner.at(j,f)
          if(f.s<a-.03||f.s>b+.03){assert.equal(q,undefined);continue}
          if(f.s<a||f.s>=b)continue
          assert.ok(q);assert.equal(q.bridge,actual.bridge);assert.equal(q.cut,actual.cut)
          assert.equal(q.nearRedi,rediParts.near);assert.equal(q.farRedi,rediParts.far)
          assert.ok(bridge.visible&&deck.visible&&rediParts.far.visible)
          if(actual.bridge[1].visible)moving.bridgeDetailOn++
          if(f.s<a+M300_LENGTH*.5-.02){assert.deepEqual(q.consistRails,[previous,bridge]);moving.beginConsist++}
          else if(f.s>b-M300_LENGTH*.5+.02){assert.deepEqual(q.consistRails,[bridge,next]);moving.endConsist++}
          else if(f.s>a+M300_LENGTH*.5+.02&&f.s<b-M300_LENGTH*.5-.02){
            assert.deepEqual(q.consistRails,[bridge]);moving.mainOnly++
          }
          const optics={localClippingEnabled:false},originalCamera=camera
          assert.ok(drawMetroInNativeStage(optics,stage,cabStageSlot,[model.group],()=>{
            assert.equal(camera,originalCamera)
            assert.equal(cabStageSlot.parent,stage);assert.equal(model.group.parent,cabStageSlot)
            assert.equal(fixedTraffic.parent,stage);assert.equal(fixedTram.parent,stage)
            assert.deepEqual(crossings.children,parents);assert.deepEqual(redi.group.children,stationChildren)
            assert.equal(g.clock,j.clock);assert.equal(g.walker,null)
            assert.deepEqual(detached.children,[])
            return true
          }))
          assert.deepEqual(detached.children,[model.group]);assert.equal(optics.localClippingEnabled,false)
          moving.views++
        }
        assert.ok(f.s>=b+48,'actual normal controls must cross the whole bridge')
        for(const k of ['views','mainOnly','beginConsist','endConsist','nearRediOn','nearRediOff','bridgeDetailOn','surfaceFleetOn'] as const)
          assert.ok(moving[k]>0,k+' absent '+d+'/'+hz)
        assert.equal(owner.at(j,f),undefined)
        // Deliberately probe each exact seam plus wrong frames and owner
        // mutations. These cases are negative controls, not route evidence.
        const afterDrive=f.s
        for(const [s,before,after] of [[a,previous,bridge],[b,bridge,next]] as const){
          f.s=s
          assert.deepEqual(owner.at(j,f)?.physicalRail,[before,after])
          assert.equal(owner.at(j,{...f}),undefined)
          f.doors=.1;assert.equal(owner.at(j,f),undefined);f.doors=0
          f.next--;assert.equal(owner.at(j,f),undefined);f.next++
          f.offset+=1;assert.equal(owner.at(j,f),undefined);f.offset-=1
          f.run={...run};assert.equal(owner.at(j,f),undefined);f.run=run
          f.path=route;assert.equal(owner.at(j,f),undefined);delete f.path
          f.fitTail=true;assert.equal(owner.at(j,f),undefined);delete f.fitTail
          j.direction=d===0?1:0;assert.equal(owner.at(j,f),undefined);j.direction=d
          const twin=bridge.clone()
          stage.add(twin);assert.equal(owner.at(j,f),undefined)
          detached.add(twin);assert.equal(owner.at(j,f),undefined);twin.removeFromParent()
          const duplicatedDetail=rediParts.near[0].clone()
          stage.add(duplicatedDetail);assert.equal(owner.at(j,f),undefined);duplicatedDetail.removeFromParent()
          const priorRoot=deck.parent
          detached.add(deck);assert.equal(owner.at(j,f),undefined);priorRoot!.add(deck)
          // Restore the original REDI child order after the negative.
          redi.group.children.splice(0,redi.group.children.length,...stationChildren)
        }
        f.s=a-.012;assert.equal(owner.at(j,f),undefined)
        f.s=b+.012;assert.equal(owner.at(j,f),undefined)
        f.s=afterDrive
        assert.deepEqual([bridge,cut,deck].map(p=>(p as typeof deck).geometry),geometry)
        assert.ok(g.releaseMetroSurface(lease))
        runtimeRows.push({direction:d,hz,line,stops:[route.stops[f.next-1].code,route.stops[f.next].code],
          railHeads:groundProbes,minPackedGroundBelowSteelM:minGround,maxRailRiseErrorM:maxRail,seamSwitchMM:steps,
          postBridge:f.s,originalFrames:moving})
      }
    }
    t.diagnostic(JSON.stringify({app:meta.publishCommit,city:meta.revision,runtimeRows,browser:false}))
  })
