import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { test } from 'node:test'
import { Scene } from 'three'
import { MetroClient } from '../web/metro/client.js'
import { Session } from '../web/core/session.js'
import { Ground, cellKey, hydrate, type Surface } from '../web/core/spatial.js'
import { eastRoutes } from '../web/metro/east-access/routes.js'
import { easternAccessScene } from '../web/metro/east-access/scene.js'
import { EastWalk, fitsEastLeg } from '../web/metro/east-access/walk.js'
import { itisAReviewed } from '../web/metro/itakeskus/a-approach-study.js'
import { itisAExitGate, itisARouteDecision, observedItisADeck, validateItisAOwnership } from '../web/metro/itakeskus/a-dispatch.js'
import { localItisWestSharedPreview } from '../web/metro/itakeskus/a-preview.js'
import { ITAKESKUS, itisLocal, itisWorld, platformY, streetY } from '../web/metro/itakeskus/layout.js'
import { itisStreetRoute } from '../web/metro/itakeskus/street-proof.js'
import { itisWestConnection } from '../web/metro/itakeskus/west-shared.js'

import type { Point } from '../web/metro/stations/frame.js'
import type { StreetThreshold } from '../web/metro/access/street-portal.js'
import type { WalkInput } from '../web/core/stride.js'
import type { WalkPose } from '../web/metro/access/walk-surface.js'
import type { AccessRoute, Deck } from '../web/metro/east-access/geometry.js'

type Atlas=ReturnType<typeof easternAccessScene>
type Quality='high'|'light'
type Contact=NonNullable<ReturnType<Atlas['walker']>>
type Leaf='A'|'B'|'C'|'D'
type TestGround=Pick<Ground,'tiles'|'surface'|'eastAccess'>
type WalkerStep=(p:WalkPose,input:WalkInput,dt:number,dx:number,dz:number,before:Point)=>void
const archive=process.env.METRO_ITIS_A_CITY
const xyz=(p:WalkPose):Point=>[p.x,p.y,p.z]
const sha=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex')
const get=(door:Leaf,deck:Deck)=>eastRoutes().find(r=>r.station===ITAKESKUS&&r.door===door&&r.deck===deck)!
const shift=({point:[x,y,z],outward}:StreetThreshold,along=0,side=0,dy=0):Point=>
  [x+along*Math.sin(outward)+side*Math.cos(outward),y+dy,z-along*Math.cos(outward)+side*Math.sin(outward)]

function fixture(quality:Quality,run:(x:{atlas:Atlas;scene:Scene;contact:Contact;
    mount:(door:Leaf,other?:Contact)=>ReturnType<typeof validateItisAOwnership>})=>void){
  const saved=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({
    getContext:()=>new Proxy({},{get:(_t,k)=>['createLinearGradient','createRadialGradient'].includes(String(k))?
      ()=>({addColorStop(){}}):()=>{}}),
  })}})
  const atlas=easternAccessScene(quality),scene=new Scene()
  scene.add(atlas.group)
  const contact=atlas.walker(ITAKESKUS)!
  const mount=(door:Leaf,other=contact)=>{
    const r=get(door,door==='D'?0:1),portal={station:ITAKESKUS,entrance:r.id,
      group:atlas.itisArtwork,contact:other,threshold:{point:r.street,outward:r.outward,halfWidth:.97}}
    return validateItisAOwnership(itisAReviewed,scene,atlas.itisArtwork,portal,door)
  }
  try{return run({atlas,scene,contact,mount})}
  finally{
    atlas.dispose()
    if(saved)Object.defineProperty(globalThis,'document',saved)
    else Reflect.deleteProperty(globalThis,'document')
  }
}

function groundFor(atlas:Atlas){
  assert.ok(archive,'Set METRO_ITIS_A_CITY to the exact archived city directory')
  const read=(name:string)=>readFileSync(join(archive,name))
  const inventoryBytes=read('../release.json')
  assert.equal(sha(inventoryBytes),itisAReviewed.release)
  const inventory:Record<string,string>=JSON.parse(String(inventoryBytes))
  const decode=(name:string):unknown=>{
    const b=read(name)
    assert.equal(sha(b),inventory[name],name)
    return JSON.parse(String(b[0]===31?gunzipSync(b):b))
  }
  const g=new Ground(decode('city.json'),decode('paths.rc'))
  const needed=new Set<string>()
  for(const door of ['A','B'] as const){
    const approach=itisStreetRoute(door).map(itisWorld)
    for(let i=1;i<approach.length;i++){
      const [a,b]=[approach[i-1],approach[i]],n=Math.ceil(Math.hypot(a[0]-b[0],a[2]-b[2])/3)
      for(let j=0;j<=n;j++)needed.add(cellKey(a[0]+j/n*(b[0]-a[0]),a[2]+j/n*(b[2]-a[2])))
    }
  }
  for(const k of needed)g.tiles.set(k,hydrate(decode('tiles/'+k+'.rc')))
  g.eastAccess=atlas.street
  return g
}
const coordinates=(a:Point,route:AccessRoute)=>Math.hypot(a[0]-route.street[0],a[2]-route.street[2])

