import test from 'node:test'
import assert from 'node:assert/strict'
import {createAttention} from '../web/life/people/attention.js'
import type {StreetPerson} from '../web/life/people/index.js'

// They face the track, which runs along x behind them. The tram comes from the left.
const watch={x:-70,y:2,z:-3}
const crowd=():StreetPerson[]=>Array.from({length:12},(_,i)=>({id:510000+i*100,x:i*1.2,y:0,z:0,yaw:0,speed:0,pose:'stand',watch}))
const eye={x:0,z:9}
for(const hz of [15,60])test(`${hz} Hz: heads turn to a tram that comes, each after a moment of its own, and follow it`,()=>{
  const people=crowd(),attend=createAttention(),first=new Map<number,number>(),turns:number[]=[]
  let before=0
  for(let i=0;i<hz*20;i++){
    const t=i/hz,x=-100+Math.max(0,t-3)*9
    for(const p of people)p.heed=undefined
    attend(people,{trams:t<3?[]:[{uid:'a',x,y:0,z:-3,speed:9}]},eye,100+t)
    for(const p of people)if(t>3&&(p.heed?.[0]??0)*(p.heed?.[2]??0)>.8&&!first.has(p.id))first.set(p.id,t-3)
    const turn=people[0].heed?.[0]??0
    if(t>4)turns.push(Math.abs(turn-before)*hz)
    before=turn
  }
  assert.equal(first.size,people.length)
  const late=[...first.values()]
  assert.ok(Math.max(...late)<2.5&&new Set(late.map(v=>v.toFixed(1))).size>3,late.map(v=>v.toFixed(2)).join())
  // The tram has gone past to the right, and no head has spun round.
  assert.ok(people.filter(p=>(p.heed?.[0]??0)<0).length>3)
  assert.ok(Math.max(...turns)<5,`${Math.max(...turns)} rad/s`)
})
test('a stranger gets a short look and no stare, and a bell turns most heads',()=>{
  const people=crowd().map(({watch:_,...p})=>p),attend=createAttention(),walker={x:5,y:0,z:-2}
  let stared=0,most=0
  for(let i=0;i<60*30;i++){
    const t=100+i/60
    for(const p of people)p.heed=undefined
    attend(people,{trams:[],walker,bell:{x:-20,y:0,z:-8,rung:125}},eye,t)
    const looking=people.filter(p=>(p.heed?.[2]??0)>.5).length
    if(t<124)stared=Math.max(stared,...people.map(p=>p.heed?.[2]??0).filter(()=>i%60===0))
    if(t>125&&t<127.5)most=Math.max(most,looking)
  }
  assert.ok(stared>0&&most>=8,`${most} heads`)
})
test('when nothing happens, people look about, and most of all at whoever walks with them',()=>{
  const attend=createAttention(),people:StreetPerson[]=Array.from({length:16},(_,i)=>({id:700000+i*37,x:i*1.5,y:0,z:0,yaw:0,speed:1.3,pose:'walk'}))
  const kerb:StreetPerson[]=[{id:41,x:3,y:0,z:4,yaw:0,speed:.8,pose:'walk',kerb:true}],all=[...people,...kerb]
  let away=0,mate=0,sides=new Set<number>(),fastest=0
  const last=new Map<number,number>()
  for(let i=0;i<60*40;i++){
    // The first eight have company on their right.
    for(const [n,p] of all.entries()){p.heed=undefined;p.mate=n<8?{x:p.x+.9,y:0,z:0}:undefined}
    attend(all,{trams:[]},eye,100+i/60)
    for(const [n,p] of all.entries()){
      const [turn=0,,share=0]=p.heed??[],now=turn*share
      fastest=Math.max(fastest,Math.abs(now-(last.get(p.id)??0))*60)
      last.set(p.id,now)
      if(n<8){if(now<-.7)mate++}
      else if(n<16){if(Math.abs(now)>.25)away++}
      else if(Math.abs(now)>.6)sides.add(Math.sign(now))
    }
  }
  const steps=8*60*40
  assert.ok(away>.08*steps&&away<.6*steps,`${away/steps} of the time looking aside`)
  assert.ok(mate>.15*steps&&mate<.7*steps,`${mate/steps} of the time looking at the other`)
  assert.equal(sides.size,2,'both ways before the kerb')
  assert.ok(fastest<9,`${fastest} rad/s`)
})

test('after the tram stops a reader can look back down at the phone',()=>{
  const attend=createAttention()
  const reader:StreetPerson={...crowd()[0],reads:true}
  let looked=false
  for(let i=0;i<60*5;i++){
    const t=i/60
    reader.heed=undefined
    attend([reader],{trams:[{uid:'a',x:-18+Math.min(t,2)*5,y:0,z:-3,speed:t<2?5:0}]},eye,t)
    if(t<2&&(reader.heed?.[2]??0)>.75)looked=true
  }
  assert.ok(looked)
  assert.ok((reader.heed?.[2]??0)<.05)
})

for(const hz of [15,60])test(hz+' Hz: an incoming tram prompts a short step without moving the queue',()=>{
  function step(track:number,motion:number){
    const attend=createAttention(),person=crowd()[0],progress=[]
    for(let i=0;i<8*hz;i++){
      const t=i/hz,x=-26+5*t*motion
      attend([person],{trams:[{uid:'a',x,y:0,z:track,speed:5}]},eye,t)
      progress.push(person.stepBack??0)
      assert.equal(person.x,0)
      assert.equal(person.z,0)
    }
    return progress
  }
  const moving=step(-2.2,1)
  assert.equal(Math.max(...moving),1)
  assert.equal(moving.at(-1),0)
  assert.equal(Math.max(...step(-8,1)),0)
  assert.equal(Math.max(...step(-2.2,-1)),0)
})

for(const hz of [15,60])test(hz+' Hz: shoulders follow the head before a waiting passenger steps back',()=>{
  const attend=createAttention(),person=crowd()[0]
  let head=Infinity,shoulders=Infinity,feet=Infinity,turn=0
  for(let i=0;i<8*hz;i++){
    const t=i/hz,p={...person}
    attend([p],{trams:[{uid:'a',x:-14+5*t,y:0,z:-2.2,speed:5}]},eye,t)
    if((p.heed?.[0]??0)*(p.heed?.[2]??0)>.16)head=Math.min(t,head)
    if((p.shoulders??0)>.08)shoulders=Math.min(t,shoulders)
    if(p.stepBack)feet=Math.min(t,feet)
    turn=Math.max(turn,p.shoulders??0)
    assert.equal(p.yaw,0)
    assert.equal(p.speed,0)
  }
  assert.ok(head+.09<shoulders&&shoulders<feet&&feet<3,`${head}, ${shoulders}, ${feet}`)
  assert.ok(turn>.36&&turn<.63)
})
