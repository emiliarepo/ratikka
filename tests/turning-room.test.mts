import test from 'node:test'
import assert from 'node:assert/strict'
import {createTraffic,overlaps,type RoadStart} from '../web/life/traffic/index.js'

// Two approaches to the same lane, translated by (2060, -1140).
// The first car wakes at the edge of the simulation while the second turns.
const roads=[
  [[-8.09,-7.06],[-5.4,-.28],[-5.03,.65],[-4.48,1.95],[-3.78,3.4],[-2.32,6.06]],
  [[4.37,-4.93],[-3.22,.26],[-3.74,.79],[-3.98,1.42],[-4,2.14],[-3.84,2.91],
    [-3.55,3.72],[-3.16,4.53],[-2.32,6.06]]
]
const car=[...roads.map(path=>[...path,[-1.51,7.5],[-.73,8.84],[.57,10.96],[1.52,12.41],[3.21,14.88],[70,110]]),
  [[2000,0],[6000,0]]].map((path,i)=>{
  const p=path.map(([x,z])=>[x,0,z] as const)
  return {w:i+1,v:8.33,p,next:[[i,[p.at(-1)!,[100,0,200],p[0]]] as const]}
})

// Distance culling is enabled at 320 drivers. The rest stay out of range.
const remote=Array.from({length:318},(_,i):RoadStart=>({id:i+10,kind:'car',edge:2,s:i*10,speed:0}))
for(const [offset,blocked] of [[0,true],[-.1,true],[.1,true],[-4,false]] as const){
  test('a rejoining driver leaves turning room at approach offset '+offset,()=>{
    const traffic=createTraffic({version:1,modes:{car}},{surface:()=>null},{},[
      {id:1,kind:'car',edge:0,s:4.806429038453373+offset,speed:5.529942679139257},
      {id:2,kind:'car',edge:1,s:8.755691055202647,speed:4.364241939215646},...remote
    ])
    // Drivers return only at the edge of the view, so the player looks on from there.
    const focus={x:0,z:0},player={x:-332,z:0}
    traffic.advance(0,[],{x:385,z:0})
    const inspect=()=>traffic.inspect(focus,150).map(a=>({...a,y:0,h:2.4,w:.97}))
    assert.deepEqual(inspect().map(a=>a.id),[2])
    traffic.advance(0,[],player)
    assert.deepEqual(inspect().map(a=>a.id),blocked?[2]:[1,2])
    for(let i=0;i<80;i++){
      traffic.advance(.1,[],player)
      const [a,b]=inspect()
      if(b)assert.ok(!overlaps(a,b,.2),'body clearance')
    }
    const cars=inspect()
    assert.equal(cars.length,2)
    assert.ok(cars.every(a=>a.z>15),JSON.stringify(cars))
  })
}

// Opposite lanes on a bend. Neither driver blocks the first two metres
// at rejoin, but the rear of the bus needs space farther round the bend.
function lane(points:number[][]){
  const p=points.map(([x,z])=>[x,0,z] as const)
  return {w:1,v:8.33,p,next:[[0,[p.at(-1)!,[100,0,100],p[0]]] as const]}
}
const bend={
  bus:[lane([[4.59,6.67],[2.63,4.85],[.83,2.33],[-.51,-2.38],[-1.6,-41.41],[-2.06,-57.74]])],
  car:[lane([[-5.22,-61.65],[-4.65,-41.34],[-3.54,-1.92],[-1.97,3.67],[.33,6.88],[2.42,8.82],
    [9.1,12.2],[65,34]]),...car.slice(1)]
}
for(const hz of [15,60])for(const offset of [-15,-.1,0,.1]){
  test('an opposing bus and car clear the bend at '+hz+' Hz, car offset '+offset,()=>{
    const traffic=createTraffic({version:1,modes:bend},{surface:()=>null},{},[
      {id:1,kind:'bus',edge:0,s:7.4764,speed:4.6833},
      {id:2,kind:'car',edge:0,s:59.6493+offset,speed:6.7729},...remote
    ])
    const focus={x:0,z:0},player={x:0,z:332},inspect=()=>traffic.inspect(focus,150)
    traffic.advance(0,[],{x:0,z:-390})
    assert.deepEqual(inspect().map(a=>a.id),[2])
    traffic.advance(0,[],player)
    if(offset===-15)assert.equal(inspect().length,2,'room to pass immediately')
    for(let i=0;i<10*hz;i++){
      traffic.advance(1/hz,[],player)
      const [a,b]=inspect()
      if(b)assert.ok(!overlaps({...a,y:0,h:6,w:1.28},{...b,y:0,h:2.4,w:.97},.2),'body clearance')
    }
    const [bus,car]=inspect()
    assert.ok(bus?.z<-12&&car?.z>13,JSON.stringify([bus,car]))
  })
}
