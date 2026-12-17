import test from 'node:test'
import assert from 'node:assert/strict'
import {accessPoints} from '../web/metro/entrances/index.js'
import {passage} from '../web/metro/passage/layout.js'
import {PassageWalk,type Layout} from '../web/metro/passage/walk.js'
import {getStationProfile} from '../web/metro/stations/profiles.js'
import {KEILANIEMI,KEILA_A,KEILA_B,KEILA_F,KEILA_G} from '../web/metro/keilaniemi/geometry.js'
import type {Station} from '../web/metro/stations/frame.js'

const south:[number,number,number]=[-6488.611,-20,-591.374]
const north:[number,number,number]=[-6455.575,-20,-666.421]
// Archived public fixture. It only records the bounding corners and
// street thresholds of this station, not an installed transit service.
const station:Station={
  id:KEILANIEMI,fi:'Keilaniemi',sv:'Kägeludden',
  platform:[
    [-6464.6631,-20,-674.7356],[-6499.8508,-20,-591.8995],
    [-6486.575,-20,-586.1263],[-6449.8517,-20,-668.2932]],
  entrances:[
    {label:'A',id:KEILA_A,x:-6501,y:6.72,z:-580,landing:south},
    {label:'B',id:KEILA_B,x:-6458,y:6.04,z:-686,landing:north},
    {label:'F',id:KEILA_F,x:-6492,y:6.33,z:-492,landing:south},
    {label:'G',id:KEILA_G,x:-6389,y:5.37,z:-742,landing:north},
  ],
}
const labels=['A','B','F','G'] as const
const points=accessPoints([station])
const layouts=Object.fromEntries(points.map(p=>[p.label,passage(station,p,0)]))
const difference=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))
type Pose={x:number;y:number;z:number;bearing:number;pitch:number}
const gap=(a:Pose,b:Pose)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)

function body(route:Layout,inbound:boolean){
  assert(route.keila)
  const l=route.keila.link,p=inbound&&route.entrance===l.b?l.side(0):route.sample(inbound?0:route.length)
  return {...p,pitch:0}
}

function trial(route:Layout,inbound:boolean,hz:number,seed?:{s:number;lane:number}){
  const p=body(route,inbound),k=new PassageWalk(route,route.entrance,inbound,p)
  if(seed){
    k.s=seed.s;k.offset=seed.lane
    Object.assign(p,route.sample(seed.s,seed.lane))
  }
  const l=route.keila!.link,dt=1/hz
  const orient=()=>k.inSideCorridor?l.side(k.s).bearing:route.sample(k.s).bearing
  let count=0,worst=0
  function move(until:()=>boolean,direction:number,strafe=0){
    for(let i=0;i<180*hz&&!until();i++){
      const before={...p}
      const yaw=orient()+(strafe?strafe*l.sign*Math.PI/2:direction>0?0:Math.PI)
      k.step(p,{forward:1,turn:difference(yaw,p.bearing)/dt},dt)
      const step=gap(p,before)
      assert(Number.isFinite(step))
      worst=Math.max(worst,step)
      assert(step<.24,hz+' movement jumped '+step+' at '+route.label+' '+k.s)
      count++
    }
    assert(until(),[hz,route.label,k.s,k.offset,k.reached,k.inSideCorridor].join(' '))
  }
  return {k,p,l,move,summary:()=>({count,worst})}
}

