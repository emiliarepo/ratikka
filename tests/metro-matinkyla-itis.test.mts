import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {test} from 'node:test'
import {Ray,Vector3} from 'three'
import {candidateItis,fittedAudit} from '../qa/metro-matinkyla-itis.mjs'
import {decodeTile} from '../qa/metro-matinkyla-guards.mjs'
import {cellKey,localSurface,SIZE,type Tile} from '../web/town/ground/spatial.js'
import {alignment} from '../web/stations/tunnel/alignment.js'
import {cutExactItisShell} from '../web/stations/metro/admission/masks.js'
import {correctItisTrench} from '../web/stations/metro/itakeskus/trench-receipt.js'
import {dStudyCut} from '../web/stations/metro/itakeskus/d-study-cut.js'
import {itisWorld} from '../web/stations/metro/itakeskus/layout.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'
import {geometry,geometryDir} from './fixtures/metro-geometry.mjs'

const root=process.env.MATINKYLA_CANDIDATE
const read=(name:string)=>readFileSync(join(root!,name))
const raw=(key:string)=>decodeTile(read('city/tiles/'+key+'.rc'),key,'hPlanes')

test('candidate rejects changed bytes and the released fit rejects the new sources',{skip:!root},async()=>{
  for(const name of ['candidate.json','city/tiles/39_-25.rc','city/tiles/36_-23.rc','trunk/metro-world.rc']){
    await assert.rejects(candidateItis(path=>{
      const bytes=read(path)
      if(path===name)bytes[0]^=1
      return bytes
    }),assert.AssertionError)
  }
  assert.throws(()=>cutExactItisShell(raw('39_-25')),/aperture tile/)
  assert.throws(()=>cutExactItisShell(raw('38_-25')),/aperture shell/)
  assert.throws(()=>correctItisTrench(raw('36_-23'),new Map([['36_-23',[[4050,570,527]]]])),/source height/)
})

test('moved mall clears the existing D aperture and platform while retaining adjacent walls',{skip:!root},async()=>{
  const tile=(await candidateItis(read)).get('39_-25')!
  const mall=tile.buildings.find(o=>o.id===dStudyCut.owner)!
  const source=raw(tile.key).buildings.find(o=>o.id===dStudyCut.owner)!
  assert.deepEqual(mall.tri,source.tri)
  const scoped=new Set([147,148,296,297,298,444])
  const mesh=mall.renderTri!
  const retained=new Set<number>()
  for(const [i,id] of mall.renderSource!.entries())if(!scoped.has(id)){
    retained.add(id)
    assert.deepEqual([...mesh.slice(i*9,i*9+9)],[...source.tri.slice(id*9,id*9+9)])
  }
  assert.equal(retained.size,445-scoped.size)
  const point=(i:number)=>new Vector3(tile.x+96+mesh[i]*.01,mesh[i+1]*.01,tile.z+96+mesh[i+2]*.01)
  function wall(a:Point,b:Point){
    const from=new Vector3(...itisWorld(a)),to=new Vector3(...itisWorld(b))
    const ray=new Ray(from,to.clone().sub(from).normalize()),hit=new Vector3()
    for(let i=0;i<mesh.length;i+=9)
      if(ray.intersectTriangle(point(i),point(i+3),point(i+6),false,hit)&&hit.distanceTo(from)<from.distanceTo(to))return true
    return false
  }
  for(const h of [6.61,7.96,8.48]){
    for(const z of [16.95,18.82,20.24])assert.ok(!wall([50,h,z],[53,h,z]))
    for(const x of [52,65,88,89.3,112.55,130])assert.ok(!wall([x,h,14.4],[x,h,16.3]))
  }
  assert.ok(wall([50,7.96,21],[53,7.96,21]))
  assert.ok(wall([52,10,14],[52,10,16]))
  assert.ok(wall([133,7.96,14],[133,7.96,16]))
  for(const x of [110.9,112.55,114.3])assert.equal(wall([x,12,14],[x,12,16]),x!==112.55)
  for(const dx of [-1,0,1])for(const y of [10.91,12,13.42])
    assert.ok(!wall([112.567+dx,y,13.4],[112.567+dx,y,16.3]))
  for(const y of [10.89,13.44])assert.ok(wall([112.567,y,13.4],[112.567,y,16.3]))
})

