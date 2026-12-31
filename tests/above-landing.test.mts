import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BOARD,beside,Landing,wallAt} from '../web/scene/above/landing.js'

const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const free={reach:(a:{x:number;y:number;z:number},b:{x:number;y:number;z:number})=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z),crossed:()=>0}
/** A car that heads north, whose sides are windows of 1.3 m with pillars of 0.15 m between them. */
const HALF=1.22
const sides=(x:number,z:number)=>new Float32Array([-1,1].flatMap(side=>Array.from({length:9},(_,i)=>[side*HALF-x,(i-4)*1.45-.075-z,side*HALF-x,(i-4)*1.45+.075-z]).flat()))
const later=[0,1,2,3].map(t=>({x:0,y:0,z:-9*t,turn:0}))

for(const [name,x,yaw] of [['a window seat',.77,1.13],['one that looks back',.77,Math.PI-1.13],['one on the left',-.77,-1.13],['one at the aisle',.3,.3]] as const)test(`the eye flies beside the vehicle and comes through a pane into ${name}`,()=>{
  const seat={x,y:2.4,z:.7,yaw,pitch:-.055,fov:62},hull={tx:0,tz:-1,aside:x,half:HALF}
  const landing=new Landing(seat,hull,{walls:sides(x,.7),people:[],clearance:free,later}),start=landing.at(0,seat,hull,46)
  assert.ok(Math.abs(start.x)>HALF+1.6,`beside it at ${start.x}`)
  assert.ok(Math.abs(wrap(start.yaw-Math.atan2(seat.x-start.x,start.z-seat.z)))<.01,'the seat is the middle of the first picture')
  assert.ok((start.z-seat.z)*Math.sign(Math.cos(yaw))>1.2,'it comes from behind the seat')
  let last=start,crossed=0,fast=0,swing=0
  for(let t=1/60;t<=BOARD+1e-6;t+=1/60){
    const now=landing.at(t,seat,hull,46),speed=Math.hypot(now.x-last.x,now.y-last.y,now.z-last.z)*60
    fast=Math.max(fast,speed)
    swing=Math.max(swing,Math.abs(wrap(now.yaw-last.yaw))*60)
    if(Math.abs(last.x)>HALF&&Math.abs(now.x)<=HALF){
      crossed++
      assert.ok(Math.abs(now.y-seat.y)<.01,`level with the seat at the pane, ${now.y-seat.y}`)
      assert.ok(Math.abs(((now.z/1.45%1)+1.5)%1-.5)*1.45>.075+.12,`beside every pillar at ${now.z}`)
      assert.ok(speed<2.6,`slow at the pane, ${speed}`)
    }
    if(t>BOARD*.95)assert.ok(speed<.3,'it comes to rest')
    last=now
  }
  assert.equal(crossed,1)
  assert.ok(fast<4.2&&swing<2,`${fast} m and ${swing} a second`)
  for(const k of ['x','y','z','pitch','fov'] as const)assert.ok(Math.abs(last[k]-seat[k])<1e-6,k)
  assert.ok(Math.abs(wrap(last.yaw-seat.yaw))<1e-6)
})

test('the way goes round the poles of a street and turns with the vehicle',()=>{
  const seat={x:.77,y:2.4,z:.7,yaw:1.13,pitch:0,fov:62},hull={tx:0,tz:-1,aside:.77,half:HALF},walls=sides(.77,.7)
  const posts={...free,crossed:(a:{x:number})=>a.x>3?1:0},near=new Landing(seat,hull,{walls,people:[],clearance:posts,later}).at(0,seat,hull,46)
  assert.ok(near.x<=3,`${near.x} m`)
  const landing=new Landing(seat,hull,{walls,people:[],clearance:free,later}),a=landing.at(0,seat,hull,46),b=landing.at(0,seat,{tx:1,tz:0},46)
  assert.ok(Math.abs(b.x-seat.x+(a.z-seat.z))<1e-9&&Math.abs(b.z-seat.z-(a.x-seat.x))<1e-9,'a quarter turn to the right')
  assert.equal(wallAt(hull,1,0),HALF-.77)
  assert.equal(wallAt(hull,-1,0),HALF+.77)
})

test('one sits down at a window next to somebody',()=>{
  const row=(section:number,z:number)=>[-.93,-.5,.5,.93].map(x=>({section,x,z})),seats=[...row(0,-9),...row(2,0),...row(2,1.6)],taken=new Set([1,6])
  assert.equal(beside(seats,i=>!taken.has(i)),7,'rather in the middle of the vehicle')
  assert.equal(beside(seats,i=>i!==1&&i!==4),undefined,'the first seat is behind the driver, and nobody else has company')
})
