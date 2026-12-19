import assert from 'node:assert/strict'
import {webcrypto} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {Mesh,Raycaster,Scene,Vector3} from 'three'
import {createM300} from '../web/metro/m300/index.js'
import {m300CabEgressStockStudy} from '../web/metro/m300/cab-egress-stock-study.js'
import {qualifyOrdinaryManual} from '../web/metro/access/ordinary-manual-stage.js'
import {exactLocalCorridorSeal,openLocalCorridorBase} from '../web/metro/access/signed-local-corridor.js'
import {manualSpanInventory,type RailSource} from '../web/metro/access/manual-span-inventory.js'
import {activateReleasedEast,decodeEastAsset} from '../web/metro/east-access/contract.js'
import {releasedMetroFiles,verifyMetroCompanion} from '../web/metro/east-access/release.js'
import {gradePrototype} from '../web/metro/kulosaari/native-underpass.js'
import {metroEastCabPractice} from '../web/metro/service.js'

const pack=process.env.RATIKKA_MANUAL_EXACT_PACKAGE
const publicScope=['central-existing-a-b-o-and-k-l','kulosaari-original-westbound-grade-and-a',
  'kalasatama-a-dual-lift-and-exact-westbound-receiver','herttoniemi-exact-render-formation',
  'herttoniemi-original-a-b-c-pedestrian','keilaniemi-f-original-paving-and-side-stair',
  'keilaniemi-g-original-line15-mouth-and-depth','itakeskus-a-b-opposed-original-west-hall',
  'aalto-b-tietotie-original-paving-and-bank']
test('same exact signed city still holds ordinary native Manual before its first Stage lease',
  {skip:!pack},async t=>{
    if(!globalThis.crypto)Object.defineProperty(globalThis,'crypto',{value:webcrypto})
    const meta=JSON.parse(readFileSync(join(pack!,'delivery/local-only.json'),'utf8'))
    assert.deepEqual([meta.publishCommit,meta.revision,meta.linkedBaseFiles,meta.publicationApproved,meta.scope],
      ['596c035d7b31fb38dc3aa8a14681b6f1bcc21580','2f7b9ad211f40a90f2b46ce9d9a4a29684bca916cfa046b0e1348bc8cc4f9d4a',
        3646,false,publicScope])
    const raw=(name:string)=>Uint8Array.from(readFileSync(join(pack!,name))).buffer
    const files=await releasedMetroFiles(meta.revision,meta.appSource,async name=>raw('delivery/'+(name==='release.json'?name:'city/'+name)))
    assert.ok(files)
    const proof=await openLocalCorridorBase(files,async()=>raw('package/dist/metro/access/local-base-companion.rc'),
      {hostname:'127.0.0.1',pathname:'/',search:'',hash:''})
    const seal=exactLocalCorridorSeal(proof);assert.ok(seal)
    await assert.rejects(verifyMetroCompanion(files,await files.checked('metro-world.rc')),/Missing reviewed companion approval/)
    const data=await activateReleasedEast(proof.original),fit=gradePrototype(data)
    data.directions=fit.directions;data.stations=fit.stations
    const approaches=(await decodeEastAsset(await proof.original.checked('paths.rc')) as {metrosilta:unknown}).metrosilta
    const inv=manualSpanInventory(data,approaches)
    assert.deepEqual(inv.spans.map(s=>s.length),[297,297])
    const actualClasses=new Set<RailSource>(['bore','city-eastern-track'])
    const reviewer={data,approaches,seal,scene:new Scene(),outer:new Scene(),service:metroEastCabPractice(data),
      railClasses:actualClasses,arrivals:new Map(),owners:()=>assert.fail('no native owner may be borrowed before admission')}
    const refused=qualifyOrdinaryManual(reviewer,seal)
    assert.equal(refused.reason,'rail-class')
    assert.deepEqual(refused.gaps.map(g=>[g.direction,g.rail,g.first]),[
      [0,'city-sornainen-approach',14006.6462],[0,'city-redi-deck',14557.252437038],
      [0,'city-kulosaari-bridge',14842.252155952412],[0,'city-kulosaari-cut',15570.97027],
      [1,'city-kulosaari-cut',4699.41611],[1,'city-kulosaari-bridge',5844.54628],
      [1,'city-redi-deck',6572.020267755598],[1,'city-sornainen-approach',6857.020108561481]])
    const namesOnly=new Set(inv.spans.flat().map(s=>s.rail))
    assert.deepEqual(qualifyOrdinaryManual({...reviewer,railClasses:namesOnly},seal),
      {reason:'terminal-walker',direction:0},'labels do not grant rail or a terminal walker')
    assert.deepEqual(qualifyOrdinaryManual({...reviewer,seal:{...seal}}, {...seal}),{reason:'terminal-source'})
    t.diagnostic(JSON.stringify({app:meta.publishCommit,city:meta.revision,bodies:meta.linkedBaseFiles,roles:meta.scope,
      rows:inv.spans.map(s=>s.length),ordinaryNativeManualHeld:true,browser:false,firstHold:refused,nextHold:'terminal-walker',registeredTerminalReceiver:false}))
})

test('normal near M300 stock uses one opaque hinged partition in cab and passenger views, on independent actors',t=>{
  // Original destination textures need a canvas object, not a browser or a renderer.
  const ctx=new Proxy({}, {get:(_o,k)=>k==='createImageData'?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}):
    k==='createLinearGradient'||k==='createRadialGradient'?()=>({addColorStop(){}}):k==='measureText'?()=>({width:160}):()=>{}})
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>ctx})}})
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else Reflect.deleteProperty(globalThis,'document')})
  const stock=createM300({detail:'near'}),proof=m300CabEgressStockStudy()
  t.after(()=>{stock.dispose();proof.dispose()})
  const ray=new Raycaster(new Vector3(.1,2.23,-8.5),new Vector3(0,0,1),0,.75)
  const blocking=(g:typeof proof.car)=>{g.updateMatrixWorld(true);return ray.intersectObject(g,true).filter(h=>h.object instanceof Mesh).length}
  const car=stock.group.children[3] as typeof proof.car
  assert.ok(stock.leadCab)
  assert.ok(blocking(car)>0,'normal commissioned leaf really blocks when closed')
  assert.ok(blocking(proof.car)>0,'test leaf is solid when shut')
  proof.leaf(86*Math.PI/180)
  assert.equal(blocking(proof.car),0,'only the physical study leaf opens the narrow aperture')
  assert.ok(blocking(car)>0,'animating test stock must not mutate actual stock')
  assert.equal(proof.partition.parent,proof.car)
  assert.equal(proof.partition.name,stock.leadCab.partition.group.name)
  assert.ok(stock.leadCab.partition.setAngle(86*Math.PI/180))
  assert.equal(blocking(car),0,'normal actual stock has the same open aperture')
  assert.ok(stock.leadCab.partition.setAngle(0))
  assert.ok(blocking(car)>0)
})