test('all candidate trench targets match the archive and clear both M300 directions',{skip:!root||!geometryDir},async()=>{
  const fitted=await candidateItis(read)
  const {data}=geometry([])
  const rows=new Map<string,[Tile,Tile]>()
  let count=0
  for(const [key,tile] of fitted){
    if(!tile.fineTerrain)continue
    const before=raw(key)
    const archive=decodeTile(read('trunk/tiles/'+key+'.rc'),key,'hPlanes')
    for(const [i,h] of tile.h.entries())if(h!==before.h[i]){
      assert.ok(h<before.h[i])
      if(key==='36_-23'&&i===4050)assert.deepEqual([archive.h[i],before.h[i],h],[570,569,527])
      else assert.equal(before.h[i],archive.h[i])
      count++
    }
    rows.set(key,[before,tile])
  }
  assert.equal(count,1030)
  for(const [,tile] of rows.values())for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]]){
    const key=(tile.i+dx)+'_'+(tile.k+dz)
    const next=fitted.get(key)??raw(key)
    for(let i=0;i<=SIZE;i++){
      const index=(x:number,z:number)=>z?(z>0?SIZE:0)*(SIZE+1)+i:i*(SIZE+1)+(x>0?SIZE:0)
      assert.equal(tile.h[index(dx,dz)],next.h[index(-dx,-dz)],tile.key+' / '+key+' at '+i)
    }
  }
  let tests=0,oldWheels=0,oldSkirts=0,min=Infinity
  for(const dir of [0,1] as const){
    const rail=alignment(data.directions[dir],data.stations)
    const portal=dir===0?21129.143852:281.940674,sign=dir===0?-1:1
    for(let at=-45;at<=149;at+=.10)for(const car of [-33.11,-11.055,11.055,33.11]){
      const q=portal+sign*at+car
      const a=rail.pose(q-7.85),b=rail.pose(q+7.85)
      // Same two bogies and carried frame as the native M300, including grade.
      const forward=new Vector3(b.x-a.x,b.y-a.y,b.z-a.z).normalize()
      const right=new Vector3(-forward.z,0,forward.x).normalize()
      const up=right.clone().cross(forward)
      const mid=new Vector3((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5)
      const testFoot=(kind:'wheel'|'skirt'|'axle',x:number,y:number,u:number)=>{
        const travel=at+sign*(car+u)
        // The real upper deck before this line is not lower street
        // geometry. Its underside is separately checked in cover QA.
        if(travel<.1||travel>145)return
        const p=mid.clone().addScaledVector(right,x).addScaledVector(up,y).addScaledVector(forward,u)
        const [before,after]=rows.get(cellKey(p.x,p.z))!
        const old=localSurface(before,p.x,p.z).y,h=localSurface(after,p.x,p.z).y
        tests++
        if(old>p.y){if(kind==='wheel')oldWheels++;else if(kind==='skirt')oldSkirts++}
        min=Math.min(min,p.y-h)
        assert.ok(h<=p.y-.015,JSON.stringify({dir,travel,kind,old,after:h,pos:[p.x,p.y,p.z]}))
      }
      for(const x of [-1.555,-1.16,-.77,-.39,0,.39,.77,1.16,1.555])
        for(let front=-10.64;front<=10.66;front+=1.33)testFoot('skirt',x,.585,front)
      for(const end of [-1,1]){
        for(const x of [-1.235,-.92,-.62,-.31,0,.31,.62,.92,1.235])for(const offset of [-1.62,-.81,0,.81,1.62])testFoot('axle',x,.215,end*7.85+offset)
        for(const x of [-.84,-.74,.74,.84])for(const wheel of [-1,1])
          for(const [offset,y] of [[-.36,.19],[-.18,.025],[0,-.015],[.18,.025],[.36,.19]])testFoot('wheel',x,y,end*7.85+wheel+offset)
      }
    }
  }
  assert.ok(oldWheels>500&&oldSkirts>50&&tests>2e6)
  console.log('Candidate Itis M300 clearance',JSON.stringify({tests,min,oldWheels,oldSkirts,allCells:[...rows.keys()]}))
})

const hertsi=process.env.MATINKYLA_HERTSI_CANDIDATE
test('combined candidate fits Itäkeskus without hiding outstanding release checks',{skip:!hertsi},async()=>{
  const report=await fittedAudit(process.env.METRO_LOCAL??'.local',hertsi!)
  assert.equal(report.stagedHandoffs,0)
  assert.deepEqual(report.fittedTiles.sort(),['36_-23','37_-23','37_-24','39_-25'])
  assert.deepEqual(report.hertsi.map(e=>e.after.filter(p=>p.blockedAt===null).length),[6,6,6,6])
  assert.deepEqual(report.entrances.filter(e=>!e.before.collision&&e.after.collision),[])
  assert.deepEqual(report.missingPackedEntrances,['2000106','2000105','2000104'])
  assert.equal(report.notDeployable,true)
})

const staged=process.env.MATINKYLA_DOOR_CANDIDATE
test('staged western crossings clear the compact map while track inventory stays separate',{skip:!staged},async()=>{
  const report=await fittedAudit(process.env.METRO_LOCAL??'.local',staged!)
  assert.equal(report.stagedHandoffs,6)
  assert.equal(report.westernThresholds.filter(d=>d.kind==='handoff'&&!d.fitted.collision).length,6)
  assert.deepEqual(report.missingPackedEntrances,['2000106','2000105','2000104'])
  assert.equal(report.notDeployable,true)
})