test('4 Keilaniemi letters retain 2 shared halls, 2 station ends and fixed street points',()=>{
  assert.equal(getStationProfile(KEILANIEMI)?.concourse.zone,'AB')
  for(const [a,b] of [['A','F'],['B','G']]){
    const first=layouts[a],second=layouts[b],fit=first.keila!,branch=second.keila!
    assert(first.hall&&second.hall)
    assert.equal(first.hall.activeExit,a);assert.equal(second.hall.activeExit,b)
    assert.deepEqual(first.hall.exits,[a,b]);assert.deepEqual(second.hall.exits,[a,b])
    for(const qt of [0,.16,.51,.85,1]){
      const p=first.sample(first.length*qt),q=second.sample(second.length*qt)
      assert.deepEqual(p,q)
      assert.deepEqual(fit.link.side(fit.link.sideLength*qt),branch.link.side(branch.link.sideLength*qt))
    }
    const l=fit.link,d=l.side(l.sideLength),m=fit.sample(l.gateS,l.sign*l.gateD)
    assert.equal(Math.hypot(d.x-m.x,d.y-m.y,d.z-m.z)<.001,true)
    assert(Math.abs(Math.cos(d.bearing-m.bearing))<1e-8)
    for(const [letter,offset] of [[a,0],[b,1]] as const){
      const p=points.find(p=>p.label===letter)!
      const s=offset?l.side(0):fit.sample(0)
      assert.equal(Math.hypot(s.x-p.x,s.y-p.y,s.z-p.z),0)
      assert(Math.abs(Math.cos(s.bearing-p.bearing)+1)<1e-8)
    }
    for(const [sample,L,R] of [[fit.sample,fit.length,4.6],[l.side,l.sideLength,3.4]] as const){
      let p=sample(0)
      for(let s=.035;s<L;s+=.035){
        const q=sample(s)
        const segment=Math.hypot(q.x-p.x,q.z-p.z)
        assert(Math.abs(segment-.035)<.00001,[a,b,s,segment].join(' '))
        assert(Math.abs(difference(q.bearing,p.bearing))<.035/R+2e-6,
          letterError(a,b,s,R,p.bearing,q.bearing))
        p=q
      }
    }
  }
  assert.notDeepEqual(layouts.A.sample(layouts.A.length),layouts.B.sample(layouts.B.length))
  assert.deepEqual(layouts.A.sample(layouts.A.length).y,-20)
})

function letterError(a:string,b:string,s:number,r:number,p:number,q:number){
  return [a,b,s,r,Math.abs(difference(q,p))].join(' ')
}
for(const hz of [15,60])for(const label of labels){
  test(hz+' Hz '+label+': start on the real street, walk to island, return via actual selected street',()=>{
    const r=layouts[label],walk=trial(r,true,hz)
    if(walk.k.inSideCorridor){
      walk.move(()=>!walk.k.inSideCorridor,1)
      walk.move(()=>Math.abs(walk.k.offset)<1.8,1,-1)
    }
    walk.move(()=>walk.k.reached==='platform',1)
    assert.equal(walk.p.y,-20)
    assert(Math.abs(walk.k.offset)<=.080001)
    const reverse=trial(r,false,hz)
    if(reverse.l.b===r.entrance){
      reverse.move(()=>reverse.k.s<reverse.l.gateS, -1)
      reverse.move(()=>reverse.k.inSideCorridor,1,1)
    }
    reverse.move(()=>reverse.k.reached==='street',-1)
    assert.equal(reverse.k.exitEntrance,r.entrance)
    assert.equal(reverse.k.exitLabel,label)
    const s=reverse.l.street(r.entrance)
    assert(Math.hypot(reverse.p.x-s.x,reverse.p.y-s.y,reverse.p.z-s.z)<=.080001)
  })
  test(hz+' Hz '+label+': physically cross shared hall without late shortcut or platform trip',()=>{
    const r=layouts[label],w=trial(r,true,hz)
    if(w.l.a===r.entrance){
      w.move(()=>w.k.s>=w.l.gateS,1)
      assert(!w.k.atExitChoice)
      assert.equal(w.k.branch(layouts[label==='A'?'B':'A'],label==='A'?KEILA_B:KEILA_A),undefined)
      w.move(()=>w.k.inSideCorridor,1,1)
    }else{
      w.move(()=>!w.k.inSideCorridor,1)
      w.move(()=>Math.abs(w.k.offset)<1.8,1,-1)
    }
    w.move(()=>w.k.reached==='street',-1)
    assert.equal(w.k.exitEntrance,w.l.a===r.entrance?w.l.b:w.l.a)
    assert(w.summary().count>120)
    assert.equal(w.k.reached,'street')
    assert(Math.abs(w.k.offset)<=.080001)
  })
}

for(const hz of [15,60])for(const label of ['A','B'] as const)for(const lane of [-2.7,-.9,.9]){
  test(hz+' Hz '+label+': bank lane '+lane+' converges to the exact deck throat',()=>{
    const r=layouts[label],f=r.flights[1]
    const w=trial(r,true,hz,{s:f.s+f.run-6.3,lane})
    w.move(()=>w.k.reached==='platform',1)
    assert(Math.abs(w.k.offset)<=.080001)
    assert.equal(w.p.y,-20)
  })
}
