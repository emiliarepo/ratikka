import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {createRedi} from '../web/landmarks/redi/index.js'
import {geometry,geometryDir,walkingRoom,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {kalaStreetGroup} from '../web/metro/access/native-kalasatama.js'
import {createM300,M300_DOORS,M300_DOOR_WIDTH} from '../web/metro/m300/index.js'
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
  return {start,doors,deck,redi,service:data.service,dispose(){doors[0].dispose();deck.dispose();redi.dispose()}}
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

test('A, B and REDI leave room for an off-centre walk but stop at frames, readers and screens',{skip:!geometryDir},()=>{
  const {doors,dispose}=room()
  const {contact}=doors[0]
  function allowed(u:number,y:number,v:number){
    const p=kalaWorld([u,y,v])
    return contact.floor(p,p[0],p[2])!==undefined&&!contact.obstructed(p,p)
  }
  try{
    assert(allowed(-24.77,13.3,-6.49))
    assert(!allowed(-25.19,13.3,-6.49))
    assert(allowed(-24.96,13.3,-20.56))
    assert(!allowed(-25.35,13.3,-20.56))
    assert(allowed(-26.1,3.741,-18.48))
    assert(!allowed(-26.7,3.741,-18.48))
    assert(allowed(-21.59,3.741,-16.03))
    assert(!allowed(-21.59,3.741,-15.8))
    assert(allowed(19.94,3.19,-7.72))
    assert(!allowed(19.94,3.19,-7.53))
    assert(allowed(-33.87,3.97,-23.8))
    assert(!allowed(-34.27,3.97,-23.8))
    for(const z of [-3.86,-24.2]){
      assert(allowed(48.55,8.12,z-1.42))
      assert(!allowed(49.27,8.12,z-1.42))
      assert(allowed(48.88,8.12,z-2.85))
      assert(!allowed(49.34,8.12,z-2.85))
      assert(allowed(35.85,13.3,z))
      assert(!allowed(37.8,13.3,z+1.21))
      assert(!allowed(38.01,13.3,z+1.39))
      assert(!allowed(59.04,3.19,z-1.28))
      assert(allowed(59.49,3.19,z-1.28))
      assert(!allowed(32.34,13.3,z+.86))
      assert(allowed(32.68,13.3,z+.86))
    }
  }finally{dispose()}
})

test('both REDI top combs can be approached and left off centre beside the platform glass',{skip:!geometryDir},()=>{
  const {start,doors,dispose}=room()
  try{
    for(const [direction,z,outer] of [[1,-24.2,-27.1],[0,-3.86,-8.63]] as const){
      const offset=direction?.22:-.22
      const w=start(doors[3],offset*2,direction?0:1)
      w.walk([at(26,-8.57),at(26,outer),at(60.43,outer),at(60.43,z-.74+offset),
        at(37.51,z-.74+offset),at(35,z),at(35,direction?-19.58:-8.32)])
      assert.equal(w.j.direction,direction)
      w.walk([at(35,z),at(37.51,z+.74+offset),at(60.43,z+.74+offset),
        at(60.43,outer),at(26,outer),at(26,-8.57),at(18,-8.63+offset)])
      assert.deepEqual(w.crossings,['in C/D','out C/D'])
    }
  }finally{dispose()}
})

test('the Sköne level 3 landing continues around the escalators with a glass balustrade at the drop',{skip:!geometryDir},()=>{
  const {start,doors,deck,redi,dispose}=room()
  try{
    const w=start(doors[3],.53)
    w.walk([at(26,-8.63),at(26,-24.12),at(29.56,-24.15),9,at(31.3,-24.14),9,
      at(35,-24.00),at(35,-27.72),at(42,-27.72)])
    assert.equal(w.person.y,13.3)
    const p=kalaWorld([42,13.3,-25.72])
    assert.equal(doors[0].contact.floor(p,p[0],p[2]),undefined)
    const roots=[doors[0].group,deck.group,redi.group]
    for(const root of roots)root.updateMatrixWorld(true)
    const from=new Vector3(...kalaWorld([42,14.18,-27.70]))
    const to=new Vector3(...kalaWorld([42,14.18,-24.89]))
    const hits=new Raycaster(from,to.sub(from).normalize(),.01,2.7).intersectObjects(roots,true)
    assert(hits.some(h=>h.distance>1.91&&h.distance<2.1))
    w.walk([at(35,-27.72),at(35,-19.81)])
    assert.equal(w.j.direction,1)
  }finally{dispose()}
})

for(const [z,gallery,outer,letter] of [[-24.2,-27.5,-27.1,'D'],[-3.86,-7.2,-8.63,'C']] as const){
  test('REDI lift '+letter+' opens on the shopping level between both escalator flights',{skip:!geometryDir},()=>{
    const {start,doors,dispose}=room()
    try{
      const w=start(doors[3],.38)
      w.walk([at(26,-8.63),at(26,z),at(29.6,z+.11),9,at(31.3,z+.1),at(31.3,z+.51)])
      assert.match(w.j.mappedWalk?.contact.interaction?.(w.at())?.label??'',/^2 /)
      w.walk([9,at(27,z+.11),at(27,gallery),at(48.55,gallery),at(48.55,z-.74)])
      assert(w.person.y>7.5&&w.person.y<9)
      w.walk([at(37.52,z-.74),at(35,z),at(35,z===-24.2?-19.68:-8.32)])
      assert.equal(w.person.y,13.3)
      w.walk([at(35,z),at(37.51,z+.74),at(48.55,z+.74),at(48.55,gallery),at(27,gallery),at(27,z),
        at(29.62,z+.08),at(31.3,z+.08),at(31.3,z+.51),9,at(26,z),at(26,outer),at(26,-8.63),at(18,-8.63)])
      assert.deepEqual(w.crossings,['in C/D','out C/D'])
    }finally{dispose()}
  })
}

test('both A stairs reach the open train doors and lead back to the pavement after alighting',{skip:!geometryDir},()=>{
  const {doors,deck,redi,start,service,dispose}=withStationCanvas(room)
  const dwell=51831
  const trains=service.routes.map(route=>{
    const station=route.stations.findIndex(s=>s.id===doors[0].station)
    const frame=route.at(dwell).find(f=>f.stop===station&&f.doors===1)
    assert(frame)
    const {line,fi,sv}=frame.run.trip
    const model=withStationCanvas(()=>createM300({line,fi,sv}))
    model.update(frame.path??route,frame.s,frame.doors,route.stops[station].side)
    return {model,frame}
  })
  const roots=[doors[0].group,deck.group,redi.group,...trains.map(t=>t.model.group)]
  for(const root of roots)root.updateMatrixWorld(true)
  try{
    for(const direction of [0,1] as const){
      const north=direction===1,d=north?-.22:.22
      for(const j of M300_DOORS.keys()){
        const {x,y,z,tx,tz}=trains[direction].model.door(j,'right')
        for(const offset of [-.5,.5]){
          const point=new Vector3(x,y+.1,z).addScaledVector(new Vector3(tx,0,tz),offset*M300_DOOR_WIDTH)
          point.addScaledVector(new Vector3(-tz,0,tx),.082)
          const floor=new Raycaster(point,new Vector3(0,-1,0),0,.2)
          const hits=floor.intersectObjects([deck.group,redi.group],true)
          assert.equal(hits.length,1,'One platform floor at door '+j)
          assert(Math.abs(hits[0].distance-.1)<.001)
        }
      }
      const x=north?-24.58:-24.43,far=north?-29.92:-30.16
      const low=(north?-21.535:-2.865)+d,high=(north?-23.135:-4.669)+d
      const flight=[at(x,low),at(far,low),at(far,high),at(x,high)]
      const platform=north?-19.58:-8.32,door=-24.05+d
      const aisle=[at(-24.4,north?-16.6:-10.57),...flight,...flight,
        at(x,north?-20.3:-6),at(door,platform)]
      const w=start(doors[north?0:1],d*2,north?0:1,2,dwell-37)
      w.walk(aisle)
      assert.equal(w.j.direction,direction)
      for(let i=0;i<37*60&&w.j.clock<dwell;i++)w.step()
      const from=new Vector3(...kalaWorld([door,14.87,platform]))
      const to=new Vector3(...kalaWorld([door,14.87,north?-15.95:-12.1]))
      const ray=new Raycaster(from,to.clone().sub(from).normalize(),0,from.distanceTo(to))
      assert(!ray.intersectObjects(roots,true).some(hit=>hit.object.visible&&hit.object.parent?.visible))
      const gap=Math.atan2(to.x-w.person.x,w.person.z-to.z)-w.person.bearing
      const forward=Math.cos(gap),right=Math.sin(gap)
      for(let i=0;i<120&&w.j.mode==='walk';i++)w.step({forward,right})
      assert.equal(w.j.mode,'ride')
      assert.equal(w.j.train?.run,trains[direction].frame.run)
      for(let i=0;i<60;i++)w.step()
      for(let i=0;i<120&&w.j.mode==='ride';i++)w.step({forward:-forward,right:-right})
      assert.equal(w.j.mode,'walk')
      w.walk([...aisle.reverse(),at(-19.1,north?-16.78:-10.8)])
      assert.deepEqual(w.crossings,['in A','out A'])
    }
  }finally{
    for(const {model} of trains)model.dispose()
    dispose()
  }
})
