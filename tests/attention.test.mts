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
/** How far the head is from pointing at a place, as far as a neck turns, or nothing when it only looks about. */
const off=(p:StreetPerson,at:{x:number;z:number})=>{
  const [turn=0,,share=0]=p.heed??[],to=Math.atan2(p.x-at.x,p.z-at.z)-p.yaw,goal=Math.max(-1.2,Math.min(1.2,Math.atan2(Math.sin(to),Math.cos(to))))
  return share>.5?Math.abs(turn*share-goal):Infinity
}
for(const [name,yaw,speed] of [['against it',Math.PI/2,1.3],['still',0,0]] as const)test(`heads of those who go ${name} turn to the front of a passing tram before it is there`,()=>{
  let near=0,looking=0
  for(let round=0;round<6;round++){
    const attend=createAttention(),people:StreetPerson[]=Array.from({length:20},(_,i)=>({id:9000+round*997+i*31,x:i*3-30,y:0,z:4,yaw,speed,pose:speed?'walk':'stand'}))
    for(let i=0;i<60*20;i++){
      const x=-90+7*i/60,front={x:x+13,z:0}
      for(const p of people){p.heed=undefined;p.x-=Math.sin(yaw)*speed/60}
      attend(people,{trams:[{uid:`${round}`,x,y:0,z:0,tx:1,tz:0,speed:7}]},eye,500+i/60)
      for(const p of people)if(p.x-front.x>12&&p.x-front.x<18){near++;if(off(p,front)<.35)looking++}
    }
  }
  assert.ok(looking/near>.6&&looking/near<.9,`${looking/near} of them`)
})
test('whoever the player is about to pass glances over and away, and nobody else does',()=>{
  const glances=(aside:number)=>{
    let some=0,longest=0
    for(let n=0;n<150;n++){
      const attend=createAttention(),p:StreetPerson={id:100+n*37,x:aside,y:0,z:-14,yaw:Math.PI,speed:1.3,pose:'walk'}
      let looks=0
      for(let i=0;i<60*5;i++){
        const walker={x:0,y:0,z:-1.6*i/60},d=Math.hypot(p.x,p.z-walker.z)
        p.heed=undefined;p.z+=1.3/60
        attend([p],{trams:[],walker},walker,900+i/60)
        if(d>1.2&&d<6&&p.z<walker.z&&off(p,walker)<.2)looks++
      }
      if(looks>24)some++
      longest=Math.max(longest,looks/60)
    }
    return [some/150,longest]
  }
  const [close,longest]=glances(.9),[far]=glances(4.5)
  assert.ok(close>.65&&longest<2.5,`${close} of them, for at most ${longest} s`)
  assert.ok(far<.25,`${far} at 4.5 m`)
})
