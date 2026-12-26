import {InstancedMesh} from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import {geometry,geometryDir,walkingNetwork,withStationCanvas} from './fixtures/metro-geometry.mjs'
import {verifyEastInventory} from '../web/stations/metro/admission/contract.js'
import {easternAccessScene} from '../web/stations/metro/admission/scene.js'
import {publishedEastDock} from '../web/stations/metro/admission/dock-study.js'
import {eastRoutes} from '../web/stations/metro/admission/routes.js'
import {easternRooms} from '../web/stations/metro/admission/rooms.js'
import {siiliWorld} from '../web/stations/metro/siilitie/survey.js'
import {itisStreetRoute} from '../web/stations/metro/itakeskus/street-proof.js'
import {ITAKESKUS,itisWorld} from '../web/stations/metro/itakeskus/layout.js'
import type {Plan} from '../web/stations/parts/access/passage.js'
import type {Point} from '../web/stations/parts/platforms/frame.js'

const plan=([x,,z]:Point):Plan=>[x,z]
const at=(s:number,z:number)=>plan(siiliWorld([s,0,z]))

test('one continuous walk can use another door, lift or bank in each eastern station',{skip:!geometryDir},async()=>{
  const world=geometry(['24_-15','28_-21','28_-22','37_-24','38_-24'])
  const routes=verifyEastInventory(world.data,eastRoutes(true))
  const {fit}=await publishedEastDock()
  const atlas=withStationCanvas(()=>easternAccessScene('light',fit,true,true))
  try{
    world.ground.eastAccess=atlas.street
    const network=easternRooms(atlas,world.ground,routes)
    const door=(key:string)=>network.gates.find(g=>g.route.key===key)!
    const start=walkingNetwork(world,atlas.obstacles,network.rooms,{
      crossing:(from,p,entering,s)=>network.crossing(from,[p.x,p.y,p.z],entering,s),
    },atlas.platform)
    assert.equal(network.gates.length,10)
    for(const gate of network.gates){
      const w=start(gate,.19,gate.route.deck,1.1)
      for(let i=0;i<44;i++)w.step({forward:1})
      for(let i=0;i<67;i++)w.step({forward:-1})
      assert.deepEqual(w.crossings,['in '+gate.label,'out '+gate.label],gate.route.key)
    }
    for(const [a,b] of [['Hertsi A','Hertsi B'],['Hertsi C1','Hertsi C2'],['Itis A','Itis B'],['Itis B','Itis A']]){
      const enter=routes.find(r=>r.key===a)!,exit=routes.find(r=>r.key===b&&r.deck===enter.deck)!
      const w=start(door(a),-.187,1,1.2)
      w.walk(enter.legs[0].map(plan))
      assert.ok(Math.abs(w.at()[1]-enter.landing[1])<.05)
      if(a.startsWith('Itis'))assert.equal(w.j.direction,enter.deck)
      w.walk([...exit.legs[0].map(plan).reverse(),plan(exit.outside)])
      assert.deepEqual(w.crossings,['in '+door(a).label,'out '+door(b).label])
    }
    const a=start(door('Siili A'),.17,0,1.2)
    a.walk([at(45,1.32),at(42.4,1.32),at(29,1.32),at(22,.71),at(9,.72),at(-2.65,.16)])
    assert.ok(!a.j.aboveMappedPlatform)
    const car=at(8.64,-1.11)
    a.walk([at(8.64,.46),11,car,11,at(11.9,-1.11)])
    assert.deepEqual(a.crossings,['in A','out B'])
    const b=start(door('Siili B'),-.17,1,1.15)
    b.walk([at(9.64,-1.45),at(8.4,-1.45),11,at(8.4,.72),at(-2.65,.16),at(19,.74),at(27,2.056),
      at(42.3,2.056),at(45,.976),at(48.5,.976)])
    assert.deepEqual(b.crossings,['in B','out A'])
  }finally{atlas.dispose()}
})

test('street animation skips hidden eastern halls and resumes on the first frame at each station',async()=>{
  const {fit}=await publishedEastDock()
  const atlas=withStationCanvas(()=>easternAccessScene('light',fit,true,true))
  try{
    const steps:InstancedMesh[]=[]
    atlas.group.traverse(o=>{if(o instanceof InstancedMesh)steps.push(o)})
    assert.ok(steps.length)
    let time=100
    for(const [x,z] of [[7300,-4488],[5425,-3917],[4690,-2760]]){
      const versions=steps.map(o=>o.instanceMatrix.version)
      atlas.updateStreet({x:0,y:8,z:0},time)
      assert.deepEqual(steps.map(o=>o.instanceMatrix.version),versions)
      time+=17.35
      atlas.updateStreet({x,y:8,z},time)
      const first=steps.map(o=>o.instanceMatrix.array.slice())
      atlas.animate(time)
      assert.deepEqual(first,steps.map(o=>o.instanceMatrix.array))
    }
  }finally{atlas.dispose()}
})

test('people walk to Itäkeskus as before where the map has the square on the roof of the hall',async()=>{
  const {fit}=await publishedEastDock()
  const [own,mapped]=[false,true].map(streets=>withStationCanvas(()=>easternAccessScene('light',fit,true,true,streets)))
  try{
    const walks=[own,mapped].map(atlas=>{
      atlas.group.updateMatrixWorld(true)
      return (['A','B','C','D'] as const).flatMap(door=>itisStreetRoute(door).map(itisWorld).map(([x,y,z])=>
        [atlas.street.surface(x,z,y)?.y,atlas.walker(ITAKESKUS)!.floor([x,y,z],x,z)]))
    })
    assert.ok(walks[0].some(([street,floor])=>street!==undefined&&floor!==undefined))
    assert.deepEqual(walks[1],walks[0])
    const drawn=(atlas:typeof own)=>{let n=0;atlas.itisArtwork.traverseVisible(()=>n++);return n}
    assert.ok(drawn(mapped)<drawn(own))
  }finally{own.dispose();mapped.dispose()}
})
