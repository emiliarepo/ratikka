import {test} from 'node:test'
import assert from 'node:assert/strict'
import {startGraphics} from '../web/render/levels.js'
import {Gait} from '../web/core/gait.js'

startGraphics(5)
const {TRACE_SIDE,TRACE_SLOTS,TRACE_TEXELS,rutSide,ruts,traceRow}=await import('../web/render/ruts.js')
const {FILL,OWN,TYRE,ageTraces,clearTraces,leave,packTraces,trampled,unpackTraces}=await import('../web/render/traces.js')
const {createTraces}=await import('../web/life/winter/traces.js')
type Trace=Parameters<typeof leave>[0]
type Around=Parameters<ReturnType<typeof createTraces>['update']>[0]

const display={backend:{}},calm={fall:0,thaw:0},eye={x:0,y:1.7,z:0}
const print=(x:number,z:number,own=true):Trace=>({x,y:0,z,yaw:0,kind:1,size:.3,press:1,wet:0,own})
/** The bytes of all prints that the square of a place names. */
function at(x:number,z:number){
  const wrap=(v:number)=>(Math.floor(v)%TRACE_SIDE+TRACE_SIDE)%TRACE_SIDE,data=ruts.image.data!,bytes=TRACE_TEXELS*4
  const first=traceRow*rutSide*4+(wrap(z)*TRACE_SIDE+wrap(x))*TRACE_SLOTS*bytes
  return Array.from({length:TRACE_SLOTS},(_,i)=>[...data.subarray(first+i*bytes,first+(i+1)*bytes)]).filter(one=>one[3])
}
/** Walks north for some seconds and gives what was left behind. */
function walk(around:Partial<Around>,seconds=20,person=false){
  const out:Trace[]=[],traces=createTraces(t=>out.push(t)),gait=new Gait()
  for(let i=0;i<seconds*60;i++){
    gait.advance({x:0,y:0,z:-i*1.4/60,bearing:0},1/60)
    traces.update({clock:i/60,season:'winter',wet:0,fall:0,eye:{x:0,y:1.7,z:-i*1.4/60},cars:[],feet:()=>gait.feet,
      people:person?[{id:7,y:0}]:[],gait:person?undefined:gait,...around})
  }
  return out
}

test('the player leaves a left and a right print in turn, a step apart, and so does a walker',()=>{
  for(const person of [false,true]){
    const out=walk({},20,person)
    assert.ok(out.length>25&&out.length<50,`${out.length} prints on 28 metres`)
    for(let i=2;i<out.length;i++){
      assert.notEqual(out[i].kind,out[i-1].kind)
      const step=out[i-1].z-out[i].z
      assert.ok(step>.45&&step<1.1,`a step of ${step}`)
    }
    assert.ok(out.every(t=>t.own===!person&&t.press===1&&Math.abs(t.x)<.2))
    assert.ok(out.filter(t=>t.kind===1).every(t=>t.x<0),'the left foot is on the left')
  }
})

test('a wet sole prints for some fifteen metres after a puddle and then is dry',()=>{
  let wet=true
  const out:Trace[]=[],traces=createTraces(t=>out.push(t)),gait=new Gait()
  for(let i=0;i<60*40;i++){
    const z=-i*1.4/60
    wet=z>-5
    gait.advance({x:0,y:0,z,bearing:0},1/60)
    traces.update({clock:i/60,season:'summer',wet:wet?1:0,fall:0,eye:{x:0,y:1.7,z},cars:[],people:[],feet:()=>undefined,gait})
  }
  assert.ok(out.length>10)
  assert.ok(out.every(t=>!t.press))
  const far=-5-out[out.length-1].z
  assert.ok(far>10&&far<20,`${far} metres`)
  for(let i=1;i<out.length;i++)assert.ok(out[i].wet<out[i-1].wet)
})

test('snow fills a print slowly, and the player finds it again after a ride',()=>{
  clearTraces()
  leave(print(5.5,-3.5))
  ageTraces(display,.1,eye,calm)
  assert.equal(at(5.5,-3.5).length,1)
  const deep=at(5.5,-3.5)[0][4]
  ageTraces(display,300,{x:3000,y:1.7,z:0},calm)
  assert.equal(at(5.5,-3.5).length,0,'far away nothing is drawn')
  ageTraces(display,300,eye,calm)
  assert.equal(at(5.5,-3.5)[0][4],deep)
  ageTraces(display,FILL/2,eye,{fall:1,thaw:0})
  assert.ok(Math.abs(at(5.5,-3.5)[0][4]-deep/2)<3)
  ageTraces(display,FILL/2,eye,{fall:1,thaw:0})
  assert.equal(at(5.5,-3.5).length,0)
})

test('the notes of the prints are a few kB and bring them back to the centimetre',()=>{
  clearTraces()
  for(let i=0;i<OWN+50;i++)leave({...print(1000+Math.sin(i/40)*9,-2000-i*.7),yaw:i%6,kind:i%2?1:2})
  const saved=packTraces(),text=JSON.stringify(saved)
  assert.ok(text.length<8000,`${text.length} bytes`)
  clearTraces()
  unpackTraces(JSON.parse(text))
  assert.deepEqual(packTraces().map(r=>r.steps),saved.map(r=>r.steps))
  const last=OWN+49,x=1000+Math.sin(last/40)*9,z=-2000-last*.7
  ageTraces(display,.1,{x,y:1.7,z},calm)
  assert.ok(at(x,z).length>=1)
  for(const junk of [null,3,[null],[{x:1,y:0,z:'a',steps:'AAAA'}],[{x:1,y:0,z:1,steps:'%'}]])unpackTraces(junk)
  clearTraces()
})

test('where many go it is a path, and a crowded square never holds more than its list',()=>{
  clearTraces()
  leave(print(20.2,20.2,false))
  for(let i=0;i<30;i++)leave(print(10.2+i*.005,10.2,false))
  const path=[...trampled(-64,-64,128)]
  assert.equal(path.length,1)
  assert.ok(Math.hypot(path[0].x-10.25,path[0].z-10.25)<.4)
  assert.equal(at(10.2,10.2).length,TRACE_SLOTS)
  clearTraces()
})

test('a car draws tracks where no lane is, and none where it stands',()=>{
  const out:Trace[]=[],traces=createTraces(t=>out.push(t))
  let yaw=0,x=0,z=0
  for(let i=0;i<300;i++){
    const speed=i<60?0:3
    if(i>60&&i<150)yaw+=.006
    x-=Math.sin(yaw)*speed/60;z-=Math.cos(yaw)*speed/60
    traces.update({clock:i/60,season:'winter',wet:0,fall:0,eye,people:[],feet:()=>undefined,cars:[{id:3,x,y:0,z,yaw,speed,d:0}]})
    if(i<60)assert.equal(out.length,0)
  }
  assert.ok(out.length>40&&out.every(t=>t.kind===TYRE&&!t.own))
})
