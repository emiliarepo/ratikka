import assert from 'node:assert/strict'
import test from 'node:test'
import {Points} from '../web/core/survey.js'
import {createFlock,dueAt} from '../web/life/answers/flock.js'
import {presser} from '../web/life/answers/groove.js'
import type {Passer} from '../web/render/stir/air.js'

const seeded=()=>{let state=7;return ()=>(state=state*16807%2147483647)/2147483647}
const straight={pose:(s:number,_lateral:number,out:object)=>Object.assign(out,{x:s,y:0,z:0,tx:1,tz:0,bearing:0})}
type Press=ReturnType<typeof presser>
/** The drops of one tram that passes the eye. */
function drops(hz:number,{wet=1,speed=11,paved=true}={}){
  const press=presser({'1-0':straight} as unknown as Parameters<typeof presser>[0],seeded()),all:{along:number;side:number;top:number;life:number}[]=[]
  const train={sections:[],springs:{car:{spec:{bogies:[9,3,-3,-9],axle:.9}}}}
  for(let i=0;i<6*hz;i++){
    const s=-33+speed*i/hz
    press(i/hz,1/hz,wet,1,{x:0,y:1.6,z:3},[{entry:{uid:1,key:'1-0',s,speed},train}] as unknown as Parameters<Press>[5],()=>paved,
      (_kind,_,x,y,z,_vx,vy,vz,life)=>{all.push({along:x-s,side:Math.max(Math.abs(z),Math.abs(z+vz*life)),top:y+vy*vy/2/9.81,life})})
  }
  return all
}

test('water leaves the grooves at the wheels alone, low and beside the rail, and as much of it at 15 as at 60 steps a second',()=>{
  const slow=drops(15),fast=drops(60)
  assert.ok(fast.length>1000&&Math.abs(slow.length/fast.length-1)<.05,slow.length+' and '+fast.length)
  for(const {along,side,top,life} of fast){
    assert.ok(top<.15&&life<.35&&side<.85,'it stays low and close: '+[top,life,side])
    // Up to a hand behind the last wheel, and as far as that goes in one step.
    assert.ok(along<9.9+5.3&&along>-9.9-.35)
  }
  // The first wheel finds the groove full.
  const at=(from:number,to:number)=>fast.filter(d=>d.along>from&&d.along<to).length
  assert.ok(at(9.6,9.92)>2*at(7.8,8.12)&&at(7.8,8.12)>at(-9.99,-9.7))
})
test('no water comes from a dry street, a tram that stands or a track in grass',()=>{
  for(const none of [{wet:.1},{speed:0},{paved:false}])assert.equal(drops(30,none).length,0)
})

const line={'1-0':{points:Points.of(Array.from({length:4000},(_,i)=>[i-2000,0,0]))}}
const floor=(x:number,z:number)=>({x,z,y:0,kind:Math.abs(z)<9?'setts':'meadow'})
/** Walk along the line until a flock is there, and stand 9 m beside it. */
function meet(){
  const flock=createFlock(line)
  for(let x=-1900;x<1900;x+=5){
    flock.update(1/15,{x,y:1.6,z:9},{x:1,z:0},[],floor,1)
    for(let i=0;i<15&&!flock.shown.length;i++)flock.update(1/15,{x,y:1.6,z:9},{x:1,z:0},[],floor,1)
    if(flock.shown.length)return {flock,eye:{x:flock.shown[0].x,y:1.6,z:9}}
  }
  throw Error('No flock came')
}
const tram=(x:number):Passer[]=>[0,1,2].map(k=>({x:x-9.2*k,z:0,tx:1,tz:0,half:4.6,wide:1.2,speed:11,bulk:1,nose:k===0,tail:k===2}))

