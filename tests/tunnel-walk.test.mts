import test from 'node:test'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {record,list,numbers,finite} from '../web/core/rc.js'
import assert from 'node:assert/strict'
import {tramSession} from './fixtures/tram-session.mjs'
import {Session,isSessionSave} from '../web/travel/session.js'
import {Ground} from '../web/town/ground/spatial.js'
import {stepWalker} from '../web/core/stride.js'
import {tunnelBarriers} from '../web/town/places/jokeri/barriers.js'

const walls=[[[8,7,1],[8,9,7],1],[[8,9,9],[8,9,14],1]]
const crossing={way:'bore',axis:[0,0,1,0,16,12,12,0],outline:[[0,0],[16,0],[16,16],[0,16]],
  rim:[],faces:[],lining:[],walls}
const paths={bridges:[],platforms:[],crossings:[crossing]}
test('the panel uses a sloping crown, finite base and round jambs',()=>{
  const hit=tunnelBarriers(paths)
  assert.ok(hit(8,4,7.9))
  assert.ok(!hit(8,4,8))
  assert.ok(!hit(8,4,-.81))
  assert.ok(hit(8,4,-.79))
  assert.ok(!hit(7.91,7.31,2))
  assert.ok(!hit(8.09,7.31,2))
  assert.ok(hit(7.91,7.31,2,.18,0))
  assert.throws(()=>tunnelBarriers({crossings:[{lining:[],walls:[[[],[],1]]}]}))
})
function tunnel(){
  const g=new Ground({cells:['0_0'],materials:['pavement'],sea:0},paths)
  g.tiles.set('0_0',{version:1,i:0,k:0,x:0,z:0,key:'0_0',factor:1,dim:194,plants:[],props:[],buildings:[],
    edgePixels:null,h:new Int16Array(193**2).fill(200),ground:new Uint8Array(194**2),blocked:new Uint8Array(4657)})
  return g
}
test('running in either direction stops at a panel and passes through the stair gap and over the roof',()=>{
  const g=tunnel()
  assert.ok(g.surface(8,4,2).blocked)
  for(const hz of [15,60])for(const sign of [-1,1])for(const [z,y,solid] of [[4,2,1],[8,2,0],[4,12,0]]){
    const p={x:8-sign,y,z,bearing:sign*Math.PI/2},v={x:0,z:0}
    assert.equal(g.move({...p},2*sign,0),!solid)
    for(let i=0;i<hz;i++)stepWalker<typeof p>(p,v,{forward:1,run:true},1/hz,g)
    const advance=(p.x-8)*sign
    assert.ok(solid?advance<=-.32&&advance>-.65:advance>2)
    assert.equal(p.y,y)
  }
})

test('every packed opaque tunnel panel blocks at mid-height',t=>{
  const file='web/city/paths.rc'
  if(!existsSync(file))return t.skip('No local pack')
  const packed:unknown=JSON.parse(gunzipSync(readFileSync(file)).toString())
  assert.ok(record(packed)&&list(packed.crossings))
  const hit=tunnelBarriers(packed)
  for(const d of packed.crossings){
    if(!record(d)||d.lining===undefined)continue
    assert.ok(list(d.walls))
    for(const row of d.walls){
      assert.ok(list(row))
      const [a,b,base]=row
      assert.ok(numbers(a)&&numbers(b)&&finite(base))
      const x=(a[0]+b[0])/2,z=(a[2]+b[2])/2,y=(a[1]+b[1])/2
      assert.ok(hit(x,z,(y+base)/2))
    }
    t.diagnostic(d.way+' '+d.walls.length+' panels')
  }
})

test('Continue stays inside a tunnel while a new map pin at the same spot starts on the roof',()=>{
  const {routes,table,key}=tramSession()
  for(const hz of [15,60]){
    const ground=tunnel(),game=new Session(routes,table,ground)
    game.start({mode:'walk',key,time:40,point:{x:17,z:8,bearing:-Math.PI/2}})
    for(let i=0;i<2*hz;i++)game.advance(1/hz,{forward:1})
    const saved:unknown=JSON.parse(JSON.stringify(game.save()))
    assert.ok(isSessionSave(saved,routes)&&saved.mode==='walk')
    assert.ok(saved.point.x<16)
    assert.equal(saved.point.y,2)
    const fresh=new Session(routes,table,ground)
    fresh.start(saved)
    assert.deepEqual(fresh.walker,saved.point)
    fresh.start({mode:'walk',key,time:40,point:saved.point})
    assert.equal(fresh.walker?.y,12)
    fresh.start({...saved,point:{...saved.point,x:8,z:4}})
    assert.equal(fresh.walker?.y,12,'a blocked floor falls back to safe ground')
  }
})
