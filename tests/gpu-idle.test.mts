import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,BufferGeometry} from 'three'
import {Idle} from '../web/render/gpu/idle.js'

/** A card, and a street that is drawn 60 times a second. */
function setup(){
  const card=new Set<BufferGeometry>(),idle=new Idle({_geometries:{has:shape=>card.has(shape)}},shape=>card.delete(shape))
  let now=0
  const draw=(shapes:BufferGeometry[])=>{
    for(const shape of shapes)card.add(shape)
    idle.drawn(shapes.map(geometry=>({geometry})))
  }
  return {card,idle,draw,run(seconds:number,shapes:BufferGeometry[]){for(let i=0;i<seconds*60;i++){now+=1000/60;idle.step(now);draw(shapes)}},
    wait(seconds:number){now+=seconds*1000}}
}

test('what was built ahead and is not drawn for half a minute leaves the card, and comes back when it is seen',()=>{
  const {card,draw,run}=setup(),street=new BoxGeometry(),corner=new BoxGeometry()
  draw([street,corner])
  run(25,[street])
  assert.ok(card.has(corner))
  run(15,[street])
  assert.deepEqual([...card],[street])
  run(1,[street,corner])
  assert.ok(card.has(corner))
})

test('a page that was away does not lose what it showed',()=>{
  const {card,wait,run}=setup(),street=new BoxGeometry(),corner=new BoxGeometry()
  run(1,[street,corner])
  wait(600)
  run(1,[street])
  assert.equal(card.size,2)
})

test('numbers that a drawn shape shares stay',()=>{
  const {card,draw,run}=setup(),body=new BoxGeometry(),doors=new BufferGeometry(),{position}=body.attributes
  doors.setAttribute('position',position)
  draw([doors])
  run(40,[body])
  assert.ok(card.has(doors))
})

test('a new trip starts with an empty card',()=>{
  const {card,idle,run}=setup(),street=new BoxGeometry()
  run(1,[street])
  idle.release()
  assert.equal(card.size,0)
})

test('after a rest behind the map, one picture brings all of it back',()=>{
  const {card,idle,run}=setup(),street=new BoxGeometry()
  run(1,[street])
  idle.rest()
  assert.equal(card.size,0)
  assert.ok(idle.gone(street))
  idle.step(5000)
  idle.back(street,300)
  assert.ok(!idle.full,'the rest need not wait for the next frame')
  idle.step(5017)
  idle.back(street,300)
  assert.ok(idle.full,'and then it is a few at a time again')
})
