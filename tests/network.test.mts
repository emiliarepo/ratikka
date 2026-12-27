import test from 'node:test'
import assert from 'node:assert/strict'
import {Points,Route,angle,type Stop} from '../web/core/route.js'
import {Levels,contains,type Platform} from '../web/town/ground/spatial.js'
import {x54} from '../web/vehicles/artic/interior.js'
import {measurements} from '../qa/headways.mjs'
import type {AuditCrossing} from '../qa/waychecks/paths.mjs'
import {doorsAt,meshHit,pasilaMesh,requiredSpans,scan,stream,structures,surface} from '../qa/network.mjs'

const stop:Stop={name:'Station',s:30,side:1,code:'T'}
function straight(){
  return new Route('99-1',{line:'99',length:60,first:17,last:43,stops:[stop],
    points:Array.from({length:61},(_,x)=>[x,5,0]),speed:Array(61).fill(25)})
}
const dry=()=>({y:4.96,medium:4.96,far:4.96,wet:false})
const empty=()=>({y:-Infinity,overhead:Infinity})
const platforms:Platform[]=[{track:'other',side:1,width:2,start:10,end:50,points:Array.from({length:21},(_,i)=>[10+i*2,5,0,1,0])}]
const world={angle,portals:x54.portals,levels:new Levels({bridges:[],platforms}),ground:dry,deck:empty,building:()=>null}

test('directed scan catches adjacent chainage, posture and running-height intrusions',()=>{
  const r=straight(),paths={bridges:[]}
  const good=scan(r,paths,world)
  assert.deepEqual(good.failures,[])
  assert.equal(good.doors[0].reachable,5)
  const kinked=[...r.points]
  kinked[20][2]=1.2
  Object.assign(r,{points:Points.of(kinked)})
  const result=scan(r,paths,{...world,building:(x,z)=>x>33&&x<34&&z>1?{id:'b1'}:null})
  for(const name of ['adjacentErrorMm','turnRad','carYawPerM','buildingM'])
    assert.ok(result.failures.some(f=>f.name===name),name)
  assert.ok(result.warnings.some(f=>f.name==='buildingM'&&f.detail&&typeof f.detail==='object'&&f.detail.id==='b1'))
  const building=result.failures.find(f=>f.name==='buildingM')
  assert.ok(building&&building.end<34)
})

test('portal reach uses physical side and height even on shared platforms',()=>{
  const r=straight()
  assert.equal(doorsAt(r,{...stop,side:-1},world).reachable,0)
  const levels=new Levels({bridges:[],platforms:[{...platforms[0],points:[[10,6,0,1,0],[50,6,0,1,0]]}]})
  assert.equal(doorsAt(r,stop,{portals:x54.portals,levels}).reachable,0)
  const report=scan(r,{bridges:[]},{...world,levels})
  assert.equal(report.failures[0].name,'noLanding')
})

function probe(ground:Parameters<typeof surface>[1]['ground'],deck:Parameters<typeof surface>[1]['deck'],id:string){
  const r=straight(),stats=measurements(r),review=measurements(r)
  surface({...r.pose(30),s:30},{ground,deck},id,{},stats.check,review.check)
  return [stats,review].map(m=>m.report().failures.map(f=>f.name))
}

test('wet cells, absent cells and dry infill cannot replace a required deck',()=>{
  const id='w1103242090',valid=()=>({id,y:4.965,overhead:Infinity})
  for(const ground of [()=>null,()=>({...dry(),wet:true}),dry]){
    assert.deepEqual(probe(ground,valid,id),[[],[]])
    assert.deepEqual(probe(ground,empty,id)[0],['missingSupport'])
  }
  for(const ground of [()=>null,dry])assert.deepEqual(probe(ground,()=>({id,y:4.8,overhead:Infinity}),id)[0],['gapMm'])
  assert.deepEqual(probe(()=>({...dry(),far:5}),()=>({id,y:5,overhead:Infinity}),id),[['deckMm'],['farMm']])
  assert.deepEqual(probe(()=>({...dry(),y:5}),valid,id)[0],['terrainMm'])
})

test('overhead deck does not conceal lower support, low soffits fail',()=>{
  const face=(way:string,y:number):AuditCrossing=>({way,depth:.5,outline:[[27,-2],[33,-2],[30,2]],
    faces:[[7,way,[27,y,-2,33,y,-2,30,y,2]]]})
  for(const [h,expected] of [[11,[]],[9,['overheadDeficitM']]] as const){
    const deck=structures({bridges:[],routes:{},crossings:[face('low',4.965),face('high',h)]},
      {fitBridges:()=>[],deck:()=>assert.fail('No bridge deck expected'),contains})
    assert.deepEqual(probe(()=>null,deck,'low')[0],expected)
  }
})

