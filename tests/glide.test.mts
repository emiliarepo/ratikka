import assert from 'node:assert/strict'
import test from 'node:test'
import {InstancedMesh,type DataTexture,type Group} from 'three'
import {Glide} from '../web/life/people/glide.js'
import {createLife} from '../web/life/people/index.js'

const actor=(id:number,x:number,z=0,yaw=0,speed=12,more={})=>({id,x,y:0,z,yaw,speed,...more})
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6,`${a} is not ${b}`)
function drawn(group:Group){
  const out:number[]=[]
  let people:{value:DataTexture}|undefined
  group.traverse(o=>{
    if(o instanceof InstancedMesh)out.push(...o.instanceMatrix.array.slice(0,o.count*16))
    people??=o.userData.pose
  })
  // One row for each person.
  if(people)out.push(...people.value.image.data as Float32Array)
  return out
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
  const people=[actor(5,3,2,.2,1.4,{pose:'walk' as const})],cars=[actor(1,0),actor(2,8,-3,1,9)]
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
