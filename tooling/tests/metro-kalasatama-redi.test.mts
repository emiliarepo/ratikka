import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {createRedi} from '../web/landmarks/redi/index.js'
import {geometry,geometryDir,walkingRoom} from './fixtures/metro-geometry.mjs'
import {kalaStreetGroup} from '../web/metro/access/native-kalasatama.js'
import {createKalasatama} from '../web/metro/kalasatama/index.js'
import {kalaWorld} from '../web/metro/kalasatama/street-a.js'
import type {Plan} from '../web/metro/access/passage.js'

function at(u:number,v:number):Plan{
  const [x,,z]=kalaWorld([u,0,v])
  return [x,z]
}
function room(){
  const data=geometry(['8_-11','9_-11'])
  const doors=kalaStreetGroup.build('high',data.service.stations,{vuorikatuCover:false})
  const deck=createKalasatama('high',true,true)
  const redi=createRedi(true,true,true,true,true)
  data.ground.redi=redi
  const start=walkingRoom(data,doors,undefined,deck.obstacles)
  return {start,doors,deck,redi,dispose(){doors[0].dispose();deck.dispose();redi.dispose()}}
}
test('B opens into the common street hall from the north pavement',{skip:!geometryDir},()=>{
  const {start,doors,dispose}=room()
  const w=start(doors[2],.36)
  w.walk([at(-33,-17.35),at(-24,-17.35),at(-19.8,-16.77)])
  assert.deepEqual(w.crossings,['in B','out A'])
  const reverse=start(doors[0],-.25)
  reverse.walk([at(-24,-17.35),at(-33.2,-17.35),at(-33.35,-26)])
  assert.deepEqual(reverse.crossings,['in A','out B'])
  dispose()
})
for(const [direction,z,outer,deck] of [[0,-3.86,-8.63,-8.18],[1,-24.2,-27.1,-19.76]] as const){
  test('REDI '+(direction?'Sköne':'Stadi')+' call and ride up, use both escalator lanes, then ride down',{skip:!geometryDir},()=>{
    const {start,doors,dispose}=room()
    const w=start(doors[3],direction?.29:-.31,direction?0:1)
    w.walk([at(26,-8.63),at(26,z),at(29.56,z+.12),9,at(31.3,z+.1),9,at(35,z),at(35,deck)])
    assert.equal(w.j.direction,direction)
    assert.equal(w.person.y,13.3)
    w.walk([at(35,z),at(37.5,z+.78),at(61,z+.78),at(61,outer)])
    assert.equal(w.person.y,3.19)
    w.walk([at(61,z-.8),at(37.36,z-.8),at(35,z),at(35,deck)])
    assert.equal(w.person.y,13.3)
    w.walk([at(35,z),at(31.3,z),9,at(26,z),at(26,-8.63),at(18,-8.8)])
    assert.deepEqual(w.crossings,['in C/D','out C/D'])
    dispose()
  })
}

test('the REDI shell leaves the B doorway, north lift lobby and both escalator banks clear',{skip:!geometryDir},()=>{
  const {doors,deck,redi,dispose}=room()
  const roots=[doors[0].group,deck.group,redi.group]
  for(const group of roots)group.updateMatrixWorld(true)
  function clear(a:Plan,b:Plan,y:number,end=y){
    const from=new Vector3(a[0],y+1.55,a[1]),to=new Vector3(b[0],end+1.55,b[1])
    const ray=new Raycaster(from,to.clone().sub(from).normalize(),.01,from.distanceTo(to)-.01)
    const hits=ray.intersectObjects(roots,true).filter(h=>h.object.visible&&h.object.parent?.visible)
    assert.equal(hits.length,0,'Obstruction from '+a+' to '+b+' in '+hits[0]?.object.parent?.name)
  }
  try{
    clear(at(-33,-26),at(-33,-17.3),3.97,3.741)
    clear(at(-33,-17.3),at(-24.48,-17.3),3.741)
    clear(at(-24.48,-20.4),at(-24.48,-3.11),3.741)
    clear(at(-24.43,-3.11),at(-24.43,-8.13),13.3)
    clear(at(-24.53,-23.19),at(-24.53,-19.34),13.3)
    for(const offset of [-.50,0,.50]){
      clear(at(-29.14,-23.135+offset),at(-24.84,-23.135+offset),10.91,13.3)
      clear(at(-29.38,-4.669+offset),at(-25.01,-4.669+offset),10.91,13.3)
    }
    for(const z of [-8.32,-19.73])clear(at(-74,z),at(49,z),13.3)
    clear(at(18,-8.63),at(61,-8.63),3.19)
    for(const [z,v] of [[-3.86,-8.18],[-24.2,-19.76]]){
      clear(at(26,z),at(30,z),3.19)
      clear(at(35,z),at(35,v),13.3)
      for(const d of [-.74,.74]){
        clear(at(38,z+d),at(59,z+d),13.3,3.19)
        clear(at(59,z+d),at(61,z+d),3.19)
      }
    }
  }finally{dispose()}
})