test('Pasila uses the rotated frame and the physical quad diagonal',()=>{
  const row=(u:number)=>[u,...Array.from({length:13},(_,k)=>k-6),...Array(13).fill(30),-5.5]
  const rows=[row(0),row(1)]
  rows[1][21]=31
  const mesh=pasilaMesh({rows,way:'w155457229'})
  const c=Math.cos(.233),s=Math.sin(.233)
  for(const [u,v] of [[.25,.75],[.75,.25],[.5,.5]]){
    const p=mesh.top(-700+c*u+s*v,-3133-s*u+c*v)
    assert.equal(p.id,'w155457229')
    assert.ok(Math.abs(p.y-(30+Math.min(u,v)))<1e-8)
  }
  assert.throws(()=>pasilaMesh({rows:[row(0),row(2)],way:'w155457229'}),/Invalid Pasila/)
})

test('11 requires all shared sea spans and northern structures without inheriting line 12 chainage',()=>{
  const r={key:'11-0',line:'11',nearest:(x:number,_z:number)=>({s:x,distance:0})}
  const b={way:'w1182055791',points:[[20,0,0],[5,0,0]],r0:777,r1:800} satisfies Parameters<typeof requiredSpans>[1][number] & {r0:number;r1:number}
  const {ids,spans}=requiredSpans(r,[b])
  assert.equal(ids.length,7)
  assert.deepEqual(spans[0],{id:b.way,a:6,b:19})
  assert.ok(ids.includes('w1184171057')&&ids.includes('w637973481'))
})

test('mesh vertical intervals distinguish an open passage from an occupied floor',()=>{
  const face=(y:number)=>[0,y,0,100,y,0,0,y,100]
  const solid={x:0,z:0,triangles:[...face(900),...face(1500)]}
  assert.equal(meshHit(solid,.2,.3,5),'clear')
  assert.equal(meshHit(solid,.2,.3,6),'inside')
  assert.equal(meshHit({...solid,triangles:face(900)},.2,.3,6),'review')
})

test('stream validates seams, wet material, negative cells and cross-cell footprints',()=>{
  const meta={tileSize:192,version:1,sea:.2,cells:['-1_0','0_0']}
  const heights=new Int16Array(193**2).fill(400)
  const tile={version:1,k:0,factor:1,h:Buffer.from(heights.buffer).toString('base64'),
    ground:Buffer.alloc(194**2,255).toString('base64'),blocked:Buffer.alloc(Math.ceil(193**2/8)).toString('base64')}
  const b={id:'b',base:4,top:7,rings:[[[[-1,0],[1,0],[1,2],[-1,2]]]]}
  const read=(name:string)=>name.includes('-1')?{...tile,i:-1,buildings:[b]}:{...tile,i:0,buildings:[]}
  const city=stream(meta,read,contains)
  assert.equal(city.ground(-.01,1)?.wet,true)
  assert.equal(city.building(.1,1,4)?.id,'b')
  assert.equal(city.building(.1,1,8),undefined)
  const far=stream(meta,read,contains,i=>i===0)
  assert.equal(far.cells,2)
  assert.equal(far.ground(-.01,1),null)
  assert.ok(far.ground(.01,1))
  heights[0]++
  assert.throws(()=>stream(meta,name=>name.includes('-1')?read(name):
    {...read(name),h:Buffer.from(heights.buffer).toString('base64')},contains,i=>i>0),/seam/)
})

test('where a stair starts above a low deck, people stand on the one they can step onto',()=>{
  const square=(way:string,x0:number,x1:number,y:number)=>({way,axis:[x0,0,1,0,x1-x0,y,y,0],outline:[[x0,-1],[x1,-1],[x1,1],[x0,1]],
    rim:[[x0,y,-1,0],[x1,y,-1,0]],faces:[]})
  const levels=new Levels({bridges:[],platforms:[],crossings:[square('path',0,10,5),square('step',2,3,5.3),square('landing',2,3,6.2)]})
  const under=(x:number,near:number)=>levels.secondary(x,0,near)?.source
  assert.equal(under(1,5),'path')
  assert.equal(under(2.5,5),'step')
  assert.equal(under(2.5,6),'landing')
  // Too far above and below.
  assert.equal(under(2.5,9),undefined)
})
