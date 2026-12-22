import test from 'node:test'
import assert from 'node:assert/strict'
import {Raycaster,Vector3} from 'three'
import {createRedi} from '../web/town/landmarks/redi/index.js'
import {geometry,geometryDir,rideLift,walkingRoom,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {kalaStreetGroup} from '../web/stations/metro/admission/native-kalasatama.js'
import {createMetroTrain} from '../web/vehicles/m300/index.js'
import {stockGeometry} from '../web/vehicles/metro-stock.js'
import {createKalasatama} from '../web/stations/metro/kalasatama/index.js'
import {kalaLocal,kalaWorld} from '../web/stations/metro/kalasatama/street-a.js'
import type {Plan} from '../web/stations/parts/access/passage.js'

function at(u:number,v:number):Plan{
  const [x,,z]=kalaWorld([u,0,v])
  return [x,z]
}
function room(){
  const data=geometry(['8_-11','9_-11','9_-10'])
  const doors=kalaStreetGroup.build('high',data.service.stations,{vuorikatuCover:false})
  const deck=createKalasatama('high',true,true)
  const redi=createRedi(true,new Set(['kalasatama-street','kalasatama-north-lift','kalasatama-south-lift','redi-hall']))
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
    w.walk([at(26,-8.63),at(26,z),at(29.56,z+.12),9,at(31.3,z+.1),rideLift(3.19,13.3),at(35,z),at(35,deck)])
    assert.equal(w.j.direction,direction)
    assert.equal(w.person.y,13.3)
    w.walk([at(35,z),at(37.5,z+.78),at(61,z+.78),at(61,outer)])
    assert.equal(w.person.y,3.19)
    w.walk([at(61,z-.8),at(37.36,z-.8),at(35,z),at(35,deck)])
    assert.equal(w.person.y,13.3)
    w.walk([at(35,z),at(31.3,z),rideLift(3.19,13.3),at(26,z),at(26,-8.63),at(18,-8.8)])
    assert.deepEqual(w.crossings,['in C/D','out C/D'])
    dispose()
  })
}

test('Kalasatamankatu reaches each metro platform and bay 21 through REDI',{skip:!geometryDir},()=>{
  const {start,doors,dispose}=room()
  try{
    for(const direction of [0,1] as const){
      const w=start(doors[4],direction?-.53:.42,direction?0:1)
      const z=direction?-24.2:-3.86,outer=direction?-27.1:-8.63
      w.walk([at(61.5,-19.05),at(61.5,outer),at(26,outer),at(26,z),at(29.56,z-.08),9,at(31.3,z-.13),rideLift(3.19,13.3),
        at(35,z),at(35.14,direction?-19.78:-8.12)])
      assert.equal(w.j.direction,direction)
      assert.equal(w.person.y,13.3)
      if(!direction){
        w.walk([at(35.27,.64),at(141,.68)])
        assert.equal(w.person.y,12.86)
        const pose={...w.person}
        w.resume()
        assert.deepEqual(w.person,pose)
        w.walk([at(34.85,.7),at(34.85,-3.82)])
      }else w.go(at(35,z))
      w.walk([at(37.39,z+.64),at(60.81,z+.64),at(60.81,-18.95),at(96,-19.45)])
      assert.deepEqual(w.crossings,['in C/D','out C/D'])
    }
  }finally{dispose()}
})

test('the separate A lift and two escalator flights lead from Kalasatamankatu to bay 22',{skip:!geometryDir},()=>{
  const {start,doors,dispose}=room()
  try{
    const w=start(doors[5],.49)
    w.walk([at(131,49),at(131,43.13),at(133.6,43.12),9,at(135.2,43.11)])
    assert.equal(w.j.save(),null)
    w.walk([rideLift(3.05,13.3),at(128.27,43),at(128.27,32),at(163,32.43)])
    assert.equal(w.person.y,12.86)
    w.resume()
    w.walk([at(127.78,32),at(127.78,45.68),at(111.2,45.68),at(111.2,42.1),at(127,42.1),at(127,44.38),
      at(112,44.38),at(112,40.86),at(127,40.86),at(127,49),at(104,48.66)])
    assert.deepEqual(w.crossings,['in 22','out 22'])
    const back=start(doors[5],-.45)
    back.walk([at(112,49),at(112,45.62),at(127,45.62),at(127,40.86),at(111,40.86),at(111,49),at(128,49),
      at(128,43),at(135.2,43),rideLift(13.3,3.05),at(131,43),at(131,49),at(104,49)])
    assert.deepEqual(back.crossings,['in 22','out 22'])
  }finally{dispose()}
})

