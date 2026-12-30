import assert from 'node:assert/strict'
import test from 'node:test'
import {DataUtils,Vector2,Vector3,type Object3D} from 'three'
import {float,vec3} from 'three/tsl'
import {valueOf} from './tsl-value.mjs'
import {startGraphics,initialLevel,levels} from '../web/render/levels.js'
import {boxed,crewIn,laneOf,rounded,sheet,type Aboard} from '../web/vehicles/saloon/sunlight.js'

const noop=()=>{}
Object.defineProperty(globalThis,'document',{configurable:true,writable:true,value:{
  createElement:()=>({getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop:noop})},{
    get:(target,key)=>Reflect.get(target,key)??noop,
  })}),
}})
const before=levels.indexOf(initialLevel)
startGraphics(4)
test.after(()=>startGraphics(before))
const {createTram}=await import('../web/vehicles/artic/index.js')
const {createX34}=await import('../web/vehicles/x34/index.js')
const {createValmet}=await import('../web/vehicles/valmet/index.js')

const linesOf=(body:Object3D|undefined)=>(body?.userData.furniture as {lines:Vector2}|undefined)?.lines
/** Who the shader finds nearest to `z` in the lane of `x`, in the frame of a car body. */
function at(line:number,x:number,z:number){
  const wide=sheet.image.width,i=Math.floor(z*10)+wide/2,from=((line+laneOf(x))*wide+i)*4
  const [away,across,floor,kind]=[...(sheet.image.data as Uint16Array).slice(from,from+4)].map(DataUtils.fromHalfFloat)
  return {z:(i+.5-wide/2)/10+away,x:across,floor:Math.abs(floor),facing:Math.sign(floor),kind}
}
const near=(a:number,b:number,what:string)=>assert.ok(Math.abs(a-b)<.03,`${what}: ${a.toFixed(3)} instead of ${b.toFixed(3)}`)

const cars={x54:()=>createTram({detail:'high'}),x34:()=>createX34({detail:'high',number:410}),valmet:()=>createValmet({detail:'high',number:80})}
for(const [name,make] of Object.entries(cars))test(`${name}: every seat and whoever sits in it is where the sun looks for them`,()=>{
  const car=make()
  car.group.updateMatrixWorld(true)
  const seats=car.seats.filter(s=>!('fold' in s&&s.fold)),people=seats.filter((_,i)=>i%3===0).map(({section,x,z,floor=.38,facing}):Aboard=>({section,x,y:floor,z,facing,standing:false}))
  crewIn(car.sections,people)
  let found=0
  for(const [section,{group}] of car.sections.entries()){
    const body=[group,...group.children].find(o=>linesOf(o)),lines=linesOf(body)
    const own=seats.filter(s=>s.section===section)
    assert.equal(!!lines,own.length>0,`section ${section}`)
    if(!body||!lines)continue
    for(const {x,z,facing} of own){
      const here=body.worldToLocal(group.localToWorld(new Vector3(x,0,z))),ahead:number=facing*(body===group?1:Math.sign(Math.cos(body.rotation.y)))
      const seat=at(lines.x,here.x,here.z)
      near(seat.x,here.x,'across')
      near(seat.z,here.z,'along')
      assert.deepEqual([seat.facing,seat.kind],[ahead,1])
      const rider=people.find(p=>p.section===section&&p.x===x&&p.z===z)
      if(!rider)continue
      const who=at(lines.y,here.x,here.z)
      near(who.x,here.x,'rider across')
      near(who.z,here.z,'rider along')
      assert.deepEqual([who.facing,who.kind],[ahead,1])
      found++
    }
  }
  assert.equal(found,people.length)
  crewIn(car.sections,[])
  for(const {group} of car.sections){
    const lines=linesOf([group,...group.children].find(o=>linesOf(o)))
    if(lines)for(let z=-3;z<3;z+=.5)assert.equal(at(lines.y,.5,z).kind,0,'an empty car has nobody in the sun')
  }
  car.dispose()
})

test('the back of a seat keeps the sun from what is behind it, with an edge half as dark',()=>{
  // A back 34 cm wide and 80 cm high, a metre from the floor it shades, with the sun low behind it.
  const way=vec3(...new Vector3(.02,.5,-1).normalize().toArray()),centre=vec3(0,.85,-1),half=vec3(.17,.4,.04)
  const lit=(x:number,y:number)=>1-valueOf(boxed(vec3(x,y,0),way,centre,half,float(.01)))[0]
  assert.equal(lit(0,.3),0)
  assert.equal(lit(0,.95),1,'over its upper edge')
  assert.equal(lit(.4,.3),1,'beside it')
  const edge=lit(.15,.3)
  assert.ok(edge>.2&&edge<.8,`${edge} at its edge`)
  // What is on the sunny side of it stays in the sun.
  assert.equal(1-valueOf(boxed(vec3(0,.9,-1.2),way,centre,half,float(.01)))[0],1)
})

test('a head shades in a circle and not what lies between it and the sun',()=>{
  const way=vec3(1,0,0),centre=vec3(.5,1.2,0),size=vec3(.09,.13,.1)
  const lit=(x:number,y:number,z:number)=>1-valueOf(rounded(vec3(x,y,z),way,centre,size))[0]
  assert.equal(lit(0,1.2,0),0)
  assert.equal(lit(0,1.2,.12),1)
  assert.equal(lit(0,1.36,0),1)
  assert.equal(lit(.8,1.2,0),1,'behind the head as the sun sees it')
})

test('phones know nothing of seats or riders',()=>{
  startGraphics(1)
  try{
    const car=createTram({detail:'high'}),version=sheet.version
    crewIn(car.sections,[{section:0,x:.5,y:.36,z:0,facing:1,standing:true}])
    assert.equal(sheet.version,version)
    car.group.traverse(o=>assert.ok(!o.userData.furniture&&!o.userData.sunPlan))
    car.dispose()
  }finally{startGraphics(4)}
})

test('Ultra asks the sun map of the car who is in the way, and not this table',()=>{
  startGraphics(5)
  try{
    const car=createTram({detail:'high'})
    crewIn(car.sections,[{section:0,x:.5,y:.36,z:0,facing:1,standing:true}])
    for(const {group} of car.sections)assert.equal(linesOf([group,...group.children].find(o=>linesOf(o)))?.y??-1,-1)
    car.dispose()
  }finally{startGraphics(4)}
})
