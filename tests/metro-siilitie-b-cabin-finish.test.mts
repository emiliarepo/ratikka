import assert from 'node:assert/strict'
import {test} from 'node:test'
import {siiliBCabinFloorPrism as q,siiliBCabinHidesTerrain as hidden,
  siiliBCabinTerrainFragment as fragment} from '../web/stations/metro/siilitie/b-floor-cut.js'
import {siiliLiftViewFootprint} from '../web/stations/metro/siilitie/lift-view.js'
import {siiliLiftCar} from '../web/stations/metro/siilitie/lift.js'
import {siiliMainBank,siiliStudyLevels as levels,siiliThresholds,siiliWorld} from '../web/stations/metro/siilitie/survey.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'
import {calm} from './calm-sky.mjs'

const locate=(x:number,z:number,y:number=levels.b):Point=>siiliWorld([x,y,z])
const c=siiliLiftCar
const bounds={start:q.start,end:q.end,left:q.left,right:q.right}

test('A strict private B-only fragment follows the physical shaft on one near tile, outside no terrain changes',()=>{
  assert.deepEqual(bounds,{start:siiliLiftViewFootprint.start,end:siiliLiftViewFootprint.end,
    left:siiliLiftViewFootprint.left,right:siiliLiftViewFootprint.right})
  assert.ok(hidden(locate(c.x,c.z,6.18)))
  assert.match(fragment(28*192,-21*192,192),/if\(worldPos\.y>5\.970000000&&worldPos\.y<6\.240000000.*\)discard/)
  for(const [x,z] of [[28,-22],[28,-20],[27,-21],[29,-21]])assert.equal(fragment(x*192,z*192,192),'')
  assert.equal(fragment(NaN,0,192),'');assert.equal(fragment(28*192,-21*192,0),'')
  for(const [x,z,y] of [[q.start-.012,c.z,6.10],[q.end+.012,c.z,6.10],[c.x,q.left-.012,6.10],
    [c.x,q.right+.012,6.10],[c.x,c.z,q.bottom-.012],[c.x,c.z,q.top+.012],
    [siiliThresholds.b.walkFrom,siiliThresholds.b.z,levels.b],
    [siiliThresholds.b.walkFrom+2,4.1,6.15],[15,9,6.2],
    [siiliThresholds.a.glazedPlane,siiliMainBank.centre,levels.a],
    [c.x,c.z,levels.platform],[c.x,-5.4,12.05],[c.x,6.33,12.01]])assert.equal(hidden(locate(x,z,y)),false)
})
