import assert from 'node:assert/strict'
import test from 'node:test'
import {cluttered,createWatch,inside,order,pause,plan,screened,seen,share,trouble,worth,type Kind,type Place,type Scenery,type View} from '../web/screensaver/ride/shots.js'

interface House {x0:number;x1:number;z0:number;z1:number;top:number}
interface Options {houses?:House[];speed?:number;tunnel?:boolean;hill?:number;water?:boolean;bridge?:'open'|'stayed';stops?:number[]}
/** A straight street to the north, with the track at x 0. */
function street({houses=[],speed=9,tunnel=false,hill,water=false,bridge,stops=[]}:Options={}):Scenery{
  const within=(p:Place,h:House)=>p.x>h.x0&&p.x<h.x1&&p.z>h.z0&&p.z<h.z1
  const reach=(a:Place,b:Place)=>{
    const long=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),n=Math.max(1,Math.ceil(long/.25))
    for(let i=0;i<=n;i++){
      const p={x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n,z:a.z+(b.z-a.z)*i/n}
      if(houses.some(h=>p.y<h.top&&within(p,h)))return long*i/n
    }
    return long
  }
  return {
    at:(s,lateral=0)=>({x:lateral,y:0,z:-s,tx:0,tz:-1}),aspect:16/9,along:time=>time*speed,half:14,stops,
    bridge:()=>bridge,
    footing:p=>({y:hill!==undefined&&p.x>hill&&p.x<hill+6?30:0,missing:false,water:water&&Math.abs(p.x)>8,
      traffic:Math.abs(p.x)<4,blocked:houses.some(h=>within(p,h)),covered:tunnel}),
    reach,crossed:()=>0,rail:(p,most)=>Math.min(most,Math.abs(p.x)),
    roof:(x,z)=>Math.max(-Infinity,...houses.filter(h=>within({x,y:0,z},h)).map(h=>h.top)),
  }
}
/** The same numbers every time. */
function dice(seed:number){return ()=>{seed=Math.imul(seed^seed>>>15,1|seed);seed^=seed+Math.imul(seed^seed>>>7,61|seed);return ((seed^seed>>>14)>>>0)/4294967296}}
function finish(set:Scenery,start:number,past:Kind[],seed:number){
  const work=plan(set,start,past,dice(seed))
  for(let steps=0;;steps++){
    const next=work.next()
    if(next.done)return next.value
    assert.ok(steps<20000,'a plan must come to an end')
  }
}
const canyon=[{x0:-60,x1:-14,z0:-4000,z1:4000,top:22},{x0:14,x1:60,z0:-4000,z1:4000,top:22}]

test('a camera stands in the open, and not in a house, on a road or on a track',()=>{
  const set=street({houses:canyon})
  assert.equal(trouble(set,{x:8,y:1.4,z:0}),undefined)
  assert.equal(trouble(set,{x:20,y:1.4,z:0}),'in a house')
  assert.equal(trouble(set,{x:20,y:30,z:0}),undefined)
  assert.equal(trouble(set,{x:3.5,y:1.4,z:0}),'on the road')
  assert.equal(trouble(set,{x:13.6,y:1.4,z:0}),'at a wall')
  assert.equal(trouble(set,{x:8,y:.2,z:0}),'in the ground')
  assert.equal(trouble(street({tunnel:true}),{x:8,y:1.4,z:0}),'under a roof')
})

test('a vehicle behind a house or a hill is not in the picture',()=>{
  const eye={x:70,y:3,z:0}
  assert.equal(seen(street(),eye,0),1)
  assert.equal(seen(street({houses:canyon}),eye,0),0)
  assert.equal(seen(street({hill:30}),eye,0),0)
})

test('a waiting vehicle is cut short, and the wait is left out',()=>{
  // It arrives after 6 seconds, waits for 25 and leaves.
  const set:Scenery={...street({stops:[54]}),along:t=>t<6?t*9:t<31?54:54+(t-31)*9}
  for(let seed=1;seed<20;seed++)assert.ok(finish(set,0,['cab'],seed).seconds<=10)
  assert.equal(pause(set,10),19.5)
  assert.equal(pause(set,0),0)
})

test('the vehicle fills the picture from near, and not from far',()=>{
  assert.ok(share(street(),{eye:{x:14,y:2,z:0},aim:{x:0,y:2,z:0},fov:46},0).fills>.8)
  assert.ok(share(street(),{eye:{x:120,y:20,z:0},aim:{x:0,y:2,z:0},fov:46},0).fills<.25)
  assert.equal(share(street(),{eye:{x:6,y:2,z:0},aim:{x:0,y:2,z:0},fov:46},0).ends,false)
})

test('a pole or a house right before the lens spoils a picture',()=>{
  const low={eye:{x:12,y:2,z:0},aim:{x:0,y:2,z:-30},fov:50},high={eye:{x:70,y:34,z:0},aim:{x:0,y:2,z:0},fov:40}
  const pole:Scenery={...street(),crossed:(a,b)=>Math.hypot(b.x-a.x,b.z-a.z)>5&&b.x>a.x-2&&b.z<a.z?1:0}
  assert.equal(cluttered(street(),low),false)
  assert.equal(cluttered(pole,low),true)
  assert.equal(cluttered(street(),high),false)
  assert.equal(cluttered(street({houses:[{x0:25,x1:55,z0:-40,z1:40,top:24}]}),high),true)
})