test('the shared candidate only arms all explicit loopback flags on the exact archive',()=>{
  const q='?qa&itakeskus-a-same-world&itakeskus-b-same-world&itakeskus-ab-shared-hall',release=itisAReviewed.release
  assert.ok(localItisWestSharedPreview(release,'127.0.0.1',q))
  for(const flag of ['qa','itakeskus-a-same-world','itakeskus-b-same-world','itakeskus-ab-shared-hall']){
    const broken=new URLSearchParams(q)
    broken.delete(flag)
    assert.ok(!localItisWestSharedPreview(release,'127.0.0.1','?'+broken))
  }
  assert.ok(!localItisWestSharedPreview(release,'ratikka.emiliarepo.dev',q))
  assert.ok(!localItisWestSharedPreview('0'.repeat(64),'127.0.0.1',q))
})

test('wrong portal, different original floor owner, wrong party and withdrawn Stage never grant a connection',()=>fixture('light',({atlas,mount,contact})=>{
  const a=mount('A'),b=mount('B'),c=mount('C')
  assert.ok(a&&b&&c&&itisWestConnection(a,b)&&itisWestConnection(b,a))
  assert.equal(itisWestConnection(a,a),undefined)
  assert.equal(itisWestConnection(a,c),undefined)
  assert.equal(itisWestConnection(a,{...b}),undefined)
  assert.equal(itisWestConnection(a,mount('B',{...contact})!),undefined)
  const link=itisWestConnection(a,b)!, r=get('A',1),start=itisWorld([-34.7,streetY,9.0])
  assert.ok(link.fit(r,start,0))
  assert.ok(!link.fit(get('B',1),start,0)&&!link.fit(r,start,1))
  assert.ok(!link.fit(r,itisWorld([-34.7,platformY,9.0]),0))
  assert.ok(!link.fit(r,itisWorld([-39.20,streetY,8.9]),0))
  atlas.group.removeFromParent()
  assert.ok(!link.fit(r,start,0))
}))

