import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {webcrypto} from 'node:crypto'
import {test} from 'node:test'
import {Group,PerspectiveCamera,Raycaster,Scene,Vector3,type Object3D} from 'three'
import {releasedMetroFiles,verifyMetroCompanion} from '../web/metro/east-access/release.js'
import {activateReleasedEast,decodeEastAsset} from '../web/metro/east-access/contract.js'
import {openLocalCorridorBase} from '../web/metro/access/signed-local-corridor.js'
import {gradePrototype} from '../web/metro/kulosaari/native-underpass.js'
import {drawMetroInNativeStage} from '../web/metro/access/native-stage-frame.js'
import {createMetrosilta,originalKulosaariBridge,originalWestSornApproach} from '../web/metrosilta/index.js'
import {createRedi,originalRediMetro} from '../web/landmarks/redi/index.js'
import {createKalasatama,originalKalasatamaCabPlatform} from '../web/metro/kalasatama/index.js'
import {createM300} from '../web/metro/m300/index.js'
import {m300DoorFrame,M300_DOORS} from '../web/metro/m300/geometry.js'
import {metroEastCabPractice} from '../web/metro/service.js'
import {MetroJourney} from '../web/metro/journey.js'
import {routesFrom} from '../web/core/route.js'
import {Session} from '../web/core/session.js'
import {DutyTable,dutyRoutes} from '../web/core/duties.js'
import {fitBridges} from '../web/bridges/index.js'
import {westRediCabStudy} from '../web/metro/access/west-redi-cab-owner.js'
import {cellKey,hydrate,localSurface} from '../web/core/spatial.js'
import {M300_LENGTH} from '../web/metro/m300/geometry.js'

const sealed=process.env.RATIKKA_WEST_REDI_PACKAGE
type Paths=Parameters<typeof routesFrom>[0]&{metrosilta:unknown;bridges:Parameters<typeof fitBridges>[0];
  turns:Parameters<typeof dutyRoutes>[1];routes:Parameters<typeof fitBridges>[1]}
