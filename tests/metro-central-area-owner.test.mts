import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {Scene} from 'three'
import {Ground,hydrate} from '../web/town/ground/spatial.js'
import {routesFrom} from '../web/core/route.js'
import {releasedMetroFiles} from '../web/stations/metro/admission/release.js'
import {activateReleasedEast,decodeEastAsset,nativeStreetPair} from '../web/stations/metro/admission/contract.js'
import {nativeStreetAdmission} from '../web/stations/metro/admission/native-activation.js'
import {assembleNativeStreetRelease} from '../web/stations/metro/admission/native-release-factory.js'
import {registerNativeStreetRenderers} from '../web/stations/metro/admission/native-renderer.js'
import {remediationNativeStreetContract as baseline} from '../web/stations/metro/admission/native-release-config.js'
import {StreetPortals} from '../web/stations/parts/access/street-portal.js'
import {centralAreaFactories,centralExpandedK1,centralK1AdditionalDoors,hakaniemiNorthPublic,
  kamppiDPublic,mountedCentralK1Additional,universitySharedPublic}
  from '../web/stations/metro/admission/native-central-area.js'
import {createKalasatamaStreetA,kalaStreetStation} from '../web/stations/metro/kalasatama/street-a.js'
import {eastApron,eastLevel,eastVestibule,narinkkaWorld} from '../web/stations/metro/kamppi/east-fit.js'
import {auditNativeMouth} from './metro-mouth-audit.mjs'

const frozen=process.env.RATIKKA_APPROVED_CENTRAL_CITY
const revision='7b276958d420bb129c16a5799b0fc35adce2bc4abc30ef69308bb265158f9fab'
const appSource='6309a712ab76dd94cc2c8797f0196551c657769bfbe3a04a37a5f6abffc5f35d'
const exact=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex')
const central='1000103'
test('existing reviewed source does not silently enable the proposed station families',()=>{
  const current=new Set(baseline.doors.map(d=>d.entrance))
  for(const d of [...centralK1AdditionalDoors,...centralAreaFactories.flatMap(g=>g.doors)])assert(!current.has(d.entrance))
  assert.equal(centralK1AdditionalDoors.find(p=>p.entrance==='n315279616')?.renderer,'central-railway-depth')
})

