import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Point} from '../web/core/route.js'
import {createTraffic,overlaps,type RoadStart} from '../web/life/traffic/index.js'

type Edge=NonNullable<Parameters<typeof createTraffic>[0]['modes']['car']>[number]
function track(x:number){
  const points=Array.from({length:101},(_,i):Point=>[x-(i-50)*.245,0,i-50])
  return new Route(String(x),{length:100,first:0,last:100,points,speed:points.map(()=>40),stops:[]})
}
const routes={a:track(1),b:track(4)}
const angle=Math.PI/40
function streets(radius:number):Edge[]{
  const p=Array.from({length:80},(_,i):Point=>[-radius*Math.cos((i+6)*angle),0,radius*Math.sin((i+6)*angle)])
  const q:Point[]=[[-9,0,6],[-9,0,190]]
  return [
    {w:1,v:5,p,next:[[0,[p.at(-1)!,p[0]]],[1,[p.at(-1)!,q[0]]]]},
    {w:2,v:5,p:q,next:[[1,[q[1],[100,0,200],q[0]]]]},
    {w:3,v:5,p:[[2000,0,0],[6000,0,0]],next:[[2,[[6000,0,0],[2000,0,0]]]]}
  ]
}
// The 61 m ring can fit three cars and a 36 m clear approach. The
// cyclist follows the outer lane across the same pair of tram tracks.
const radius=9.7
const modes={car:streets(radius),cycle:streets(radius+.85)}
for(const offset of [-.1,0,.1])for(const full of [true,false]){
  test('a returning car leaves the roundabout exit clear, offset '+offset+', full '+full,()=>{
    const starts:RoadStart[]=[]
    for(const [i,bearing] of [-.93,-.21,.72,Math.PI-.52,Math.PI+.12].entries()){
      if(!full&&i===2)continue
      const s=(bearing+(bearing<0?2*Math.PI:0)-6*angle)*(radius+(i===3?.85:0))
      starts.push({id:i+1,kind:i===3?'cycle':'car',edge:0,s:s+(i===0?offset:0),speed:0})
    }
    const count=starts.length
    // Enable distance culling without adding any local traffic.
    while(starts.length<320)starts.push({id:starts.length+10,kind:'car',edge:2,s:starts.length*10,speed:0})
    const sim=createTraffic({version:1,modes},{surface:()=>null},routes,starts)
    // Drivers return only at the edge of the view, so the player looks on from there.
    const focus={x:0,z:0},player={x:250,z:200},inspect=()=>sim.inspect(focus,180)
    sim.advance(0,[],{x:0,z:385})
    assert.equal(inspect().length,count-1)
    sim.advance(0,[],player)
    if(!full)assert.ok(inspect().some(a=>a.id===1),'free slot at rejoin')
    for(let i=0;i<360;i++){
      sim.advance(.1,[],player)
      const rows=inspect().map(a=>({...a,y:0,h:a.kind==='cycle'?1:2.4,w:a.kind==='cycle'?.38:.97}))
      for(const a of rows)for(const b of rows)if(a.id<b.id)assert.ok(!overlaps(a,b,.2),'body clearance')
    }
    assert.equal(inspect().length,count)
    assert.ok(inspect().every(a=>a.z>15),JSON.stringify(inspect()))
  })
}