for(const [name,set] of [['an open street',street()],['a street between houses',street({houses:canyon})],
  ['a stop',street({houses:canyon,speed:0,stops:[0]})],['a bridge',street({water:true,bridge:'stayed'})]] as const)
  test('every planned picture on '+name+' shows the vehicle from a place where a camera can stand',()=>{
    const met=new Set<Kind>()
    for(let seed=1;seed<60;seed++){
      const start=seed*5,shot=finish(set,start,seed%2?['cab']:['above','pass'],seed)
      met.add(shot.kind)
      assert.ok(shot.seconds>=5&&shot.seconds<=15,shot.kind+' '+shot.seconds)
      if(name==='a bridge')assert.notEqual(shot.kind,'above','there are cables beside the track')
      if(!shot.look)continue
      let poor=0
      for(let t=0;t<=shot.seconds;t+=.1){
        const s=set.along(start+t),view:View=shot.look(t,s)
        assert.equal(trouble(set,view.eye),undefined,shot.kind+' at '+t)
        poor=worth(set,view,s,shot.kind!=='wide')<.5?poor+.1:0
        assert.ok(poor<1.1,shot.kind+' lost the vehicle at '+t)
      }
    }
    assert.ok(met.size>=(name==='a stop'?1:3),'only '+[...met])
  })

test('a ride begins with a picture of the place, and the cab comes once a minute',()=>{
  for(let seed=1;seed<40;seed++)assert.ok(!['cab','window','beside','chase'].includes(order([],dice(seed))[0]))
  const past:Kind[]=['pass'],random=dice(4)
  for(let i=0;i<200;i++)past.push(order(past,random)[0])
  for(let i=0;i<194;i++)assert.ok(past.slice(i,i+6).filter(kind=>kind==='cab').length<2)
})
test('the seat by the window looks to the open side, and not at a wall',()=>{
  for(let seed=1;seed<40;seed++){
    const shot=finish(street({houses:[{x0:6,x1:60,z0:-4000,z1:4000,top:22}]}),0,['cab','above','wide'],seed)
    if(shot.kind==='window')assert.equal(shot.side,-1)
    assert.ok(finish(street({houses:[{x0:6,x1:60,z0:-4000,z1:4000,top:22},{x0:-60,x1:-6,z0:-4000,z1:4000,top:22}]}),0,['above','wide','cab'],seed).score<1)
  }
})
test('a tunnel leaves the cab, and nothing outside',()=>{
  const set=street({tunnel:true})
  for(let seed=1;seed<20;seed++)assert.ok(['cab','chase'].includes(finish(set,0,['above'],seed).kind))
  assert.equal(finish(set,0,['above'],3).look,undefined)
})

test('no picture comes twice in a row, and the camera also gets in',()=>{
  const random=dice(9),past:Kind[]=[]
  for(let i=0;i<300;i++){
    const [kind]=order(past,random)
    assert.notEqual(kind,past.at(-1))
    past.push(kind)
  }
  const aboard=past.filter(inside).length/past.length
  assert.ok(aboard>.15&&aboard<.55,String(aboard))
  assert.equal(new Set(past).size,9)
  for(let i=0;i<296;i++)assert.ok(past.slice(i,i+5).filter(kind=>kind==='above').length<2,'too often from above')
})

test('a tree in front of the vehicle is seen before the shot, and a pole does no harm',()=>{
  // Something round at x 14, between a camera at x 30 and the track.
  const round=(radius:number):Scenery=>({...street(),crossed(a,b,room){
    const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((14-a.x)*dx-a.z*dz)/(dx*dx+dz*dz)))
    return Math.hypot(a.x+dx*t-14,a.z+dz*t)<radius+room?1:0
  }})
  const view={eye:{x:30,y:4,z:0},aim:{x:0,y:2,z:0},fov:40}
  assert.equal(screened(round(2.2),view),true)
  assert.equal(screened(round(.15),view),false)
  assert.equal(screened(street(),view),false)
})

test('a shot lasts four seconds unless its picture is blocked',()=>{
  const until=(value:number)=>{
    const watch=createWatch()
    for(let t=0;t<20;t+=.05)if(watch.poor(value,.05))return t
    return Infinity
  }
  assert.ok(until(0)<2)
  assert.ok(until(.3)>=4&&until(.3)<6)
  assert.equal(until(.8),Infinity)
})

test('a shot is given up when the vehicle stays hidden, but not for a passing van',()=>{
  const watch=createWatch()
  for(let i=0;i<10;i++)assert.equal(watch.poor(0,.1),false)
  for(let i=0;i<4;i++)assert.equal(watch.poor(1,.1),false)
  let cut=0
  for(let i=1;i<=30&&!cut;i++)if(watch.poor(0,.1))cut=i
  assert.ok(cut>=9&&cut<=17,String(cut))
})
