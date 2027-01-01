import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {mix,Route} from '../web/core/route.js'
import {Clearance,glows} from '../web/scene/clearance.js'
import {loadValmet,makeCar} from '../web/scene/fleet.js'
import {around} from '../web/scene/hours/window.js'
import {Lens,type CameraGame} from '../web/scene/lens.js'
import {DutyTable} from '../web/travel/duties.js'
import {Session} from '../web/travel/session.js'
import {interior,type Stock} from '../web/vehicles/stock.js'
import {BOARD,LAMP,Landing,STEP,places,wallAt} from '../web/scene/above/landing.js'

const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const free={reach:(a:{x:number;y:number;z:number},b:{x:number;y:number;z:number})=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z),crossed:()=>0,glare:()=>0}
/** A car that heads north, whose sides are windows of 1.3 m with pillars of 0.15 m between them. */
const HALF=1.22
const sides=(x:number,z:number)=>new Float32Array([-1,1].flatMap(side=>Array.from({length:9},(_,i)=>[side*HALF-x,(i-4)*1.45-.075-z,side*HALF-x,(i-4)*1.45+.075-z]).flat()))
const drive=(speed:number)=>Array.from({length:Math.round((BOARD+1)/STEP)+1},(_,i)=>({x:0,y:0,z:-speed*(i*STEP-1),turn:0}))
const later=drive(9)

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

test('the way in does not lead through a tram on the other track',()=>{
  // The seat is on the left, where the other track is, so that is the way in on an empty street.
  const seat={x:-.77,y:2.4,z:.7,yaw:-1.13,pitch:0,fov:62},hull={tx:0,tz:-1,aside:-.77,half:HALF},walls=sides(-.77,.7)
  const side=(speed:number,ahead:number)=>{
    // It comes the other way, 27 m long.
    const others=later.map((_,i)=>[-10,-5,0,5,10].map(along=>({x:-3.1,y:0,z:along-ahead+speed*(i*STEP-1),tx:0,tz:1,half:HALF})))
    const landing=new Landing(seat,hull,{walls,people:[],clearance:free,later,others})
    return {x:landing.at(0,seat,hull,46).x,struck:landing.struck}
  }
  assert.ok(new Landing(seat,hull,{walls,people:[],clearance:free,later}).at(0,seat,hull,46).x<-HALF)
  const met=side(9,30)
  assert.ok(met.x>HALF,`on the free side, ${met.x}`)
  assert.equal(met.struck,0)
  assert.ok(side(9,400).x<-HALF,'one that is far away does not matter')
})

test('the way in keeps clear of the lit sign of a stop',()=>{
  const seat={x:.77,y:2.4,z:.7,yaw:1.13,pitch:0,fov:62},hull={tx:0,tz:-1,aside:.77,half:HALF},walls=sides(.77,.7)
  const clearance=new Clearance({surface:()=>({y:0,blocked:false})})
  // The seat stops right beside the sign, or passes the shelter.
  for(const [speed,along] of [[0,5.25],[0,2],[0,-3],[6,0]] as const){
    const lit=new Clearance(clearance.ground)
    lit.shine(glows([{origin:{x:1.35,y:0,z:along,tx:0,tz:-1},sign:{width:3.8,side:1}}]))
    const near=(landing:Landing)=>{
      let most=0,last:{x:number;y:number;z:number}|undefined
      for(let t=0;landing.left(t)>landing.pane;t+=.1){
        const v=landing.at(t,seat,hull,46),now={x:v.x,y:v.y,z:v.z-speed*t}
        if(last)most=Math.max(most,lit.glare(last,now,LAMP))
        last=now
      }
      return most
    }
    const landing=new Landing(seat,hull,{walls,people:[],clearance:lit,later:drive(speed)})
    assert.ok(landing.glare<.01&&near(landing)<.05,`${landing.glare} m too near beside the sign at ${along}, ${near(landing)}`)
    // Without the rule it would have come past it.
    if(along===5.25)assert.ok(near(new Landing(seat,hull,{walls,people:[],clearance,later:drive(speed)}))>.5)
  }
})

