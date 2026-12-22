import test from 'node:test'
import assert from 'node:assert/strict'
import {Route} from '../web/core/route.js'
import {trainBody} from '../web/life/traffic/clearance.js'
import {createTraffic,overlaps} from '../web/life/traffic/index.js'

// Two curved approaches to a shared junction, in local metres. The
// tram on the south approach cannot start until car 2 leaves. Car 2
// must wait for car 1 to turn across the west approach.
function route(key:string,samples:number[][]){
  const length=3*(samples.length-1)
  return new Route(key,{length,first:0,last:length,stops:[],
    points:samples.map(([x,z])=>[x,0,z]),speed:samples.map(()=>40)})
}
const south=route('south',[
  [21.4,52.8],[20.3,50],[19.1,47.3],[18,44.5],[16.9,41.7],[15.9,38.9],
  [15,36],[14.1,33.2],[13.2,30.3],[12.3,27.4],[11.3,24.6],[10.5,21.7],
  [9.6,18.9],[8.7,16],[7.8,13.1],[6.9,10.3],[6,7.4],[4.9,4.6],
  [3.8,1.8],[2.7,-1],[1.5,-3.7],[.1,-6.4],[-1.5,-8.9],[-3.1,-11.4],
  [-4.9,-13.9],[-6.6,-16.3],[-8.3,-18.8],[-10,-21.3],[-11.8,-23.7],[-13.5,-26.2],
  [-15.2,-28.6],[-16.9,-31.1],[-18.6,-33.5]
])
const west=route('west',[
  [54.9,-25.9],[52.3,-24.5],[49.7,-23],[47.1,-21.5],[44.5,-20],[41.9,-18.5],
  [39.3,-17],[36.7,-15.5],[34.1,-14.1],[31.5,-12.6],[28.9,-11.1],[26.3,-9.6],
  [23.7,-8.1],[21.1,-6.5],[18.6,-4.9],[16.2,-3.1],[13.9,-1.1],[11.9,1.1],
  [10.1,3.5],[8.7,6.1],[7.7,8.9],[6.9,11.8],[6.6,14.8],[6.6,17.8],
  [7,20.8],[7.3,23.8],[7.9,26.7],[8.8,29.6],[9.7,32.4],[10.6,35.3],
  [11.6,38.1],[12.5,41],[13.5,43.8]
])
const roads=[
 [
  [-4.5,2.3],[-3.5,4.5],[-3.1,5.2],[-2.6,5.8],[-2.1,6.3],[-1.5,6.6],
  [-.8,6.6],[9.4,5.6],[10.1,5.4],[11.4,4.8],[19.6,1.2],[21.3,.5],
  [23.5,-.6],[85,-31]
],
 [
  [4.9,-1.5],[-1.2,5.5],[-1.5,6.1],[-1.7,6.8],[-1.7,7.5],[-1.7,7.9],
  [-1.6,8.2],[-1.3,9],[.1,12.1],[4.6,27],[4.9,28.5],[6,37],
  [16,85]
]
].map(row=>row.map(([x,z])=>[x,0,z] as const))
const car=roads.map((p,i)=>({w:i,v:5,p,next:[[i,[p.at(-1)!,[200,0,200],p[0]]] as const]}))
const obstacles=[south,west].flatMap(route=>{
  const {parts,spec}=trainBody(route,30,'x34')
  return parts.map((p,i)=>({x:p.x,y:p.y,z:p.z,tx:-Math.sin(p.yaw),tz:-Math.cos(p.yaw),
    h:spec.lengths[i]/2,w:spec.width/2}))
})

for(const shift of [-.1,0,.1])for(const mode of ['idle','doors','claim']){
  test('turn across a second tram approach · '+mode+' at '+shift+' m',()=>{
    const traffic=createTraffic({version:1,modes:{car}},{surface:()=>null},{south,west},[
      {kind:'car',edge:0,id:1,s:1.28+shift,speed:0},
      {kind:'car',edge:1,id:2,s:3.65,speed:0}
    ])
    const leader={key:'south',s:30,speed:0,stock:'x34' as const,doors:0}
    const other={...leader,key:'west'}
    const inspect=()=>traffic.inspect({x:0,z:0},120).map(p=>({...p,y:0,h:2.4,w:.97}))
    const release=mode==='idle'?0:40
    traffic.advance(0,[leader,other])
    assert.equal(traffic.room(leader),0)
    for(let i=0;i<release+120;i++){
      traffic.room.claim(leader,1)
      if(mode==='claim'&&i<release)traffic.room.claim(other,1)
      other.doors=mode==='doors'&&i<release?1:0
      traffic.advance(.1,[leader,other])
      const cars=inspect()
      assert.equal(cars.length,2)
      assert.ok(!overlaps(cars[0],cars[1],0))
      assert.ok(cars.every(p=>obstacles.every(q=>!overlaps(p,q,0))))
      if(i<release)assert.equal(traffic.room(leader),0,'active west approach must retain priority')
    }
    const [turn,cross]=inspect()
    assert.ok(turn.x>25&&cross.z>20,'both drivers can leave after the west approach goes idle')
    assert.ok(traffic.room(leader)>15)
  })
}
