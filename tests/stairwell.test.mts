import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,type Point} from '../web/render/mesh.js'
import {islandPaving} from '../web/stations/rail/main-line.js'
import {StationBatch} from '../web/stations/rail/station-batch.js'
import {stairwell,wellData,wellHole,type Well} from '../web/stations/rail/stairwell.js'
import {underCanopy} from '../web/stations/rail/canopy.js'

// Down to the south from a platform at 27 m. The house covers the first 14 m.
const well:Well={id:'w1',house:'w2',points:[[0,27,0],[0,21,20]],width:3,steps:33,open:14}
const build=(w=well,roofed=false)=>{
  const batch=new StationBatch(),glass=new Batch()
  return {...stairwell(w,batch,glass,roofed),batch,glass}
}

test('stairs lead from the platform to the street, and their walls hold',()=>{
  for(const steps of [33,0]){
    const {surface,batch}=build({...well,steps})
    let y=27
    for(let z=.1;z<20;z+=.2){
      const hit=surface(0,z,y)
      assert(hit&&!hit.blocked,`step at ${z}`)
      assert(Math.abs(hit.y-y)<.4)
      y=hit.y
      for(const x of [-1.6,1.6])assert(surface(x,z,y)?.blocked,`wall at ${z}`)
      // Nobody gets so close to a wall that the view cuts into it.
      for(const x of [-1.35,1.35])assert(batch.solid.meets(x,z,y),`beside the wall at ${z}`)
      assert(!batch.solid.meets(0,z,y),`between the walls at ${z}`)
    }
    assert(y<21.2)
  }
})

test('people on the platform walk around the house and over the covered stairs',()=>{
  const {surface}=build()
  assert(surface(0,7,27)?.blocked)
  assert(surface(1.6,7,27)?.blocked)
  assert(surface(0,14.1,27)?.blocked)
  assert.equal(surface(2,7,27),null)
  assert.equal(surface(0,16,27),null)
  assert.equal(surface(0,-1,27),null)
})

test('the paving opens under the house only',()=>{
  const paving=new Batch(),hole=wellHole(well)
  const rim:Point[]=[[-5,27,-10],[5,27,-10],[5,27,30],[-5,27,30]]
  for(const [a,b,c] of [[0,1,2],[0,2,3]])islandPaving(paving,[rim[a],rim[b],rim[c]],{pose:hole.pose,holes:[hole],colour:0})
  let area=0
  const {p,i}=paving
  for(let k=0;k<i.length;k+=3){
    const [a,b,c]=[i[k]*3,i[k+1]*3,i[k+2]*3]
    area+=Math.abs((p[b]-p[a])*(p[c+2]-p[a+2])-(p[c]-p[a])*(p[b+2]-p[a+2]))/2
    const x=(p[a]+p[b]+p[c])/3,z=(p[a+2]+p[b+2]+p[c+2])/3
    assert(Math.abs(x)>1.5||z<0||z>14)
  }
  assert(Math.abs(area-(400-14*3.2))<.01)
})

test('a canopy above replaces the roof, and bad data is refused',()=>{
  assert(underCanopy(well,[{id:'a',name:'A',width:6,axis:[[1,27,-20],[1,27,40]]}]))
  assert(!underCanopy(well,[{id:'a',name:'A',width:6,axis:[[1,27,-40],[1,27,-1]]}]))
  assert(build(well,true).batch.i.length<build().batch.i.length)
  assert(wellData(well))
  assert(!wellData({...well,points:[well.points[1],well.points[0]]}))
  assert(!wellData({...well,open:0}))
})