const drawing:Record<PropertyKey,unknown>=new Proxy({},{get:(target:Record<PropertyKey,unknown>,key)=>
  key==='data'?new Uint8ClampedArray(4*2048*2048):target[key]??(()=>drawing)})
const numbers:Partial<Record<Stock,number>>={x54:638,x34:403,valmet:71,sm2:1,sm4:1,sm5:1,sm7:1}
for(const stock of Object.keys(numbers) as Stock[])test(`nothing stands before the eye in any seat of the ${stock} that the way may end in`,async()=>{
  Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>drawing,width:1,height:1})},configurable:true})
  Object.assign(globalThis,{innerWidth:1280,innerHeight:720})
  if(stock==='valmet')await loadValmet()
  const line=stock==='valmet'?'2':stock==='sm5'?'K':stock.startsWith('sm')?'R':'15',{seats,freeSeat}=interior(stock)
  const route=new Route('2-0',{length:300,first:0,last:300,points:Array.from({length:301},(_,i)=>[0,0,-i]),speed:Array(301).fill(10),line,stops:[0,150,300].map(s=>({s,side:1}))})
  const g:CameraGame=new Session({'2-0':route},new DutyTable({},{week:'2026-12-14',routes:{}},{})),car=makeCar(route,'high',numbers[stock]!,stock)
  Object.assign(g,{key:'2-0',stock,mode:'ride',view:'saloon',rider:null,walker:null})
  Object.assign(g.train,{s:150,stop:1,direction:1,doors:0,speed:0})
  car.pose(150,g.train,{time:0,clock:43200,night:0,weather:'clear'})
  car.group.updateMatrixWorld(true)
  const seen=new Set<string>(),eye=new PerspectiveCamera(65,16/9),gaze=new Vector3(),train=stock.startsWith('sm')
  for(let n=numbers[stock]!;n<numbers[stock]!+40;n++){
    const found=places(stock,seats,i=>freeSeat(n,i)===i)
    assert.ok(found.length,`car ${n} has a seat`)
    // A long train has hundreds of the same kind.
    for(const i of train?[found[n*7%found.length]]:found.slice(0,8)){
      Object.assign(g,{number:n,seat:i})
      new Lens(eye,{surface:(x,z)=>({x,y:0,z,blocked:false,kind:'platform',tile:'0_0'})}).update(g,{player:car},1/60,{fov:66,reduced:false,touch:false},{})
      const key=[i,eye.position.x.toFixed(2)].join()
      if(seen.has(key))continue
      seen.add(key)
      eye.updateMatrixWorld()
      const {x:fx,z:fz}=eye.getWorldDirection(gaze),lines=around(car.group,eye.position)
      let near=Infinity
      for(let k=0;k<lines.length;k+=4)for(let u=0;u<=1;u+=.05){
        const x=mix(lines[k],lines[k+2],u),z=mix(lines[k+1],lines[k+3],u)
        if(Math.abs(Math.atan2(z*fx-x*fz,x*fx+z*fz))<.95)near=Math.min(near,Math.hypot(x,z))
      }
      // The pane of a train is itself no more than 40 cm away.
      assert.ok(near>(train?.35:.5),`seat ${i} of car ${n} has something ${near.toFixed(2)} m before the eye`)
    }
  }
  car.dispose()
})

test('one sits down at a window next to somebody, or at the aisle where all of those are taken',()=>{
  const {seats}=interior('x54'),free=(...taken:number[])=>(i:number)=>!taken.includes(i)
  assert.equal(places('x54',seats,free(9,33))[0],32,'rather in the middle of the vehicle than behind the driver')
  assert.equal(places('x54',seats,free())[0],60,'without company one sits further back')
  const last=places('x54',seats,i=>i===21||i===16)
  assert.deepEqual(last,[21],'never beside a post')
})
