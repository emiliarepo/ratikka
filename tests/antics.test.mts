import test from 'node:test'
import assert from 'node:assert/strict'
import {Gull,THEFT,board,heat,missed,steam,verdict} from '../web/scene/antics/timing.js'
import {lookOf} from '../web/life/people/body/look.js'
import {buildFigure} from '../web/life/people/body/figure.js'

test('the sauna warms up to 80 degrees and water adds a little for a while',()=>{
  assert.equal(heat(0),20)
  let last=20
  for(let t=0;t<40;t+=.5){const now=heat(t);assert.ok(now>=last);last=now}
  assert.equal(last,80)
  assert.ok(heat(40,.5)>84&&heat(40,25)===80)
  assert.equal(steam(20),0)
  assert.equal(steam(80),1)
})

test('the verdict follows the distance from the mark and who was driving',()=>{
  assert.equal(missed(.34),-34)
  assert.equal(board(-34),'−0,34 m')
  assert.equal(board(0),'0,00 m')
  assert.equal(board(120),'+1,20 m')
  const said=[0,20,-20,80,-80,200,400,-400].map(cm=>verdict(cm,true).en)
  assert.equal(said[1],said[2])
  assert.equal(new Set(said).size,7)
  assert.notEqual(verdict(0,false).en,verdict(0,true).en)
  for(const cm of [0,20,80,-80,200,400,-400])for(const by of [true,false])for(const text of Object.values(verdict(cm,by)))assert.ok(text&&!text.includes(' · '))
})

const calm=()=>.5
function play(gull:Gull,seconds:number,at:{room:boolean;reach:boolean}){
  const events:string[]=[]
  for(let t=0;t<seconds;t+=1/60){const e=gull.step(1/60,at);if(e)events.push(e)}
  return events
}
test('the gull leans down now and then, taps the glass and comes back up',()=>{
  const gull=new Gull(calm)
  assert.deepEqual(play(gull,9.2,{room:true,reach:false}),['lean'])
  assert.deepEqual(play(gull,8.6,{room:true,reach:false}),['tap','tap'])
  assert.equal(gull.mood,'stand')
  assert.equal(gull.lean,0)
})
test('the gull never hangs over the edge without room, and gets up when a tunnel comes',()=>{
  const gull=new Gull(calm)
  assert.deepEqual(play(gull,60,{room:false,reach:false}),[])
  play(gull,3,{room:true,reach:false})
  assert.ok(gull.lean>.9)
  play(gull,1.2,{room:false,reach:false})
  assert.equal(gull.lean,0)
})
test('a theft runs from the reach to the swallow, once for each ice cream',()=>{
  const gull=new Gull(calm)
  assert.deepEqual(play(gull,1.2,{room:true,reach:true}),['steal'])
  assert.deepEqual(play(gull,THEFT.reach,{room:true,reach:true}),['got'])
  assert.ok(gull.stretch>.95)
  assert.deepEqual(play(gull,THEFT.end-THEFT.reach+.1,{room:true,reach:false}),['swallowed'])
  assert.equal(gull.mood,'stand')
  assert.equal(gull.stretch,0)
})

test('everybody in the sauna is an adult in a towel, and keeps their own face',()=>{
  for(let id=1;id<400;id++){
    const dressed=lookOf(id,'winter'),look=lookOf(id,'winter',{towel:true})
    assert.ok(look.age>=18)
    assert.equal(look.top,'towel')
    assert.equal(look.scarf??look.gloves,undefined)
    if(dressed.age>=18)assert.deepEqual([look.skin,look.hair,look.face],[dressed.skin,dressed.hair,dressed.face])
  }
  for(const level of [0,1,2] as const)for(const seated of [false,true]){
    const body=buildFigure(lookOf(7,'summer',{towel:true}),level,{},seated)
    assert.ok(body.position.length>0)
    assert.ok(body.position.length/4<=[950,2400,6100][level])
    assert.ok(body.index.length/3<=[1300,3200,8400][level])
  }
})
