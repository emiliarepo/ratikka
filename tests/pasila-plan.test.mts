import test from 'node:test'
import assert from 'node:assert/strict'
import {PASILA_ARMS,PASILA_DOORS,PASILA_FRONT,PASILA_SOUTH,pasilaBalcony,pasilaBelts,pasilaFloor,pasilaSouth,pasilaTubes,pasilaUpstairs} from '../web/stations/rail/pasila-plan.js'

/** Every place that somebody reaches on foot. */
function walks(floor:typeof pasilaFloor,u:number,v:number){
  const step=.2,key=(i:number,j:number)=>i+','+j,seen=new Set<string>(),queue:[number,number][]=[[Math.round(u/step),Math.round(v/step)]]
  for(let at=queue.pop();at;at=queue.pop()){
    const [i,j]=at
    if(seen.has(key(i,j))||floor(i*step,j*step)!=='free')continue
    seen.add(key(i,j))
    queue.push([i+1,j],[i-1,j],[i,j+1],[i,j-1])
  }
  return (u:number,v:number)=>seen.has(key(Math.round(u/step),Math.round(v/step)))
}
test('both street doors lead to the stairs and the lift of every platform at Pasila',()=>{
  for(const door of PASILA_DOORS){
    const reached=walks(pasilaFloor,door,-63)
    for(const {tracks,step:u,car,head} of pasilaTubes)for(const x of [u,car])assert.ok(reached(x,head+.8),tracks+' from the door at '+door)
    for(const {tracks,u} of pasilaSouth)assert.ok(reached(u,PASILA_SOUTH.head-.4),'south stairs to '+tracks)
    for(const {u} of pasilaBelts.lanes)assert.ok(reached(u,pasilaBelts.foot+.4),'escalator at '+u)
  }
})
test('each escalator of Pasila leads to the whole balcony',()=>{
  for(const {u} of pasilaBelts.lanes){
    const reached=walks(pasilaUpstairs,u,pasilaBelts.head-.4)
    for(const [u0,u1,v0,v1] of pasilaBalcony)assert.ok(reached((u0+u1)/2,(v0+v1)/2),`${u0}, ${v0} from ${u}`)
  }
})
test('between the arms of the station there is only air over the tracks',()=>{
  for(const u of [0,14,35,55])assert.equal(pasilaFloor(u,PASILA_FRONT-3),undefined)
  for(const u of [-20,63])assert.equal(pasilaFloor(u,PASILA_ARMS+3),'free')
  assert.equal(pasilaFloor(-27,-125),'wall')
})
