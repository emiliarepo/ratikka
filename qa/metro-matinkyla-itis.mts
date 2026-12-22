/** Offline fit for the staged matin40 inventory. No release or access authority. */
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {record} from '../web/core/rc.js'
import {renderTriangles,SIZE,type Tile} from '../web/town/ground/spatial.js'
import {subtractShellVolumes} from '../web/stations/parts/access/shell-opening.js'
import {releasedMetroFiles,verifyMetroCompanion} from '../web/stations/metro/admission/release.js'
import {correctItisTrench,readReleasedTrench} from '../web/stations/metro/itakeskus/trench-receipt.js'
import {dStudyCut} from '../web/stations/metro/itakeskus/d-study-cut.js'
import {ceilingY,itisWorld,shoulderY,type XY} from '../web/stations/metro/itakeskus/layout.js'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {audit,decodeTile} from './metro-matinkyla-guards.mjs'

const sha=(data:NodeJS.ArrayBufferView)=>createHash('sha256').update(data).digest('hex')

function fitMall(tile:Tile,original:Tile):Tile{
  const owners=tile.buildings.filter(b=>b.id===dStudyCut.owner)
  assert.equal(owners.length,1)
  const [mall]=owners
  assert.ok(mall.tri instanceof Int16Array&&!mall.renderTri&&!mall.renderSource)
  assert.equal(mall.tri.length,dStudyCut.faceCount*9)
  assert.equal(sha(mall.tri),'a1bf0e0f7954e4e40aa2eae39d7c402e00a878eadb44a705a4925df21827c9ad')

  const old=original.buildings.find(b=>b.id===dStudyCut.owner)
  assert.ok(old?.tri instanceof Int32Array&&sha(old.tri)===dStudyCut.originalTriangleSha)
  const offset=(tile.x-original.x)*100
  for(let i=0;i<mall.tri.length;i+=3){
    assert.equal(mall.tri[i]+offset,old.tri[i])
    assert.equal(mall.tri[i+2],old.tri[i+2])
  }
  for(const [face] of dStudyCut.rows)for(const y of [1,4,7]){
    const i=face*9+y
    assert.equal(mall.tri[i]-old.tri[i],9)
  }

  // Face 148 moved one tile east in storage and rose 9 cm. Keep the
  // existing doorway sill and lintel fixed while moving the triangle edges.
  const rows=dStudyCut.rows.map(([face,...points])=>[face,...points.map((v,i)=>{
    if(i%3===0)return v-offset
    if(i%3===1&&v!==1090&&v!==1343)return v+9
    return v
  })])
  const cx=tile.x+SIZE/2,cz=tile.z+SIZE/2
  const door={...mall,...renderTriangles(mall.tri,rows,cx,cz)}
  const vertices:XY[]=[[51,14],[131.16,14],[131.16,20.68],[51,20.68]].map(([x,z])=>{
    const [a,,b]=itisWorld([x,0,z])
    return [a,b]
  })
  const fitted=subtractShellVolumes(door,[],cx,cz,[{vertices,y:[shoulderY,ceilingY]}],[147,148,296,297,298,444])
  return {...tile,buildings:tile.buildings.map(b=>b===mall?fitted:b)}
}

export async function candidateItis(read:(name:string)=>Buffer){
  const inventory=read('candidate.json')
  assert.ok([
    'd9a53969067a7d21a7928dcfb2a540e23a616c9ac1aebde2457cd61aae3a7703',
    'e39d6a4b9e44adf326ab585d0b78c76df4343f9dfb1a6ca7c48e9a961fd1a4d8',
    '6a90f94d82944781c0540969016656f0236bbe9ea10df5b795cf8214b2b02052',
  ].includes(sha(inventory)),'Unknown Matinkylä candidate')
  const index:unknown=JSON.parse(inventory.toString())
  assert.ok(record(index)&&index.notDeployable===true&&record(index.files))
  const files=index.files
  const checked=(name:string)=>{
    const bytes=read(name)
    assert.equal(sha(bytes),files[name],name)
    return bytes
  }
  const candidate=(key:string)=>decodeTile(checked('city/tiles/'+key+'.rc'),key,'hPlanes')
  const archive=await releasedMetroFiles(
    '2f817d0861d42d47d9fd37999cb4c313f7437d55098c564b6312f885ef7728fb',
    'd808e97ba737eedce3c866031d8498053c676ce30ea029ff6f97a90557609bd7',
    async name=>Uint8Array.from(checked('trunk/'+name)).buffer)
  assert.ok(archive)
  const {sections}=await verifyMetroCompanion(archive,await archive.checked('metro-world.rc'))
  const trench=readReleasedTrench(sections.trench,archive.hashMap)
  const fitted=new Map<string,Tile>()
  assert.ok(!candidate(dStudyCut.tile).buildings.some(b=>b.id===dStudyCut.owner))
  const source=decodeTile(checked('trunk/tiles/'+dStudyCut.tile+'.rc'),dStudyCut.tile,'hPlanes')
  fitted.set('39_-25',fitMall(candidate('39_-25'),source))
  for(const [key,rows] of trench){
    const original=decodeTile(checked('trunk/tiles/'+key+'.rc'),key,'hPlanes')
    const reference=correctItisTrench(original,trench)
    const tile=candidate(key)
    const changes=structuredClone(rows)
    if(key==='36_-23'){
      const sample=changes.find(r=>r[0]===4050)
      assert.ok(sample)
      assert.deepEqual(sample,[4050,570,527])
      sample[1]=569
    }
    const corrected=correctItisTrench(tile,new Map([[key,changes]]))
    for(const [i] of rows)assert.equal(corrected.h[i],reference.h[i])
    fitted.set(key,corrected)
  }
  return fitted
}

export async function fittedAudit(local:string,root:string){
  const read=(name:string)=>readFileSync(join(root,name))
  const digest=sha(read('candidate.json'))
  const tiles=await candidateItis(read)
  return audit(local,root,digest,tiles)
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const report=await fittedAudit(process.argv[2],process.argv[3])
  console.log(JSON.stringify(report,null,2))
  if(report.missingPackedEntrances.length||report.hertsi.some(e=>e.after.some(p=>p.blockedAt!==null))||
    report.entrances.some(e=>!e.before.collision&&e.after.collision)||
    report.westernThresholds.some(e=>e.fitted.collision))process.exitCode=1
}
