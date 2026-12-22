import test,{type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {OrthographicCamera} from 'three'
import {Ground} from '../web/town/ground/spatial.js'
import {createPasilansilta} from '../web/town/bridges/pasila/index.js'
import {createTripla} from '../web/town/landmarks/tripla/index.js'
import {createVaihto} from '../web/life/tripla/index.js'

const url=new URL('../web/city/paths.rc',import.meta.url)
const paths:unknown=existsSync(url)?JSON.parse(gunzipSync(readFileSync(url)).toString()):{}
const hasPasila=!!paths&&typeof paths==='object'&&'pasila' in paths&&!!paths.pasila
const c=Math.cos(.233),s=Math.sin(.233)
function local({x,z}:{x:number;z:number}):[number,number]{return [(x+700)*c-(z+3133)*s,(x+700)*s+(z+3133)*c]}
function fixture(t:TestContext){
  const ground=new Ground({cells:[]},paths,()=>({left:0,right:0,y:0,kind:'bridge',blocked:false}))
  const pasila=createPasilansilta(paths),tripla=createTripla()
  assert.ok(pasila)
  ground.pasila=pasila
  ground.tripla=tripla
  t.after(()=>{pasila.dispose();tripla.dispose()})
  const camera=new OrthographicCamera(-300,300,300,-300,.1,700)
  camera.position.set(-700,200,-3133)
  camera.lookAt(-700,0,-3133)
  camera.updateMatrixWorld()
  const flow=createVaihto(paths,ground)
  assert.ok(flow)
  const active=flow
  type Frame=Parameters<typeof flow.update>[0]
  function tick(dt:number,options:Pick<Frame,'trams'|'walker'|'hour'>={}){
    const all:Frame['people']=[],cars:Frame['cars']=[]
    active.update({dt,camera,people:all,cars,...options})
    // Those of the station hall have a test of their own.
    return {people:all.filter(a=>a.id<13_799_000),cars}
  }
  return {camera,ground,tick,pasila,tripla}
}
test('optional deck',()=>assert.equal(createVaihto({},{surface:()=>({y:0})}),null))
for(const hz of [15,60])test('Pasila deck circulation at '+hz+' Hz',{skip:!hasPasila},t=>{
  const {tick,ground,camera,pasila,tripla}=fixture(t)
  const seen=new Set(),previous=new Map<number,{x:number;z:number}>()
  for(let i=0;i<hz*185;i++){
    const {cars,people}=tick(1/hz)
    assert.equal(cars.length,6)
    assert.equal(people.length,32,'time '+i/hz+' '+people.map(a=>a.id%100))
    for(const a of [...people,...cars]){
      const [u,v]=local(a),deck=pasila.surface(a.x,a.z)
      assert.ok(deck)
      const prev=previous.get(a.id)
      if(prev)assert.ok(Math.hypot(a.x-prev.x,a.z-prev.z)<8/hz+.001)
      previous.set(a.id,a)
      assert.ok(Math.abs(a.y-deck.y)<.4&&!tripla.blocks(a.x,a.z,a.y))
      if('type' in a&&a.type){
        assert.equal(deck.id,7)
        for(const b of cars)if(a!==b)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>5.9)
        for(const b of people)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>2.65,'car contact '+[i/hz,u,v,...local(b)])
      }else{
        assert.notEqual(deck.id,13)
        if(deck.id===7)assert.ok(Math.abs(u+12)<1)
        if(v< -60)seen.add(u>20?'hall':'mall')
        if(u< -65&&v< -44)seen.add('west')
        if(ground.surface(a.x,a.z,a.y).kind==='platform')seen.add(v<0?'north':'south')
      }
    }
  }
  assert.equal(seen.size,5)
  camera.position.x+=501
  assert.deepEqual(tick(.5),{people:[],cars:[]})
})
test('fewer people cross the deck at night',{skip:!hasPasila},t=>{
  const {tick}=fixture(t)
  const day=tick(0,{hour:16}).people.length,{tick:late}=fixture(t),night=late(0,{hour:2}).people.length
  assert.ok(day>25&&night>0&&night<8,day+' '+night)
})
test('held tram protects the zebra until release, unseen ends recycle', {skip:!hasPasila},t=>{
  const {tick,camera}=fixture(t)
  camera.left=-33
  camera.right=33
  camera.updateProjectionMatrix()
  const held={x:-700-12*c,z:-3133+12*s,y:31.5,speed:0,doors:1}
  const ids=new Map<number | 'held',number>()
  for(let i=0;i<15*240;i++){
    const {cars,people}=tick(1/15,{trams:i<15*19?[held]:[]})
    for(const a of cars){
      const [u,v]=local(a)
      if(i===15*18&&a.id===13701000){
        assert.ok(u> -7&&u<0&&a.braking&&a.speed===0)
        ids.set('held',1)
      }
      for(const b of people)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>2.65,'contact '+[i/15,u,v,...local(b)])
      if(Math.abs(u)<.3&&a.speed>0)ids.set(a.id,(ids.get(a.id)??0)+1)
    }
  }
  assert.equal(ids.get('held'),1)
  assert.equal(ids.size,7)
  assert.ok((ids.get(13701000)??0)>4)
})