test('the level 2 crossing links both metro banks to the lift for bay 22 without crossing the tracks',{skip:!geometryDir},()=>{
  const {start,doors,dispose}=room()
  try{
    const w=start(doors[4],-.34)
    w.walk([at(61,-19),at(61,-24.94),at(48.52,-24.94),at(48.52,-27.5),at(26,-27.5),
      at(26,7.36),at(99.6,7.36)])
    assert.equal(w.person.y,8.12)
    w.resume()
    w.walk([at(129,7.36),at(129,43),at(133.62,43.06),9,at(135.2,43.14),rideLift(8.12,13.3),at(128,43),
      at(128,32.4),at(163,32.4)])
    assert.equal(w.person.y,12.86)
    w.walk([at(128,32),at(128,43),at(135.2,43),at(135.2,43.51),rideLift(8.12,13.3),at(129,43)])
    assert.equal(w.person.y,8.12)
    w.walk([at(129,6.52),at(26,6.52),at(26,-7),at(48.55,-7),at(48.55,-4.58),at(37.54,-4.58),at(35,-3.86),at(35,-8.1)])
    assert.equal(w.j.direction,0)
    assert.equal(w.person.y,13.3)
    w.walk([at(35,-3.86),at(37.56,-3.12),at(61.5,-3.12),at(61.5,-19),at(99.45,-19),at(99.45,49),
      at(112,49),at(112,45.62),at(127,45.62)])
    assert.equal(w.person.y,8.12)
    assert.deepEqual(w.crossings,['in C/D','out C/D','in 22'])
  }finally{dispose()}
})

test('the REDI shell leaves the B doorway, north lift lobby and both escalator banks clear',{skip:!geometryDir},()=>{
  const {doors,deck,redi,dispose}=room()
  const roots=[doors[0].group,deck.group,redi.group]
  for(const group of roots)group.updateMatrixWorld(true)
  function clear(a:Plan,b:Plan,y:number,end=y,height=1.55){
    const from=new Vector3(a[0],y+height,a[1]),to=new Vector3(b[0],end+height,b[1])
    const ray=new Raycaster(from,to.clone().sub(from).normalize(),.01,from.distanceTo(to)-.01)
    const hits=ray.intersectObjects(roots,true).filter(h=>h.object.visible&&h.object.parent?.visible)
    assert.equal(hits.length,0,'Obstruction from '+a+' to '+b+' in '+hits[0]?.object.parent?.name)
  }
  try{
    for(const d of [-.61,.61]){
      clear(at(95,-19+d),at(61,-19+d),3.19)
      clear(at(104,49+d),at(131,49+d),3.05)
      clear(at(35+d,-7),at(35+d,.8),13.3)
      clear(at(128+d,43),at(128+d,32),13.3)
      clear(at(26+d,-27),at(26+d,7),8.12)
      clear(at(26,7+d),at(129,7+d),8.12)
      clear(at(129+d,7),at(129+d,43),8.12)
      clear(at(35,.71+d),at(141,.71+d),12.86)
      clear(at(128,32+d),at(163,32+d),12.86)
    }
    for(const d of [-.74,.74]){
      clear(at(114,41.5+d),at(123.75,41.5+d),13.3,8.12)
      clear(at(114,45+d),at(123.75,45+d),3.05,8.12)
    }
    for(const [bay,pole,side] of [[141,2.47,1],[163,29.71,-1]]){
      for(const x of [bay-5,bay,bay+2])clear(at(x,pole-side),at(x,pole+side*.12),12.86,12.86,1.08)
    }
    for(const offset of [-.54,.54]){
      for(const z of [-6.86,-27.2])clear(at(26,z+offset),at(48.5,z+offset),8.12,8.12,2.01)
      clear(at(26+offset,-27),at(26+offset,7),8.12,8.12,2.01)
    }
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
    assert(!allowed(23.29,3.19,-17.2))
    assert(!allowed(59.12,3.19,-16.3))
    assert(allowed(19.94,3.19,-7.72))
    assert(!allowed(19.94,3.19,-7.53))
    assert(allowed(-33.87,3.97,-23.8))
    assert(!allowed(-34.27,3.97,-23.8))
    assert(!allowed(93,3.19,-17.4))
    assert(!allowed(107,3.05,47.4))
    assert(!allowed(135.2,8.12,44.26))
    assert(!allowed(139,12.86,-1))
    assert(!allowed(161,12.86,34))
    for(const [y,z] of [[13.3,45.74],[3.05,40.76]]){
      assert(allowed(119,y,z))
      assert.equal(contact.carry?.(kalaWorld([119,y,z])),undefined)
    }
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
      w.walk([rideLift(3.19,8.12),at(27,z+.11),at(27,gallery),at(48.55,gallery),at(48.55,z-.74)])
      assert(w.person.y>7.5&&w.person.y<9)
      w.walk([at(37.52,z-.74),at(35,z),at(35,z===-24.2?-19.68:-8.32)])
      assert.equal(w.person.y,13.3)
      w.walk([at(35,z),at(37.51,z+.74),at(48.55,z+.74),at(48.55,gallery),at(27,gallery),at(27,z),
        at(29.62,z+.08),at(31.3,z+.08),at(31.3,z+.51),rideLift(3.19,8.12),at(26,z),at(26,outer),at(26,-8.63),at(18,-8.63)])
      assert.deepEqual(w.crossings,['in C/D','out C/D'])
    }finally{dispose()}
  })
}

