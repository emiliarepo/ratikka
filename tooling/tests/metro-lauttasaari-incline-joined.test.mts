import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import {Group,Scene} from 'three'
import {hydrate} from '../web/core/spatial.js'
import {readReleasedEastService} from '../web/metro/data.js'
import {releasedEast} from '../web/metro/east-access/release.js'
import {localSiiliJointPreview} from '../web/metro/siilitie/joint-admission.js'
import {privateSiiliBCabinTerrain} from '../web/metro/siilitie/b-floor-cut.js'
import {createLauttasaariStreet} from '../web/metro/west/lauttasaari-street.js'
import {lauttaBEntrance,lauttaBInclineArchive,lauttaBNativeOrigin,lauttaBStation,localLauttaBIncline} from '../web/metro/west/lauttasaari-b-admission.js'
import {otavantieIncline,otavantieInclineDryAt,otavantieInclineSeaCut,otavantieUpperPocket} from '../web/metro/west/lauttasaari-incline-b.js'
import {displaceCarrier,type StationContact} from '../web/metro/access/walk-surface.js'
import {joinStationContact,StreetPortals} from '../web/metro/access/street-portal.js'
import {hakaniemiNativeSeaCut} from '../web/metro/east/hakaniemi-native-frame.js'
import {kamppiEastNativeSeaCut} from '../web/metro/kamppi/east-native-frame.js'
import {centralKaivotaloSeaCut} from '../web/metro/central/kaivotalo-access.js'
import {centralOSeaCut} from '../web/metro/central/tram-island-access.js'
import {sotkatieSeaCut} from '../web/metro/west/koivusaari-street.js'
import {seaFragmentWithCut} from '../web/view/weather.js'

const flag='?qa&lauttasaari-street&lauttasaari-incline-b',joint='&siilitie-joint-same-world'
const city=process.env.LAUTTA_LIFT_CITY

test('exact B incline and joint Siilitie each retain their own opt-in without granting other launch modes',()=>{
  const revision=lauttaBInclineArchive
  assert(localLauttaBIncline(revision,'127.0.0.1',flag+joint))
  assert(localSiiliJointPreview(revision,'127.0.0.1',flag+joint))
  assert(!localLauttaBIncline(revision,'127.0.0.1','?qa'+joint))
  assert(!localLauttaBIncline(revision,'127.0.0.1','?lauttasaari-street&lauttasaari-incline-b'))
  assert(!localLauttaBIncline(revision,'127.0.0.1','?qa&lauttasaari-street'))
  assert(!localLauttaBIncline(revision,'127.0.0.1',flag+'&lauttis-upper-qa'))
  assert(!localLauttaBIncline(undefined,'127.0.0.1',flag))
  assert(!localLauttaBIncline(revision,'ratikka.emiliarepo.dev',flag))
})

test('new carrier accepts finite real tick displacement without moving an ordinary or vertical-only contact',()=>{
  const ordinary:StationContact={floor:()=>4.69,obstructed:()=>false,advanceSupport:()=>6.19}
  const p={x:3,y:4.69,z:5,bearing:1.3,pitch:.12},before={...p}
  assert.equal(joinStationContact(ordinary,ordinary).advanceCarrier,undefined)
  displaceCarrier(ordinary,p,1/60)
  assert.deepEqual(p,before)
  assert.equal(ordinary.advanceSupport!([3,4.69,5],1/60),6.19)
  let calls=0
  const carrier:StationContact={...ordinary,advanceCarrier(){calls++;return [.01,-.02,.007]}}
  for(const dt of [0,-1,NaN,Infinity])displaceCarrier(carrier,p,dt)
  assert.equal(calls,0)
  for(const advanceCarrier of [()=>[NaN,0,0] as [number,number,number],()=>[5,-20,0] as [number,number,number]]){
    displaceCarrier({...carrier,advanceCarrier},p,1/60)
    assert.deepEqual(p,before)
  }
  displaceCarrier(joinStationContact(ordinary,carrier),p,1/60)
  assert.deepEqual(p,{...before,x:before.x+.01,y:before.y-.02,z:before.z+.007})
})

