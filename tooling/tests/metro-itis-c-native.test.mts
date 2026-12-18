import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {Scene} from 'three'
import {cellKey,Ground,hydrate} from '../web/core/spatial.js'
import {nativeEastPilotSlot} from '../web/metro/east-access/pilot-slot.js'
import {eastRoutes} from '../web/metro/east-access/routes.js'
import {easternAccessScene} from '../web/metro/east-access/scene.js'
import {EastWalk,fitsEastLeg} from '../web/metro/east-access/walk.js'
import {itisAReviewed} from '../web/metro/itakeskus/a-approach-study.js'
import {fitsItisCLeg,itisAExitGate,itisARouteDecision,observedItisADeck,validateItisAOwnership} from '../web/metro/itakeskus/a-dispatch.js'
import {isItisCRoute,itisCSlot,localItisAPreview,localItisBPreview,localItisCPreview} from '../web/metro/itakeskus/a-preview.js'
import {doors,ITAKESKUS,itisLocal,itisWorld,streetY} from '../web/metro/itakeskus/layout.js'
import {itisStreetRoute,streetTie} from '../web/metro/itakeskus/street-proof.js'
import type {Point} from '../web/metro/stations/frame.js'

const city=process.env.METRO_ITIS_A_CITY
const routes=eastRoutes().filter(row=>row.station===ITAKESKUS)
const c=routes.find(row=>row.door==='C')!
const other=routes.find(row=>row.door==='D')!
const threshold={point:c.street,outward:c.outward,halfWidth:.97}
const target={station:ITAKESKUS,entrance:c.id}
const [u,v]=[Math.sin(c.outward),Math.cos(c.outward)]
const mouth=(s:number,d=0,h=0):Point=>[c.street[0]+s*u+d*v,c.street[1]+h,c.street[2]-s*v+d*u]
function withCity(quality:'light'|'high',verify:(atlas:ReturnType<typeof easternAccessScene>,scene:Scene)=>void){
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({
    getContext:()=>new Proxy({}, {get:(_t,k)=>k==='createLinearGradient'||k==='createRadialGradient'?
      ()=>({addColorStop(){}}):()=>{}})
  })}})
  const atlas=easternAccessScene(quality),scene=new Scene()
  try {scene.add(atlas.group);verify(atlas,scene)}
  finally {
    atlas.dispose()
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  }
}
test('C route is its own westbound bank, exact local owner and isolated save slot',()=>{
  assert.ok(isItisCRoute(c))
  assert.equal(c.id,doors.C.id)
  assert.equal(c.deck,1)
  assert.ok(!isItisCRoute({...c,deck:0})&&!isItisCRoute({...c,lift:true})&&!isItisCRoute(other))
  const flags='?qa&itakeskus-c-same-world',rev=itisAReviewed.release
  assert.ok(localItisCPreview(rev,'127.0.0.1',flags))
  assert.ok(!localItisCPreview(rev,'ratikka.emiliarepo.dev',flags)&&!localItisCPreview(undefined,'127.0.0.1',flags))
  assert.ok(!localItisAPreview(rev,'127.0.0.1',flags)&&!localItisBPreview(rev,'127.0.0.1',flags))
  assert.equal(nativeEastPilotSlot({itisAPilot:false,itisBPilot:false,itisCPilot:true,siiliAPilot:false}),itisCSlot)
  assert.notEqual(nativeEastPilotSlot({itisAPilot:false,itisBPilot:true,itisCPilot:true,siiliAPilot:false}),itisCSlot)
})
for(const quality of ['light','high'] as const){
  test('real C finite westbound mouth admits only the original contact and clears its actual jambs, '+quality,()=>withCity(quality,(atlas,scene)=>{
    const contact=atlas.walker(ITAKESKUS,c)!
    const portal={...target,group:atlas.itisArtwork,contact,threshold}
    const owned=validateItisAOwnership(itisAReviewed,scene,atlas.itisArtwork,portal,'C')
    assert.ok(owned)
    assert.equal(validateItisAOwnership(itisAReviewed,scene,atlas.itisArtwork,portal,'B'),undefined)
    assert.equal(validateItisAOwnership(itisAReviewed,scene,atlas.itisArtwork.clone(),portal,'C'),undefined)
    for(const d of [-.63,-.53,0,.53,.63]){
      const from=mouth(.13,d),to=mouth(-.13,d)
      assert.deepEqual(itisARouteDecision({mount:owned,target,motion:[from,to]}),{kind:'normal-itis-c',phase:'enter',mount:owned},String(d))
      assert.deepEqual(itisARouteDecision({active:{kind:'normal-itis-c',mount:owned},target,motion:[to,from]}),
        {kind:'normal-itis-c',phase:'exit',mount:owned})
      assert.ok(fitsItisCLeg(c,to,0),String(d))
    }
    for(const [d,y] of [[-.71,0],[.71,0],[-2.4,0],[2.4,0],[0,-5.7],[0,3.1]]){
      const from=mouth(.13,d,y),to=mouth(-.13,d,y)
      assert.equal(itisARouteDecision({mount:owned,target,motion:[from,to]}).kind,'untouched',JSON.stringify([d,y]))
    }
    assert.equal(itisARouteDecision({mount:owned,target:{station:ITAKESKUS,entrance:other.id},motion:[mouth(.12),mouth(-.12)]}).kind,'untouched')
    atlas.itisArtwork.visible=false
    assert.equal(itisARouteDecision({mount:owned,target,motion:[mouth(.12),mouth(-.12)]}).kind,'untouched')
  }))
  for(const hz of [15,60] as const) test('C round trip through the open hall and only the real western boarding strip, '+quality+' '+hz+'Hz',()=>withCity(quality,(atlas)=>{
    const spur=[itisWorld([101,streetY,-1.40]),itisWorld([96,streetY,4.12]),itisWorld([92.5,streetY,2.73])]
    const shape=atlas.walker(ITAKESKUS,c)!
    assert.ok(spur.every(p=>!fitsEastLeg(c,p,0)&&fitsItisCLeg(c,p,0)&&shape.floor(p,p[0],p[2])!==undefined))
    assert.ok(!fitsItisCLeg(c,itisWorld([98,streetY,-2.9]),0))
    const detour=[c.legs[0][0],...spur,...c.legs[0].slice(1)]
    const yaw=-.87,pitch=.13
    function walk(inbound:boolean){
      const [x,y,z]=inbound?c.outside:c.landing
      const p={x,y,z,bearing:yaw,pitch}
      const w=new EastWalk(c,inbound,shape,undefined,undefined,itisAExitGate(threshold),fitsItisCLeg)
      for(const [tx,,tz] of inbound?detour:[...detour.toReversed().slice(1),c.outside]){
        for(let i=0;i<hz*35&&!w.finished;i++){
          const dx=tx-p.x,dz=tz-p.z,d=Math.hypot(dx,dz)
          if(d<.031)break
          assert.ok(i+1<hz*35,JSON.stringify({inbound,p:itisLocal([p.x,p.y,p.z]),target:itisLocal([tx,p.y,tz]),hit:shape.debug()}))
          const k=Math.min(1,d*4)/d
          w.step(p,{forward:k*(dx*Math.sin(yaw)-dz*Math.cos(yaw)),right:k*(dx*Math.cos(yaw)+dz*Math.sin(yaw))},1/hz)
        }
        if(w.finished)break
      }
      assert.equal(p.bearing,yaw); assert.equal(p.pitch,pitch)
      assert.equal(w.finished,inbound?'platform':'street')
      return [p.x,p.y,p.z] as Point
    }
    const foot=walk(true)
    assert.equal(observedItisADeck(foot,(dir,p)=>atlas.platform(ITAKESKUS,dir,p)),1)
    const street=walk(false)
    assert.ok(Math.hypot(street[0]-c.street[0],street[2]-c.street[2])<.20)
    assert.equal(atlas.street.surface(...[street[0],street[2],street[1]] as const)?.source,'east-access')
  }))
}
test('the exact archived city carries the public Tallinnanaukio approach to C and back at 15/60 Hz',{skip:!city},()=>withCity('light',atlas=>{
  assert.ok(city)
  const read=(name:string)=>readFileSync(join(city,name))
  const sha=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
  const manifest=read('../release.json')
  assert.equal(sha(manifest),itisAReviewed.release)
  const inventory=JSON.parse(String(manifest)) as Record<string,string>
  const decode=(name:string)=>{
    const bytes=read(name)
    assert.equal(sha(bytes),inventory[name],name)
    return JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString())
  }
  const g=new Ground(decode('city.json'),decode('paths.rc')),chain=itisStreetRoute('C').map(itisWorld)
  const allCells=new Set<string>()
  for(let i=1;i<chain.length;i++){
    const [A,B]=[chain[i-1],chain[i]],n=Math.ceil(Math.hypot(B[0]-A[0],B[2]-A[2])/4)
    for(let j=0;j<=n;j++)allCells.add(cellKey(A[0]+(B[0]-A[0])*j/n,A[2]+(B[2]-A[2])*j/n))
  }
  for(const id of allCells)g.tiles.set(id,hydrate(decode('tiles/'+id+'.rc')))
  const pin=itisWorld([streetTie.at[0],streetTie.packedY,streetTie.at[1]])
  const native=g.surface(pin[0],pin[2])
  assert.ok(!native.blocked&&!native.missing&&Math.abs(native.y-pin[1])<.06)
  g.eastAccess=atlas.street
  let steps=0
  for(const hz of [15,60]){
    const p={x:native.x,y:native.y,z:native.z}
    for(const points of [chain,chain.toReversed()])for(let j=1;j<points.length;j++){
      const [A,B]=[points[j-1],points[j]],n=Math.ceil(Math.hypot(B[0]-A[0],B[2]-A[2])*hz/2.2)
      for(let i=1;i<=n;i++){
        const x=A[0]+(B[0]-A[0])*i/n,z=A[2]+(B[2]-A[2])*i/n
        assert.ok(g.move(p,x-p.x,z-p.z),JSON.stringify({j,i,hz,local:itisLocal([x,p.y,z])}))
        assert.equal(g.surface(p.x,p.z,p.y).source,'east-access')
        steps++
      }
    }
    assert.ok(Math.hypot(p.x-native.x,p.y-native.y,p.z-native.z)<.06)
  }
  console.log(steps,'actual archived Ground movements from original sidewalk around Tallinnanaukio to C and back')
}))
