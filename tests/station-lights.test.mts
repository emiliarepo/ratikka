import test from 'node:test'
import assert from 'node:assert/strict'
import {Color,Group,Mesh,MeshBasicMaterial,MeshLambertMaterial} from 'three'
import {pasilaUnderpass} from '../web/stations/rail/pasila-underpass.js'
import {openLamps} from '../web/stations/rail/platform-fittings.js'
import {StationBatch,glowing} from '../web/stations/rail/station-batch.js'
import {lampField} from '../web/render/platform-light.js'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {vilhonkatuCorner} from '../web/stations/metro/university/vilhonkatu.js'
import {Batch} from '../web/stations/parts/platforms/frame.js'

/** The brightest corner of a mesh, as the light it throws back. */
function brightest(mesh:Mesh){
  const {color}=mesh.geometry.attributes,c=new Color()
  let most=0
  for(let i=0;i<color.count;i++){
    c.fromBufferAttribute(color as never,i)
    most=Math.max(most,.2126*c.r+.7152*c.g+.0722*c.b)
  }
  return most
}
/** The white house over the doors in Vilhonkatu, with its sign and lamps first and its walls last. */
function whiteHouse(passes:number){
  const before=levels.indexOf(initialLevel)
  startGraphics(levels.findIndex(level=>level.passes===passes&&!level.compact))
  try{
    const group=new Group(),lamps=new Batch(p=>p),sign=new Batch(p=>p),plaster=Batch.streetWall(p=>p),stone=Batch.streetWall(p=>p)
    vilhonkatuCorner(lamps,sign,plaster,stone,true)
    for(const batch of [lamps,sign,plaster,stone])batch.finish(group)
    return group.children as Mesh[]
  }finally{startGraphics(before)}
}

test('the white house at the station stands in the light of the street, and no wall outshines real plaster',()=>{
  for(const passes of [2,3]){
    const [lamps,sign,...walls]=whiteHouse(passes)
    for(const glow of [lamps,sign])assert(glow.material instanceof MeshBasicMaterial&&glow.geometry.attributes.position.count>0)
    for(const wall of walls){
      assert(wall.material instanceof MeshLambertMaterial)
      assert(wall.receiveShadow&&wall.geometry.attributes.normal.count===wall.geometry.attributes.position.count)
      assert(brightest(wall)<=.7501,`a wall throws back ${brightest(wall)}`)
    }
    // Pale plaster stays pale, for a dark wall would pass as well.
    assert(brightest(walls[0])>.7)
  }
})

test('a glowing tube lights the floor and stays out of the painted mesh',()=>{
  const station=new StationBatch()
  station.beam([0,4,0],[0,4,48],.1,.05,glowing)
  assert.equal(station.i.length,0)
  assert(station.glow.i.length>0)
  assert.equal(station.lamps.length,6)
  assert(station.lamps.every(([x,y,,reach])=>x===0&&y<4&&reach>y))
  station.beam([0,4,0],[0,4,48],.1,.05,0xffffff)
  assert(station.i.length>0)
  assert.equal(station.lamps.length,6)
})

test('tubes side by side share their lamps, but floors above each other do not',()=>{
  const station=new StationBatch()
  station.beam([0,4,0],[0,4,8],.1,.05,glowing)
  station.beam([2,4,0],[2,4,8],.1,.05,glowing)
  assert.equal(station.lamps.length,1)
  station.beam([0,9,0],[0,9,8],.1,.05,glowing)
  assert.equal(station.lamps.length,2)
})

test('lamp posts light the open ends of a platform, off its stairs and roof',()=>{
  const station=new StationBatch(),deck=(x:number,z:number)=>Math.abs(x)<=5&&z>=-60&&z<=100?{y:1}:null
  openLamps({name:'Testi',axis:[[0,1,0],[0,1,40]]},deck,[[0,1,-14]],station)
  const along=station.lamps.map(l=>l[2]).sort((a,b)=>a-b)
  assert(along.every(z=>z<=-11||z>=51),'none under the roof')
  assert(along.every(z=>Math.abs(z+14)>=5),'none on the stair')
  assert(along[0]<-39&&along[along.length-1]>79,'they reach both ends')
  assert(along.slice(1).every((z,i)=>z-along[i]>=20))
  assert(station.solid.meets(0,along[0],1)&&!station.solid.meets(2,along[0],1))
})

test('canopy light falls off along the platform and stops above the underpass',()=>{
  const {map}=lampField([[.5,4,.5,9.5,42,1,.9,.74]],0)
  const {data,width}=map.image
  assert(data)
  const centre=(16*width+16)*4
  assert(data[centre+2]>data[centre+2+4*4])
  assert(data[centre+2+4*4]>0)
  assert.equal(data[centre],0)
  assert.equal(data[centre+2+10*4],0)
  map.dispose()
})

test('the Pasila prints receive platform light and only the bicycle strokes cover the lane',t=>{
  const drawing=new Proxy({},{get:()=>()=>{}})
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>drawing})}})
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else Reflect.deleteProperty(globalThis,'document')})
  const root=new Group()
  const work=pasilaUnderpass([{u:0,tracks:'9–10'}],root,new StationBatch(),{x:0,y:0,z:0,tx:1,tz:0},(x,z,y)=>[x,y,z])
  let step=work.next()
  while(!step.done)step=work.next()
  const print=root.getObjectByName('Alikulun opasteet')
  assert.ok(print instanceof Mesh&&print.material instanceof MeshLambertMaterial)
  assert.equal(print.material.userData.platformLight,true)
  assert.ok(print.material.alphaTest>0)
  step.value.dispose()
})