test('exact published-data fits allow only the new registered rooms; ordinary retained doors remain the same', {skip:!frozen},async t=>{
  assert(frozen)
  const path=frozen, read=(n:string)=>readFileSync(join(path,n==='release.json'?n:'city/'+n))
  assert.equal(exact(read('release.json')),revision)
  assert.equal(JSON.parse(read('metro-world.rc').toString()).core.appSourceSha256,appSource)
  const files=await releasedMetroFiles(revision,appSource,async n=>Uint8Array.from(read(n)).buffer);assert(files)
  const data=await activateReleasedEast(files),pair=nativeStreetPair(data);assert(pair)
  const cRows=baseline.doors.filter(d=>d.station===central),kala=baseline.doors.filter(d=>d.station===kalaStreetStation)
  const contract={...baseline,doors:[...baseline.doors,...centralK1AdditionalDoors,...centralAreaFactories.flatMap(f=>f.doors)]}
  const activation=assembleNativeStreetRelease(contract,[centralExpandedK1(cRows),
    {name:'retain-kalasatama-a-dual-lift',entrances:kala.map(d=>d.entrance),build(quality,stations){
      const station=stations.find(s=>s.id===kalaStreetStation)
      assert(station)
      return createKalasatamaStreetA(quality,station,true,true).doors
    }},...centralAreaFactories])
  const decode=async(n:string)=>decodeEastAsset(await files.checked(n))
  const paths=await decode('paths.rc'),meta=await decode('city.json')
  const surface=new Set(Object.keys(routesFrom(paths))),stamp={revision,appSource}
  const rule=nativeStreetAdmission(stamp,pair,contract,data.stations)
  assert(rule)
  assert.equal(nativeStreetAdmission({...stamp,revision:'0'.repeat(64)},pair,contract,data.stations),undefined)
  const fit=async (tile:string)=>hydrate(await decode('tiles/'+tile+'.rc'))
  for(const quality of ['light','high'] as const){
    const doors=activation.build(quality,data.stations,{vuorikatuCover:true},contract.doors)
    const registry=new StreetPortals(doors,new Set(data.stations.map(s=>s.id)),surface,
      new Set(contract.doors.filter(d=>d.entry==='exit-only').map(d=>d.entrance)),
      new Set(contract.doors.filter(d=>d.entry==='geometry-only').map(d=>d.entrance)))
    const scene=new Scene(),wrong=new Scene(),open=contract.doors.filter(d=>d.renderer).length
    const unqualified=new StreetPortals(doors,new Set(data.stations.map(s=>s.id)),surface)
    assert.equal(registerNativeStreetRenderers(registry,scene,data,stamp,contract),open)
    try{
      for(const f of centralAreaFactories){
        const rep=f.staged(registry,scene,data);assert(rep, f.name)
        assert(!f.staged(registry,wrong,data))
        assert(!f.staged(unqualified,scene,data))
        assert(!f.mounted(registry,scene,data,rep),'unmounted role must not start a walk')
      }
      scene.add(...registry.components.map(d=>d.group))
      for(const f of centralAreaFactories)for(const id of f.entrances){
        const leaf=doors.find(d=>d.entrance===id);assert(leaf)
        assert(f.mounted(registry,scene,data,leaf),id)
        assert(!f.mounted(registry,scene,data,{...leaf}),'copies cannot become authorities')
        assert(!f.mounted(registry,scene,{...data},leaf),'foreign data cannot inherit the mesh grant')
      }
      for(const id of ['n315279614','n315279616','n4733960685']){
        const leaf=doors.find(d=>d.entrance===id);assert(leaf)
        assert(mountedCentralK1Additional(registry,scene,data,leaf),id)
        assert(!mountedCentralK1Additional(registry,scene,data,{...leaf}))
        assert(!mountedCentralK1Additional(registry,wrong,data,leaf))
      }
      for(const id of ['n2261292458','n1003278927']){
        const retained=doors.find(d=>d.entrance===id);assert(retained)
        assert(!registry.canEnter(id)&&!mountedCentralK1Additional(registry,scene,data,retained))
      }
      const haka=hakaniemiNorthPublic.staged(registry,scene,data);assert(haka)
      const kamppi=kamppiDPublic.staged(registry,scene,data);assert(kamppi)
      const yli=universitySharedPublic.staged(registry,scene,data);assert(yli)
      assert(yli.nearTerrainFragment&&yli.seaCut)
      // Original tiles pass the exact shell fingerprints before the fit;
      // changing a whole block, path gradient or collision grid is forbidden.
      for(const key of ['0_-7','1_-7','-4_0','0_-2','0_-1']){
        const raw=await fit(key),adjusted=await registry.fitTile(raw)
        assert.equal(adjusted.ground,raw.ground)
        assert.equal(adjusted.blocked,raw.blocked)
        assert.equal(adjusted.walls,raw.walls)
      }
      const ground=new Ground(meta,paths)
      ground.passageContact=(from,x,z)=>registry.pavement(from,x,z)
      const tile=await registry.fitTile(await fit('-4_0'));ground.tiles.set(tile.key,tile)
      const mouth=auditNativeMouth(registry,ground,kamppi.station,{
        entrance:kamppi.entrance,
        at:(u,v=0)=>narinkkaWorld([u,eastApron(u,eastVestibule+v)??eastLevel,eastVestibule+v]),apronEnd:1.06,
      })
      t.diagnostic(JSON.stringify({quality,factoryRoles:open,narinkkaD:mouth}))
      haka.group.removeFromParent()
    }finally{ for(const f of registry.components)f.dispose() }
  }
})
