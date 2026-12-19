import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {Raycaster,Scene,Vector3} from 'three'
import {Ground,hydrate} from '../web/core/spatial.js'
import {routesFrom} from '../web/core/route.js'
import {activateReleasedEast,decodeEastAsset,nativeStreetPair} from '../web/metro/east-access/contract.js'
import {releasedMetroFiles} from '../web/metro/east-access/release.js'
import {remediationNativeStreetContract} from '../web/metro/access/native-release-config.js'
import {StreetPortals,type StreetThreshold} from '../web/metro/access/street-portal.js'
import {registerNativeStreetRenderers} from '../web/metro/access/native-renderer.js'
import {nativeStreetAdmission} from '../web/metro/access/native-activation.js'
import {nativeRuoholahtiFrame,ruoholahtiWestPublic} from '../web/metro/access/native-ruoholahti-area.js'
import {createRuoholahtiStreet,harbourFlight,harbourHallPoint,harbourNativeSeaContains,harbourNativeSeaCut}
  from '../web/metro/west/ruoholahti-street.js'
import {harbourLiftBack,harbourLiftCentre,harbourLiftDoors,harbourLiftFront} from '../web/metro/west/ruoholahti-lifts.js'
import type {Point,Station} from '../web/metro/stations/frame.js'
import {auditNativeMouth} from './metro-mouth-audit.mjs'

const station:Station={id:'1000101',fi:'Ruoholahti',sv:'Gräsviken',entrances:[],platform:[
  [-1741.528,-22,761.0298],[-1617.8555,-22,752.0243],[-1619.9719,-22,724.5491],[-1743.6898,-22,732.9086],
]}
test('only the real Ruoholahti bank and paired shafts cross the Stage water',t=>{
  const inside=(p:Point)=>harbourNativeSeaContains(p[0],p[2])
  assert.match(harbourNativeSeaCut(),/vec2 rhP=vSurface.xz/)
  for(const c of harbourLiftDoors){
    assert(inside(harbourHallPoint(c,harbourLiftCentre)))
    assert(!inside(harbourHallPoint(c,harbourLiftFront-.09)))
    assert(!inside(harbourHallPoint(c,harbourLiftBack+.09)))
  }
  const between=harbourLiftDoors.reduce<number>((a,b)=>a+b,0)/2
  assert(!inside(harbourHallPoint(between,harbourLiftCentre)))
  let passages=0,controls=0
  for(const quality of ['light','high'] as const){
    const {doors:[door]}=createRuoholahtiStreet(quality,station,true)
    try{
      door.group.updateMatrixWorld(true)
      for(let s=6.8;s<=26;s+=.13)for(const d of [-3.5,-2.68,-.91,0,.91,1.9]){
        const p=harbourFlight(s,d),[x,y,z]=p
        const top=new Raycaster(new Vector3(x,y+.15,z),new Vector3(0,1,0),.003,6)
          .intersectObject(door.group,true).find(hit=>hit.point.y>y+1.85)?.point.y
        if(y<.1&&top!==undefined&&top>.31){
          assert(inside(p),JSON.stringify({s,d,top,y}))
          passages++
        }else if((y>.32||top!==undefined&&top<.08)&&s>7.2){
          assert(!inside(p),JSON.stringify({s,d,top,y}))
          controls++
        }
      }
      for(let s=7.2;s<25;s+=.45){
        for(const d of [-4.1,2.45])assert(!inside(harbourFlight(s,d)))
      }
      for(const p of [harbourHallPoint(-12,0),harbourHallPoint(-4,3),harbourFlight(50),harbourFlight(60)])
        assert(!inside(p))
    }finally{door.dispose()}
  }
  assert(passages>140&&controls>300)
  t.diagnostic(JSON.stringify({originalCoveredBankRayPositives:passages,retainedWaterControls:controls}))
})

const packagePath=process.env.RATIKKA_APPROVED_CENTRAL_CITY
test('exact Ruoholahti doors bind their west component, preserve office shell and retain move authority in both directions',
  {skip:!packagePath},async t=>{
  assert(packagePath)
  const path=packagePath,read=(n:string)=>readFileSync(join(path,n==='release.json'?n:'city/'+n))
  const revision=createHash('sha256').update(read('release.json')).digest('hex')
  assert.equal(revision,'7b276958d420bb129c16a5799b0fc35adce2bc4abc30ef69308bb265158f9fab')
  const appSource=JSON.parse(read('metro-world.rc').toString()).core.appSourceSha256
  const stamp={revision,appSource},files=await releasedMetroFiles(revision,appSource,async n=>Uint8Array.from(read(n)).buffer)
  assert(files)
  const data=await activateReleasedEast(files),pair=nativeStreetPair(data)
  const decode=async (n:string)=>decodeEastAsset(await files.checked(n))
  const paths=await decode('paths.rc'),meta=await decode('city.json'),raw=hydrate(await decode('tiles/-10_3.rc'))
  const contract={...remediationNativeStreetContract,doors:ruoholahtiWestPublic.doors}
  const host={hostname:'preview.example.test',search:''}
  assert.equal(nativeStreetAdmission(host,stamp,pair,contract,data.stations).mode,'public')
  assert.equal(nativeStreetAdmission({...host,search:'?qa'},stamp,pair,contract,data.stations).mode,'none')
  for(const quality of ['light','high'] as const){
    const list=ruoholahtiWestPublic.build(quality,data.stations,{vuorikatuCover:true})
    const registry=new StreetPortals(list,new Set(data.stations.map(s=>s.id)),new Set(Object.keys(routesFrom(paths))))
    const scene=new Scene()
    try{
      assert.equal(registerNativeStreetRenderers(registry,scene,data,host,stamp,contract),2)
      const owner=ruoholahtiWestPublic.staged(registry,scene,data)
      assert(owner&&!nativeRuoholahtiFrame(registry,scene,data,true,station.id))
      scene.add(owner.group)
      assert(nativeRuoholahtiFrame(registry,scene,data,true,station.id))
      assert(!nativeRuoholahtiFrame(registry,new Scene(),data,true,station.id))
      assert(!nativeRuoholahtiFrame(registry,scene,data,false,station.id))
      const fitted=await registry.fitTile(raw)
      assert.equal(fitted.ground,raw.ground)
      assert.equal(fitted.blocked,raw.blocked)
      assert.equal(fitted.walls,raw.walls)
      assert.deepEqual(fitted.buildings.filter((b,i)=>b!==raw.buildings[i]).map(b=>b.id),['b745638'])
      assert.equal(fitted.buildings.find(b=>b.id==='b745638')?.top,raw.buildings.find(b=>b.id==='b745638')?.top)
      const ground=new Ground(meta,paths)
      ground.tiles.set(fitted.key,fitted)
      ground.passageContact=(from,x,z)=>registry.pavement(from,x,z)
      const at=(t:StreetThreshold,d:number,v:number):Point=>{
        const u=Math.sin(t.outward),z=-Math.cos(t.outward)
        return [t.point[0]+d*u-v*z,t.point[1],t.point[2]+d*z+v*u]
      }
      for(const leaf of list){
        assert(ruoholahtiWestPublic.mounted(registry,scene,data,leaf))
        const receipt=auditNativeMouth(registry,ground,leaf.station,{
          entrance:leaf.entrance,at:(d,v=0)=>at(leaf.threshold,d,v),apronEnd:.72,
        })
        t.diagnostic(JSON.stringify({quality,leaf:leaf.label,door:leaf.entrance,...receipt}))
      }
    }finally{ for(const leaf of registry.components)leaf.dispose() }
  }
})
