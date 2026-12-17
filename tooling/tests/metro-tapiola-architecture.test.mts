import assert from 'node:assert/strict'
import {test} from 'node:test'
import {galleryCells} from '../web/metro/tapiola/cells.js'
import {helmakujaLiftEvidence,tapiolaEntrances,tapiolaId,tapiolaPlan} from '../web/metro/tapiola/layout.js'
import type {Point} from '../web/metro/stations/frame.js'

const levels={platform:-30,hall:-23.2,westHalf:-15,terminal:4}
const close=(a:number,b:number,msg='')=>assert.ok(Math.abs(a-b)<.02,msg+' '+a+' → '+b)
function length(points:Point[]){
  return points.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-points[i][0],p[2]-points[i][2]),0)
}

test('Tapiola remains an opt-in architecture fixture with published named levels',()=>{
  assert.equal(tapiolaId,'2000103')
  assert.deepEqual(tapiolaEntrances.map(e=>[e.id,e.label,e.level]),[
    ['n5002657888','A','T'],['n4104748835','B','2'],['n6295234700','G','U'],['n6901808975','H','1']
  ])
  assert.equal(tapiolaPlan(levels).ledges.length,0,'never infer an elevated floor from a stored node')
  const lower=tapiolaEntrances.find(e=>e.label==='G')!
  assert.ok(!tapiolaPlan(levels).rooms.some(r=>r.waypoints.some(p=>p[0]===lower.at[0]&&p[2]===lower.at[1])),
    'do not join the bus-level hall onto the lower street doorway')
  const profile=tapiolaPlan({...levels,helmakuja:8.097,sammonsilta:12})
  assert.deepEqual(profile.ledges.map(p=>[p.label,p.level,p.source]),[['B','2',629358010],['H','1',737205992]])
  assert.throws(()=>tapiolaPlan({...levels,helmakuja:7,sammonsilta:7}),/Invalid Tapiola level sequence/)
  assert.throws(()=>tapiolaPlan({...levels,hall:-22}),/flight exceeds fitted envelope/)
})

test('the mapped hall endpoints connect to a shared L floor and the bank gradients clear their fitted cap',()=>{
  const plan=tapiolaPlan(levels)
  const {walkable}=galleryCells(plan.rooms)
  const byId=Object.fromEntries(plan.rooms.map(p=>[p.id,p]))
  assert.equal(byId.overlook.source[0],474426741)
  const corridor=byId.overlook.waypoints
  close(length(corridor),118.57,'middle gallery segment')
  for(const [id,d] of [
    ['westLower',14.062],['eastLower',16.583],['westUpper2',17.431],
    ['westUpper',35.695],['eastUpper',53.27]
  ] as const){
    const bank=plan.banks.find(b=>b.id===id)!
    close(length([bank.low,bank.high]),d,id)
    if(bank.kind==='upper')assert.ok(walkable(bank.low),'lower upper-bank landing '+id)
    assert.ok(walkable(bank.high),'upper landing '+id)
  }
  for(const r of plan.rooms){
    for(let i=1;i<r.waypoints.length;i++){
      const a=r.waypoints[i-1],b=r.waypoints[i]
      for(let j=0;j<=32;j++){
        const f=j/32
        assert.ok(walkable([a[0]+(b[0]-a[0])*f,a[1],a[2]+(b[2]-a[2])*f]),'uncovered '+r.id+' '+i)
      }
    }
  }
})

test('shared floors have no doubled fill and no internal boundary across the long aisle',()=>{
  const {cells,boundary,walkable}=galleryCells(tapiolaPlan(levels).rooms)
  function inside(p:Point,q:Point[]){
    return q[0][1]===p[1]&&q.every(([x,,z],i)=>{
      const [u,,v]=q[(i+1)%q.length]
      return (u-x)*(p[2]-z)-(v-z)*(p[0]-x)>1e-8
    })
  }
  const cover=cells.flatMap(c=>c.cover)
  let seed=81259,verified=0
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(const y of [levels.hall,levels.terminal,levels.westHalf])for(let n=0;n<3500;n++){
    const p:Point=[-7971+next()*153,y,-612+next()*72]
    if(!walkable(p))continue
    assert.equal(cover.filter(q=>inside(p,q)).length,1,'coplanar gap or duplicate '+p.join(','))
    verified++
  }
  assert.ok(verified>200)
  const plan=tapiolaPlan(levels), [start,end]=plan.rooms.find(r=>r.id==='overlook')!.waypoints
  const x=end[0]-start[0],z=end[2]-start[2],d=Math.hypot(x,z)
  for(const {a,b} of boundary)if(a[1]===levels.hall){
    const p=[(a[0]+b[0])/2-start[0],(a[2]+b[2])/2-start[2]]
    const u=(p[0]*x+p[1]*z)/d,v=(p[0]*z-p[1]*x)/d
    if(u>5&&u<d-6)assert.ok(Math.abs(v)>1.59,'ghost wall crosses the common walk aisle')
  }
})

test('the east L apron reaches the useful comb width without moving either lower bank',()=>{
  const plan=tapiolaPlan(levels)
  const {walkable}=galleryCells(plan.rooms)
  const east=plan.banks.find(b=>b.id==='eastLower')!,west=plan.banks.find(b=>b.id==='westLower')!
  assert.deepEqual(east.high,[-7834.194,levels.hall,-603.643])
  assert.deepEqual(west.high,[-7940.395,levels.hall,-573.052])
  const [x,y,z]=east.high,len=length([east.low,east.high])
  const ax=(x-east.low[0])/len,az=(z-east.low[2])/len
  for(const s of [-1.75,0,1.75])for(const offset of [s-.28,s,s+.28])for(const meters of [.18,.27,1.15]){
    assert.ok(walkable([x+meters*ax-offset*az,y,z+meters*az+offset*ax]),
      'apron must meet each lower bank lane without an unsupported narrow side')
  }
})
test('the photographed lift documents 1–L and 1–T without a direct metro or active street U link',()=>{
  assert.deepEqual(helmakujaLiftEvidence.approaches,['1↔T','1↔L'])
  assert.deepEqual(helmakujaLiftEvidence.mappedService,['1','T','L'])
  assert.deepEqual(helmakujaLiftEvidence.panelOnly,['U'])
  assert.equal(helmakujaLiftEvidence.enabled,false)
  assert.equal(helmakujaLiftEvidence.surveyedGeometry,false)
})
