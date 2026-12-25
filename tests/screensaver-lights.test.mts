import test from 'node:test'
import assert from 'node:assert/strict'
import {district,stepAt,type Shell} from '../web/screensaver/lights/houses.js'
import {nest} from '../web/screensaver/lights/land.js'
import {STRIDE} from '../web/screensaver/lights/glow.js'
import {network,along,colours,type Way} from '../web/screensaver/lights/ways.js'
import {Flight,nameOf,placeOn} from '../web/screensaver/lights/flight.js'
import {busyAfter,type Light} from '../web/screensaver/lights/traffic.js'
import {landmarks,plain} from '../web/screensaver/lights/landmarks.js'

const way=(key:string,z:number,length=8000,line='4'):Way=>{
  const n=length/10,points=new Float32Array(3*(n+1))
  for(let i=0;i<=n;i++)points.set([i*10,3,z],3*i)
  return {key,line,colour:colours.tram,vehicle:28,length,step:10,points,stops:[{s:100,name:'Alku'},{s:7000,name:'Loppu (M)'}],bridges:[{name:'Pitkäsilta',a:300,b:500}]}
}
const square=(x:number,z:number,size:number,back=false):[number,number][]=>{
  const ring:[number,number][]=[[x,z],[x+size,z],[x+size,z+size],[x,z+size]]
  return back?ring.reverse():ring
}

test('houses come largest first, with their walls outwards whichever way the outline runs',()=>{
  const shells:Shell[]=[[2,14,'small',square(0,0,10).flat()],[0,30,'office',square(100,0,50,true).flat()],[0,9,'shed',square(300,0,4).flat()]]
  const made=district(shells)!
  assert.equal(made.own.length/3,8)
  assert.equal(made.own[0],30)
  assert.equal(made.index.length,12)
  // Twice the area seen from above has one sign for every house.
  for(const from of [0,4]){
    let turn=0
    for(let i=from;i<from+4;i++){const [x,z,a,c]=made.walls.subarray(4*i);turn+=x*c-a*z}
    assert.ok(turn>0)
  }
  assert.equal(made.steps[made.steps.length-1].walls,8)
  assert.ok(made.steps[0].walls<8)
  assert.equal(district([[0,1,'pier',square(0,0,50).flat()]]),undefined)
})
test('towers and landmarks get more light than plain houses',()=>{
  const flood=(kind:string,height:number)=>district([[0,height,kind,square(0,0,20).flat()]])!.own[2]
  assert.equal(flood('apartment',20),0)
  assert.ok(flood('office',90)>flood('office',50))
  assert.equal(flood('landmark',20),1)
})
test('far away only large houses are drawn',()=>{
  const pixel=.001
  assert.ok(stepAt(20000,pixel)<stepAt(4000,pixel))
  assert.equal(stepAt(0,pixel),5)
})
test('an island in the sea is land and a pond on it is water',()=>{
  const waters=nest([square(40,40,5),square(0,0,100),square(30,30,30)])
  assert.deepEqual(waters.map(({ring,islands})=>[ring[2][0],islands.length]),[[100,1],[45,0]])
})
test('two directions on one street make one line of light',()=>{
  const one=network([way('4-0',0)]),both=network([way('4-0',0),way('4-1',4)]),apart=network([way('4-0',0),way('4-1',60)])
  assert.equal(one.length,STRIDE)
  assert.equal(both.length,one.length)
  assert.equal(apart.length,2*one.length)
})
test('captions name the bridge or the next stop',()=>{
  const four=way('4-0',0),out=[0,0,0]
  assert.equal(placeOn(four,400),'Pitkäsilta')
  assert.equal(placeOn(four,2000),'Loppu')
  assert.equal(nameOf(four),'Line 4')
  assert.equal(nameOf(way('P-0',0,8000,'P')),'Train P')
  along(four,1234,out)
  assert.deepEqual(out,[1234,3,0])
  along(four,99999,out)
  assert.equal(out[0],8000)
})
test('a floodlit church takes the place of its plain box, and its neighbours stay',()=>{
  const box=(x:number,z:number,half:number):Shell=>[8,72,'civic',[x-half,z-half,x+half,z-half,x+half,z+half,x-half,z+half]]
  assert.ok(plain(box(345,-56,29))&&plain(box(190,-1590,24)))
  assert.ok(!plain(box(345+60,-56,25)))
  assert.ok(landmarks.length>8)
})
test('the map goes on when the city is busy again, and stays there',()=>{
  const day=86400,count=(clock:number)=>Math.max(0,(clock%day/3600-5)*50)
  const then=busyAfter(2*3600,count)
  assert.ok(then!==undefined&&count(then)>=60&&then<7*3600)
  assert.ok((busyAfter(7*day-60,count)??day)<7*3600)
  assert.equal(busyAfter(0,()=>20),undefined)
})
test('the camera never jumps, stops or flies into a house in an hour',()=>{
  let seed=7
  const random=()=>(seed=seed*16807%2147483647)/2147483647
  const ways=[way('4-0',0),way('4-1',900),way('6-0',-1500,9000,'6')],lights=new Map<string,Light>()
  for(const [i,w] of ways.entries())lights.set('t'+i,{id:'t'+i,way:w,s:0,speed:8,line:w.line,shown:1,here:true})
  const flight=new Flight({ways,lights},random)
  let last:number[]|undefined,before:number[]|undefined
  const captions=new Set<string|undefined>()
  for(let i=0;i<3600*30;i++){
    for(const light of lights.values())light.s=(light.s+32/30)%light.way.length
    const {x,z,far,high,turn}=flight.update(1/30),flat=far*Math.cos(high)
    const eye=[x-Math.sin(turn)*flat,far*Math.sin(high),z+Math.cos(turn)*flat]
    assert.ok(eye[1]>=149.9)
    if(last){
      const speed=eye.map((v,k)=>(v-last![k])*30)
      assert.ok(Math.hypot(...speed)>0)
      // Pulls are measured against the distance, which is what they look like on the screen.
      if(before)assert.ok(Math.hypot(...speed.map((v,k)=>(v-before![k])*30))/far<1.5,'jerk at '+i/30)
      before=speed
    }
    last=eye
    captions.add(flight.caption())
  }
  assert.ok(captions.size>2)
})