test('combined native sea shader adds exactly one local B block; existing station blocks survive byte-for-byte',()=>{
  const previous=[centralKaivotaloSeaCut(),centralOSeaCut(),sotkatieSeaCut(),
    hakaniemiNativeSeaCut(),kamppiEastNativeSeaCut()].join('')
  const scope=otavantieInclineSeaCut(),combined=seaFragmentWithCut(previous+scope)
  assert.equal(combined.replace(scope,''),seaFragmentWithCut(previous))
  assert.equal(combined.split(scope).length,2)
  assert.ok(combined.indexOf('varying vec3 vSurface, vSun;')<combined.indexOf(scope))
  assert.ok(combined.indexOf(scope)<combined.indexOf('vec3 v=cameraPosition-vSurface;'))
  assert.match(scope,/^\{\s*vec2 bLift = vSurface\.xz[\s\S]*discard;\s*\}$/)
  for(const name of ['bLift','bAlong','bAcross','bLevel'])assert.ok(!previous.includes(name))
  assert.doesNotMatch(scope,/\bworldPos\b/)
  assert.match(scope,/bAlong>\.65 && bAlong<[\d.]+ && abs\(bAcross\)<0\.99500000/)
  const depth=Number(scope.match(/vSurface\.y>bLevel-([\d.]+) && vSurface\.y<bLevel\+/)?.[1])
  const {head,toe}=otavantieIncline
  const [x,y,z]=head.map((v,i)=>(v+toe[i])/2)
  assert(otavantieInclineDryAt(x,y-depth+.001,z))
  assert(!otavantieInclineDryAt(x,y-depth-.001,z))
  const siili=privateSiiliBCabinTerrain(lauttaBInclineArchive,releasedEast.metro,'127.0.0.1',flag+joint)
  assert.ok(siili)
  assert.equal(siili(-3750,1070,192),'','the distinct Siilitie terrain proof has no coverage at Lauttasaari')
})

