import assert from 'node:assert/strict'
import test from 'node:test'
import type {Station} from '../web/stations/parts/platforms/frame.js'
import {crossedStreetPortal} from '../web/stations/parts/access/street-portal.js'
import {fitsHApproach,
  hApproachReviewed,hApproachThreshold} from '../web/stations/metro/tapiola/h-approach.js'
import {H_BEARING,H_POINT,H_PLATFORM_LANDING,tapiolaH} from '../web/stations/metro/tapiola/h-route.js'

const station:Station={id:'2000103',fi:'Tapiola',sv:'Hagalund',platform:[[0,-24,0]],
  entrances:[{id:tapiolaH,label:'H',x:H_POINT[0],y:H_POINT[1],z:H_POINT[2],landing:H_PLATFORM_LANDING}]}
test('reject other RC revisions and wrong H inventory',()=>{
  const helmakuja={citySha:hApproachReviewed.city,tileSha:hApproachReviewed.tile}
  assert.equal(fitsHApproach({stations:[station],helmakuja}),true)
  assert.equal(fitsHApproach({stations:[],helmakuja}),false)
  assert.equal(fitsHApproach({stations:[station],helmakuja:{...helmakuja,tileSha:'wrong'}}),false)
  assert.equal(fitsHApproach({stations:[station],helmakuja:{...helmakuja,citySha:'wrong'}}),false)
  assert.equal(fitsHApproach({stations:[station],helmakuja:null}),false)
})
test('H can only enter through signed doorway on correct physical level, regardless of view',()=>{
  const dx=Math.sin(H_BEARING),dz=-Math.cos(H_BEARING)
  const at=(s:number,y=0,d=0):[number,number,number]=>[H_POINT[0]+s*dx-d*dz,H_POINT[1]+y,H_POINT[2]+s*dz+d*dx]
  assert.equal(crossedStreetPortal(hApproachThreshold,at(.034),at(-.034),true),true)
  assert.equal(crossedStreetPortal(hApproachThreshold,at(-.034),at(.034),false),true)
  assert.equal(crossedStreetPortal(hApproachThreshold,at(.034,-4),at(-.034,-4),true),false)
  assert.equal(crossedStreetPortal(hApproachThreshold,at(.034,0,1.12),at(-.034,0,1.12),true),false)
  assert.equal(crossedStreetPortal(hApproachThreshold,at(4),at(-4),true),false)
  assert.equal(crossedStreetPortal(hApproachThreshold,at(-.034),at(.034),true),false)
})