for(const dwell of [51831,25491,63891])test('both A stairs and REDI banks reach the train and lead back to the pavement after alighting at '+dwell,{skip:!geometryDir},()=>{
  const {doors,deck,redi,start,service,dispose}=withStationCanvas(room)
  const trains=service.routes.map(route=>{
    const station=route.stations.findIndex(s=>s.id===doors[0].station)
    const frame=route.at(dwell).find(f=>f.stop===station&&f.doors===1)
    assert(frame)
    const {line,fi,sv}=frame.run.trip
    const stock=frame.run.stock,geometry=stockGeometry(stock)
    const model=withStationCanvas(()=>createMetroTrain({stock,line,fi,sv}))
    assert.equal(route.stops[station].side,'right')
    model.update(frame.path??route,frame.s,frame.doors,route.stops[station].side)
    return {model,frame,geometry}
  })
  const roots=[doors[0].group,deck.group,redi.group,...trains.map(t=>t.model.group)]
  for(const root of roots)root.updateMatrixWorld(true)
  try{
    for(const direction of [0,1] as const){
      const north=direction===1,d=north?-.22:.22
      const {geometry,model}=trains[direction]
      const openings=geometry.doors.map((_,j)=>model.door(j,'right'))
      for(const [j,{x,y,z,tx,tz}] of openings.entries()){
        for(const offset of [-.5,.5]){
          const point=new Vector3(x,y+.1,z).addScaledVector(new Vector3(tx,0,tz),offset*geometry.doorWidth)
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
      const platform=north?-19.58:-8.32
      const along=openings.map(p=>kalaLocal([p.x,p.y,p.z])[0])
      function boardAndAlight(w:ReturnType<typeof start>,landing:number){
        const door=along.reduce((a,b)=>Math.abs(a-landing)<Math.abs(b-landing)?a:b)+d
        w.go(at(door,platform))
        assert.equal(w.j.direction,direction)
        for(let i=0;i<65*60&&w.j.clock<dwell;i++)w.step()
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
        w.go(at(door,platform))
      }
      const aisle=[at(-24.4,north?-16.6:-10.57),...flight,...flight,at(x,north?-20.3:-6)]
      const w=start(doors[north?0:1],d*2,north?0:1,2,dwell-37)
      w.walk(aisle)
      boardAndAlight(w,x)
      w.walk([...aisle.reverse(),at(-19.1,north?-16.78:-10.8)])
      assert.deepEqual(w.crossings,['in A','out A'])
      const mall=start(doors[4],d*2,north?0:1,2,dwell-65)
      const z=north?-24.2:-3.86
      mall.walk([at(61.5,-19.05),at(61.5,z-.74+d),at(37.51,z-.74+d),at(35,z),at(35,platform)])
      mall.resume()
      boardAndAlight(mall,35)
      mall.walk([at(35,platform),at(35,z),at(37.51,z+.74+d),at(61.5,z+.74+d),at(61.5,-19.06),at(96,-19.25)])
      assert.deepEqual(mall.crossings,['in C/D','out C/D'])
    }
  }finally{
    for(const {model} of trains)model.dispose()
    dispose()
  }
})
