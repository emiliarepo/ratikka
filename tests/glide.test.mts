import assert from 'node:assert/strict'
import test from 'node:test'
import {InstancedMesh,type DataTexture,type Group} from 'three'
import {Glide} from '../web/life/people/glide.js'
import {createLife} from '../web/life/people/index.js'
import {BALL,limb} from '../web/life/people/body/clay.js'

const actor=(id:number,x:number,z=0,yaw=0,speed=12,more={})=>({id,x,y:0,z,yaw,speed,...more})
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6,`${a} is not ${b}`)
/** One row for each person. */
function poses(group:Group){
  let people:{value:DataTexture}|undefined
  group.traverse(o=>{people??=o.userData.pose})
  return people?[...people.value.image.data as Float32Array]:[]
}
function drawn(group:Group){
  const out:number[]=[]
  group.traverse(o=>{if(o instanceof InstancedMesh)out.push(...o.instanceMatrix.array.slice(0,o.count*16))})
  return [...out,...poses(group)]
}

test('an update draws half a step back, and the next frame arrives',()=>{
  const glide=new Glide()
  glide.begin(1/30,true)
  assert.equal(glide.place('car',actor(1,0)).x,0)
  assert.equal(glide.slot,-1)
  glide.begin(1/30,true)
  near(glide.place('car',actor(1,.4)).x,.2)
  // Whoever stops is at rest at the place itself.
  glide.begin(1/30,true)
  assert.equal(glide.place('car',actor(1,.4,0,0,0)).x,.4)
  assert.equal(glide.slot,-1)
})

test('jumps, returns and frames without a pause are drawn as they are',()=>{
  const glide=new Glide(),at=(x:number,yaw=0,elapsed=1/30,halves=true)=>{
    glide.begin(elapsed,halves)
    return [glide.place('car',actor(1,x,0,yaw)).x,glide.slot]
  }
  at(0)
  assert.deepEqual(at(30),[30,-1],'a respawn elsewhere')
  assert.deepEqual(at(30.4,3),[30.4,-1],'an about-turn')
  assert.deepEqual(at(30.8,3,1/60,false),[30.8,-1],'an update in every frame')
  glide.begin(1/30,true)
  assert.deepEqual(at(31.2,3),[31.2,-1],'away for one update')
  assert.deepEqual(at(31.6,3,5),[31.6,-1],'a skip in time')
  // A person and a car may share a number.
  glide.begin(1/30,true)
  glide.place('car',actor(1,32,0,3))
  assert.equal(glide.place('person',actor(1,31.9,0,3)).x,31.9)
})

test('people inside another tram stay with it',()=>{
  const glide=new Glide()
  for(const x of [0,.4]){
    glide.begin(1/30,true)
    assert.equal(glide.place('person',actor(1,x,0,0,0,{aboard:true})).x,x)
  }
  const m=[1,0,0,0,0,1,0,0,0,0,1,0,.4,0,0,1]
  glide.move(m,0,glide.slot)
  near(m[12],.6)
})

test('the second frame draws every part where the update has it, also in a bend',()=>{
  const glide=new Glide(),even=createLife(glide),plain=createLife()
  const people=[actor(5,3,2,.2,7,{pose:'cycle' as const})],cars=[actor(1,0),actor(2,8,-3,1,9)]
  let clock=100
  for(let i=0;i<3;i++){
    clock+=1/30
    glide.begin(1/30,true)
    people.forEach(p=>{p.x+=.04;p.yaw+=.02})
    cars.forEach(c=>{c.x+=.3;c.z-=.2;c.yaw+=.03})
    const eye=null
    even.update({time:clock,people,cars,eye})
    plain.update({time:clock,people,cars,eye})
  }
  const goal=drawn(plain.group),far=(a:number[])=>Math.max(...a.map((v,i)=>Math.abs(v-goal[i])))
  assert.equal(drawn(even.group).length,goal.length)
  assert.ok(far(drawn(even.group))>.1)
  even.step()
  assert.ok(far(drawn(even.group))<1e-5)
})

test('the shoes of somebody close by stay on the ground in both frames',()=>{
  const glide=new Glide(),life=createLife(glide),p=actor(5,0,0,0,1.4,{pose:'walk' as const}),seen:number[][]=[]
  const sole=()=>{
    const row=poses(life.group),[x,,z,,c,s]=row,o=8+12*limb(-1,'foot')
    // The ball of the left foot in the world.
    const [u,v,w]=[0,1,2].map(r=>row[o+r*4]*-.092+row[o+r*4+2]*-BALL+row[o+r*4+3])
    seen.push([x+c*u+s*w,v,z-s*u+c*w])
  }
  for(let i=0;i<90;i++){
    glide.begin(1/30,true)
    p.z-=1.4/30
    life.update({time:100+i/30,people:[p],eye:{x:0,y:1.6,z:p.z-3}})
    sole()
    life.step()
    sole()
  }
  const still=seen.slice(60).map((a,i)=>Math.hypot(a[0]-seen[59+i][0],a[2]-seen[59+i][2]))
  // For more than a third of the frames the ball of the foot carries the body.
  assert.ok(still.filter(d=>d<.002).length>still.length*.36,`${still.filter(d=>d<.002).length} of ${still.length}`)
  life.dispose()
})
