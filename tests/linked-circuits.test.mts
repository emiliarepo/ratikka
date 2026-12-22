import test from 'node:test'
import assert from 'node:assert/strict'
import {Route,type Point} from '../web/core/route.js'
import {createTraffic,overlaps,type RoadStart} from '../web/life/traffic/index.js'

type Edge=NonNullable<Parameters<typeof createTraffic>[0]['modes']['car']>[number]
function track(x:number,direction:number){
  const points=Array.from({length:101},(_,i):Point=>[x,0,direction*(i-50)])
  return new Route(String(x),{length:100,first:0,last:100,points,speed:points.map(()=>40),stops:[]})
}
const routes={a:track(-1.6,1),b:track(1.6,-1)}

// Two 47 m circles linked by opposing lanes across a double track.
// Each incoming driver turns off after the first arc, well before
// reaching the driver queued to leave the circle in the other lane.
const car:Edge[]=[]
for(const side of [1,-1]){
  const k=car.length
  const point=(x:number,z:number):Point=>[side*x,0,side*z]
  const circle=Array.from({length:49},(_,i)=>{
    const angle=-(i+4)*Math.PI/24
    return point(-9+7.5*(Math.cos(angle)-Math.cos(Math.PI/6)),7.5*Math.sin(angle))
  })
  const link=[point(-8,3.75),point(8,3.75)],out=[point(-16,-9),point(-199,-65)]
  car.push(
    {w:k,v:5,p:circle.slice(0,8),next:[[k+1,[circle[7],circle[8]]],[k+3,[circle[7],out[0]]]]},
    {w:k+1,v:5,p:circle.slice(8,40),next:[[k,circle.slice(39)],[k+2,[circle[39],link[0]]]]},
    {w:k+2,v:5,p:link,next:[[4-k,[link[1],point(9,3.75)]]]},
    {w:k+3,v:5,p:out,next:[[k+3,[out[1],point(-200,-150),out[0]]]]}
  )
}

for(const offset of [-1,0,2])for(const open of [true,false]){
  test('linked circles drain across the tracks, offset '+offset+', open '+open,()=>{
    const starts:RoadStart[]=[
      {id:1,kind:'car',edge:2,s:4,speed:3},
      {id:3,kind:'car',edge:6,s:4,speed:3},
      {id:11,kind:'car',edge:1,s:25-offset,speed:0}
    ]
    if(!open)starts.push({id:12,kind:'car',edge:5,s:25,speed:0})
    const sim=createTraffic({version:1,modes:{car}},{surface:()=>null},routes,starts)
    const focus={x:0,z:0}
    for(let i=0;i<300;i++){
      sim.advance(.1,[],focus)
      const rows=sim.inspect(focus,200).map(a=>({...a,y:0,h:2.4,w:.97}))
      assert.equal(rows.length,starts.length)
      for(const a of rows)for(const b of rows)if(a.id<b.id)assert.ok(!overlaps(a,b,.2),'body clearance')
    }
    for(const a of sim.inspect(focus,200)){
      const direction=a.id===1||a.id===11?1:-1
      assert.ok(direction*a.x>30,JSON.stringify(a))
    }
  })
}