for(const quality of ['high','light'] as const)for(const hz of [15,60]){
  test('exact city '+quality+' '+hz+' Hz through both opposed physical west hall leaves without a scene or pose instruction',
    {skip:!archive},()=>fixture(quality,({atlas,contact,mount})=>{
    const g=groundFor(atlas)
    let ticks=0,walkMetres=0,maxStep=0,negatives=0,clientHandoffs=0
    for(const [inDoor,outDoor,deck] of [['A','B',1],['B','A',0]] as const){
      const from=mount(inDoor)!,to=mount(outDoor)!,link=itisWestConnection(from,to)
      const route=get(inDoor,deck),peer=get(outDoor,deck)
      assert.ok(link)
      const sourceGate=itisAExitGate(from.portal.threshold),finishGate=itisAExitGate(to.portal.threshold)
      const sourcePolicy={station:ITAKESKUS,entrance:route.id}
      const yaw=inDoor==='A'?.37:-1.14,pitch=inDoor==='A'?-.13:.19
      const motion=(p:WalkPose,[tx,,tz]:Point,step:WalkerStep,read:()=>boolean)=>{
        for(let i=0;i<hz*42;i++){
          const dx=tx-p.x,dz=tz-p.z,d=Math.hypot(dx,dz),at=xyz(p)
          if(d<.027||read())return
          const k=Math.min(1,d*4)/d
          step(p,{forward:k*(dx*Math.sin(yaw)-dz*Math.cos(yaw)),right:k*(dx*Math.cos(yaw)+dz*Math.sin(yaw))},1/hz,dx,dz,at)
          const frame=Math.hypot(p.x-at[0],p.y-at[1],p.z-at[2])
          maxStep=Math.max(maxStep,frame);walkMetres+=frame;ticks++
          assert.equal(p.bearing,yaw);assert.equal(p.pitch,pitch)
        }
        assert.fail(JSON.stringify({inDoor,outDoor,deck,hz,at:itisLocal(xyz(p)),target:itisLocal([tx,p.y,tz]),hit:contact.debug()}))
      }
      const localPose=([x,y,z]:Point):WalkPose=>({x,y,z,bearing:yaw,pitch})
      // Exact normal Ground/atlas overlap at the admitted A or B doorway.
      const p=localPose(shift(from.portal.threshold,.44,.34))
      const hasSourceFoot=g.surface(p.x,p.z,p.y)
      assert.equal(hasSourceFoot.object,atlas.street)
      p.y=hasSourceFoot.y
      let entered=false
      motion(p,shift(from.portal.threshold,-.24,.34),(p,_input,dt,dx,dz,last)=>{
        const m=Math.max(.001,Math.hypot(dx,dz))
        const scale=Math.min(1,2.2*dt/m)
        assert.ok(g.move(p,dx*scale,dz*scale))
        const owner=itisARouteDecision({mount:from,target:sourcePolicy,motion:[last,xyz(p)]})
        entered='phase' in owner&&owner.phase==='enter'
      },()=>entered)
      assert.ok(entered)
      const entry=xyz(p)
      // Existing original bank, then walk back up with an off-centre
      // detour in the actual upper vestibule and out the opposite leaf.
      const chain=route.legs[0],detours=[itisWorld([-36.03,streetY,8.5]),itisWorld([-32.8,streetY,11.2]),
        itisWorld([-35.35,streetY,12.46])]
      if(inDoor==='B')detours.reverse()
      assert.ok(detours.some(q=>!fitsEastLeg(route,q,0))&&detours.every(q=>link.fit(route,q,0)))
      const inWalk=new EastWalk(route,true,contact,undefined,undefined,sourceGate,link.fit)
      for(const at of [...detours,chain[1],...chain.slice(2)]){
        motion(p,at,(q,input,dt)=>inWalk.step(q,input,dt),()=>!!inWalk.finished)
        if(inWalk.finished)break
      }
      assert.equal(inWalk.finished,'platform')
      assert.equal(observedItisADeck(xyz(p),(n,q)=>atlas.platform(ITAKESKUS,n,q)),deck)
      // Same-coordinate return, no teleport to a portal. Platform
      // authority hands walking back close to the original bank lip.
      const outWalk=new EastWalk(route,false,contact,undefined,undefined,sourceGate,link.fit)
      outWalk.adoptWalkVelocity(inWalk.walkVelocity)
      let exit:string|undefined
      // Exercise actual MetroClient dispatch and actual Session.shareWalk
      // at the exact exit. No browser, traffic update, or screenshot is
      // simulated here. Only rendering/end-of-overlay effects are stubbed.
      const exterior={...localPose(entry)}, clock=303888.11
      const game=Object.assign(Object.create(Session.prototype),{
        clock,mode:'walk',walker:exterior,velocity:{x:0,z:0},
      }) as Session
      const journey={clock,person:p,eastWalk:outWalk,mappedWalk:false,
        get walkVelocity(){return outWalk.walkVelocity}}
      const proof={end:0,play:0,save:0}
      const stage={city:{east:atlas,ground:g},
        emerge(){assert.fail('native cross-door may not spawn a different scene')},
        prepareEmergence(){assert.fail('native cross-door may not prepare a legacy room')}}
      const client=Object.assign(Object.create(MetroClient.prototype),{
        app:{stage,game,
          play(keep:boolean){assert.equal(keep,true);proof.play++},save(){proof.save++}},
        world:{journey},nativeItis:from,itisWestShared:link,streetSession:true,
        end(keep:boolean){assert.equal(keep,true);proof.end++},
      }) as {stepAccess(x:number,z:number,y:number):void}
      for(const at of [...chain.slice(1,-1).reverse(),...detours,shift(to.portal.threshold,-.48,.40),shift(to.portal.threshold,.22,.40)]){
        motion(p,at,(q,input,dt,_dx,_dz,last)=>{
          outWalk.step(q,input,dt)
          exit=link.exit(route,outWalk.leg,last,xyz(q),g,atlas.street)
          client.stepAccess(last[0],last[2],last[1])
        },()=>!!exit||!!outWalk.finished)
        if(exit||outWalk.finished)break
      }
      assert.equal(outWalk.finished,undefined,'peer crossing must not fake the originating route finish')
      assert.equal(exit,peer.id)
      assert.deepEqual(proof,{end:1,play:1,save:1})
      assert.equal(game.walker,exterior)
      assert.equal(game.clock,clock)
      assert.deepEqual(exterior,p)
      assert.deepEqual(game.velocity,outWalk.walkVelocity)
      clientHandoffs++
      assert.ok(coordinates(xyz(p),peer)<.48)
      const exitPose={...p}
      motion(p,shift(to.portal.threshold,1.11,.40),(q,_input,dt,dx,dz)=>{
        const m=Math.max(.001,Math.hypot(dx,dz)),scale=Math.min(1,2.2*dt/m)
        assert.ok(g.move(q,dx*scale,dz*scale))
        assert.equal(g.surface(q.x,q.z,q.y).object,atlas.street)
      },()=>false)
      assert.ok(Math.hypot(p.x-exitPose.x,p.z-exitPose.z)>.84)
      assert.ok(coordinates(xyz(p),peer)>1.07)
      assert.ok(Math.hypot(entry[0]-p.x,entry[2]-p.z)>10)
      const exitProbe=(a:Point,b:Point,ground:TestGround=g,street:Ground['eastAccess']=atlas.street,r=route,leg:0|1=0)=>link.exit(r,leg,a,b,ground,street)
      for(const [lateral,y] of [[.78,0],[-.83,0],[0,-4.595],[0,2.5]]){
        assert.equal(exitProbe(shift(finishGate,-.09,lateral,y),shift(finishGate,.09,lateral,y)),undefined);negatives++
      }
      for(const [side0,side1,atGate] of [[.08,-.08,finishGate],[-.45,.45,finishGate],[-.075,.075,sourceGate]] as const){
        assert.equal(exitProbe(shift(atGate,side0),shift(atGate,side1)),undefined);negatives++
      }
      const [a,raw]=[shift(finishGate,-.07),shift(finishGate,.05)]
      const contactY=contact.floor(a,raw[0],raw[2]);assert.ok(contactY!==undefined&&Number.isFinite(contactY))
      const b:Point=[raw[0],contactY,raw[2]]
      assert.equal(exitProbe(a,b),peer.id)
      for(const [g2,s,r,l] of ([
        [g,undefined,get('C',1),0],[g,atlas.street,get('D',0),0],[g,atlas.street,route,1],
        [{surface:g.surface.bind(g),tiles:new Map(),eastAccess:g.eastAccess},atlas.street,route,0],
        [{surface:(...args:[number,number,number?]):Surface=>({...g.surface(...args),blocked:true}),tiles:g.tiles,eastAccess:g.eastAccess},atlas.street,route,0],
        [{surface:(...args:[number,number,number?]):Surface=>({...g.surface(...args),object:{}}),tiles:g.tiles,eastAccess:g.eastAccess},atlas.street,route,0],
      ] satisfies [TestGround,Ground['eastAccess'],AccessRoute,0|1][])){
        assert.equal(exitProbe(a,b,g2,s,r,l),undefined);negatives++
      }
      const own=localPose(shift(from.portal.threshold,-.31))
      const turn=new EastWalk(route,true,contact,undefined,undefined,sourceGate,link.fit)
      motion(own,shift(from.portal.threshold,.30),(q,input,dt)=>turn.step(q,input,dt),()=>!!turn.finished)
      assert.equal(turn.finished,'street')

      // Opposite doors also serve as a genuine level walk; do not
      // force someone merely crossing the hall to visit a platform.
      const straight=localPose(entry), direct=new EastWalk(route,true,contact,undefined,undefined,sourceGate,link.fit)
      let opposite:string|undefined
      for(const at of [...detours,shift(to.portal.threshold,-.46,-.31),shift(to.portal.threshold,.26,-.31)]){
        motion(straight,at,(q,input,dt,_dx,_dz,last)=>{
          direct.step(q,input,dt)
          assert.ok(Math.abs(q.y-streetY)<.12)
          opposite=link.exit(route,direct.leg,last,xyz(q),g,atlas.street)
        },()=>!!opposite||!!direct.finished)
        if(opposite||direct.finished)break
      }
      assert.equal(direct.finished,undefined)
      assert.equal(opposite,peer.id)
    }
    assert.ok(maxStep<.253&&walkMetres>110&&negatives===26&&clientHandoffs===2)
    console.log(JSON.stringify({quality,hz,ticks,walkMetres,maxStep,negatives,clientHandoffs}))
  }))
}
