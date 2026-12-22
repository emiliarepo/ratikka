import test from 'node:test'
import assert from 'node:assert/strict'
import {bodySections} from '../web/travel/duties.js'
import {lengths} from '../web/vehicles/saloon/layout.js'
import {Route,type Point} from '../web/core/route.js'
import {createTraffic,overlaps} from '../web/life/traffic/index.js'

function track(key:string,point:(s:number)=>Point){
  const points=Array.from({length:201},(_,i)=>point(i-100))
  return new Route(key,{length:200,first:0,last:200,points,speed:points.map(()=>40),stops:[]})
}

const bend=track('bend',s=>{
  // A 23 m radius turn with straight approaches at either end.
  const angle=Math.max(-1.06,Math.min(.33,s/23)),straight=s-23*angle
  return [1.5+23*(1-Math.cos(angle))+straight*Math.sin(angle),0,23*Math.sin(angle)+straight*Math.cos(angle)]
})
const branch=track('branch',s=>[s/Math.sqrt(5)-2,0,2*s/Math.sqrt(5)])
const roads:Point[][]=[
  [[30,0,-36],[2,0,-17],[-2,0,-14.5],[-8,0,-7.5],[-9,0,-6],[-7,0,-1],[25,0,110]],
  [[-13,0,-14],[-11,0,-9.7],[-10,0,-8],[-8,0,-6],[2,0,-7],[100,0,-56]]
]
type Edge=NonNullable<Parameters<typeof createTraffic>[0]['modes']['car']>[number]
const car=roads.map((p,i):Edge=>({w:i+1,v:5,p,next:[[i,[p.at(-1)!,[200,0,200],p[0]]]]}))

for(const dwell of [0,5,15,30]){
  test('a queue beside a bend leaves the shared lane clear after '+dwell+' s dwell',()=>{
    const traffic=createTraffic({version:1,modes:{car}},{surface:()=>null},{bend,branch},[
      {id:1,kind:'car',edge:0,s:0,speed:0},
      {id:2,kind:'car',edge:1,s:0,speed:4}
    ])
    const tram={key:'bend',s:65,speed:0,doors:dwell?1:0}
    const focus={x:0,z:0}
    const release=dwell*10
    // Both cars wait for the same turning tram. Count their clearance
    // time from its departure and check bodies during the dwell too.
    for(let i=0;i<release+340;i++){
      traffic.advance(.1,[tram])
      const [a,b]=traffic.inspect(focus,Infinity).map(p=>({...p,y:0,h:2.4,w:.97}))
      const bodies:Parameters<typeof overlaps>[0][]=bodySections(bend,tram.s,lengths).map((p,j)=>({...p,h:lengths[j]/2,w:1.35,
        tx:-Math.sin(p.yaw),tz:-Math.cos(p.yaw)}))
      bodies.push({...bend.pose(tram.s),h:17,w:1.35})
      assert.ok(!overlaps(a,b)&&!bodies.some(body=>overlaps(a,body)||overlaps(b,body)),'vehicle contact')
      if(i<release){
        assert.ok(a.x>25&&a.z< -30,'the approaching car must wait before the bend')
        continue
      }
      if(i===release+190)assert.ok((a.speed??0)>0&&(b.speed??0)>0,'both queues must have restarted')
      tram.doors=0
      const room=traffic.room(tram)
      assert.ok(room>2,'an admitted car blocked the tram after departure')
      tram.speed=Math.min(3,tram.speed+.1,Math.sqrt(2*room),room*10)
      tram.s+=tram.speed*.1
    }
    const [turning,crossing]=traffic.inspect(focus,Infinity)
    assert.ok(tram.s>125&&turning.z>10&&crossing.x>15,JSON.stringify({tram,turning,crossing}))
  })
}
