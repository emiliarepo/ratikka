/** Offline reproduction of the exact two-channel CSG, no stage or runtime change. */
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {hydrate,type Building,type Tile} from '../web/town/ground/spatial.js'
import {cutStreetShell,subtractShellVolumes} from '../web/stations/parts/access/shell-opening.js'
import {hertsiFormationDraftContract,prepareHertsiFormationDraft} from '../web/stations/metro/hertsi/formation-draft.js'

type Prism=NonNullable<Parameters<typeof subtractShellVolumes>[4]>[number]
type Lip=Prism&{owner:string;source:number;direction:string}
type Plan={
  schema:string;archive:string;mode:string;
  owners:Record<string,{tile:string;cutTop:number;sourceSHA:string;channels:(Prism&{code:string;clippedFootprint:Prism['vertices']})[]}>;
  retainedLips:Lip[];
}
const fixedPlan='7cd5f9d083a4c5f2f984363b07e930ae9718d479044dcd8c7c25282ef839006a'
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex')
const vector=(a:number[],b:number[])=>b.map((n,i)=>n-a[i])
const area=(p:number[][])=>{
  const [a,b,c]=p,u=vector(a,b),v=vector(a,c)
  return Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
}
const fragments=(tile:Tile,owner:Building)=>{
  const values=owner.renderTri??owner.tri,off=[tile.x+96,0,tile.z+96]
  return Array.from({length:values.length/9},(_,i)=>({
    index:owner.renderSource?.[i]??i,
    points:[0,3,6].map(j=>[0,1,2].map(k=>Math.fround(values[i*9+j+k]*.01+off[k]))),
  }))
}
function reconstructLip(source:Building,regs:Lip[],cx:number,cz:number){
  const faces=source.renderSource!,tri=source.renderTri!
  const pieces=Array.from(faces,(src,i)=>({src,tri:tri.slice(i*9,i*9+9)}))
  const ids=new Set(regs.map(r=>r.source))
  const kept=pieces.filter(p=>!ids.has(p.src))
  for(const src of ids){
    const here=pieces.filter(p=>p.src===src)
    assert.ok(here.length)
    const part={...source,renderTri:Float64Array.from(here.flatMap(v=>Array.from(v.tri))),
      renderSource:Uint32Array.from(here.map(v=>v.src))}
    const r=subtractShellVolumes(part,[],cx,cz,regs.filter(q=>q.source===src))
    for(let i=0;i<r.renderSource.length;i++){
      assert.equal(r.renderSource[i],src)
      kept.push({src,tri:r.renderTri.slice(i*9,i*9+9)})
    }
  }
  return {...source,renderTri:Float64Array.from(kept.flatMap(p=>Array.from(p.tri))),
    renderSource:Uint32Array.from(kept.map(p=>p.src))}
}
export async function reproduceHertsiFormationCSG(archive:string,planFile:string){
  const p=readFileSync(planFile)
  assert.equal(sha(p),fixedPlan,'Parameter set differs from the fitted donor')
  const plan=JSON.parse(p.toString()) as Plan
  assert.equal(plan.archive,hertsiFormationDraftContract.sourceArchive)
  assert.equal(plan.schema,'ratikka:hertsi-formation-csg-parameters:v1')
  assert.equal(plan.mode,'offline-regeneration-only')
  assert.equal(plan.retainedLips.length,8)
  const raw=(role:string)=>readFileSync(join(archive,role==='release.json'?role:'city/'+role))
  const draft=await prepareHertsiFormationDraft(async role=>Uint8Array.from(raw(role)).buffer)
  const result=[]
  for(const [id,o] of Object.entries(plan.owners)){
    const bytes=raw('tiles/'+o.tile+'.rc'),tile=hydrate(JSON.parse((bytes[0]===31?gunzipSync(bytes):bytes).toString()))
    const stock=tile.buildings.find(b=>b.id===id)!
    const old=fragments(tile,stock)
    const cut=await cutStreetShell(tile,{owner:id,tile:o.tile,sourceFaces:stock.tri.length/9,sourceSha256:o.sourceSHA,
      prisms:o.channels.map(c=>({vertices:c.clippedFootprint,y:c.y}))})
    const owner=cut.buildings.find(b=>b.id===id)!
    const lip=reconstructLip(owner,plan.retainedLips.filter(l=>l.owner===id),tile.x+96,tile.z+96)
    const before=new Set(old.map(p=>JSON.stringify(p)))
    const keep=fragments(tile,lip).flatMap((v,i)=>area(v.points)===0&&!before.has(JSON.stringify(v))?[]:[i])
    const out=Float64Array.from(keep.flatMap(i=>Array.from(lip.renderTri.slice(i*9,i*9+9))))
    const ids=Uint32Array.from(keep.map(i=>lip.renderSource[i]))
    const expected=(await draft.fitTile(tile)).buildings.find(b=>b.id===id)!
    assert.deepEqual(out,expected.renderTri,id+' render array differs')
    assert.deepEqual(ids,expected.renderSource,id+' original face IDs differ')
    const newer=new Set(fragments(tile,{...lip,renderTri:out,renderSource:ids}).map(p=>JSON.stringify(p)))
    const upper=old.filter(p=>p.points.every(v=>v[1]>o.cutTop+.0001))
    assert.ok(upper.every(v=>newer.has(JSON.stringify(v))),id+' retained upper source face')
    result.push({owner:id,faces:ids.length,upperFacesRetained:upper.length,
      trianglesSha256:sha(new Uint8Array(out.buffer)),originalIdsSha256:sha(new Uint8Array(ids.buffer))})
  }
  return result
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [archive,plan='qa/fixtures/hertsi-formation-v1.json']=process.argv.slice(2)
  if(!archive)throw Error('Usage: node qa/hertsi-formation-reproduce.mjs ARCHIVE [PLAN]')
  console.log(JSON.stringify(await reproduceHertsiFormationCSG(archive,plan),null,2))
}
