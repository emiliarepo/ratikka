import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Batch,type Point} from '../web/metro/stations/frame.js'
import {arrivalBoards} from '../web/metro/stations/wayfinding.js'

test('opposite island approaches have legible, correctly sided service boards',()=>{
  const diagram=9
  for(const forward of [1,-1] as const){
    const z=forward===1?-7.37:-6.12
    const seen:number[]=[]
    arrivalBoards(new Batch(p=>p),(a:Point,b:Point,h,row)=>{
      assert.ok((b[2]-a[2])*forward>3,'reversed lettering')
      assert.ok(a[1]>2.4&&h>.5,'clearance or legibility')
      // +z serves eastbound, irrespective of the incoming walking bearing.
      const offset=(a[2]+b[2])/2-z
      assert.equal(row,offset>0?diagram-2:diagram-1)
      seen.push(row)
    },diagram,20,z,forward)
    assert.deepEqual(seen.sort(),[diagram-2,diagram-1])
  }
})
