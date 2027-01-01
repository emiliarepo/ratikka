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
import {places} from '../web/scene/above/landing.js'
import {Way} from '../web/scene/hours/way.js'

test('the way out of the sky keeps clear of the lit sign of a stop',()=>{
  const free=new Clearance({surface:()=>({y:0,blocked:false})}),frame={fov:46,pitch:-.33,aspect:16/9}
  const eye={x:.77,y:2.4,z:.7,yaw:1.13,pitch:0,fov:62}
  const near=(lamps?:Clearance)=>{
    const lit=new Clearance(free.ground)
    lit.shine(glows([{origin:{x:0,y:9,z:0,tx:0,tz:-1},sign:{width:3.8,side:1}}]))
    const way=new Way({eye,clearance:free,...lamps?{lamps:lit}:{}},{yaw:0,back:300},330,frame,2.4)
    let most=0,last=way.at(.4)
    for(let t=.5;t<4;t+=.1){const now=way.at(t);most=Math.max(most,lit.glare(last,now,2));last=now}
    return most
  }
  assert.ok(near(free)<near()-.2,`${near(free)} m too near with the rule and ${near()} without it`)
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
