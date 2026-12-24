import assert from 'node:assert/strict'
import {existsSync,statSync} from 'node:fs'
import {test} from 'node:test'
import {Raycaster,Vector3} from 'three'
import {createMetroTrain} from '../web/vehicles/m300/index.js'
import {screenCorners} from '../web/vehicles/metro-screens/index.js'
import {stockGeometry} from '../web/vehicles/metro-stock.js'
import {programme,type Ride} from '../web/vehicles/metro-screens/programme.js'
import {story} from '../web/vehicles/metro-screens/story.js'

const stops=Array.from({length:27},(_,i)=>({s:300+i*1400}))
const at=(leg:number,share:number,more:Partial<Ride>={})=>programme({s:300+(leg-1+share)*1400,stops,first:0,last:26,next:leg,clock:0,boarded:0,...more})

test('every picture that a ride shows is there, and is small',()=>{
  const seen=new Set<string>()
  for(let leg=1;leg<=26;leg++)for(let i=0;i<40;i++)for(const clock of [0,5])seen.add(at(leg,i/40,{clock}).picture)
  for(const [scene] of story)seen.add(scene)
  assert.equal(seen.size,9)
  for(const name of seen){
    const file=new URL(`../web/adverts/ruutu${name}.webp`,import.meta.url)
    assert.ok(existsSync(file)&&statSync(file).size<30_000,name)
  }
})

test('the café is one stop ahead, and then it is behind',()=>{
  assert.equal(at(3,.95).picture,'kahvila')
  assert.equal(at(4,.05).picture,'kahvilaohi')
  assert.equal(at(4,.95).picture,'ohita')
})

test('the update never finishes and starts again at the end of the line',()=>{
  let last=-1
  for(let stop=0;stop<26;stop++){
    const {done=0}=programme({s:stops[stop].s,stops,first:0,last:26,next:stop,stop,clock:0,boarded:0})
    assert.ok(done>last&&done<100)
    last=done
  }
  assert.equal(programme({s:stops[26].s,stops,first:0,last:26,next:26,stop:26,clock:0,boarded:0}).done,0)
})

test('the skip button counts down and starts again',()=>{
  const says=Array.from({length:12},(_,clock)=>at(1,.7,{clock}).lines[0])
  assert.deepEqual(says.slice(0,6),['Ohita mainos 5 s','Ohita mainos 4 s','Ohita mainos 3 s','Ohita mainos 2 s','Ohita mainos 1 s','Ohita mainos'])
  assert.deepEqual(says.slice(6),says.slice(0,6))
})

test('each stretch has its own part of the serial',()=>{
  const parts=Array.from({length:26},(_,i)=>at(i+1,.19).lines[0])
  assert.equal(new Set(parts).size,26)
  assert.match(at(7,.19,{boarded:6}).lines[1],/et ollut kyydissä/)
})

test('a train that waits between stops keeps its picture',()=>{
  assert.deepEqual(at(5,.3,{clock:100}),at(5,.3,{clock:900}))
})

for(const stock of ['M100','M200','M300'] as const)test(`no part of an ${stock} covers a screen`,()=>{
  const train=createMetroTrain({stock}),{centres,doors}=stockGeometry(stock),car=train.sections[2].group
  train.group.updateMatrixWorld(true)
  for(const s of doors.slice(3,6))for(const side of [-1,1])for(const corner of screenCorners(stock,side,centres[1]-s)){
    // From a metre away on the side of the seats, straight at the corner.
    const from=new Vector3(...corner),ahead=new Vector3(0,0,-side).transformDirection(car.matrixWorld)
    from.z+=side
    const [hit]=new Raycaster(car.localToWorld(from),ahead,0,.99).intersectObject(car,true)
    assert.ok(!hit,`${hit?.object.name} is ${(1-(hit?.distance??1)).toFixed(3)} m in front of ${corner.map(n=>n.toFixed(2))}`)
  }
  train.dispose()
})