test('exact original city admits only the mounted B portal with the one carrier and preserves A and the packed shell patch',{skip:!city},async()=>{
  const raw=(name:string)=>readFileSync(join(city!,name))
  const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
  const stamp=raw('../release.json')
  assert.equal(hash(stamp),lauttaBInclineArchive)
  const roles=JSON.parse(stamp.toString())
  const data=(name:string)=>{
    const bytes=raw(name);assert.equal(hash(bytes),roles[name])
    return JSON.parse((name.endsWith('.rc')?gunzipSync(bytes):bytes).toString())
  }
  const metro=readReleasedEastService(data('metro.rc'),{
    manifestSha256:releasedEast.manifest,inventorySha256:releasedEast.world,fitSha256:releasedEast.branchFit,
  },roles['tiles/-41_-3.rc'])
  const station=metro.stations.find(s=>s.id===lauttaBStation)!
  assert.equal(metro.stations.length,16)
  assert.ok(station.platform.every(p=>p[1]===-25))
  const old=createLauttasaariStreet('high',station),fit=createLauttasaariStreet('high',station,false,true)
  const {portal:p}=fit.b,other=fit.a.portal,scene=new Scene()
  try{
    assert.equal(old.a.portal.station,p.station)
    assert.equal(p.entrance,lauttaBEntrance)
    assert.deepEqual(fit.a.join,old.a.join);assert.deepEqual(fit.b.join,old.b.join)
    // The actual donor adds one small render-only pocket at the upper
    // head on the existing rotunda floor. This shape is not a broad
    // terrain mask, and the previous terrain fragments must stay exact.
    const pocket=otavantieUpperPocket,n=(a:number)=>a.toFixed(5)
    assert.ok(Math.abs(Math.hypot(pocket[0][0]-pocket[1][0],pocket[0][1]-pocket[1][1])-1.192)<.0001)
    assert.ok(Math.abs(Math.hypot(pocket[1][0]-pocket[2][0],pocket[1][1]-pocket[2][1])-2.02)<.0001)
    const headOnly='{bool inLautta=false;'+pocket.map(([a,b],i)=>{
      const [c,d]=pocket[(i+1)%pocket.length]
      return Math.abs(b-d)<1e-5?'':`if((${n(b)}>worldPos.z)!=(${n(d)}>worldPos.z)&&worldPos.x<${n(a)}+(${n(c-a)})*(worldPos.z-(${n(b)}))/(${n(d-b)}))inLautta=!inLautta;`
    }).join('')+'if(inLautta)discard;}'
    for(const which of ['a','b'] as const){
      const prev=old[which].portal,next=fit[which].portal
      assert.equal(prev.entrance,next.entrance)
      assert.deepEqual(prev.threshold,next.threshold)
      assert.deepEqual(prev.streetStart,next.streetStart)
      assert.deepEqual(prev.replaces,next.replaces)
      const complete=next.terrainCut()
      assert.equal(complete.split(headOnly).length,which==='a'?1:2)
      assert.equal(complete.replace(headOnly,''),prev.terrainCut())
      for(const [x,z] of [[-3700,1140],[-3650,1116],[-3847,1210],[-3900,1300]]){
        assert.equal(next.terrainCut(x,z,50).replace(headOnly,''),prev.terrainCut(x,z,50))
      }
      assert.deepEqual(next.stationRoomCut?.(),prev.stationRoomCut?.())
    }
    assert.equal(old.b.portal.seaCut,undefined);assert.equal(other.seaCut,undefined)
    const registry=new StreetPortals([other,p],new Set([station.id]),new Set([other.surfaceKey,p.surfaceKey]))
    assert.equal(registry.doors.length,2);assert.equal(registry.components.length,2)
    assert.equal(registry.components.map(d=>d.seaCut?.()??'').join(''),otavantieInclineSeaCut())
    assert.equal(fit.b.mallPortals.length,0)
    assert.equal(lauttaBNativeOrigin(scene,p,true),false,'a detached room cannot claim the original renderer')
    scene.add(p.group,other.group,old.b.portal.group)
    assert.ok(lauttaBNativeOrigin(scene,p,true))
    assert.equal(lauttaBNativeOrigin(scene,p,false),false)
    assert.equal(lauttaBNativeOrigin(scene,old.b.portal,true),false,'original B stairs do not enable the new route')
    assert.equal(lauttaBNativeOrigin(scene,other,true),false)
    assert.equal(lauttaBNativeOrigin(scene,{...p,station:'1000105'},true),false)
    assert.equal(lauttaBNativeOrigin(scene,{...p,group:new Group()},true),false)
    for(const k of ['-19_5','-20_5','-20_6','-21_6']){
      const tile=hydrate(data('tiles/'+k+'.rc')),
        a=await old.b.portal.fitTile!(tile),b=await p.fitTile!(tile)
      const {buildings:oldMesh,...oldStock}=a,{buildings:newMesh,...newStock}=b
      assert.deepEqual(newStock,oldStock,'original terrain/rail/road/field '+k)
      assert.equal(newMesh.length,oldMesh.length)
      for(const [i,house] of oldMesh.entries()){
        const newer=newMesh[i]
        if(house.id!=='b793163'||k!=='-19_5'){
          assert.equal(newer,house,'unrelated house identity '+house.id)
          continue
        }
        // Exact shell-fit outputs each allocate a new but equivalent
        // decoration closure. Compare all faces and the predicate's
        // actual behaviour, not JavaScript function object identities.
        const {decorationCut:aCut,...aFace}=house,{decorationCut:bCut,...bFace}=newer
        assert.deepEqual(aFace,bFace)
        assert.ok(aCut&&bCut)
        for(const x of [-3660,-3647,-3643,-3635])for(const y of [4.69,6,8,12,30])for(const z of [1105,1110,1120,1130]){
          const points:[[number,number,number],[number,number,number]]=[[x-.03,y-.03,z-.03],[x+.03,y+.03,z+.03]]
          assert.equal(bCut(points),aCut(points))
        }
      }
    }
  }finally{for(const v of [old.a,old.b,fit.a,fit.b])v.portal.dispose()}
})