test('westbound original REDI owns both landings and the actual H0026 stop without adding a scene, 15 and 60 Hz',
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
    const ctx=new Proxy({}, {get:(_o,k)=>k==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
      k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k==='measureText'?()=>({width:160}):()=>{}})
    const desc=Object.getOwnPropertyDescriptor(globalThis,'document')
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}})
    const stage=new Scene(),detached=new Scene(),landmarks=new Group(),crossings=new Group(),world=new Group()
    const originalTram=new Group(),originalRoad=new Group(),hostGroup=new Group()
    stage.add(world,landmarks,originalTram,originalRoad);world.add(crossings)
    const metrosilta=createMetrosilta(crossings,paths.metrosilta,true,data.directions,true);assert.ok(metrosilta)
    const redi=createRedi(true,true,true,true),kala=createKalasatama('high',true),stock=createM300({detail:'far'})
    landmarks.add(redi.group,kala.group);detached.add(stock.group)
    t.after(()=>{
      stock.dispose();redi.dispose();kala.dispose()
      for(const o of crossings.children)o.userData.dispose?.()
      if(desc)Object.defineProperty(globalThis,'document',desc);else Reflect.deleteProperty(globalThis,'document')
    })
    const args={data,approaches:paths.metrosilta,stage,detached,crossings,landmarks,metrosilta,redi,kala}
    const allowed=await westRediCabStudy(proof,args)
    assert.ok(allowed);assert.equal(allowed.matchedOptics,false);assert.equal(allowed.publicationApproved,false)
    assert.equal(await westRediCabStudy({...proof},args),undefined)
    assert.equal(await westRediCabStudy(proof,{...args,stage:detached}),undefined)
    assert.equal(await westRediCabStudy(proof,{...args,kala:{...kala}}),undefined)
    assert.equal(await westRediCabStudy(proof,{...args,approaches:structuredClone(paths.metrosilta)}),undefined)
    for(const key of ['10_-10','8_-11']){
      const mutated=await releasedMetroFiles(meta.revision,meta.appSource,async k=>{
        if(k!=='tiles/'+key+'.rc')return load(k)
        const a=new Uint8Array(await load(k));a[47]^=1;return a.buffer
      })
      assert.ok(mutated)
      assert.equal(await westRediCabStudy(await openLocalCorridorBase(mutated,original,host),args),undefined)
    }
    const bridge=originalKulosaariBridge(metrosilta,data.directions,paths.metrosilta,stage,crossings)?.bridge[0]
    const sorn=originalWestSornApproach(metrosilta,data.directions,paths.metrosilta,stage,crossings,1)?.[0]
    const deck=originalRediMetro(redi,stage,landmarks),platform=originalKalasatamaCabPlatform(kala,stage,landmarks)
    assert.ok(bridge&&sorn&&deck&&platform)
    assert.equal(originalWestSornApproach(metrosilta,data.directions,paths.metrosilta,stage,crossings,0),undefined)
    const {a,b,berth,entry,exit}=allowed.bounds
    const service=metroEastCabPractice(data),route=service.routes[1]
    const route3=route.stops[3],route4=route.stops[4]
    assert.deepEqual([route3.code,route4.code,route4.side],['H0028','H0026','right'])
    const cast=new Raycaster(),from=new Vector3(),down=new Vector3(0,-1,0)
    const view=new PerspectiveCamera(64,16/9,.045,8000)
    stage.updateMatrixWorld(true)
    const tiles=new Map<string,ReturnType<typeof hydrate>>()
    for(const k of ['10_-10','9_-10','9_-11','8_-11'])tiles.set(k,hydrate(await read('tiles/'+k+'.rc')))
    const hit=(s:number,l:number,root:typeof bridge)=>{
      const p=route.pose(s),x=p.x-p.tz*l,z=p.z+p.tx*l
      cast.near=.001;cast.far=2.14;cast.set(from.set(x,p.y+2,z),down)
      return cast.intersectObject(root).find(o=>Math.abs(o.point.y-p.y)<.025)
    }
    let maxRail=0,minGround=Infinity,headSamples=0
    for(let s=a+.05;s<b-.05;s+=.25)for(const l of [-.762,.762]){
      const h=hit(s,l,deck.rail);assert.ok(h)
      const {x,y,z}=h.point,tile=tiles.get(cellKey(x,z));assert.ok(tile)
      maxRail=Math.max(maxRail,Math.abs(y-route.pose(s).y))
      minGround=Math.min(minGround,y-localSurface(tile,x,z).y)
      headSamples++
    }
    assert.equal(headSamples,2280);assert.ok(maxRail<.001&&minGround>2.65)
    const gaps=[]
    const seams=[]
    for(const [s,first,next,slip] of [[a,bridge,deck.rail,entry],[b,deck.rail,sorn,exit]] as const){
      const changes=[]
      for(const l of [-.762,.762]){
        let starts:number|undefined
        for(let m=-20;m<=20;m++){
          const u=s+m*.001,before=hit(u,l,first),after=hit(u,l,next)
          if(!before&&!after)gaps.push({s,l,mm:m})
          assert.ok(!(before&&after))
          if(after&&starts===undefined)starts=m
          if(Math.abs(m*.001)>slip)assert.ok(m<0?before:after)
        }
        changes.push(starts)
      }
      seams.push(changes)
    }
    assert.deepEqual(seams,[[-3,4],[-4,6]])
    assert.deepEqual(gaps,[{s:b,l:.762,mm:5}],'record the actual millimetre seam, not a continuity claim')
    let physicalDoors=0
    for(const ds of [-.60,0,.60])for(let i=0;i<M300_DOORS.length;i++){
      const f=m300DoorFrame(route,berth+ds,i,'right',1);assert.ok(f)
      cast.near=.015;cast.far=.87;cast.set(f.sill.clone().add(new Vector3(0,.54,0)),f.out)
      assert.equal(cast.intersectObjects([redi.group,kala.group],true).length,0)
      const y=route.stations[4].platform[0][1],foot=f.sill.clone().addScaledVector(f.out,.85)
      cast.near=0;cast.far=2;cast.set(foot.setY(y+1),down)
      assert.ok(cast.intersectObject(kala.group,true).some(o=>Math.abs(o.point.y-y)<.10))
      physicalDoors++
    }
    // This older upward ray really reaches a light, but it is below the
    // in-game rolling-rail envelope; it is not permission to remove art.
    cast.near=0;cast.far=6.579
    cast.set(redi.group.localToWorld(new Vector3(-4.4,3.8,-20)),new Vector3(0,1,0))
    const lamp=cast.intersectObject(redi.group,true).find(h=>h.object.name==='Valonauhat')?.point.y
    assert.ok(lamp!==undefined&&Math.abs(lamp-10.375)<.001&&route.pose(berth).y-lamp>1.80)
    paths.bridges=fitBridges(paths.bridges,paths.routes)
    const routes=dutyRoutes(routesFrom(paths),paths.turns)
    const table=new DutyTable(routes,await read('timetable.rc'),paths.turns)
    const results=[]
    for(const hz of [15,60]){
      const line=hz===15?'M1':'M2',j=new MetroJourney(service,[]),g=new Session(routes,table),dt=1/hz
      j.start({mode:'drive',direction:1,index:3,line,time:302400})
      const f=j.train!,run=f.run,offset=f.offset
      assert.equal(f.run.trip.line,line)
      const update=()=>{
        stock.update(route,f.s,f.doors,route.stops[f.stop??f.next].side)
        const eye=stock.cab()
        view.position.set(eye.x,eye.y,eye.z);view.rotation.set(-.12,Math.atan2(-eye.tx,-eye.tz),0,'YXZ')
        metrosilta.update(eye);redi.update({night:.48},view)
        return eye
      }
      const lease=g.beginMetroSurface(j.clock,update());assert.ok(lease)
      assert.equal(allowed.at(j,f),undefined)
      assert.ok(j.toggleDoors())
      let arrival:number|undefined,doorFrames=0,justArrivedAt=0,closedAgain=false,farFrames=0,nearFrames=0,frames=0,
        entering=0,departing=0,movingDoorNegative=false,offBerthDoorNegative=false,fleetFrames=0
      const inc=()=>{
        const p=update();assert.ok(g.stepMetroSurface(lease,j.clock,p))
        if(deck.near.some(o=>o.visible))nearFrames++;else farFrames++
        const active=allowed.at(j,f)
        if(f.s<a-.012||f.s>b+.012){assert.equal(active,undefined);return}
        if(f.s<a||f.s>=b)return
        assert.ok(active,'original scope refused real s/stop/next '+[f.s,f.stop,f.next,f.doors,j.station.id])
        assert.equal(active.near,deck.near);assert.equal(active.far,deck.far);assert.equal(active.platform,platform.parts)
        if(f.s<=a+M300_LENGTH*.5-.02){
          assert.deepEqual(active.consistRails,[bridge,deck.rail]);entering++
        }
        if(f.s>=b-M300_LENGTH*.5+.02){
          assert.deepEqual(active.consistRails,[deck.rail,sorn]);departing++
        }
        const originalView=view,optics={localClippingEnabled:false}
        assert.ok(drawMetroInNativeStage(optics,stage,hostGroup,[stock.group],()=>{
          assert.equal(view,originalView);assert.equal(hostGroup.parent,stage)
          assert.equal(stock.group.parent,hostGroup);assert.deepEqual(detached.children,[])
          assert.equal(originalRoad.parent,stage);assert.equal(originalTram.parent,stage)
          assert.equal(deck.rail.parent,redi.group);assert.equal(platform.root.parent,landmarks)
          assert.equal(bridge.parent,crossings);assert.equal(sorn.parent,crossings)
          assert.equal(j.clock,g.clock);assert.equal(g.walker,null)
          return true
        }))
        assert.deepEqual(detached.children,[stock.group]);assert.equal(optics.localClippingEnabled,false)
        if(g.traffic.some(t=>!t.parked))fleetFrames++
        if(f.doors>.94){
          assert.equal(active.berthSide,'right');assert.equal(f.stop,4);assert.equal(f.speed,0)
          doorFrames++
        }
        frames++
      }
      for(let i=0;i<hz*240&&f.s<b+48;i++){
        if(arrival===undefined&&f.stop===4){
          arrival=f.s;justArrivedAt=j.clock
          assert.ok(Math.abs(arrival-berth)<=.60);assert.equal(f.speed,0)
          assert.ok(j.toggleDoors())
        }
        if(arrival!==undefined&&j.clock-justArrivedAt>2.8&&!closedAgain){
          assert.equal(f.doors,1);assert.ok(j.toggleDoors());closedAgain=true
        }
        const distance=berth-f.s,speed=f.speed,next=Math.min(route.limit(f.s),speed+1.12*dt)
        const now=speed*speed/2.5,later=(speed+next)*dt/2+next*next/2.5
        const brake=arrival===undefined&&(distance<280&&speed>11||distance<=(now+later)/2+.50)
        j.advance(dt,brake?{brake:1}:{power:1})
        assert.equal(f.run,run);assert.equal(f.offset,offset)
        if(f.s>=a+20&&f.s<berth-40&&f.speed>1&&!movingDoorNegative){
          assert.equal(j.toggleDoors(),false);movingDoorNegative=true
        }
        if(f.speed>0)assert.equal(f.doors,0)
        if(i%(hz/5)===0)inc()
      }
      assert.ok(arrival!==undefined&&closedAgain&&doorFrames>=3&&movingDoorNegative&&frames>35&&fleetFrames>35&&nearFrames&&farFrames&&entering&&departing)
      assert.ok(f.s>=b+48);assert.equal(allowed.at(j,f),undefined)
      // Checked negatives near genuine endpoints without measuring them as
      // real driven frames. The source must not confer terminal authority.
      const ending={s:f.s,doors:f.doors,next:f.next,speed:f.speed,stop:f.stop}
      const joins:readonly (readonly [number,Object3D,Object3D])[]=[[a,bridge,deck.rail],[b,deck.rail,sorn]]
      for(const [s,before,after] of joins){
        Object.assign(f,{s,speed:0,doors:0,stop:undefined,next:s===a?4:5})
        assert.deepEqual(allowed.at(j,f)?.physicalRail,[before,after])
        assert.equal(j.toggleDoors(),false);offBerthDoorNegative=true
        assert.equal(allowed.at(j,{...f}),undefined)
        f.stop=route.stops.length-1;f.doors=1;assert.equal(allowed.at(j,f),undefined);delete f.stop;f.doors=0
        j.direction=0;assert.equal(allowed.at(j,f),undefined);j.direction=1
        f.path=route;assert.equal(allowed.at(j,f),undefined);delete f.path
        const twin=deck.rail.clone()
        stage.add(twin);assert.equal(allowed.at(j,f),undefined)
        detached.add(twin);assert.equal(allowed.at(j,f),undefined);twin.removeFromParent()
        detached.add(platform.root);assert.equal(allowed.at(j,f),undefined);landmarks.add(platform.root)
      }
      assert.ok(offBerthDoorNegative);Object.assign(f,ending)
      assert.ok(g.releaseMetroSurface(lease))
      results.push({hz,line,arrival,doors:doorFrames,fleetFrames,frames,nearFrames,farFrames,entering,departing,
        lastS:f.s,actualPlatform:'H0026 right',movingDoorNegative,offBerthDoorNegative})
    }
    t.diagnostic(JSON.stringify({app:meta.publishCommit,city:meta.revision,headSamples,maxRail,minGround,seams,gaps,physicalDoors,lamp,results,browser:false}))
  })
