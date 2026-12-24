import test from 'node:test'
import assert from 'node:assert/strict'
import {DirectionalLight,PerspectiveCamera,Scene} from 'three'
import {bePage,createCard,GONE} from './fixtures/gpu-card.mjs'
import {Display} from '../web/render/gpu/display.js'
import {createLife} from '../web/life/people/index.js'
import {metroPeople} from '../web/life/metro-crowd/bodies.js'

bePage()

const street=createLife(),metro=metroPeople()
const crowds={
  street:{group:street.group,update:(people:Parameters<typeof metro.draw>[0][],time:number)=>{street.update({time,people})}},
  metro:{group:metro.group,update(people:Parameters<typeof metro.draw>[0][],time:number){
    metro.begin()
    for(const person of people)metro.draw(person,time,'summer',2)
    metro.finish()
  }},
}
for(const [name,{group,update}] of Object.entries(crowds))test(`the ${name} crowd moves in every picture, also after it has grown`,async()=>{
  const card=createCard()
  card.plug()
  const display=new Display(card.canvas,await (await navigator.gpu.requestAdapter())?.requestDevice())
  await display.init()
  display.adjust(false)
  display.setSize(320,180,false)
  const scene=new Scene(),eye=new PerspectiveCamera(50,16/9,.5,200)
  scene.add(group,new DirectionalLight())
  eye.position.set(0,2,12)
  const picture=(many:number,time:number)=>{
    update(Array.from({length:many},(_,i)=>({id:i+1,x:i%9+time,y:0,z:-i/9,yaw:0,speed:1.4,pose:'walk' as const})),time)
    display.beginFrame()
    display.render(scene,eye)
    // The places and bones of everybody are in the one picture of 32-bit numbers.
    const notes=card.take()
    assert.deepEqual(notes.filter(note=>note.includes(GONE)),[],'nothing is drawn from the old places')
    return new Set(notes.flatMap(note=>note.match(/rgba32float×\S+/g)??[]))
  }
  let time=0,before=new Set<string>()
  // One body gets its details in each picture. After that only the places change.
  for(const many of [6,30,90].flatMap(many=>Array<number>(many+5).fill(many))){
    const now=picture(many,time+=.1)
    assert.equal(now.size,1)
    assert.ok([...now].every(places=>!before.has(places)),'everybody has walked on')
    before=now
  }
})
