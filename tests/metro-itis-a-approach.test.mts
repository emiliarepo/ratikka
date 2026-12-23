import assert from 'node:assert/strict'
import {test} from 'node:test'
import {itisWorld} from '../web/stations/metro/itakeskus/layout.js'
import {itisStreetRoute} from '../web/stations/metro/itakeskus/street-proof.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

// Stop inside A by 0.53m: the rest of the approach reference overlaps
// the future hall mesh and is not authorized by this floor-only geometry fit.
const w=(x:number,y:number,z:number):Point=>itisWorld([x,y,z])

import {Group} from 'three'
import {buildItisInterchange} from '../web/stations/metro/itakeskus/surface.js'
import {eastMeshProbe} from '../web/stations/metro/admission/mesh-probe.js'


test('the canopy posts and benches leave room beside the centre of each public approach',()=>{
  const group=new Group(),dispose=buildItisInterchange(group,true,false)
  try{
    const mesh=eastMeshProbe(group)
    for(const door of ['A','B','C','D'] as const){
      const path=itisStreetRoute(door)
      for(let i=1;i<path.length;i++){
        const [x,y,z]=path[i-1],[u,h,v]=path[i],length=Math.hypot(u-x,v-z)
        for(const offset of [-.25,0,.25]){
          const a=offset*(v-z)/length,b=offset*(x-u)/length
          assert.ok(!mesh.body(w(x+a,y,z+b),w(u+a,h,v+b)),door+' '+mesh.debug())
        }
      }
    }
  }finally{dispose()}
})