for(const hz of [15,60])test(`birds go up before a tram, never through it, and come down where they were, at ${hz} steps a second`,()=>{
  const {flock,eye}=meet(),birds=flock.shown,homes=birds.map(({x,y,z})=>({x,y,z}))
  assert.ok(birds.length>=3)
  let up=0,last=birds.map(({x,y,z})=>({x,y,z})),first=NaN
  for(let i=0;i<22*hz;i++){
    const t=i/hz,passers=tram(eye.x-70+11*t)
    flock.update(1/hz,eye,{x:1,z:0},passers,floor,1)
    for(const [n,a] of birds.entries()){
      const hit=passers.some(b=>Math.abs(a.x-b.x)<b.half&&Math.abs(a.z)<b.wide&&a.y<3.3)
      assert.ok(!hit,`bird ${n} is in the tram at ${t.toFixed(2)} s`)
      const way=Math.hypot(a.x-last[n].x,a.y-last[n].y,a.z-last[n].z)
      assert.ok(way*hz<13,`bird ${n} jumps ${(way*hz).toFixed(1)} m/s at ${t.toFixed(2)} s`)
      if(a.state==='fly'){up=Math.max(up,a.y);if(!(first<=t))first=t}
    }
    last=birds.map(({x,y,z})=>({x,y,z}))
  }
  assert.ok(up>5,'highest '+up)
  // They wait until it is close: the nose is over them after about 6 s.
  assert.ok(first>2&&first<5,'first bird after '+first)
  for(const [n,a] of birds.entries()){
    assert.equal(a.state,'idle')
    assert.ok(Math.hypot(a.x-homes[n].x,a.y-homes[n].y,a.z-homes[n].z)<1e-6)
  }
})
test('what drives on the other track is no reason to leave',()=>{
  assert.equal(dueAt({x:0,z:3.2},tram(-30)),Infinity)
  assert.ok(Math.abs(dueAt({x:0,z:0},tram(-30))-25.4/11)<1e-9)
})
test('some birds flee from a tram on the next track, away from it, and the others stay',()=>{
  let fled=0,stayed=0
  const {flock,eye}=meet(),homes=flock.shown.map(({x,z})=>({x,z})),gone=new Set<number>()
  for(const z0 of [-3.4,3.4]){
    gone.clear()
    for(let i=0;i<22*30;i++){
      const row=tram(eye.x-60+11*i/30).map(b=>({...b,z:z0}))
      flock.update(1/30,eye,{x:1,z:0},row,floor,1)
      flock.shown.forEach((a,n)=>{
        if(a.state==='fly')gone.add(n)
        for(const b of row)assert.ok(a.y>3.4||Math.abs(a.x-b.x)>b.half||Math.abs(a.z-b.z)>b.wide,'a bird in the tram')
      })
    }
    fled+=gone.size;stayed+=homes.length-gone.size
  }
  assert.ok(fled>1&&stayed>1,fled+' fled, '+stayed+' stayed')
})
test('birds do not come down into a tram that stands there',()=>{
  const {flock,eye}=meet()
  for(let i=0;i<40*15;i++){
    // It stops with its first body over them.
    const x=Math.min(eye.x+2,eye.x-60+11*i/15)
    flock.update(1/15,eye,{x:1,z:0},tram(x).map(b=>({...b,speed:x<eye.x+2?11:0})),floor,1)
  }
  for(const a of flock.shown)assert.ok(a.state==='fly'&&a.y>3.5)
})
test('no birds between the rails at night or in grass',()=>{
  const flock=createFlock(line)
  for(let x=-1900;x<1900;x+=5)flock.update(.4,{x,y:1.6,z:9},{x:1,z:0},[],floor,0)
  assert.equal(flock.met,0)
  for(let x=-1900;x<1900;x+=5)flock.update(.4,{x,y:1.6,z:9},{x:1,z:0},[],(u,v)=>({...floor(u,v),kind:'meadow'}),1)
  assert.equal(flock.met,0)
})
test('a bird that somebody walked into keeps an eye on them, and the others go on picking',()=>{
  const {flock,eye}=meet(),birds=flock.shown,faces=(n:number)=>{
    const a=birds[n],way=Math.atan2(eye.x-a.x,eye.z-a.z)-a.yaw
    return Math.abs(Math.atan2(Math.sin(way),Math.cos(way)))
  }
  const run=(seconds:number,at=eye)=>{for(let i=0;i<seconds*30;i++)flock.update(1/30,at,{x:1,z:0},[],floor,1)}
  run(2)
  assert.ok(birds.every(a=>a.state==='idle'))
  run(1,{x:birds[0].x,y:1.6,z:birds[0].z})
  assert.equal(birds[0].state,'fly')
  run(20)
  assert.equal(birds[0].state,'alert')
  for(const [n,a] of birds.entries())assert.ok(a.state==='idle'||faces(n)<.01,'bird '+n+' looks away')
})
